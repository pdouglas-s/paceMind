"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { segundosParaTempo, tempoParaSegundos } from "@/features/treinos/services/tempo-utils";
import { useMemo, useState } from "react";

function formatTempo(input: string) {
  const cleaned = input.replace(/[^0-9]/g, "").slice(0, 4);
  if (cleaned.length <= 2) {
    return cleaned;
  }

  const minutos = cleaned.slice(0, cleaned.length - 2);
  const segundos = cleaned.slice(-2);
  return `${minutos}:${segundos}`;
}

export function CalculadoraEsteiraCard() {
  const [isOpen, setIsOpen] = useState(false);
  const [distancia, setDistancia] = useState("5");
  const [tempoAlvoRaw, setTempoAlvoRaw] = useState("3000");

  const tempoAlvo = useMemo(() => formatTempo(tempoAlvoRaw), [tempoAlvoRaw]);
  const velocidade = useMemo(() => {
    const segundos = tempoParaSegundos(tempoAlvo);
    const distanciaNumero = Number(distancia);

    if (segundos <= 0 || distanciaNumero <= 0) {
      return 0;
    }

    const horas = segundos / 3600;
    return Number((distanciaNumero / horas).toFixed(2));
  }, [tempoAlvo, distancia]);

  const pacePrevisto = useMemo(() => {
    if (!velocidade) {
      return "--:--";
    }

    const segundosPorKm = 3600 / velocidade;
    return segundosParaTempo(segundosPorKm);
  }, [velocidade]);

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
            <CardTitle>Calculadora de esteira</CardTitle>
            <CardDescription>Converta tempo alvo em velocidade km/h</CardDescription>
          </div>
          <span className="text-xs text-zinc-400">{isOpen ? "Ocultar" : "Abrir"}</span>
        </div>
      </CardHeader>
      <div
        className={`grid overflow-hidden transition-all duration-300 ease-in-out ${
          isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <CardContent className="space-y-4 overflow-hidden">
        <div className="space-y-2">
          <label className="text-sm text-zinc-300" htmlFor="calc-distancia">
            Distância alvo (km)
          </label>
          <Input
            id="calc-distancia"
            type="number"
            min="0.1"
            step="0.1"
            value={distancia}
            onChange={(event) => setDistancia(event.target.value)}
          />
        </div>

        <div className="space-y-2">
          <label className="text-sm text-zinc-300" htmlFor="calc-tempo">
            Tempo alvo (MM:SS)
          </label>
          <Input
            id="calc-tempo"
            inputMode="numeric"
            value={tempoAlvo}
            onChange={(event) => setTempoAlvoRaw(event.target.value)}
            placeholder="25:00"
          />
        </div>

        <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-3">
          <p className="text-sm text-zinc-400">Velocidade recomendada</p>
          <p className="text-2xl font-semibold text-emerald-400">
            {velocidade ? `${velocidade.toFixed(2)} km/h` : "--"}
          </p>
          <p className="text-xs text-zinc-500">Pace estimado: {pacePrevisto} min/km</p>
        </div>
        </CardContent>
      </div>
    </Card>
  );
}
