"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Favoritos de conversas. O backend ainda não tem esse campo, então a marcação fica neste navegador
 * (localStorage, separada por usuário). Não é sincronizada entre aparelhos — a interface avisa isso.
 */
export function useFavorites(userId: string | undefined) {
  const key = `criso:favorites:${userId ?? "anon"}`;
  const [ids, setIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      setIds(new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []));
    } catch {
      setIds(new Set());
    }
  }, [key]);

  const toggle = useCallback(
    (id: string) => {
      setIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        try {
          localStorage.setItem(key, JSON.stringify([...next]));
        } catch {
          // sem armazenamento: vale só nesta visita
        }
        return next;
      });
    },
    [key]
  );

  return { favorites: ids, toggleFavorite: toggle };
}
