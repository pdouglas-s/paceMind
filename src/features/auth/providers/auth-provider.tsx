"use client";

import { getClientAuth, getClientDb } from "@/lib/firebase/client";
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";
import {
  createContext,
  useCallback,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (email: string, password: string, geminiApiKey?: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isGeminiKeyFormatValid(key: string) {
  return /^AIza[0-9A-Za-z\-_]{20,}$/.test(key.trim());
}

async function validateGeminiKey(geminiApiKey: string) {
  const response = await fetch("/api/gemini/validate-key", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ apiKey: geminiApiKey.trim() }),
  });

  const body = (await response.json()) as { valid?: boolean; error?: string };

  if (!response.ok || !body.valid) {
    throw new Error(body.error ?? "Gemini API Key inválida.");
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const auth = getClientAuth();
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const auth = getClientAuth();
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const signUpWithEmail = useCallback(async (email: string, password: string, geminiApiKey?: string) => {
    const sanitizedGeminiApiKey = geminiApiKey?.trim() ?? "";

    if (sanitizedGeminiApiKey && !isGeminiKeyFormatValid(sanitizedGeminiApiKey)) {
      throw new Error("Formato da Gemini API Key inválido.");
    }

    if (sanitizedGeminiApiKey) {
      await validateGeminiKey(sanitizedGeminiApiKey);
    }

    const auth = getClientAuth();
    const db = getClientDb();
    const credential = await createUserWithEmailAndPassword(auth, email, password);

    await setDoc(
      doc(db, "usuarios", credential.user.uid),
      {
        email: credential.user.email,
        ...(sanitizedGeminiApiKey ? { gemini_api_key: sanitizedGeminiApiKey } : {}),
        created_at: serverTimestamp(),
      },
      { merge: true },
    );
  }, []);

  const logout = useCallback(async () => {
    const auth = getClientAuth();
    await signOut(auth);
  }, []);

  const requestPasswordReset = useCallback(async (email: string) => {
    const auth = getClientAuth();
    await sendPasswordResetEmail(auth, email);
  }, []);

  const value = useMemo(
    () => ({ user, loading, signInWithEmail, signUpWithEmail, requestPasswordReset, logout }),
    [user, loading, signInWithEmail, signUpWithEmail, requestPasswordReset, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth precisa ser usado dentro de AuthProvider.");
  }

  return context;
}
