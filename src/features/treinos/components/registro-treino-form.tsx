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
import { deleteTreino } from "@/features/treinos/services/delete-treino";
import { saveTreino } from "@/features/treinos/services/save-treino";
import { TreinoHistorico } from "@/types/treino";
import { FormEvent, useMemo, useState } from "react";

interface RegistroTreinoFormProps {
  uid: string;
  treinos: TreinoHistorico[];
}

function formatTempo(input: string) {
  const sanitized = input.replace(/[^0-9:]/g, "");

  if (sanitized.includes(":")) {
    const [rawMinutos = "", ...resto] = sanitized.split(":");
    const minutos = rawMinutos.replace(/\D/g, "").slice(0, 2);
    const segundos = resto.join("").replace(/\D/g, "").slice(0, 2);
    return `${minutos}:${segundos}`;
  }

  const cleaned = sanitized.replace(/\D/g, "").slice(0, 4);

  if (cleaned.length <= 2) {
    return cleaned;
  }

  const minutos = cleaned.slice(0, cleaned.length - 2);
  const segundos = cleaned.slice(-2);
  return `${minutos}:${segundos}`;
}

function buildTempoMascara(input: string) {
  const sanitized = input.replace(/[^0-9:]/g, "");
  const digits = sanitized.replace(/\D/g, "").slice(0, 4);

  const minPrimeiro = digits[0] ?? "_";
  const minSegundo = digits[1] ?? "_";
  const segPrimeiro = digits[2] ?? "_";
  const segSegundo = digits[3] ?? "_";

  return `${minPrimeiro}${minSegundo}:${segPrimeiro}${segSegundo}`;
}

function normalizeTempoOnBlur(input: string) {
  const sanitized = input.replace(/[^0-9:]/g, "").trim();

  if (!sanitized) {
    return "";
  }

  const [rawMinutos = "", rawSegundos = ""] = sanitized.includes(":")
    ? sanitized.split(":")
    : [sanitized.slice(0, Math.max(0, sanitized.length - 2)), sanitized.slice(-2)];

  const minutos = rawMinutos.replace(/\D/g, "");
  const segundos = rawSegundos.replace(/\D/g, "");

  if (!minutos && !segundos) {
    return "";
  }

  const minutosNormalizados = (minutos || "0").slice(0, 2).padStart(2, "0");
  const segundosNormalizados = (segundos || "0").slice(0, 2).padStart(2, "0");

  return `${minutosNormalizados}:${segundosNormalizados}`;
}

