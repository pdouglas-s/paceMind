import { getClientDb } from "@/lib/firebase/client";
import { ChatMensagem, ChatRole, SegmentoTreinoProgresso } from "@/types/chat";
import { GeminiTreinoResponse } from "@/types/treino";
import {
  Timestamp,
  addDoc,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";

interface SaveChatMensagemInput {
  uid: string;
  role: ChatRole;
  texto: string;
  treino?: GeminiTreinoResponse | null;
}

function mapMensagem(id: string, data: Record<string, unknown>): ChatMensagem {
  const createdAt = data.created_at as Timestamp | undefined;

  return {
    id,
    role: (data.role as ChatRole) ?? "assistant",
    texto: String(data.texto ?? ""),
    created_at: createdAt?.toDate().toISOString() ?? new Date().toISOString(),
    treino: (data.treino as GeminiTreinoResponse | null | undefined) ?? null,
    treino_progresso:
      (data.treino_progresso as Record<string, SegmentoTreinoProgresso> | null | undefined) ?? null,
  };
}

export async function saveChatMensagem(input: SaveChatMensagemInput) {
  const db = getClientDb();

  await addDoc(collection(db, "usuarios", input.uid, "historico_chat"), {
    role: input.role,
    texto: input.texto,
    treino: input.treino ?? null,
    created_at: serverTimestamp(),
  });
}

interface SaveTreinoSegmentoProgressoInput {
  uid: string;
  mensagemId: string;
  segmentoKey: string;
  progresso: SegmentoTreinoProgresso;
}

export async function saveTreinoSegmentoProgresso(input: SaveTreinoSegmentoProgressoInput) {
  const db = getClientDb();
  const mensagemRef = doc(db, "usuarios", input.uid, "historico_chat", input.mensagemId);

  await updateDoc(mensagemRef, {
    [`treino_progresso.${input.segmentoKey}`]: {
      concluido: Boolean(input.progresso.concluido),
      tempo_realizado: String(input.progresso.tempo_realizado ?? ""),
      velocidade_esteira:
        typeof input.progresso.velocidade_esteira === "number" &&
        Number.isFinite(input.progresso.velocidade_esteira)
          ? Number(input.progresso.velocidade_esteira)
          : null,
    },
  });
}

export function subscribeChatMensagens(
  uid: string,
  onData: (mensagens: ChatMensagem[]) => void,
  onError?: (error: Error) => void,
) {
  const db = getClientDb();
  const ref = collection(db, "usuarios", uid, "historico_chat");
  const q = query(ref, orderBy("created_at", "asc"));

  return onSnapshot(
    q,
    (snapshot) => {
      const mensagens = snapshot.docs.map((doc) =>
        mapMensagem(doc.id, doc.data() as Record<string, unknown>),
      );
      onData(mensagens);
    },
    (error) => {
      onError?.(error);
    },
  );
}
