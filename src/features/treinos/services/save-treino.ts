import { getClientDb } from "@/lib/firebase/client";
import { Timestamp, addDoc, collection, serverTimestamp } from "firebase/firestore";

interface SaveTreinoInput {
  uid: string;
  data_treino?: string;
  distancia: number;
  tempo_total: string;
  tipo_treino?: string;
  percepcao_esforco: string;
  sentimento_pos_treino: string;
  origem_chat_mensagem_key?: string;
}

function velocidadeMediaKmh(distanciaKm: number, tempoTotal: string) {
  const [minutosTexto, segundosTexto] = tempoTotal.split(":");
  const minutos = Number(minutosTexto);
  const segundos = Number(segundosTexto);
  const totalHoras = (minutos * 60 + segundos) / 3600;

  if (totalHoras <= 0) {
    return 0;
  }

  return Number((distanciaKm / totalHoras).toFixed(2));
}

export async function saveTreino(input: SaveTreinoInput) {
  const db = getClientDb();
  const velocidade_media = velocidadeMediaKmh(input.distancia, input.tempo_total);

  const dataTreinoTimestamp = input.data_treino
    ? Timestamp.fromDate(new Date(`${input.data_treino}T12:00:00`))
    : serverTimestamp();

  await addDoc(collection(db, "usuarios", input.uid, "historico_treinos"), {
    data: dataTreinoTimestamp,
    distancia: input.distancia,
    tempo_total: input.tempo_total,
    velocidade_media,
    tipo_treino: input.tipo_treino?.trim() || "não informado",
    percepcao_esforco: input.percepcao_esforco,
    sentimento_pos_treino: input.sentimento_pos_treino,
    origem_chat_mensagem_key: input.origem_chat_mensagem_key?.trim() || null,
  });
}
