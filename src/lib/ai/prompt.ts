import { TreinoHistorico } from "@/types/treino";

interface BuildPromptParams {
  objetivo: string;
  perfilUsuario: string;
  historico: TreinoHistorico[];
}

export function buildTreinadorPrompt({
  objetivo,
  perfilUsuario,
  historico,
}: BuildPromptParams) {
  const historicoSerializado = historico
    .map(
      (treino, index) =>
        `${index + 1}. Data: ${treino.data} | Distância: ${treino.distancia} km | Tempo total: ${treino.tempo_total} | Velocidade média: ${treino.velocidade_media} km/h | Tipo: ${treino.tipo_treino ?? "não informado"} | PSE: ${treino.percepcao_esforco} | Sentimento: ${treino.sentimento_pos_treino}`,
    )
    .join("\n");

  return `
Você é um Treinador de Corrida Científico especializado em esteira.
Seu plano deve usar princípios de fisiologia do exercício, como periodização de carga, recuperação ativa, progressão segura e métodos intervalados quando apropriado para ganho de VO2 máx.

Contexto do usuário:
- Objetivo de hoje: ${objetivo}
- Perfil atual: ${perfilUsuario}
- Últimos 5 treinos:
${historicoSerializado || "Sem histórico suficiente"}

Responda APENAS em JSON válido no formato:
{
  "aquecimento": {
    "descricao": "string",
    "tempo": "MM:SS",
    "velocidade_kmh": number
  },
  "bloco_principal": [
    {
      "velocidade_kmh": number,
      "tempo": "MM:SS",
      "descricao": "string"
    }
  ],
  "desaquecimento": {
    "descricao": "string",
    "tempo": "MM:SS",
    "velocidade_kmh": number
  }
}

Regras:
- Use velocidades realistas para esteira (entre 4.0 e 18.0 km/h).
- Evite linguagem genérica e ajuste à fadiga/energia reportada.
- O treino deve caber em até 60 minutos.
`.trim();
}
