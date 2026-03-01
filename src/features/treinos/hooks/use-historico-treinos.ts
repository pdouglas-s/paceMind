"use client";

import { subscribeHistoricoTreinos } from "@/features/treinos/services/historico-treinos";
import { TreinoHistorico } from "@/types/treino";
import { useEffect, useState } from "react";

export function useHistoricoTreinos(uid?: string) {
  const [treinos, setTreinos] = useState<TreinoHistorico[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) {
      return;
    }

    const unsubscribe = subscribeHistoricoTreinos(
      uid,
      (dados) => {
        setTreinos(dados);
      },
      (erro) => {
        setError(erro.message);
      },
    );

    return unsubscribe;
  }, [uid]);

  if (!uid) {
    return { treinos: [], error: null };
  }

  return { treinos, error };
}
