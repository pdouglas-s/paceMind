"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { getClientDb } from "@/lib/firebase/client";
import { deleteField, doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { FormEvent, useEffect, useState } from "react";

interface GeminiApiKeyCardProps {
  uid: string;
}

function isGeminiKeyFormatValid(key: string) {
  return /^AIza[0-9A-Za-z\-_]{20,}$/.test(key.trim());
}

function maskGeminiKey(key: string) {
  const sanitized = key.trim();

  if (sanitized.length <= 8) {
    return "••••••••";
  }

  const start = sanitized.slice(0, 4);
  const end = sanitized.slice(-4);
  return `${start}${"•".repeat(Math.max(4, sanitized.length - 8))}${end}`;
}

export function GeminiApiKeyCard({ uid }: GeminiApiKeyCardProps) {
  const { showToast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [showNewKey, setShowNewKey] = useState(false);
  const [showCurrentKey, setShowCurrentKey] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [currentKey, setCurrentKey] = useState<string | null>(null);

  useEffect(() => {
    const loadCurrentKey = async () => {
      try {
        const db = getClientDb();
        const snapshot = await getDoc(doc(db, "usuarios", uid));
        const data = snapshot.data();

        const savedKey =
          typeof data?.gemini_api_key === "string" ? data.gemini_api_key.trim() : "";

        setCurrentKey(savedKey || null);
      } catch {
        setCurrentKey(null);
      }
    };

    void loadCurrentKey();
  }, [uid]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!isGeminiKeyFormatValid(apiKey)) {
      showToast({
        title: "Chave inválida",
        message: "Informe uma Gemini API Key válida no formato AIza...",
        variant: "error",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const validateResponse = await fetch("/api/gemini/validate-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey: apiKey.trim() }),
      });

      const validateBody = (await validateResponse.json()) as {
        valid?: boolean;
        error?: string;
      };

      if (!validateResponse.ok || !validateBody.valid) {
        throw new Error(validateBody.error ?? "Gemini API Key inválida.");
      }

      const db = getClientDb();
      await setDoc(
        doc(db, "usuarios", uid),
        {
          gemini_api_key: apiKey.trim(),
          updated_at: serverTimestamp(),
        },
        { merge: true },
      );

      showToast({
        title: "Chave atualizada",
        message: "Gemini API Key validada e salva com sucesso.",
        variant: "success",
      });
      setCurrentKey(apiKey.trim());
      setShowCurrentKey(false);
      setApiKey("");
      setShowNewKey(false);
    } catch (error) {
      showToast({
        title: "Falha ao atualizar chave",
        message: error instanceof Error ? error.message : "Erro ao validar a Gemini API Key.",
        variant: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveKey = async () => {
    const confirmed = window.confirm(
      "Tem certeza que deseja remover a Gemini API Key? Você não conseguirá gerar treinos com IA até cadastrar uma nova chave.",
    );

    if (!confirmed) {
      return;
    }

    setIsRemoving(true);

    try {
      const db = getClientDb();
      await setDoc(
        doc(db, "usuarios", uid),
        {
          gemini_api_key: deleteField(),
          updated_at: serverTimestamp(),
        },
        { merge: true },
      );

      setCurrentKey(null);
      setApiKey("");
      setShowCurrentKey(false);
      setShowNewKey(false);

      showToast({
        title: "Chave removida",
        message: "A Gemini API Key foi removida da sua conta.",
        variant: "success",
      });
    } catch (error) {
      showToast({
        title: "Falha ao remover chave",
        message: error instanceof Error ? error.message : "Erro ao remover a Gemini API Key.",
        variant: "error",
      });
    } finally {
      setIsRemoving(false);
    }
  };

  return (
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
            <CardTitle>Gemini API Key</CardTitle>
            <CardDescription>
              {currentKey
                ? "Chave configurada. Clique para visualizar, alterar ou excluir."
                : "Nenhuma chave configurada. Clique para cadastrar."}
            </CardDescription>
          </div>
          <span className="text-xs text-zinc-400">{isOpen ? "Ocultar" : "Abrir"}</span>
        </div>
      </CardHeader>
      {isOpen ? (
        <CardContent>
        <form className="space-y-3" onSubmit={handleSubmit}>
          {currentKey ? (
            <div className="space-y-2 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-400">
              <p>Chave atual: {showCurrentKey ? currentKey : maskGeminiKey(currentKey)}</p>
              <button
                type="button"
                className="text-xs text-zinc-300 hover:text-zinc-100"
                onClick={() => setShowCurrentKey((current) => !current)}
              >
                {showCurrentKey ? "Ocultar chave" : "Mostrar chave"}
              </button>
            </div>
          ) : (
            <p className="rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-500">
              Nenhuma chave Gemini cadastrada ainda.
            </p>
          )}

          <div className="space-y-2">
            <label className="text-sm text-zinc-300" htmlFor="gemini-key-update">
              Nova chave Gemini
            </label>
            <div className="relative">
              <Input
                id="gemini-key-update"
                type={showNewKey ? "text" : "password"}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="AIza..."
                className="pr-24"
                required
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400 hover:text-zinc-200"
                onClick={() => setShowNewKey((current) => !current)}
                aria-label={showNewKey ? "Ocultar chave" : "Mostrar chave"}
              >
                {showNewKey ? "Ocultar" : "Mostrar"}
              </button>
            </div>
          </div>

          <Button className="w-full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Validando chave..." : "Salvar Gemini API Key"}
          </Button>

          {currentKey ? (
            <Button
              className="w-full"
              type="button"
              variant="secondary"
              onClick={() => void handleRemoveKey()}
              disabled={isRemoving}
            >
              {isRemoving ? "Removendo chave..." : "Remover chave"}
            </Button>
          ) : null}
        </form>
        </CardContent>
      ) : null}
    </Card>
  );
}
