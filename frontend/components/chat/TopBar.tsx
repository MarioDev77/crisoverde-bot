"use client";

import { Menu, Moon, Sun } from "lucide-react";
import { formatModel } from "@/lib/format";
import type { HealthState } from "@/hooks/useHealth";
import type { Theme } from "@/hooks/useTheme";

interface Props {
  /** Título da conversa aberta, ou o nome da tela (Histórico, Favoritos). Vazio na tela inicial. */
  title: string;
  health: HealthState;
  theme: Theme;
  onToggleTheme: () => void;
  onOpenDrawer: () => void;
}

const STATUS: Record<HealthState["status"], { dot: string; label: string }> = {
  loading: { dot: "bg-amber-400", label: "Conectando à CRISO.AI…" },
  online: { dot: "bg-criso-accent", label: "CRISO.AI online" },
  offline: { dot: "bg-criso-danger", label: "CRISO.AI indisponível" },
};

export function TopBar({ title, health, theme, onToggleTheme, onOpenDrawer }: Props) {
  const model = formatModel(health.model);
  const status = STATUS[health.status];

  return (
    <header className="flex h-14 shrink-0 items-center gap-1 px-2 sm:px-4">
      <button
        onClick={onOpenDrawer}
        className="rounded-lg p-2.5 text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text lg:hidden"
        aria-label="Abrir menu lateral"
      >
        <Menu size={20} />
      </button>

      <div className="flex min-w-0 flex-1 items-center gap-2 px-1">
        {title ? (
          <h1 className="truncate text-sm font-medium">{title}</h1>
        ) : (
          model && (
            <span className="truncate text-sm text-criso-muted" title="Modelo configurado no servidor">
              {model}
            </span>
          )
        )}
      </div>

      <span
        className={`mx-1 h-2 w-2 shrink-0 rounded-full ${status.dot}`}
        role="img"
        aria-label={status.label}
        title={status.label}
      />
      <button
        onClick={onToggleTheme}
        className="rounded-lg p-2.5 text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text"
        aria-label={theme === "dark" ? "Mudar para o tema claro" : "Mudar para o tema escuro"}
        title={theme === "dark" ? "Tema claro" : "Tema escuro"}
      >
        {theme === "dark" ? <Sun size={18} strokeWidth={1.75} /> : <Moon size={18} strokeWidth={1.75} />}
      </button>
    </header>
  );
}
