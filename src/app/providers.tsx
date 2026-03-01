"use client";

import { ToastProvider } from "@/components/ui/toast";
import { AuthProvider } from "@/features/auth/providers/auth-provider";
import { ReactNode } from "react";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider>{children}</AuthProvider>
    </ToastProvider>
  );
}
