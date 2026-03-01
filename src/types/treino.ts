export interface TreinoHistorico {
  id?: string;
  data: string;
  distancia: number;
  tempo_total: string;
  velocidade_media: number;
  tipo_treino?: string;
  percepcao_esforco: string;
  sentimento_pos_treino: string;
  origem_chat_mensagem_key?: string;
}

export interface BlocoPrincipal {
  velocidade_kmh: number;
  tempo: string;
  descricao?: string;
}

export interface GeminiTreinoResponse {
  aquecimento: {
    descricao: string;
    tempo: string;
    velocidade_kmh: number;
  };
  bloco_principal: BlocoPrincipal[];
  desaquecimento: {
    descricao: string;
    tempo: string;
    velocidade_kmh: number;
  };
}
