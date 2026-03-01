"use client";

import { subscribeChatMensagens } from "@/features/chat/services/chat-historico";
import { ChatMensagem } from "@/types/chat";
import { useEffect, useState } from "react";

export function useChatHistorico(uid?: string) {
  const [mensagens, setMensagens] = useState<ChatMensagem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) {
      return;
    }

    const unsubscribe = subscribeChatMensagens(
      uid,
      (dados) => {
        setMensagens(dados);
      },
      (erro) => {
        setError(erro.message);
      },
    );

    return unsubscribe;
  }, [uid]);

  if (!uid) {
    return { mensagens: [], error: null };
  }

  return { mensagens, error };
}
