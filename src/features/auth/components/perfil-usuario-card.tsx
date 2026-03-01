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
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { FormEvent, useEffect, useState } from "react";

interface PerfilUsuarioCardProps {
  uid: string;
}

interface PerfilUsuarioForm {
  sexo: string;
  idade: string;
  historico_lesao: string;
  problemas_cardiacos: string;
  orientacao_medica: string;
  observacoes: string;
}

const INITIAL_FORM: PerfilUsuarioForm = {
  sexo: "",
  idade: "",
  historico_lesao: "",
  problemas_cardiacos: "",
  orientacao_medica: "",
  observacoes: "",
};

function hasText(value: string) {
  return value.trim().length > 0;
}

export function PerfilUsuarioCard({ uid }: PerfilUsuarioCardProps) {
  const { showToast } = useToast();
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [form, setForm] = useState<PerfilUsuarioForm>(INITIAL_FORM);

  useEffect(() => {
    const loadPerfil = async () => {
      setIsLoading(true);

      try {
        const db = getClientDb();
        const snapshot = await getDoc(doc(db, "usuarios", uid));
        const data = snapshot.data();
        const perfil = (data?.perfil_usuario ?? {}) as Record<string, unknown>;

        setForm({
          sexo: typeof perfil.sexo === "string" ? perfil.sexo : "",
          idade:
            typeof perfil.idade === "number"
              ? String(perfil.idade)
              : typeof perfil.idade === "string"
                ? perfil.idade
                : "",
          historico_lesao:
            typeof perfil.historico_lesao === "string" ? perfil.historico_lesao : "",
          problemas_cardiacos:
            typeof perfil.problemas_cardiacos === "string" ? perfil.problemas_cardiacos : "",
          orientacao_medica:
            typeof perfil.orientacao_medica === "string" ? perfil.orientacao_medica : "",
          observacoes: typeof perfil.observacoes === "string" ? perfil.observacoes : "",
        });
      } catch {
        showToast({
          title: "Falha ao carregar perfil",
          message: "Não foi possível carregar seus dados pessoais.",
          variant: "error",
        });
      } finally {
        setIsLoading(false);
      }
    };

    void loadPerfil();
  }, [showToast, uid]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const idadeNumero = Number(form.idade);

    if (form.idade.trim() && (!Number.isFinite(idadeNumero) || idadeNumero <= 0 || idadeNumero > 120)) {
      showToast({
        title: "Idade inválida",
        message: "Informe uma idade válida entre 1 e 120.",
        variant: "error",
      });
      return;
    }

    if (hasText(form.problemas_cardiacos) && !hasText(form.orientacao_medica)) {
      showToast({
        title: "Orientação médica obrigatória",
        message: "Ao informar problemas cardíacos, preencha também a orientação médica.",
        variant: "error",
      });
      return;
    }

    if (hasText(form.historico_lesao) && !hasText(form.orientacao_medica)) {
      showToast({
        title: "Orientação médica recomendada",
        message: "Com histórico de lesão, informe orientação médica para maior segurança na elaboração dos treinos.",
        variant: "info",
      });
    }

    setIsSubmitting(true);

    try {
      const db = getClientDb();
      await setDoc(
        doc(db, "usuarios", uid),
        {
          perfil_usuario: {
            sexo: form.sexo.trim() || "",
            idade: form.idade.trim() ? Number(form.idade) : null,
            historico_lesao: form.historico_lesao.trim(),
            problemas_cardiacos: form.problemas_cardiacos.trim(),
            orientacao_medica: form.orientacao_medica.trim(),
            observacoes: form.observacoes.trim(),
          },
          updated_at: serverTimestamp(),
        },
        { merge: true },
      );

      showToast({
        title: "Perfil salvo",
        message: "Seus dados pessoais foram salvos para melhorar a elaboração dos treinos.",
        variant: "success",
      });
    } catch (error) {
      showToast({
        title: "Falha ao salvar perfil",
        message: error instanceof Error ? error.message : "Não foi possível salvar seu perfil.",
        variant: "error",
      });
    } finally {
      setIsSubmitting(false);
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
            <CardTitle>Perfil para a IA</CardTitle>
            <CardDescription>
              Informe dados pessoais e de saúde para personalizar seus treinos
            </CardDescription>
          </div>
          <span className="text-xs text-zinc-400">{isOpen ? "Ocultar" : "Abrir"}</span>
        </div>
      </CardHeader>
      {isOpen ? (
        <CardContent>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="space-y-2">
              <label className="text-sm text-zinc-300" htmlFor="perfil-sexo">Sexo</label>
              <select
                id="perfil-sexo"
                className="h-10 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 text-sm text-zinc-100"
                value={form.sexo}
                onChange={(event) => setForm((current) => ({ ...current, sexo: event.target.value }))}
                disabled={isLoading || isSubmitting}
              >
                <option value="">Selecione</option>
                <option value="feminino">Feminino</option>
                <option value="masculino">Masculino</option>
                <option value="outro">Outro</option>
                <option value="prefiro-nao-informar">Prefiro não informar</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="text-sm text-zinc-300" htmlFor="perfil-idade">Idade</label>
              <Input
                id="perfil-idade"
                type="number"
                min={1}
                max={120}
                value={form.idade}
                onChange={(event) => setForm((current) => ({ ...current, idade: event.target.value }))}
                placeholder="Ex: 34"
                disabled={isLoading || isSubmitting}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm text-zinc-300" htmlFor="perfil-lesao">Histórico de lesão</label>
              <textarea
                id="perfil-lesao"
                value={form.historico_lesao}
                onChange={(event) => setForm((current) => ({ ...current, historico_lesao: event.target.value }))}
                placeholder="Ex: lesão no joelho direito em 2023, sem dor atualmente"
                className="min-h-20 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                disabled={isLoading || isSubmitting}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm text-zinc-300" htmlFor="perfil-cardiaco">Problemas cardíacos (quando houver)</label>
              <textarea
                id="perfil-cardiaco"
                value={form.problemas_cardiacos}
                onChange={(event) => setForm((current) => ({ ...current, problemas_cardiacos: event.target.value }))}
                placeholder="Ex: nenhum / arritmia leve acompanhada"
                className="min-h-20 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                disabled={isLoading || isSubmitting}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm text-zinc-300" htmlFor="perfil-orientacao-medica">Orientação médica</label>
              <textarea
                id="perfil-orientacao-medica"
                value={form.orientacao_medica}
                onChange={(event) => setForm((current) => ({ ...current, orientacao_medica: event.target.value }))}
                placeholder="Ex: manter FC abaixo de 160 bpm; evitar tiros longos"
                className="min-h-20 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                disabled={isLoading || isSubmitting}
              />
            </div>

            <div className="space-y-2">
              <label className="text-sm text-zinc-300" htmlFor="perfil-observacoes">Informações importantes</label>
              <textarea
                id="perfil-observacoes"
                value={form.observacoes}
                onChange={(event) => setForm((current) => ({ ...current, observacoes: event.target.value }))}
                placeholder="Sono, rotina, disponibilidade semanal, preferência de intensidade..."
                className="min-h-20 w-full rounded-md border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100"
                disabled={isLoading || isSubmitting}
              />
            </div>

            <Button className="w-full" type="submit" disabled={isLoading || isSubmitting}>
              {isSubmitting ? "Salvando perfil..." : "Salvar perfil"}
            </Button>
          </form>
        </CardContent>
      ) : null}
    </Card>
  );
}
