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
import { useAuth } from "@/features/auth/providers/auth-provider";
import { FormEvent, useState } from "react";

function getAuthErrorMessage(error: unknown) {
  const rawMessage = error instanceof Error ? error.message : "Falha na autenticação.";
  const codeMatch = rawMessage.match(/\(auth\/([^)]+)\)/);
  const code = codeMatch?.[1] ?? "";

  if (rawMessage.toLowerCase().includes("gemini api key")) {
    return rawMessage;
  }

  if (rawMessage.toLowerCase().includes("formato da gemini")) {
    return "A Gemini API Key está em formato inválido.";
  }

  switch (code) {
    case "configuration-not-found":
      return "Configuração de autenticação não encontrada. Ative Email/Senha no Firebase Console em Authentication > Sign-in method.";
    case "invalid-credential":
      return "E-mail ou senha inválidos.";
    case "email-already-in-use":
      return "Este e-mail já está em uso.";
    case "weak-password":
      return "Senha fraca. Use pelo menos 6 caracteres.";
    case "invalid-email":
      return "E-mail inválido.";
    case "user-not-found":
      return "Nenhum usuário encontrado com esse e-mail.";
    case "too-many-requests":
      return "Muitas tentativas. Aguarde alguns minutos e tente novamente.";
    default:
      return rawMessage;
  }
}

export function AuthCard() {
  const { signInWithEmail, signUpWithEmail, requestPasswordReset } = useAuth();
  const { showToast } = useToast();
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [showGeminiApiKey, setShowGeminiApiKey] = useState(false);
  const [passwordResetSent, setPasswordResetSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const passwordsMatch = password.length > 0 && confirmPassword.length > 0 && password === confirmPassword;
  const passwordsDoNotMatch =
    !isLoginMode && password.length > 0 && confirmPassword.length > 0 && password !== confirmPassword;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);

    try {
      if (isLoginMode) {
        await signInWithEmail(email, password);
        showToast({
          title: "Login realizado",
          message: "Você entrou com sucesso.",
          variant: "success",
        });
      } else {
        if (password !== confirmPassword) {
          showToast({
            title: "Senhas não conferem",
            message: "A confirmação de senha precisa ser igual à senha digitada.",
            variant: "error",
          });
          return;
        }

        await signUpWithEmail(email, password, geminiApiKey);
        showToast({
          title: "Conta criada",
          message: "Cadastro concluído com sucesso.",
          variant: "success",
        });
      }
    } catch (submitError) {
      showToast({
        title: "Erro de autenticação",
        message: getAuthErrorMessage(submitError),
        variant: "error",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!email.trim()) {
      showToast({
        title: "Informe seu e-mail",
        message: "Digite seu e-mail no campo acima para recuperar a senha.",
        variant: "error",
      });
      return;
    }

    try {
      await requestPasswordReset(email.trim());
      setPasswordResetSent(true);
      showToast({
        title: "E-mail enviado",
        message: "Se o e-mail existir, você receberá instruções para redefinir a senha.",
        variant: "success",
      });
    } catch (error) {
      setPasswordResetSent(false);
      showToast({
        title: "Falha na recuperação",
        message: getAuthErrorMessage(error),
        variant: "error",
      });
    }
  };

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>{isLoginMode ? "Entrar" : "Criar conta"}</CardTitle>
        <CardDescription>
          {isLoginMode
            ? "Acesse seu ecossistema de treino"
            : "Cadastre-se para salvar sua evolução"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="space-y-4" onSubmit={handleSubmit}>
          <div className="space-y-2">
            <label className="text-sm text-zinc-300" htmlFor="email">
              E-mail
            </label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                setPasswordResetSent(false);
              }}
              placeholder="voce@email.com"
            />
            {isLoginMode && passwordResetSent ? (
              <p className="text-xs text-emerald-400">
                Solicitação enviada. Verifique seu e-mail para redefinir a senha.
              </p>
            ) : null}
          </div>

          <div className="space-y-2">
            <label className="text-sm text-zinc-300" htmlFor="password">
              Senha
            </label>
            <div className="relative">
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="pr-12"
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400 hover:text-zinc-200"
                onClick={() => setShowPassword((current) => !current)}
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
              >
                {showPassword ? "Ocultar" : "Mostrar"}
              </button>
            </div>
            {isLoginMode ? (
              <button
                type="button"
                className="text-xs text-emerald-400 hover:text-emerald-300"
                onClick={() => void handleForgotPassword()}
              >
                Esqueci minha senha
              </button>
            ) : null}
          </div>

          {!isLoginMode ? (
            <div className="space-y-2">
              <label className="text-sm text-zinc-300" htmlFor="confirm-password">
                Confirmar senha
              </label>
              <div className="relative">
                <Input
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Digite a senha novamente"
                  className="pr-12"
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400 hover:text-zinc-200"
                  onClick={() => setShowConfirmPassword((current) => !current)}
                  aria-label={showConfirmPassword ? "Ocultar confirmação de senha" : "Mostrar confirmação de senha"}
                >
                  {showConfirmPassword ? "Ocultar" : "Mostrar"}
                </button>
              </div>
              {passwordsMatch ? (
                <p className="text-xs text-emerald-400">As senhas coincidem.</p>
              ) : null}
              {passwordsDoNotMatch ? (
                <p className="text-xs text-red-400">As senhas não coincidem.</p>
              ) : null}
            </div>
          ) : null}

          {!isLoginMode ? (
            <div className="space-y-2">
              <label className="text-sm text-zinc-300" htmlFor="gemini-api-key">
                Gemini API Key
              </label>
              <div className="relative">
                <Input
                  id="gemini-api-key"
                  type={showGeminiApiKey ? "text" : "password"}
                  value={geminiApiKey}
                  onChange={(event) => setGeminiApiKey(event.target.value)}
                  placeholder="Opcional (AIza...)"
                  className="pr-20"
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-zinc-400 hover:text-zinc-200"
                  onClick={() => setShowGeminiApiKey((current) => !current)}
                  aria-label={showGeminiApiKey ? "Ocultar chave Gemini" : "Mostrar chave Gemini"}
                >
                  {showGeminiApiKey ? "Ocultar" : "Mostrar"}
                </button>
              </div>
              <p className="text-xs text-zinc-500">
                Opcional no cadastro. Se preencher, a chave será validada; sem chave, você poderá registrar treinos manualmente e gerar com IA após cadastrar a chave.
              </p>
            </div>
          ) : null}
          <Button className="w-full" type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Processando..." : isLoginMode ? "Entrar" : "Cadastrar"}
          </Button>

          <Button
            type="button"
            variant="ghost"
            className="w-full"
            onClick={() => setIsLoginMode((current) => !current)}
          >
            {isLoginMode ? "Ainda não tenho conta" : "Já tenho conta"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
