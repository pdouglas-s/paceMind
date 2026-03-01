import { NextRequest, NextResponse } from "next/server";

interface ValidateKeyBody {
  apiKey: string;
}

function isGeminiKeyFormatValid(key: string) {
  return /^AIza[0-9A-Za-z\-_]{20,}$/.test(key.trim());
}

function getFriendlyGeminiValidationError(message: string) {
  const lowerMessage = message.toLowerCase();
  const apiLibraryUrl = "https://console.cloud.google.com/apis/library/generativelanguage.googleapis.com";
  const apiKeysUrl = "https://console.cloud.google.com/apis/credentials";
  const quotaUrl = "https://console.cloud.google.com/apis/api/generativelanguage.googleapis.com/quotas";

  if (
    lowerMessage.includes("api key not valid") ||
    lowerMessage.includes("invalid api key") ||
    lowerMessage.includes("permission_denied") ||
    lowerMessage.includes("api_key_invalid")
  ) {
    return `Gemini API Key inválida ou sem permissão para uso. Revise em: ${apiKeysUrl}`;
  }

  if (
    lowerMessage.includes("referer") ||
    lowerMessage.includes("referrer") ||
    lowerMessage.includes("ip") && lowerMessage.includes("restricted")
  ) {
    return `A chave está com restrição de aplicação incompatível com uso no servidor. Em ${apiKeysUrl}, defina Application restrictions como None (ou ajuste IP permitido).`;
  }

  if (
    lowerMessage.includes("has not been used") ||
    lowerMessage.includes("is disabled") ||
    lowerMessage.includes("generativelanguage.googleapis.com")
  ) {
    return `Ative a API do Gemini (Generative Language API) no projeto da chave: ${apiLibraryUrl}`;
  }

  if (lowerMessage.includes("quota") || lowerMessage.includes("resource_exhausted")) {
    return `A chave está sem cota disponível no Gemini. Verifique faturamento/limites em: ${quotaUrl}`;
  }

  if (lowerMessage.includes("rate limit") || lowerMessage.includes("too many requests")) {
    return "Limite de requisições atingido para essa chave. Tente novamente em instantes.";
  }

  return `Não foi possível validar a Gemini API Key. Confira chave/API no Google Cloud: ${apiKeysUrl}`;
}

async function validateGeminiKeyViaRest(apiKey: string) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
  const response = await fetch(endpoint, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
    },
    cache: "no-store",
  });

  if (response.ok) {
    return { valid: true as const };
  }

  let message = "Erro desconhecido ao validar chave.";

  try {
    const body = (await response.json()) as {
      error?: { message?: string; status?: string };
    };

    const statusText = body.error?.status ? `[${body.error.status}] ` : "";
    const detail = body.error?.message ?? "";
    message = `${statusText}${detail}`.trim() || message;
  } catch {
    message = `Falha na validação (HTTP ${response.status}).`;
  }

  return { valid: false as const, message };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<ValidateKeyBody>;
    const apiKey = body.apiKey?.trim() ?? "";

    if (!apiKey) {
      return NextResponse.json(
        { valid: false, error: "Gemini API Key é obrigatória." },
        { status: 400 },
      );
    }

    if (!isGeminiKeyFormatValid(apiKey)) {
      return NextResponse.json(
        { valid: false, error: "Formato da Gemini API Key inválido." },
        { status: 400 },
      );
    }

    const result = await validateGeminiKeyViaRest(apiKey);

    if (!result.valid) {
      return NextResponse.json(
        {
          valid: false,
          error: getFriendlyGeminiValidationError(result.message),
          details: result.message,
        },
        { status: 400 },
      );
    }

    return NextResponse.json({ valid: true }, { status: 200 });
  } catch (error) {
    const raw = error instanceof Error ? error.message : "";
    return NextResponse.json(
      {
        valid: false,
        error: getFriendlyGeminiValidationError(raw),
        details: raw,
      },
      { status: 400 },
    );
  }
}
