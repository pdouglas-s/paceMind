import { TreinoHistorico } from "@/types/treino";
import { getClientDb } from "@/lib/firebase/client";
import { Timestamp, collection, onSnapshot, orderBy, query } from "firebase/firestore";

function mapDocData(id: string, data: Record<string, unknown>): TreinoHistorico {
  const dataTreino = data.data as Timestamp | undefined;

  return {
    id,
    data: dataTreino?.toDate().toISOString() ?? new Date().toISOString(),
    distancia: Number(data.distancia ?? 0),
    tempo_total: String(data.tempo_total ?? "00:00"),
    velocidade_media: Number(data.velocidade_media ?? 0),
    tipo_treino: String(data.tipo_treino ?? "não informado"),
    percepcao_esforco: String(data.percepcao_esforco ?? "não informado"),
    sentimento_pos_treino: String(data.sentimento_pos_treino ?? "não informado"),
    origem_chat_mensagem_key:
      typeof data.origem_chat_mensagem_key === "string"
        ? data.origem_chat_mensagem_key
        : undefined,
  };
}

export function subscribeHistoricoTreinos(
  uid: string,
  onData: (treinos: TreinoHistorico[]) => void,
  onError?: (error: Error) => void,
) {
  const db = getClientDb();
  const ref = collection(db, "usuarios", uid, "historico_treinos");
  const q = query(ref, orderBy("data", "asc"));

  return onSnapshot(
    q,
    (snapshot) => {
      const treinos = snapshot.docs.map((doc) =>
        mapDocData(doc.id, doc.data() as Record<string, unknown>),
      );
      onData(treinos);
    },
    (error) => {
      onError?.(error);
    },
  );
}
