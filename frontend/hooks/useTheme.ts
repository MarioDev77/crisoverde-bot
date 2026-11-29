"use client";

import { useCallback, useState } from "react";

export type Theme = "light" | "dark";
const KEY = "criso-theme";

/**
 * Tema claro/escuro do chat. A classe `dark` fica no <html> (o script de app/layout.tsx já a aplica antes da
 * primeira pintura, usando a preferência salva ou a do sistema); este hook só lê o estado atual e alterna.
 * Só é usado depois da hidratação (o chat monta atrás do AuthGuard), então ler o <html> no início é seguro.
 */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() =>
    typeof document !== "undefined" && document.documentElement.classList.contains("dark") ? "dark" : "light"
  );

  const toggle = useCallback(() => {
    setTheme((cur) => {
      const next: Theme = cur === "dark" ? "light" : "dark";
      document.documentElement.classList.toggle("dark", next === "dark");
      try {
        localStorage.setItem(KEY, next);
      } catch {
        // armazenamento bloqueado (modo privado): o tema vale só nesta visita
      }
      return next;
    });
  }, []);

  return { theme, toggle };
}