function getTodayDateInputValue() {
  const today = new Date();
  const local = new Date(today.getTime() - today.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export function RegistroTreinoForm({ uid, treinos }: RegistroTreinoFormProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [dataTreino, setDataTreino] = useState(getTodayDateInputValue());
  const [distancia, setDistancia] = useState("5");
  const [tempoTotal, setTempoTotal] = useState("3000");
  const [tipoTreino, setTipoTreino] = useState("");
  const [percepcaoEsforco, setPercepcaoEsforco] = useState("");
  const [descricaoSessao, setDescricaoSessao] = useState(
    "Treino contínuo, sensação geral boa e respiração controlada.",
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingTreinoId, setDeletingTreinoId] = useState<string | null>(null);
  const { showToast } = useToast();

  const tempoFormatado = useMemo(() => formatTempo(tempoTotal), [tempoTotal]);
  const tempoMascara = useMemo(() => buildTempoMascara(tempoTotal), [tempoTotal]);
  const treinosOrdenados = useMemo(
    () => [...treinos].sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime()),
    [treinos],
  );

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);

    try {
      const distanciaNumero = Number(distancia);
      const tempoValido = /^(\d{2}):(\d{2})$/.test(tempoFormatado);
      const segundosTempo = tempoValido ? Number(tempoFormatado.split(":")[1]) : -1;

      if (!dataTreino || !distanciaNumero || !tempoValido || segundosTempo > 59) {
        showToast({
          title: "Dados inválidos",
          message: "Preencha data, distância e tempo no formato MM:SS (ex: 32:15).",
          variant: "error",
        });
        return;
      }

      await saveTreino({
        uid,
        data_treino: dataTreino,
        distancia: distanciaNumero,
        tempo_total: tempoFormatado,
        tipo_treino: tipoTreino,
        percepcao_esforco: percepcaoEsforco,
        sentimento_pos_treino: descricaoSessao,
      });

      showToast({
        title: "Treino salvo",
        message: "Treino salvo com sucesso.",
        variant: "success",
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Erro ao salvar treino.";
      showToast({
        title: "Erro ao salvar treino",
        message,
        variant: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTreino = async (treino: TreinoHistorico) => {
    if (!treino.id) {
      showToast({
        title: "Não foi possível excluir",
        message: "Treino sem identificador válido.",
        variant: "error",
      });
      return;
    }

    const confirmed = window.confirm(
      `Deseja excluir o treino de ${new Date(treino.data).toLocaleDateString("pt-BR")}?`,
    );

    if (!confirmed) {
      return;
    }

    setDeletingTreinoId(treino.id);

    try {
      await deleteTreino({ uid, treinoId: treino.id });
      showToast({
        title: "Treino excluído",
        message: "O treino foi removido com sucesso.",
        variant: "success",
      });
    } catch (error) {
      showToast({
        title: "Erro ao excluir treino",
        message: error instanceof Error ? error.message : "Falha ao excluir treino.",
        variant: "error",
      });
    } finally {
      setDeletingTreinoId(null);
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
            <CardTitle>Registrar treino do dia</CardTitle>
            <CardDescription>
              Informe quando fez o treino e descreva como foi para melhorar as sugestões da IA
            </CardDescription>
          </div>
          <span className="text-xs text-zinc-400">{isOpen ? "Ocultar" : "Abrir"}</span>
        </div>
      </CardHeader>
      <div
        className={`grid overflow-hidden transition-all duration-300 ease-in-out ${
          isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <CardContent className="overflow-hidden">
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <label className="text-sm text-zinc-300" htmlFor="data-treino">
              Data do treino
            </label>
            <Input
              id="data-treino"
              type="date"
              value={dataTreino}
              onChange={(event) => setDataTreino(event.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm text-zinc-300" htmlFor="distancia">
              Distância (km)
            </label>
            <Input
              id="distancia"
              type="number"
              min="0.1"
              step="0.1"
              value={distancia}
              onChange={(event) => setDistancia(event.target.value)}
              required
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm text-zinc-300" htmlFor="tempo-total">
              Tempo total (MM:SS)
            </label>
            <Input
              id="tempo-total"
              inputMode="numeric"
              value={tempoFormatado}
              onChange={(event) => setTempoTotal(event.target.value)}
              onBlur={() => setTempoTotal(normalizeTempoOnBlur(tempoTotal))}
              placeholder="33:17"
              required
            />
            <p className="text-xs text-zinc-500">Formato MM:SS • Exemplo dinâmico: {tempoMascara}</p>
          </div>

          <div className="space-y-2">
            <label className="text-sm text-zinc-300" htmlFor="tipo-treino">
              Tipo de treino (opcional)
            </label>
            <select
              id="tipo-treino"
              value={tipoTreino}
              onChange={(event) => setTipoTreino(event.target.value)}
              className="h-10 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <option value="">Selecione (opcional)</option>
              <option value="contínuo">Contínuo</option>
              <option value="intervalado">Intervalado</option>
              <option value="regenerativo">Regenerativo</option>
              <option value="tempo run">Tempo run</option>
              <option value="progressivo">Progressivo</option>
              <option value="longão">Longão</option>
              <option value="fartlek">Fartlek</option>
              <option value="subida">Subida</option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-sm text-zinc-300" htmlFor="pse">
              Percepção de esforço
            </label>
            <select
              id="pse"
              value={percepcaoEsforco}
              onChange={(event) => setPercepcaoEsforco(event.target.value)}
              className="h-10 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              required
            >
              <option value="" disabled>
                Selecione a percepção
              </option>
              <option value="muito leve">Muito leve</option>
              <option value="leve">Leve</option>
              <option value="moderado">Moderado</option>
              <option value="forte">Forte</option>
              <option value="muito forte">Muito forte</option>
              <option value="máximo">Máximo</option>
            </select>
          </div>

          <div className="space-y-2">
            <label className="text-sm text-zinc-300" htmlFor="sentimento">
              Como foi o treino?
            </label>
            <textarea
              id="sentimento"
              value={descricaoSessao}
              onChange={(event) => setDescricaoSessao(event.target.value)}
              placeholder="Ex: Fiz 6km progressivo, comecei leve e terminei forte; senti cansaço moderado no final."
              className="min-h-24 w-full rounded-md border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
              required
            />
          </div>

          <Button className="w-full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Salvando..." : "Salvar treino"}
          </Button>

          <div className="space-y-2 pt-2">
            <p className="text-sm text-zinc-300">Treinos cadastrados</p>

            {treinosOrdenados.length === 0 ? (
              <p className="rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2 text-xs text-zinc-500">
                Nenhum treino cadastrado ainda.
              </p>
            ) : (
              <div className="space-y-2">
                {treinosOrdenados.map((treino) => (
                  <div
                    key={treino.id ?? treino.data}
                    className="flex items-center justify-between gap-3 rounded-md border border-zinc-800 bg-zinc-900 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-zinc-200">
                        {new Date(treino.data).toLocaleDateString("pt-BR")} • {treino.distancia} km • {treino.tempo_total}
                      </p>
                      <p className="truncate text-[11px] text-zinc-500">
                        {treino.tipo_treino ?? "não informado"} • {treino.percepcao_esforco}
                      </p>
                    </div>

                    <Button
                      type="button"
                      variant="secondary"
                      className="h-8 px-3 text-xs"
                      onClick={() => void handleDeleteTreino(treino)}
                      disabled={deletingTreinoId === treino.id}
                    >
                      {deletingTreinoId === treino.id ? "Excluindo..." : "Excluir"}
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>
        </CardContent>
      </div>
    </Card>
  );
}
