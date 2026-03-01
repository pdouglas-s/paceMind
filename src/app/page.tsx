"use client";

import { Button } from "@/components/ui/button";
import { AuthCard } from "@/features/auth/components/auth-card";
import { GeminiApiKeyCard } from "@/features/auth/components/gemini-api-key-card";
import { PerfilUsuarioCard } from "@/features/auth/components/perfil-usuario-card";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { CalculadoraEsteiraCard } from "@/features/calculadora/components/calculadora-esteira-card";
import { ChatTreinoCard } from "@/features/chat/components/chat-treino-card";
import { PaceChartCard } from "@/features/dashboard/components/pace-chart-card";
import { useHistoricoTreinos } from "@/features/treinos/hooks/use-historico-treinos";
import { RegistroTreinoForm } from "@/features/treinos/components/registro-treino-form";

export default function Home() {
  const { user, loading, logout } = useAuth();
  const { treinos, error: erroHistorico } = useHistoricoTreinos(user?.uid);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-950 p-4 text-zinc-100">
        Carregando...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 p-4 text-zinc-100">
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 py-4">
        <header className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">PaceMind</h1>
          <p className="text-sm text-zinc-400">Ecossistema de corrida em esteira</p>
        </header>

        {user ? (
          <>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-3 text-sm text-zinc-300">
              Sessão ativa: {user.email}
            </div>
            {erroHistorico ? (
              <div className="rounded-lg border border-red-900 bg-red-950/20 p-3 text-sm text-red-300">
                Falha ao ler histórico: {erroHistorico}
              </div>
            ) : null}

            <GeminiApiKeyCard uid={user.uid} />
            <PerfilUsuarioCard uid={user.uid} />
            <PaceChartCard treinos={treinos} />
            <CalculadoraEsteiraCard />
            <ChatTreinoCard uid={user.uid} historico={treinos} />
            <RegistroTreinoForm uid={user.uid} treinos={treinos} />

            <Button variant="secondary" onClick={() => void logout()}>
              Sair
            </Button>
          </>
        ) : (
          <AuthCard />
        )}
      </div>
    </main>
  );
}
