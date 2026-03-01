import { GoogleGenerativeAI } from "@google/generative-ai";
import { buildTreinadorPrompt } from "@/lib/ai/prompt";
import { GeminiTreinoResponse, TreinoHistorico } from "@/types/treino";
import { NextRequest, NextResponse } from "next/server";

interface GeminiRequestBody {
  objetivo: string;
  perfil_usuario: string;
  gemini_api_key: string;
  historico: TreinoHistorico[];
}

const GEMINI_MODEL_CANDIDATES = [
  "gemini-2.0-flash",
  "gemini-1.5-flash",
  "gemini-1.5-flash-latest",
];

interface GeminiListModelsResponse {
  models?: Array<{
    name?: string;
    supportedGenerationMethods?: string[];
  }>;
}

function parseJsonResponse(text: string): GeminiTreinoResponse {
  const cleaned = text.replace(/```json|```/g, "").trim();
  return JSON.parse(cleaned) as GeminiTreinoResponse;
}

function sanitizeHistorico(historico: TreinoHistorico[] | undefined): TreinoHistorico[] {
  if (!Array.isArray(historico)) {
    return [];
  }

  return historico.slice(-5).map((item) => ({
    id: String(item.id ?? ""),
    data: String(item.data ?? ""),
    distancia: Number(item.distancia ?? 0),
    tempo_total: String(item.tempo_total ?? "00:00"),
    velocidade_media: Number(item.velocidade_media ?? 0),
    tipo_treino: String(item.tipo_treino ?? "não informado"),
    percepcao_esforco: String(item.percepcao_esforco ?? "não informado"),
    sentimento_pos_treino: String(item.sentimento_pos_treino ?? "não informado"),
  }));
}

function isModelNotAvailableError(message: string) {
  return /not found for api version|is not found|model .* not found|unsupported for generatecontent/i.test(
    message,
  );
}

function isQuotaExceededError(message: string) {
  return /(?:^|\D)429(?:\D|$)|quota exceeded|resource_exhausted|rate limit|too many requests|retry in\s+[0-9]+(?:\.[0-9]+)?s/i.test(
    message,
  );
}

function buildQuotaFriendlyMessage(message: string) {
  const retryMatch = message.match(/retry in\s+([0-9]+(?:\.[0-9]+)?)s/i);

  if (!retryMatch) {
    return "Limite de uso da Gemini API atingido para esta chave. Aguarde alguns instantes e tente novamente, ou ajuste cota/faturamento no Google AI Studio.";
  }

  const retrySeconds = Math.max(1, Math.ceil(Number(retryMatch[1])));
  return `Limite de uso da Gemini API atingido. Tente novamente em aproximadamente ${retrySeconds}s.`;
}

function isRetryableModelError(message: string) {
  return (
    isModelNotAvailableError(message) ||
    isQuotaExceededError(message) ||
    /service unavailable|internal error|deadline exceeded|timeout|googlegenerativeai|generativelanguage\.googleapis\.com/i.test(message)
  );
}

function sanitizeModelName(rawName: string) {
  return rawName.replace(/^models\//, "").trim();
}

async function getAvailableGeminiModels(apiKey: string) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(endpoint, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
  });

  if (!response.ok) {
    return [] as string[];
  }

  const body = (await response.json()) as GeminiListModelsResponse;
  const models = Array.isArray(body.models) ? body.models : [];

  return models
    .filter((model) =>
      (model.supportedGenerationMethods ?? []).some(
        (method) => method.toLowerCase() === "generatecontent",
      ),
    )
    .map((model) => sanitizeModelName(model.name ?? ""))
    .filter((name) => Boolean(name));
}

async function resolveModelCandidates(apiKey: string) {
  const availableModels = await getAvailableGeminiModels(apiKey);

  if (availableModels.length === 0) {
    return GEMINI_MODEL_CANDIDATES;
  }

  const preferred = GEMINI_MODEL_CANDIDATES.filter((candidate) =>
    availableModels.includes(candidate),
  );

  const flashAlternatives = availableModels.filter((model) => /flash/i.test(model));
  const ordered = [...preferred, ...flashAlternatives, ...availableModels];

  return [...new Set(ordered)];
}

async function generateWithModelFallback(apiKey: string, prompt: string, modelsToTry: string[]) {
  const genAI = new GoogleGenerativeAI(apiKey);
  let lastError: Error | null = null;

  for (const modelName of modelsToTry) {
    try {
      const model = genAI.getGenerativeModel({
        model: modelName,
        generationConfig: {
          temperature: 0.5,
          responseMimeType: "application/json",
        },
      });

      const response = await model.generateContent(prompt);
      return response.response.text();
    } catch (error) {
      const message = error instanceof Error ? error.message : "";

      if (!isRetryableModelError(message)) {
        throw error;
      }

      lastError = error instanceof Error ? error : new Error(String(error));
    }
  }

  throw lastError ?? new Error("Nenhum modelo Gemini disponível para esta chave.");
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<GeminiRequestBody>;

    if (!body.objetivo || !body.perfil_usuario || !body.gemini_api_key) {
      return NextResponse.json(
        {
          error:
            "Campos obrigatórios: objetivo, perfil_usuario, gemini_api_key.",
        },
        { status: 400 },
      );
    }

    const geminiApiKey = body.gemini_api_key.trim();

    if (!geminiApiKey) {
      return NextResponse.json(
        {
          error:
            "Gemini API Key não encontrada para este usuário. Cadastre uma chave válida.",
        },
        { status: 400 },
      );
    }

    const historico = sanitizeHistorico(body.historico);
    const prompt = buildTreinadorPrompt({
      objetivo: body.objetivo,
      perfilUsuario: body.perfil_usuario,
      historico,
    });

    const modelsToTry = await resolveModelCandidates(geminiApiKey);
    const rawResponse = await generateWithModelFallback(geminiApiKey, prompt, modelsToTry);
    const treinoGerado = parseJsonResponse(rawResponse);

    return NextResponse.json({ treino: treinoGerado }, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro inesperado ao gerar treino.";

    const isMissingCredentials = /default credentials|Project Id|authentication/i.test(message);
    const isModelUnavailable = isModelNotAvailableError(message);
    const isQuotaExceeded = isQuotaExceededError(message);

    if (isMissingCredentials) {
      return NextResponse.json(
        {
          error:
            "Não foi possível autenticar com o provedor da IA no servidor. Verifique a configuração e tente novamente.",
        },
        { status: 500 },
      );
    }

    if (isModelUnavailable) {
      return NextResponse.json(
        {
          error:
            "Os modelos Gemini disponíveis para esta chave não suportam geração neste momento. Verifique permissões da chave/API e tente novamente.",
        },
        { status: 400 },
      );
    }

    if (isQuotaExceeded) {
      return NextResponse.json(
        {
          error: buildQuotaFriendlyMessage(message),
        },
        { status: 429 },
      );
    }

    return NextResponse.json(
      { error: "Falha ao gerar treino com Gemini.", details: message },
      { status: 500 },
    );
  }
}
