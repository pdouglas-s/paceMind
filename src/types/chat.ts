import { GeminiTreinoResponse } from "@/types/treino";

export type ChatRole = "user" | "assistant";

export interface SegmentoTreinoProgresso {
  concluido?: boolean;
  tempo_realizado?: string;
  velocidade_esteira?: number;
}

export type TreinoProgressoMap = Record<string, SegmentoTreinoProgresso>;

export interface ChatMensagem {
  id?: string;
  role: ChatRole;
  texto: string;
  created_at: string;
  treino?: GeminiTreinoResponse | null;
  treino_progresso?: TreinoProgressoMap | null;
}
