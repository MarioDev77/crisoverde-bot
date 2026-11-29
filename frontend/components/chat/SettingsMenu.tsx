"use client";

import { useRef, type ReactNode } from "react";
import { Brain, LogOut, Moon, Sun } from "lucide-react";
import { useDismiss } from "@/hooks/useDismiss";
import type { Theme } from "@/hooks/useTheme";

interface Props {
  open: boolean;
  onClose: () => void;
  /** Sidebar recolhida: o menu abre ao lado em vez de acima. */
  rail: boolean;
  userName: string;
  userEmail: string;
  theme: Theme;
  onToggleTheme: () => void;
  onOpenMemory: () => void;
  onLogout: () => void;
  /** "Ctrl" ou "⌘", conforme o sistema. */
  mod: string;
}

export function SettingsMenu({ open, onClose, rail, userName, userEmail, theme, onToggleTheme, onOpenMemory, onLogout, mod }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, onClose);
  if (!open) return null;

  return (
    <div
      ref={ref}
      role="menu"
      aria-label="Configurações"
      className={`animate-criso-pop absolute z-[60] w-64 rounded-xl border border-criso-line bg-criso-surface p-1.5 shadow-lg ${
        rail ? "bottom-2 left-full ml-2" : "bottom-full left-3 mb-2 max-lg:right-3 max-lg:w-auto"
      }`}
    >
      <div className="px-2.5 pb-2 pt-1.5">
        <p className="truncate text-sm font-medium">{userName}</p>
        <p className="truncate text-xs text-criso-muted">{userEmail}</p>
      </div>
      <Divider />
      <Item icon={<Brain size={16} />} onClick={() => { onClose(); onOpenMemory(); }}>
        Memória e privacidade
      </Item>
      <Item icon={theme === "dark" ? <Sun size={16} /> : <Moon size={16} />} onClick={onToggleTheme}>
        {theme === "dark" ? "Tema claro" : "Tema escuro"}
      </Item>
      <div className="hidden [@media(hover:hover)]:block">
        <Divider />
        <div className="space-y-1 px-2.5 py-1.5 text-xs text-criso-muted">
          <Shortcut keys={`${mod} Shift O`} label="Novo chat" />
          <Shortcut keys={`${mod} K`} label="Buscar conversas" />
          <Shortcut keys={`${mod} B`} label="Recolher menu" />
          <Shortcut keys="/" label="Ir para o campo de mensagem" />
        </div>
      </div>
      <Divider />
      <Item danger icon={<LogOut size={16} />} onClick={() => { onClose(); onLogout(); }}>
        Sair da conta
      </Item>
    </div>
  );
}

const Divider = () => <div className="my-1 h-px bg-criso-line" />;

function Item({ icon, danger, onClick, children }: { icon: ReactNode; danger?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-criso-raised ${
        danger ? "text-criso-danger" : "text-criso-text"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function Shortcut({ keys, label }: { keys: string; label: string }) {
  return (
    <p className="flex items-center justify-between gap-3">
      <span>{label}</span>
      <kbd className="shrink-0 rounded border border-criso-line bg-criso-panel px-1.5 py-0.5 font-body text-[11px] text-criso-muted">{keys}</kbd>
    </p>
  );
}
