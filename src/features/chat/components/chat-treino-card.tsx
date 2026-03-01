"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useChatHistorico } from "@/features/chat/hooks/use-chat-historico";
import { clearChatHistorico } from "@/features/chat/services/clear-chat-historico";
import { saveChatMensagem, saveTreinoSegmentoProgresso } from "@/features/chat/services/chat-historico";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { saveTreino } from "@/features/treinos/services/save-treino";
import { segundosParaTempo, tempoParaSegundos } from "@/features/treinos/services/tempo-utils";
import { getClientDb } from "@/lib/firebase/client";
import { ChatMensagem, SegmentoTreinoProgresso, TreinoProgressoMap } from "@/types/chat";
import { GeminiTreinoResponse, TreinoHistorico } from "@/types/treino";
import { doc, getDoc } from "firebase/firestore";
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";

interface ChatTreinoCardProps {
  uid: string;
  historico: TreinoHistorico[];
}

interface PerfilUsuarioDados {
  sexo?: string;
  idade?: number | string | null;
  historico_lesao?: string;
  problemas_cardiacos?: string;
  orientacao_medica?: string;
  observacoes?: string;
}

const STOP_CONFIRM_TIMEOUT_MS = 6000;

interface SegmentoExecucao {
  segmentoKey: string;
  tempoPlanejado: string;
  velocidadeAlvo: number;
}

interface TreinoExecucao {
  mensagemKey: string;
  mensagemId?: string;
  segmentos: SegmentoExecucao[];
  indiceAtual: number;
  segundosRestantes: number;
}

interface RegistroTreinoConcluidoForm {
  data_treino: string;
  distancia: string;
  tempo_total: string;
  tipo_treino: string;
  percepcao_esforco: string;
  sentimento_pos_treino: string;
}

function buildMensagemKey(item: { id?: string; role: string; created_at: string }) {
  return item.id ?? `${item.role}-${item.created_at}`;
}

function buildSegmentosExecucao(treino: GeminiTreinoResponse): SegmentoExecucao[] {
  return [
    {
      segmentoKey: "aquecimento",
      tempoPlanejado: treino.aquecimento.tempo,
      velocidadeAlvo: treino.aquecimento.velocidade_kmh,
    },
    ...treino.bloco_principal.map((bloco, index) => ({
      segmentoKey: `principal-${index}`,
      tempoPlanejado: bloco.tempo,
      velocidadeAlvo: bloco.velocidade_kmh,
    })),
    {
      segmentoKey: "desaquecimento",
      tempoPlanejado: treino.desaquecimento.tempo,
      velocidadeAlvo: treino.desaquecimento.velocidade_kmh,
    },
  ];
}

function normalizeComparableText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function formatUserMessage(value: string) {
  const collapsed = value.replace(/\s+/g, " ").trim();

  if (!collapsed) {
    return "";
  }

  return collapsed.charAt(0).toUpperCase() + collapsed.slice(1);
}

function normalizarMensagemErroGemini(message: string) {
  return message
    .replace(/GeminL/g, "Gemini")
    .replace(/\s+/g, " ")
    .trim();
}

function getMensagemToastGemini(rawMessage: string) {
  const normalizedMessage = normalizarMensagemErroGemini(rawMessage);
  const lower = normalizedMessage.toLowerCase();

  const isProviderDump =
    lower.includes("googlegenerativeai") ||
    lower.includes("generativelanguage.googleapis.com") ||
    lower.includes("quota exceeded") ||
    lower.includes("too many requests") ||
    lower.includes("rate limit") ||
    lower.includes("retry in");

  if (isProviderDump) {
    return "A IA está temporariamente indisponível por limite de uso. Tente novamente em instantes.";
  }

  if (normalizedMessage.length > 220 || lower.includes("http") || lower.includes("googleapis")) {
    return "Não foi possível gerar seu treino agora. Tente novamente em instantes.";
  }

  if (lower.startsWith("falha ao gerar treino")) {
    return "Não foi possível gerar seu treino agora. Tente novamente em instantes.";
  }

  return normalizedMessage;
}

function getMensagemErroApiGemini(error?: string, details?: string) {
  const candidate = (error ?? details ?? "").trim();

  if (!candidate) {
    return "Não foi possível gerar seu treino agora. Tente novamente em instantes.";
  }

  return getMensagemToastGemini(candidate);
}

