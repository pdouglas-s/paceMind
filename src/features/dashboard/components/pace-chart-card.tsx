"use client";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { paceMinPorKm } from "@/features/treinos/services/tempo-utils";
import { TreinoHistorico } from "@/types/treino";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface PaceChartCardProps {
  treinos: TreinoHistorico[];
}

export function PaceChartCard({ treinos }: PaceChartCardProps) {
  const dadosGrafico = treinos.map((treino) => {
    const pace = paceMinPorKm(treino.distancia, treino.tempo_total);
    return {
      dataLabel: new Date(treino.data).toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
      }),
      pace,
    };
  });

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Evolução do Pace</CardTitle>
        <CardDescription>Ritmo médio em min/km ao longo do tempo</CardDescription>
      </CardHeader>
      <CardContent>
        {dadosGrafico.length === 0 ? (
          <p className="text-sm text-zinc-400">Sem treinos suficientes para exibir o gráfico.</p>
        ) : (
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dadosGrafico} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                <XAxis dataKey="dataLabel" stroke="#a1a1aa" tickLine={false} axisLine={false} />
                <YAxis
                  stroke="#a1a1aa"
                  tickLine={false}
                  axisLine={false}
                  domain={["dataMin - 0.2", "dataMax + 0.2"]}
                  tickFormatter={(value) => `${value.toFixed(1)}`}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#09090b",
                    border: "1px solid #27272a",
                    borderRadius: "8px",
                  }}
                  formatter={(value) => [`${Number(value ?? 0).toFixed(2)} min/km`, "Pace"]}
                />
                <Line
                  type="monotone"
                  dataKey="pace"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ r: 3, fill: "#10b981" }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