function formatarDataHoraCurta(value: string) {
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function isSegmentoConcluido(value: unknown) {
  return value === true || value === "true" || value === 1 || value === "1";
}

function getTodayDateInputValue() {
  const today = new Date();
  const local = new Date(today.getTime() - today.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function buildRegistroConcluidoInicial(treino: GeminiTreinoResponse): RegistroTreinoConcluidoForm {
  const treinoConsolidado = consolidarTreinoIA(treino);

  return {
    data_treino: getTodayDateInputValue(),
    distancia: String(treinoConsolidado.distancia),
    tempo_total: treinoConsolidado.tempo_total,
    tipo_treino: "ia-chat-concluido",
    percepcao_esforco: "moderado",
    sentimento_pos_treino: "Treino concluído conforme orientação da IA.",
  };
}

async function getGeminiApiKeyByUid(uid: string): Promise<string | null> {
  const db = getClientDb();
  const snapshot = await getDoc(doc(db, "usuarios", uid));
  const data = snapshot.data();

  const geminiApiKey =
    typeof data?.gemini_api_key === "string" ? data.gemini_api_key.trim() : "";

  return geminiApiKey || null;
}

async function getPerfilUsuarioByUid(uid: string): Promise<PerfilUsuarioDados | null> {
  const db = getClientDb();
  const snapshot = await getDoc(doc(db, "usuarios", uid));
  const data = snapshot.data();

  if (!data?.perfil_usuario || typeof data.perfil_usuario !== "object") {
    return null;
  }

  return data.perfil_usuario as PerfilUsuarioDados;
}

function resumoPerfil(historico: TreinoHistorico[], perfil?: PerfilUsuarioDados | null) {
  const ultimoTreino = historico[historico.length - 1];
  const detalhesPerfil: string[] = [];

  if (perfil?.sexo) {
    detalhesPerfil.push(`Sexo: ${perfil.sexo}.`);
  }

  if (perfil?.idade !== undefined && perfil?.idade !== null && String(perfil.idade).trim()) {
    detalhesPerfil.push(`Idade: ${perfil.idade}.`);
  }

  if (perfil?.historico_lesao?.trim()) {
    detalhesPerfil.push(`Histórico de lesão: ${perfil.historico_lesao.trim()}.`);
  }

  if (perfil?.problemas_cardiacos?.trim()) {
    detalhesPerfil.push(`Problemas cardíacos: ${perfil.problemas_cardiacos.trim()}.`);
  }

  if (perfil?.orientacao_medica?.trim()) {
    detalhesPerfil.push(`Orientação médica: ${perfil.orientacao_medica.trim()}.`);
  }

  if (perfil?.observacoes?.trim()) {
    detalhesPerfil.push(`Informações importantes: ${perfil.observacoes.trim()}.`);
  }

  const perfilTexto = detalhesPerfil.length > 0 ? ` Perfil do atleta: ${detalhesPerfil.join(" ")}` : "";

  if (!ultimoTreino) {
    return `Sem histórico recente, iniciante retomando consistência.${perfilTexto}`;
  }

  return `Último treino: ${ultimoTreino.distancia}km em ${ultimoTreino.tempo_total} com percepção ${ultimoTreino.percepcao_esforco}.${perfilTexto}`;
}

function consolidarTreinoIA(treino: GeminiTreinoResponse) {
  const segmentos = [
    treino.aquecimento,
    ...treino.bloco_principal,
    treino.desaquecimento,
  ];

  let distanciaTotal = 0;
  let tempoTotalSegundos = 0;

  segmentos.forEach((segmento) => {
    const segundos = tempoParaSegundos(segmento.tempo);
    const velocidade = Number(segmento.velocidade_kmh);

    if (!Number.isFinite(velocidade) || velocidade <= 0 || segundos <= 0) {
      return;
    }

    const horas = segundos / 3600;

    distanciaTotal += velocidade * horas;
    tempoTotalSegundos += segundos;
  });

  const tempoTotalNormalizado = Math.max(tempoTotalSegundos, 60);

  return {
    distancia: Number(Math.max(distanciaTotal, 0.1).toFixed(2)),
    tempo_total: segundosParaTempo(tempoTotalNormalizado),
  };
}

export function ChatTreinoCard({ uid, historico }: ChatTreinoCardProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isClearingHistory, setIsClearingHistory] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isStopConfirmOpen, setIsStopConfirmOpen] = useState(false);
  const [isStopConfirmHovering, setIsStopConfirmHovering] = useState(false);
  const [hasGeminiApiKey, setHasGeminiApiKey] = useState<boolean | null>(null);
  const [perfilUsuarioDados, setPerfilUsuarioDados] = useState<PerfilUsuarioDados | null>(null);
  const [savingTreinoPorMensagem, setSavingTreinoPorMensagem] = useState<Record<string, boolean>>({});
  const [mensagensTreinoSalvasLocal, setMensagensTreinoSalvasLocal] = useState<Record<string, boolean>>({});
  const [mensagensTreinoSalvasEmLocal, setMensagensTreinoSalvasEmLocal] = useState<Record<string, string>>({});
  const [registroAbertoPorMensagem, setRegistroAbertoPorMensagem] = useState<Record<string, boolean>>({});
  const [registroConcluidoPorMensagem, setRegistroConcluidoPorMensagem] = useState<
    Record<string, RegistroTreinoConcluidoForm>
  >({});
  const [ariaLiveSaveStatus, setAriaLiveSaveStatus] = useState("");
  const [progressoPorMensagem, setProgressoPorMensagem] = useState<Record<string, TreinoProgressoMap>>({});
  const [treinoEmExecucao, setTreinoEmExecucao] = useState<TreinoExecucao | null>(null);
  const [isTreinoPausado, setIsTreinoPausado] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const finalizandoBlocoRef = useRef(false);
  const { mensagens, error: erroHistoricoChat } = useChatHistorico(uid);
  const { showToast } = useToast();

  const emitirAvisoSonoro = useCallback(async () => {
    try {
      const AudioContextCtor =
        window.AudioContext || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

      if (!AudioContextCtor) {
        return;
      }

      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContextCtor();
      }

      const ctx = audioContextRef.current;

      if (ctx.state === "suspended") {
        await ctx.resume();
      }

      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = 920;
      gain.gain.value = 0.04;
      oscillator.connect(gain);
      gain.connect(ctx.destination);
      const now = ctx.currentTime;
      oscillator.start(now);
      oscillator.stop(now + 0.1);
    } catch {
      return;
    }
  }, []);

  const perfilUsuario = useMemo(() => resumoPerfil(historico, perfilUsuarioDados), [historico, perfilUsuarioDados]);
  const refreshGeminiApiKeyStatus = useCallback(async () => {
    try {
      const geminiApiKey = await getGeminiApiKeyByUid(uid);
      setHasGeminiApiKey(Boolean(geminiApiKey));
    } catch {
      setHasGeminiApiKey(false);
    }
  }, [uid]);

  const refreshPerfilUsuario = useCallback(async () => {
    try {
      const perfil = await getPerfilUsuarioByUid(uid);
      setPerfilUsuarioDados(perfil);
    } catch {
      setPerfilUsuarioDados(null);
    }
  }, [uid]);

  const mensagensVisiveis = useMemo(() => {
    return mensagens.filter((item, index, array) => {
      if (index === 0) {
        return true;
      }

      const previous = array[index - 1];
      const sameRole = item.role === previous.role;
      const sameText = normalizeComparableText(item.texto) === normalizeComparableText(previous.texto);
      const hasStructuredTreino = Boolean(item.treino || previous.treino);

      return !(sameRole && sameText && !hasStructuredTreino);
    });
  }, [mensagens]);

  useEffect(() => {
    void refreshGeminiApiKeyStatus();
  }, [refreshGeminiApiKeyStatus]);

  useEffect(() => {
    void refreshPerfilUsuario();
  }, [refreshPerfilUsuario]);

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    void refreshGeminiApiKeyStatus();
    void refreshPerfilUsuario();
  }, [isOpen, refreshGeminiApiKeyStatus, refreshPerfilUsuario]);

  const mensagensTreinoSalvasNoHistorico = useMemo(() => {
    const keys = new Set<string>();

    historico.forEach((treino) => {
      if (treino.origem_chat_mensagem_key) {
        keys.add(treino.origem_chat_mensagem_key);
      }
    });

    return keys;
  }, [historico]);

  const mensagensTreinoSalvasEmHistorico = useMemo(() => {
    const map = new Map<string, string>();

    historico.forEach((treino) => {
      if (!treino.origem_chat_mensagem_key) {
        return;
      }

      const dataFormatada = formatarDataHoraCurta(treino.data);

      if (dataFormatada) {
        map.set(treino.origem_chat_mensagem_key, dataFormatada);
      }
    });

    return map;
  }, [historico]);

  useEffect(() => {
    if (!erroHistoricoChat) {
      return;
    }

    showToast({
      title: "Erro no chat",
      message: erroHistoricoChat,
      variant: "error",
    });
  }, [erroHistoricoChat, showToast]);

  useEffect(() => {
    if (!isClearConfirmOpen) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isClearingHistory) {
        setIsClearConfirmOpen(false);
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isClearConfirmOpen, isClearingHistory]);

  useEffect(() => {
    if (!isStopConfirmOpen || isStopConfirmHovering) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setIsStopConfirmOpen(false);
    }, STOP_CONFIRM_TIMEOUT_MS);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [isStopConfirmOpen, isStopConfirmHovering]);

  useEffect(() => {
    setProgressoPorMensagem((current) => {
      const next = { ...current };

      mensagens.forEach((item) => {
        if (!item.treino_progresso) {
          return;
        }

        const mensagemKey = buildMensagemKey(item);
        next[mensagemKey] = {
          ...(next[mensagemKey] ?? {}),
          ...item.treino_progresso,
        };
      });

      return next;
    });
  }, [mensagens]);

  useEffect(() => {
    if (!treinoEmExecucao || isTreinoPausado) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setTreinoEmExecucao((current) => {
        if (!current) {
          return current;
        }

        const nextSeconds = Math.max(current.segundosRestantes - 1, 0);

        if (nextSeconds > 0 && nextSeconds <= 3) {
          void emitirAvisoSonoro();
        }

        return {
          ...current,
          segundosRestantes: nextSeconds,
        };
      });
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [treinoEmExecucao, emitirAvisoSonoro, isTreinoPausado]);

  const handleClearHistorico = async () => {
    setIsClearingHistory(true);

    try {
      const removedCount = await clearChatHistorico({ uid });

      showToast({
        title: "Histórico limpo",
        message:
          removedCount === 0
            ? "Não havia mensagens para remover."
            : `${removedCount} mensagem(ns) removida(s) do chat.`,
        variant: "success",
      });
      setAriaLiveSaveStatus(
        removedCount === 0
          ? `Histórico do chat já estava vazio às ${new Date().toLocaleTimeString("pt-BR")}.`
          : `Histórico do chat limpo com sucesso às ${new Date().toLocaleTimeString("pt-BR")}.`,
      );
      setIsClearConfirmOpen(false);
    } catch (error) {
      showToast({
        title: "Falha ao limpar histórico",
        message: error instanceof Error ? error.message : "Não foi possível limpar o histórico do chat.",
        variant: "error",
      });
      setAriaLiveSaveStatus(`Falha ao limpar histórico do chat às ${new Date().toLocaleTimeString("pt-BR")}.`);
    } finally {
      setIsClearingHistory(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const mensagemFormatada = formatUserMessage(mensagem);

    if (!mensagemFormatada) {
      showToast({
        title: "Mensagem vazia",
        message: "Descreva sua necessidade de treino.",
        variant: "info",
      });
      return;
    }

    setIsSending(true);

    try {
      const geminiApiKey = await getGeminiApiKeyByUid(uid);

      if (!geminiApiKey) {
        setHasGeminiApiKey(false);
        showToast({
          title: "Gemini API Key não cadastrada",
          message: "Cadastre sua chave para gerar treinos com IA. Enquanto isso, registre seus treinos manualmente para compor seu histórico.",
          variant: "info",
        });
        return;
      }

      setHasGeminiApiKey(true);

      const ultimaMensagem = mensagens[mensagens.length - 1];
      const isDuplicadaConsecutiva =
        ultimaMensagem?.role === "user" &&
        normalizeComparableText(ultimaMensagem.texto) === normalizeComparableText(mensagemFormatada);

      if (!isDuplicadaConsecutiva) {
        await saveChatMensagem({
          uid,
          role: "user",
          texto: mensagemFormatada,
        });
      }

      const response = await fetch("/api/gemini", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          objetivo: mensagemFormatada,
          perfil_usuario: perfilUsuario,
          gemini_api_key: geminiApiKey,
          historico,
        }),
      });

      const body = (await response.json()) as {
        treino?: GeminiTreinoResponse;
        error?: string;
        details?: string;
        warning?: string;
      };

      if (!response.ok || !body.treino) {
        throw new Error(getMensagemErroApiGemini(body.error, body.details));
      }

      try {
        await saveChatMensagem({
          uid,
          role: "assistant",
          texto: "Treino gerado com base no seu contexto atual.",
          treino: body.treino,
        });
      } catch {
        showToast({
          title: "Aviso",
          message: "Treino salvo, mas não foi possível registrar esta resposta no histórico do chat.",
          variant: "info",
        });
      }

      showToast({
        title: "Treino gerado",
        message: "Treino gerado. Use o botão para salvar no histórico e fortalecer a IA com seus dias concluídos.",
        variant: "success",
      });

      if (body.warning) {
        showToast({
          title: "Aviso",
          message: body.warning,
          variant: "info",
        });
      }

      setMensagem("");
    } catch (error) {
      const rawMessage = error instanceof Error ? error.message : "Erro ao gerar treino com IA.";
      const message = getMensagemToastGemini(rawMessage);

      showToast({
        title: "Falha ao gerar treino",
        message,
        variant: "error",
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleAbrirRegistroTreino = useCallback((item: ChatMensagem, mensagemKey: string) => {
    const treinoGerado = item.treino;

    if (!treinoGerado) {
      return;
    }

    const jaRegistrado =
      mensagensTreinoSalvasNoHistorico.has(mensagemKey) ||
      Boolean(mensagensTreinoSalvasLocal[mensagemKey]);

    if (jaRegistrado) {
      showToast({
        title: "Treino já registrado",
        message: "Este treino já foi registrado no seu histórico.",
        variant: "info",
      });
      return;
    }

    setRegistroConcluidoPorMensagem((current) => ({
      ...current,
      [mensagemKey]: current[mensagemKey] ?? buildRegistroConcluidoInicial(treinoGerado),
    }));

    setRegistroAbertoPorMensagem((current) => ({
      ...current,
      [mensagemKey]: true,
    }));
  }, [mensagensTreinoSalvasLocal, mensagensTreinoSalvasNoHistorico, showToast]);

  const handleCampoRegistroTreino = useCallback((
    mensagemKey: string,
    campo: keyof RegistroTreinoConcluidoForm,
    valor: string,
  ) => {
    setRegistroConcluidoPorMensagem((current) => {
      const base = current[mensagemKey] ?? {
        data_treino: getTodayDateInputValue(),
        distancia: "",
        tempo_total: "",
        tipo_treino: "",
        percepcao_esforco: "",
        sentimento_pos_treino: "",
      };

      return {
        ...current,
        [mensagemKey]: {
          ...base,
          [campo]: valor,
        },
      };
    });
  }, []);

  const handleRegistrarTreinoConcluido = useCallback(async (mensagemKey: string) => {
    const form = registroConcluidoPorMensagem[mensagemKey];

    if (!form) {
      return;
    }

    const jaRegistrado =
      mensagensTreinoSalvasNoHistorico.has(mensagemKey) ||
      Boolean(mensagensTreinoSalvasLocal[mensagemKey]);

    if (jaRegistrado) {
      showToast({
        title: "Treino já registrado",
        message: "Este treino já foi registrado no histórico.",
        variant: "info",
      });
      return;
    }

    const distanciaNumero = Number(form.distancia.replace(",", "."));
    const tempoValido = /^(\d{2}):(\d{2})$/.test(form.tempo_total);
    const segundos = tempoValido ? Number(form.tempo_total.split(":")[1]) : -1;

    if (!form.data_treino || !Number.isFinite(distanciaNumero) || distanciaNumero <= 0 || !tempoValido || segundos > 59) {
      showToast({
        title: "Dados inválidos",
        message: "Preencha data, distância e tempo no formato MM:SS (ex: 32:15).",
        variant: "error",
      });
      return;
    }

    if (!form.percepcao_esforco.trim() || !form.sentimento_pos_treino.trim()) {
      showToast({
        title: "Campos obrigatórios",
        message: "Informe a percepção de esforço e como foi o treino.",
        variant: "error",
      });
      return;
    }

    setSavingTreinoPorMensagem((current) => ({
      ...current,
      [mensagemKey]: true,
    }));

    try {
      await saveTreino({
        uid,
        data_treino: form.data_treino,
        distancia: Number(distanciaNumero.toFixed(2)),
        tempo_total: form.tempo_total,
        tipo_treino: form.tipo_treino,
        percepcao_esforco: form.percepcao_esforco.trim(),
        sentimento_pos_treino: form.sentimento_pos_treino.trim(),
        origem_chat_mensagem_key: mensagemKey,
      });

      setMensagensTreinoSalvasLocal((current) => ({
        ...current,
        [mensagemKey]: true,
      }));

      const agoraFormatado = formatarDataHoraCurta(new Date().toISOString());

      if (agoraFormatado) {
        setMensagensTreinoSalvasEmLocal((current) => ({
          ...current,
          [mensagemKey]: agoraFormatado,
        }));
      }

      setRegistroAbertoPorMensagem((current) => ({
        ...current,
        [mensagemKey]: false,
      }));

      showToast({
        title: "Treino registrado",
        message: "Treino concluído registrado com sucesso no histórico para apoiar as próximas sugestões da IA.",
        variant: "success",
      });
      setAriaLiveSaveStatus(`Treino registrado no histórico às ${new Date().toLocaleTimeString("pt-BR")}.`);
    } catch (error) {
      showToast({
        title: "Falha ao registrar treino",
        message: error instanceof Error ? error.message : "Não foi possível registrar este treino.",
        variant: "error",
      });
      setAriaLiveSaveStatus(`Falha ao registrar treino às ${new Date().toLocaleTimeString("pt-BR")}.`);
    } finally {
      setSavingTreinoPorMensagem((current) => ({
        ...current,
        [mensagemKey]: false,
      }));
    }
  }, [mensagensTreinoSalvasLocal, mensagensTreinoSalvasNoHistorico, registroConcluidoPorMensagem, showToast, uid]);

  const getSegmentoProgresso = useCallback((
    mensagemKey: string,
    segmentoKey: string,
    tempoPadrao: string,
  ): SegmentoTreinoProgresso => {
    const progresso = progressoPorMensagem[mensagemKey]?.[segmentoKey];

    return {
      concluido: isSegmentoConcluido(progresso?.concluido),
      tempo_realizado: progresso?.tempo_realizado ?? tempoPadrao,
      velocidade_esteira:
        typeof progresso?.velocidade_esteira === "number" ? progresso.velocidade_esteira : undefined,
    };
  }, [progressoPorMensagem]);

  const persistSegmentoProgresso = useCallback(async (
    mensagemId: string | undefined,
    segmentoKey: string,
    progresso: SegmentoTreinoProgresso,
  ) => {
    if (!mensagemId) {
      return;
    }

    try {
      await saveTreinoSegmentoProgresso({
        uid,
        mensagemId,
        segmentoKey,
        progresso,
      });
    } catch (error) {
      showToast({
        title: "Falha ao salvar progresso",
        message:
          error instanceof Error
            ? error.message
            : "Não foi possível salvar o progresso deste bloco.",
        variant: "error",
      });
    }
  }, [showToast, uid]);

  const updateSegmentoProgressoLocal = useCallback((
    mensagemKey: string,
    segmentoKey: string,
    patch: Partial<SegmentoTreinoProgresso>,
    tempoPadrao: string,
  ) => {
    const atual = getSegmentoProgresso(mensagemKey, segmentoKey, tempoPadrao);
    const proximo: SegmentoTreinoProgresso = {
      ...atual,
      ...patch,
    };

    setProgressoPorMensagem((current) => ({
      ...current,
      [mensagemKey]: {
        ...(current[mensagemKey] ?? {}),
        [segmentoKey]: proximo,
      },
    }));

    return proximo;
  }, [getSegmentoProgresso]);

  const getTimerSegmentoTexto = (mensagemKey: string, segmentoKey: string, tempoPadrao: string) => {
    if (!treinoEmExecucao || treinoEmExecucao.mensagemKey !== mensagemKey) {
      return null;
    }

    const segmentoAtual = treinoEmExecucao.segmentos[treinoEmExecucao.indiceAtual];

    if (!segmentoAtual || segmentoAtual.segmentoKey !== segmentoKey) {
      return null;
    }

    return `Timer: ${segundosParaTempo(treinoEmExecucao.segundosRestantes)} / ${tempoPadrao}`;
  };

  const handleIniciarTreino = async (item: ChatMensagem, mensagemKey: string) => {
    if (!item.treino) {
      return;
    }

    if (treinoEmExecucao && treinoEmExecucao.mensagemKey !== mensagemKey) {
      showToast({
        title: "Treino em andamento",
        message: "Finalize o treino atual antes de iniciar outro.",
        variant: "info",
      });
      return;
    }

    const segmentos = buildSegmentosExecucao(item.treino);

    if (segmentos.length === 0) {
      return;
    }

    const progressoMensagem = {
      ...(item.treino_progresso ?? {}),
      ...(progressoPorMensagem[mensagemKey] ?? {}),
    };

    const indicePrimeiroNaoConcluido = segmentos.findIndex((segmento) =>
      !isSegmentoConcluido(progressoMensagem[segmento.segmentoKey]?.concluido),
    );

    if (indicePrimeiroNaoConcluido < 0) {
      showToast({
        title: "Treino já concluído",
        message: "Todos os blocos deste treino já foram concluídos.",
        variant: "info",
      });
      return;
    }

    const segmentoInicial = segmentos[indicePrimeiroNaoConcluido];
    const segundosBlocoInicial = Math.max(tempoParaSegundos(segmentoInicial.tempoPlanejado), 1);

    setTreinoEmExecucao({
      mensagemKey,
      mensagemId: item.id,
      segmentos,
      indiceAtual: indicePrimeiroNaoConcluido,
      segundosRestantes: segundosBlocoInicial,
    });
    setIsTreinoPausado(false);

    showToast({
      title: indicePrimeiroNaoConcluido > 0 ? "Treino retomado" : "Treino iniciado",
      message:
        indicePrimeiroNaoConcluido > 0
          ? `O timer retomou no bloco ${indicePrimeiroNaoConcluido + 1}, primeiro ainda não concluído.`
          : "O timer regressivo começou pelo aquecimento.",
      variant: "success",
    });
  };

  const handleEncerrarTreino = () => {
    if (!treinoEmExecucao) {
      return;
    }

    setTreinoEmExecucao(null);
    setIsTreinoPausado(false);
    setIsStopConfirmOpen(false);
    setIsStopConfirmHovering(false);
    showToast({
      title: "Treino encerrado",
      message: "Timer finalizado. Os blocos já concluídos foram mantidos.",
      variant: "info",
    });
    setAriaLiveSaveStatus(`Treino encerrado às ${new Date().toLocaleTimeString("pt-BR")}.`);
  };

  useEffect(() => {
    if (!treinoEmExecucao || treinoEmExecucao.segundosRestantes !== 0 || finalizandoBlocoRef.current) {
      return;
    }

    finalizandoBlocoRef.current = true;

    const concluirEAvancar = async () => {
      const segmentoAtual = treinoEmExecucao.segmentos[treinoEmExecucao.indiceAtual];

      if (!segmentoAtual) {
        setTreinoEmExecucao(null);
        finalizandoBlocoRef.current = false;
        return;
      }

      const nextProgresso = updateSegmentoProgressoLocal(
        treinoEmExecucao.mensagemKey,
        segmentoAtual.segmentoKey,
        {
          concluido: true,
          tempo_realizado: segmentoAtual.tempoPlanejado,
        },
        segmentoAtual.tempoPlanejado,
      );

      await persistSegmentoProgresso(
        treinoEmExecucao.mensagemId,
        segmentoAtual.segmentoKey,
        nextProgresso,
      );

      const nextIndex = treinoEmExecucao.indiceAtual + 1;

      if (nextIndex >= treinoEmExecucao.segmentos.length) {
        const mensagemKeyConcluida = treinoEmExecucao.mensagemKey;
        const treinoJaRegistrado =
          mensagensTreinoSalvasNoHistorico.has(mensagemKeyConcluida) ||
          Boolean(mensagensTreinoSalvasLocal[mensagemKeyConcluida]);

        setTreinoEmExecucao(null);
        setIsTreinoPausado(false);
        showToast({
          title: "Treino concluído",
          message: treinoJaRegistrado
            ? "Todos os blocos foram finalizados com sucesso. Este treino já está registrado no histórico."
            : "Todos os blocos foram finalizados com sucesso. Agora você pode registrar o treino com os dados finais.",
          variant: "success",
        });
        if (!treinoJaRegistrado) {
          setRegistroAbertoPorMensagem((current) => ({
            ...current,
            [mensagemKeyConcluida]: true,
          }));
        }
        setAriaLiveSaveStatus(`Treino concluído com sucesso às ${new Date().toLocaleTimeString("pt-BR")}.`);
        finalizandoBlocoRef.current = false;
        return;
      }

      const nextSegmento = treinoEmExecucao.segmentos[nextIndex];
      const nextSeconds = Math.max(tempoParaSegundos(nextSegmento.tempoPlanejado), 1);

      setTreinoEmExecucao((current) => {
        if (!current || current.mensagemKey !== treinoEmExecucao.mensagemKey) {
          return current;
        }

        return {
          ...current,
          indiceAtual: nextIndex,
          segundosRestantes: nextSeconds,
        };
      });

      finalizandoBlocoRef.current = false;
    };

    void concluirEAvancar();
  }, [
    treinoEmExecucao,
    mensagensTreinoSalvasLocal,
    mensagensTreinoSalvasNoHistorico,
    persistSegmentoProgresso,
    setRegistroAbertoPorMensagem,
    showToast,
    updateSegmentoProgressoLocal,
  ]);

  return (
    <>
    <Card className="w-full">
      <CardHeader
        className="cursor-pointer"
        onClick={() => setIsOpen((current) => !current)}
        role="button"
        aria-expanded={isOpen}
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            setIsOpen((current) => !current);
          }
        }}
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle>Chat de treino</CardTitle>
            <CardDescription>Descreva como você está hoje para a IA montar seu treino</CardDescription>
          </div>
          <span className="text-xs text-zinc-400">{isOpen ? "Ocultar" : "Abrir"}</span>
        </div>
      </CardHeader>
      <div
        className={`grid overflow-hidden transition-all duration-300 ease-in-out ${
          isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <CardContent className="space-y-4 overflow-hidden">
        <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {ariaLiveSaveStatus}
        </p>
        <form className="space-y-3" onSubmit={handleSubmit}>
          <textarea
            value={mensagem}
            onChange={(event) => setMensagem(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            placeholder="Ex: Estou cansado hoje" 
            className="min-h-24 w-full rounded-md border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            disabled={hasGeminiApiKey === false}
          />
          <Button className="w-full" type="submit" disabled={isSending || hasGeminiApiKey !== true}>
            {isSending ? "Gerando treino..." : "Gerar treino com IA"}
          </Button>

          {hasGeminiApiKey === null ? (
            <p className="text-xs text-zinc-500">Verificando Gemini API Key...</p>
          ) : null}

          {hasGeminiApiKey === false ? (
            <p className="text-xs text-amber-300">
              Geração com IA indisponível sem chave Gemini. Cadastre em “Gemini API Key” e use o registro manual para montar sua base de treinos.
            </p>
          ) : null}

          <Button
            className="w-full"
            type="button"
            variant="secondary"
            onClick={() => setIsClearConfirmOpen(true)}
            disabled={isClearingHistory || mensagens.length === 0}
          >
            {isClearingHistory ? "Limpando histórico..." : "Limpar histórico do chat"}
          </Button>
        </form>

        <p className="text-xs text-zinc-500">Contexto enviado para IA: {perfilUsuario}</p>

        <div className="space-y-3">
          {mensagensVisiveis.length === 0 ? (
            <p className="text-sm text-zinc-400">Sem mensagens ainda. Inicie uma conversa com a IA.</p>
          ) : null}

          {mensagensVisiveis.map((item) => {
            const mensagemKey = buildMensagemKey(item);
            const totalSegmentos = item.treino ? item.treino!.bloco_principal.length + 2 : 0;
            const concluidos = item.treino
              ? [
                  getSegmentoProgresso(
                    mensagemKey,
                    "aquecimento",
                    item.treino!.aquecimento.tempo,
                  ).concluido,
                  ...item.treino!.bloco_principal.map((_, index) =>
                    getSegmentoProgresso(
                      mensagemKey,
                      `principal-${index}`,
                      item.treino?.bloco_principal[index]?.tempo ?? "00:00",
                    ).concluido,
                  ),
                  getSegmentoProgresso(
                    mensagemKey,
                    "desaquecimento",
                    item.treino!.desaquecimento.tempo,
                  ).concluido,
                ].filter(Boolean).length
              : 0;
            const progressoPercentual =
              totalSegmentos > 0 ? Math.round((concluidos / totalSegmentos) * 100) : 0;
            const treinoParcialEmAndamento =
              totalSegmentos > 0 && concluidos > 0 && concluidos < totalSegmentos;
            const treinoConcluido = totalSegmentos > 0 && concluidos === totalSegmentos;
            const isTreinoSalvo =
              mensagensTreinoSalvasNoHistorico.has(mensagemKey) ||
              Boolean(mensagensTreinoSalvasLocal[mensagemKey]);
            const isSavingTreino = Boolean(savingTreinoPorMensagem[mensagemKey]);
            const salvoEm =
              mensagensTreinoSalvasEmHistorico.get(mensagemKey) ??
              mensagensTreinoSalvasEmLocal[mensagemKey];
            const registroAberto = Boolean(registroAbertoPorMensagem[mensagemKey]);
            const registroAtual = registroConcluidoPorMensagem[mensagemKey];

            return (
            <div
              key={mensagemKey}
              className={`rounded-lg border p-3 text-sm ${
                item.role === "user"
                  ? "border-emerald-800 bg-emerald-950/20 text-emerald-200"
                  : "border-zinc-800 bg-zinc-900 text-zinc-200"
              }`}
            >
              <p className="mb-1 text-xs uppercase tracking-wide text-zinc-400">
                {item.role === "user" ? "Você" : "Treinador IA"}
              </p>
              <p>{item.texto}</p>

              {item.treino ? (
                <div className="mt-3 space-y-2 rounded-md border border-zinc-800 bg-zinc-950 p-2 text-xs text-zinc-300">
                  <div className="space-y-1 rounded-md border border-zinc-800 bg-zinc-900 px-2 py-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-300">
                      <span>Progresso do treino</span>
                      <span className="font-medium text-emerald-400">
                        {concluidos}/{totalSegmentos} blocos concluídos
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all duration-200"
                        style={{ width: `${progressoPercentual}%` }}
                      />
                    </div>
                    <div className="flex items-center gap-2 pt-1">
                      <Button
                        type="button"
                        variant={isTreinoSalvo ? "secondary" : "default"}
                        className="h-7 px-2 text-[11px]"
                        onClick={() => handleAbrirRegistroTreino(item, mensagemKey)}
                        disabled={!treinoConcluido || isTreinoSalvo || isSavingTreino}
                        aria-label={
                          isTreinoSalvo
                            ? salvoEm
                              ? `Treino registrado no histórico em ${salvoEm}`
                              : "Treino já registrado no histórico"
                            : treinoConcluido
                              ? "Registrar treino concluído"
                              : "Disponível após concluir todos os blocos"
                        }
                        title={
                          isTreinoSalvo && salvoEm
                            ? `Registrado no histórico em ${salvoEm}`
                            : treinoConcluido
                              ? "Registrar treino concluído"
                              : "Conclua todos os blocos para habilitar"
                        }
                      >
                        {isTreinoSalvo
                          ? "Treino registrado"
                          : isSavingTreino
                            ? "Registrando treino..."
                            : treinoConcluido
                              ? "Registrar treino"
                              : "Registrar ao concluir"}
                      </Button>
                      <Button
                        type="button"
                        className="h-7 px-2 text-[11px]"
                        onClick={() => {
                          if (treinoEmExecucao?.mensagemKey === mensagemKey) {
                            setIsTreinoPausado((current) => !current);
                            return;
                          }

                          void handleIniciarTreino(item, mensagemKey);
                        }}
                        disabled={
                          Boolean(
                            treinoEmExecucao && treinoEmExecucao.mensagemKey !== mensagemKey,
                          )
                        }
                      >
                        {treinoEmExecucao?.mensagemKey === mensagemKey
                          ? isTreinoPausado
                            ? "Retomar treino"
                            : "Pausar treino"
                          : treinoParcialEmAndamento
                            ? "Retomar treino"
                            : "Iniciar treino"}
                      </Button>
                      {treinoEmExecucao?.mensagemKey === mensagemKey ? (
                        <Button
                          type="button"
                          variant="secondary"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => setIsStopConfirmOpen(true)}
                        >
                          Encerrar treino
                        </Button>
                      ) : null}
                      {treinoEmExecucao?.mensagemKey === mensagemKey ? (
                        <span className={`text-[11px] ${isTreinoPausado ? "text-amber-400" : "text-emerald-400"}`}>
                          Bloco {treinoEmExecucao.indiceAtual + 1}/{treinoEmExecucao.segmentos.length}
                          {isTreinoPausado ? " • Pausado" : " • Em andamento"}
                        </span>
                      ) : null}
                    </div>
                    {isTreinoSalvo && salvoEm ? (
                      <p className="text-[10px] text-emerald-300/90">
                        Registrado no histórico em {salvoEm}
                      </p>
                    ) : null}
                    {registroAberto && treinoConcluido && !isTreinoSalvo ? (
                      <div className="mt-2 space-y-2 rounded-md border border-zinc-700 bg-zinc-950 p-2">
                        <p className="text-[11px] text-zinc-300">
                          Preencha os dados finais para registrar este treino concluído.
                        </p>

                        <div className="grid gap-2 sm:grid-cols-2">
                          <div className="space-y-1">
                            <label className="text-[11px] text-zinc-400" htmlFor={`registro-data-${mensagemKey}`}>
                              Data do treino
                            </label>
                            <Input
                              id={`registro-data-${mensagemKey}`}
                              type="date"
                              value={registroAtual?.data_treino ?? ""}
                              onChange={(event) =>
                                handleCampoRegistroTreino(mensagemKey, "data_treino", event.target.value)
                              }
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[11px] text-zinc-400" htmlFor={`registro-distancia-${mensagemKey}`}>
                              Distância (km)
                            </label>
                            <Input
                              id={`registro-distancia-${mensagemKey}`}
                              type="number"
                              step="0.01"
                              min="0"
                              value={registroAtual?.distancia ?? ""}
                              onChange={(event) =>
                                handleCampoRegistroTreino(mensagemKey, "distancia", event.target.value)
                              }
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[11px] text-zinc-400" htmlFor={`registro-tempo-${mensagemKey}`}>
                              Tempo total (MM:SS)
                            </label>
                            <Input
                              id={`registro-tempo-${mensagemKey}`}
                              value={registroAtual?.tempo_total ?? ""}
                              placeholder="32:15"
                              onChange={(event) =>
                                handleCampoRegistroTreino(mensagemKey, "tempo_total", event.target.value)
                              }
                            />
                          </div>

                          <div className="space-y-1">
                            <label className="text-[11px] text-zinc-400" htmlFor={`registro-tipo-${mensagemKey}`}>
                              Tipo de treino
                            </label>
                            <select
                              id={`registro-tipo-${mensagemKey}`}
                              className="h-10 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-100"
                              value={registroAtual?.tipo_treino ?? ""}
                              onChange={(event) =>
                                handleCampoRegistroTreino(mensagemKey, "tipo_treino", event.target.value)
                              }
                            >
                              <option value="">Selecione</option>
                              <option value="leve">Leve</option>
                              <option value="moderado">Moderado</option>
                              <option value="intenso">Intenso</option>
                              <option value="intervalado">Intervalado</option>
                              <option value="tiro">Tiro</option>
                              <option value="longao">Longão</option>
                              <option value="recuperacao">Recuperação</option>
                            </select>
                          </div>

                          <div className="space-y-1 sm:col-span-2">
                            <label className="text-[11px] text-zinc-400" htmlFor={`registro-percepcao-${mensagemKey}`}>
                              Percepção de esforço
                            </label>
                            <select
                              id={`registro-percepcao-${mensagemKey}`}
                              className="h-10 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-100"
                              value={registroAtual?.percepcao_esforco ?? ""}
                              onChange={(event) =>
                                handleCampoRegistroTreino(mensagemKey, "percepcao_esforco", event.target.value)
                              }
                            >
                              <option value="">Selecione</option>
                              <option value="muito leve">Muito leve</option>
                              <option value="leve">Leve</option>
                              <option value="moderado">Moderado</option>
                              <option value="forte">Forte</option>
                              <option value="muito forte">Muito forte</option>
                              <option value="máximo">Máximo</option>
                            </select>
                          </div>

                          <div className="space-y-1 sm:col-span-2">
                            <label className="text-[11px] text-zinc-400" htmlFor={`registro-sentimento-${mensagemKey}`}>
                              Como foi o treino
                            </label>
                            <textarea
                              id={`registro-sentimento-${mensagemKey}`}
                              value={registroAtual?.sentimento_pos_treino ?? ""}
                              onChange={(event) =>
                                handleCampoRegistroTreino(mensagemKey, "sentimento_pos_treino", event.target.value)
                              }
                              className="min-h-20 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                            />
                          </div>
                        </div>

                        <div className="flex gap-2">
                          <Button
                            type="button"
                            variant="secondary"
                            className="h-8 px-3 text-[11px]"
                            onClick={() => {
                              setRegistroAbertoPorMensagem((current) => ({
                                ...current,
                                [mensagemKey]: false,
                              }));
                            }}
                          >
                            Cancelar
                          </Button>
                          <Button
                            type="button"
                            className="h-8 px-3 text-[11px]"
                            onClick={() => void handleRegistrarTreinoConcluido(mensagemKey)}
                            disabled={isSavingTreino}
                          >
                            {isSavingTreino ? "Registrando..." : "Confirmar registro"}
                          </Button>
                        </div>
                      </div>
                    ) : null}
                    {treinoEmExecucao?.mensagemKey === mensagemKey && isStopConfirmOpen ? (
                      <div className="mt-1 rounded-md border border-amber-700/70 bg-amber-950/20 px-2 py-2">
                        <p className="text-[11px] text-amber-200">
                          Confirmar encerramento do treino atual?
                        </p>
                        <p className="mt-1 text-[10px] text-amber-300/90">
                          Essa confirmação fecha automaticamente em {STOP_CONFIRM_TIMEOUT_MS / 1000}s.
                        </p>
                        <div
                          className="mt-2 flex gap-2"
                          onMouseEnter={() => setIsStopConfirmHovering(true)}
                          onMouseLeave={() => setIsStopConfirmHovering(false)}
                        >
                          <Button
                            type="button"
                            variant="secondary"
                            className="h-7 px-2 text-[11px]"
                            onClick={() => {
                              setIsStopConfirmOpen(false);
                              setIsStopConfirmHovering(false);
                            }}
                          >
                            Cancelar
                          </Button>
                          <Button
                            type="button"
                            className="h-7 px-2 text-[11px]"
                            onClick={handleEncerrarTreino}
                          >
                            Confirmar encerrar
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </div>

                  <p className="font-medium text-emerald-400">Aquecimento</p>
                  {(() => {
                    const progressoAquecimento = getSegmentoProgresso(
                      mensagemKey,
                      "aquecimento",
                      item.treino!.aquecimento.tempo,
                    );

                    return (
                  <div className="space-y-2 rounded-md border border-zinc-800 px-2 py-2">
                  <button
                    type="button"
                    className="flex w-full items-start gap-2 text-left"
                    onClick={() => {
                      const next = updateSegmentoProgressoLocal(
                        mensagemKey,
                        "aquecimento",
                        { concluido: !progressoAquecimento.concluido },
                        item.treino!.aquecimento.tempo,
                      );

                      void persistSegmentoProgresso(item.id, "aquecimento", next);
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 inline-flex h-4 w-4 items-center justify-center rounded border text-[10px] ${
                        progressoAquecimento.concluido
                          ? "border-emerald-500 bg-emerald-500 text-zinc-950"
                          : "border-zinc-600 text-transparent"
                      }`}
                    >
                      ✓
                    </span>
                    <span
                      className={
                        progressoAquecimento.concluido
                          ? "text-zinc-400 line-through"
                          : "text-zinc-200"
                      }
                    >
                      {item.treino!.aquecimento.descricao} • {item.treino!.aquecimento.tempo} • {item.treino!.aquecimento.velocidade_kmh} km/h
                    </span>
                  </button>

                  {getTimerSegmentoTexto(mensagemKey, "aquecimento", item.treino!.aquecimento.tempo) ? (
                    <p className="text-[11px] font-medium text-emerald-400">
                      {getTimerSegmentoTexto(mensagemKey, "aquecimento", item.treino!.aquecimento.tempo)}
                    </p>
                  ) : null}
                  </div>
                    );
                  })()}

                  <p className="font-medium text-emerald-400">Bloco principal</p>
                  <ul className="space-y-1">
                    {item.treino!.bloco_principal.map((bloco, index) => (
                      <li key={`${mensagemKey}-${index}`}>
                        {(() => {
                          const segmentoKey = `principal-${index}`;
                          const progressoBloco = getSegmentoProgresso(mensagemKey, segmentoKey, bloco.tempo);

                          return (
                        <div className="space-y-2 rounded-md border border-zinc-800 px-2 py-2">
                        <button
                          type="button"
                          className="flex w-full items-start gap-2 text-left"
                          onClick={() => {
                            const next = updateSegmentoProgressoLocal(
                              mensagemKey,
                              segmentoKey,
                              { concluido: !progressoBloco.concluido },
                              bloco.tempo,
                            );

                            void persistSegmentoProgresso(item.id, segmentoKey, next);
                          }}
                        >
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 inline-flex h-4 w-4 items-center justify-center rounded border text-[10px] ${
                              progressoBloco.concluido
                                ? "border-emerald-500 bg-emerald-500 text-zinc-950"
                                : "border-zinc-600 text-transparent"
                            }`}
                          >
                            ✓
                          </span>
                          <span
                            className={
                              progressoBloco.concluido
                                ? "text-zinc-400 line-through"
                                : "text-zinc-200"
                            }
                          >
                            {bloco.descricao ?? `Bloco ${index + 1}`} • {bloco.tempo} • {bloco.velocidade_kmh} km/h
                          </span>
                        </button>

                        {getTimerSegmentoTexto(mensagemKey, segmentoKey, bloco.tempo) ? (
                          <p className="text-[11px] font-medium text-emerald-400">
                            {getTimerSegmentoTexto(mensagemKey, segmentoKey, bloco.tempo)}
                          </p>
                        ) : null}
                        </div>
                          );
                        })()}
                      </li>
                    ))}
                  </ul>

                  <p className="font-medium text-emerald-400">Desaquecimento</p>
                  {(() => {
                    const progressoDesaquecimento = getSegmentoProgresso(
                      mensagemKey,
                      "desaquecimento",
                      item.treino!.desaquecimento.tempo,
                    );

                    return (
                  <div className="space-y-2 rounded-md border border-zinc-800 px-2 py-2">
                  <button
                    type="button"
                    className="flex w-full items-start gap-2 text-left"
                    onClick={() => {
                      const next = updateSegmentoProgressoLocal(
                        mensagemKey,
                        "desaquecimento",
                        { concluido: !progressoDesaquecimento.concluido },
                        item.treino!.desaquecimento.tempo,
                      );

                      void persistSegmentoProgresso(item.id, "desaquecimento", next);
                    }}
                  >
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 inline-flex h-4 w-4 items-center justify-center rounded border text-[10px] ${
                        progressoDesaquecimento.concluido
                          ? "border-emerald-500 bg-emerald-500 text-zinc-950"
                          : "border-zinc-600 text-transparent"
                      }`}
                    >
                      ✓
                    </span>
                    <span
                      className={
                        progressoDesaquecimento.concluido
                          ? "text-zinc-400 line-through"
                          : "text-zinc-200"
                      }
                    >
                      {item.treino!.desaquecimento.descricao} • {item.treino!.desaquecimento.tempo} • {item.treino!.desaquecimento.velocidade_kmh} km/h
                    </span>
                  </button>

                  {getTimerSegmentoTexto(mensagemKey, "desaquecimento", item.treino!.desaquecimento.tempo) ? (
                    <p className="text-[11px] font-medium text-emerald-400">
                      {getTimerSegmentoTexto(mensagemKey, "desaquecimento", item.treino!.desaquecimento.tempo)}
                    </p>
                  ) : null}
                  </div>
                    );
                  })()}
                </div>
              ) : null}
            </div>
            );
          })}
        </div>
        </CardContent>
      </div>
    </Card>

    <div
      className={`fixed inset-0 z-50 flex items-center justify-center px-4 transition-all duration-150 ${
        isClearConfirmOpen
          ? "pointer-events-auto bg-zinc-950/80 opacity-100 backdrop-blur-sm"
          : "pointer-events-none bg-zinc-950/0 opacity-0"
      }`}
      role="dialog"
      aria-modal="true"
      aria-hidden={!isClearConfirmOpen}
      aria-label="Confirmar limpeza do histórico do chat"
      onMouseDown={(event) => {
        if (
          isClearConfirmOpen &&
          event.target === event.currentTarget &&
          !isClearingHistory
        ) {
          setIsClearConfirmOpen(false);
        }
      }}
    >
      <div
        className={`w-full max-w-sm space-y-4 rounded-xl border border-zinc-800 bg-zinc-900 p-4 shadow-xl transition-all duration-150 ${
          isClearConfirmOpen ? "scale-100 opacity-100" : "scale-95 opacity-0"
        }`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="space-y-2">
          <h3 className="text-base font-semibold text-zinc-100">Limpar histórico do chat?</h3>
          <p className="text-sm text-zinc-300">
            Essa ação remove permanentemente as mensagens do chat no Firestore e não pode ser desfeita.
          </p>
        </div>

        <div className="flex gap-2">
          <Button
            type="button"
            variant="secondary"
            className="flex-1"
            onClick={() => setIsClearConfirmOpen(false)}
            disabled={!isClearConfirmOpen || isClearingHistory}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            className="flex-1"
            onClick={() => void handleClearHistorico()}
            disabled={!isClearConfirmOpen || isClearingHistory}
          >
            {isClearingHistory ? "Limpando..." : "Confirmar limpeza"}
          </Button>
        </div>
      </div>
    </div>
    </>
  );
}
