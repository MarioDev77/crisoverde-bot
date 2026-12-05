"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Bookmark, FolderOpen, GraduationCap, History, MessageSquare, PanelLeftClose, PanelLeftOpen, Plus, Settings, X } from "lucide-react";
import { initials } from "@/lib/format";
import type { Conversation } from "@/lib/types";
import type { HealthState } from "@/hooks/useHealth";
import type { Theme } from "@/hooks/useTheme";
import { ConversationList } from "./ConversationList";
import { Mascot } from "./Mascot";
import { SettingsMenu } from "./SettingsMenu";

export type View = "chat" | "history" | "favorites";

interface Props {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  drawerOpen: boolean;
  onCloseDrawer: () => void;
  view: View;
  onView: (v: View) => void;
  userName: string;
  userEmail: string;
  status: HealthState["status"];
  /** Já ordenadas da mais recente para a mais antiga. */
  conversations: Conversation[];
  activeId: string | null;
  pendingId: string | null;
  favorites: Set<string>;
  onToggleFavorite: (id: string) => void;
  onNewChat: () => void;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onRemove: (id: string) => void;
  theme: Theme;
  onToggleTheme: () => void;
  onOpenMemory: () => void;
  onOpenLearn: () => void;
  onLogout: () => void;
  mod: string;
}

const RECENT_LIMIT = 12;

const STATUS_LABEL: Record<HealthState["status"], { text: string; dot: string }> = {
  loading: { text: "Conectando…", dot: "bg-amber-400" },
  online: { text: "Online", dot: "bg-criso-accent" },
  offline: { text: "Indisponível", dot: "bg-criso-danger" },
};

export function Sidebar(p: Props) {
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Esc fecha a gaveta no celular
  useEffect(() => {
    if (!p.drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && p.onCloseDrawer();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [p.drawerOpen, p.onCloseDrawer]);

  // No desktop recolhido só os ícones aparecem. Na gaveta (celular) os rótulos sempre aparecem.
  const hide = p.collapsed ? "lg:hidden" : "";
  const rail = p.collapsed ? "lg:justify-center lg:px-0" : "";
  const status = STATUS_LABEL[p.status];
  const recent = p.conversations.slice(0, RECENT_LIMIT);

  function go(v: View) {
    p.onView(v);
    p.onCloseDrawer();
  }

  function navItem(v: View, label: string, icon: ReactNode) {
    const active = p.view === v;
    return (
      <button
        key={v}
        onClick={() => go(v)}
        title={label}
        aria-current={active ? "page" : undefined}
        className={`flex h-9 w-full items-center gap-3 rounded-lg px-3 text-sm transition-colors ${rail} ${
          active ? "bg-criso-soft font-medium text-criso-text" : "text-criso-muted hover:bg-criso-raised hover:text-criso-text"
        }`}
      >
        <span className={`shrink-0 ${active ? "text-criso-accent" : ""}`}>{icon}</span>
        <span className={hide}>{label}</span>
      </button>
    );
  }

  return (
    <>
      <div
        onClick={p.onCloseDrawer}
        aria-hidden="true"
        className={`fixed inset-0 z-30 bg-black/40 transition-opacity duration-200 lg:hidden ${
          p.drawerOpen ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        aria-label="Menu lateral"
        className={`fixed inset-y-0 left-0 z-40 flex w-[17.5rem] max-w-[85vw] flex-col border-r border-criso-line bg-criso-panel pt-[env(safe-area-inset-top)] transition-[transform,width,visibility] duration-200 ease-out lg:static lg:z-auto lg:max-w-none lg:translate-x-0 ${
          p.collapsed ? "lg:w-[4.25rem]" : "lg:w-[17.5rem]"
        } ${p.drawerOpen ? "translate-x-0" : "invisible -translate-x-full lg:visible"}`}
      >
        {/* Marca */}
        <div className={`flex h-14 shrink-0 items-center gap-2.5 px-4 ${rail}`}>
          <Mascot size={32} decorative className="shrink-0" />
          <div className={`min-w-0 flex-1 ${hide}`}>
            <p className="truncate text-[17px] font-semibold leading-none tracking-tight">CRISO.AI</p>
            <p className="mt-1 truncate text-[11.5px] leading-none text-criso-muted">Crisoverde Digital</p>
          </div>
          <button
            onClick={p.onToggleCollapsed}
            className={`hidden rounded-lg p-1.5 text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text lg:block ${hide}`}
            aria-label="Recolher menu lateral"
            title="Recolher menu lateral"
          >
            <PanelLeftClose size={18} />
          </button>
          <button
            onClick={p.onCloseDrawer}
            className="rounded-lg p-1.5 text-criso-muted hover:bg-criso-raised hover:text-criso-text lg:hidden"
            aria-label="Fechar menu"
          >
            <X size={18} />
          </button>
        </div>

        <div className="space-y-1 px-3">
          {p.collapsed && (
            <button
              onClick={p.onToggleCollapsed}
              className="mb-1 hidden h-9 w-full items-center justify-center rounded-lg text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text lg:flex"
              aria-label="Expandir menu lateral"
              title="Expandir menu lateral"
            >
              <PanelLeftOpen size={18} />
            </button>
          )}
          <button
            onClick={() => {
              p.onNewChat();
              p.onCloseDrawer();
            }}
            title="Novo chat"
            className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-criso-primary text-sm font-semibold text-criso-primary-fg transition-colors hover:bg-criso-primary-hover active:scale-[0.98]"
          >
            <Plus size={18} aria-hidden="true" />
            <span className={hide}>Novo chat</span>
          </button>
        </div>

        <nav aria-label="Navegação" className="mt-3 space-y-0.5 px-3">
          {navItem("chat", "Conversas", <MessageSquare size={18} strokeWidth={1.75} />)}
          {navItem("history", "Histórico", <History size={18} strokeWidth={1.75} />)}
          {navItem("favorites", "Favoritos", <Bookmark size={18} strokeWidth={1.75} />)}
          <button
            onClick={() => {
              p.onOpenLearn();
              p.onCloseDrawer();
            }}
            title="Aprender com a CRISO.AI"
            className={`flex h-9 w-full items-center gap-3 rounded-lg px-3 text-sm text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text ${rail}`}
          >
            <GraduationCap size={18} strokeWidth={1.75} className="shrink-0" aria-hidden="true" />
            <span className={hide}>Aprender</span>
          </button>
          <Link href="/acoes" title="Central de Ações" onClick={p.onCloseDrawer} className={`flex h-9 w-full items-center gap-3 rounded-lg px-3 text-sm text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text ${rail}`}>
            <FolderOpen size={18} strokeWidth={1.75} className="shrink-0" /><span className={hide}>Central de Ações</span>
          </Link>
          <Link href="/projetos" title="Meus Projetos" onClick={p.onCloseDrawer} className={`flex h-9 w-full items-center gap-3 rounded-lg px-3 text-sm text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text ${rail}`}>
            <FolderOpen size={18} strokeWidth={1.75} className="shrink-0" /><span className={hide}>Meus Projetos</span>
          </Link>
          <Link href="/memoria" title="Minha Memória" onClick={p.onCloseDrawer} className={`flex h-9 w-full items-center gap-3 rounded-lg px-3 text-sm text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text ${rail}`}>
            <Bookmark size={18} strokeWidth={1.75} className="shrink-0" /><span className={hide}>Minha Memória</span>
          </Link>
        </nav>

        {/* Conversas recentes */}
        {p.collapsed ? (
          <div className="hidden flex-1 lg:block" />
        ) : null}
        <div className={`flex min-h-0 flex-1 flex-col ${hide}`}>
          <h2 className="px-5 pb-1.5 pt-5 text-xs font-medium text-criso-muted">Recentes</h2>
          <div className="criso-scroll min-h-0 flex-1 overflow-y-auto px-2 pb-2">
            <ConversationList
              conversations={recent}
              activeId={p.view === "chat" ? p.activeId : null}
              pendingId={p.pendingId}
              favorites={p.favorites}
              onSelect={(id) => {
                p.onSelect(id);
                p.onCloseDrawer();
              }}
              onRename={p.onRename}
              onRemove={p.onRemove}
              onToggleFavorite={p.onToggleFavorite}
              empty={<p className="px-3 py-2 text-[13px] leading-relaxed text-criso-faint">As conversas que você iniciar aparecem aqui.</p>}
            />
            {p.conversations.length > RECENT_LIMIT && (
              <button
                onClick={() => go("history")}
                className="mt-1 w-full rounded-lg px-3 py-2 text-left text-[13px] text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text"
              >
                Ver todas ({p.conversations.length})
              </button>
            )}
          </div>
        </div>

        {/* Perfil */}
        <div className="relative shrink-0 border-t border-criso-line p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <SettingsMenu
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            rail={p.collapsed}
            userName={p.userName}
            userEmail={p.userEmail}
            theme={p.theme}
            onToggleTheme={p.onToggleTheme}
            onOpenMemory={() => {
              p.onCloseDrawer();
              p.onOpenMemory();
            }}
            onLogout={p.onLogout}
            mod={p.mod}
          />
          <div className={`flex items-center gap-2.5 ${rail}`}>
            <button
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onClick={() => setSettingsOpen((v) => !v)}
              className={`flex min-w-0 items-center gap-2.5 rounded-lg text-left transition-colors hover:bg-criso-raised ${
                p.collapsed ? "lg:p-0.5" : "flex-1 p-1"
              }`}
              aria-label="Abrir configurações"
              aria-haspopup="menu"
              aria-expanded={settingsOpen}
              title={p.userName}
            >
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-criso-primary text-[13px] font-semibold text-criso-primary-fg"
                aria-hidden="true"
              >
                {initials(p.userName)}
              </span>
              <span className={`min-w-0 flex-1 ${hide}`}>
                <span className="block truncate text-sm font-medium leading-tight">{p.userName}</span>
                <span className="mt-0.5 flex items-center gap-1.5 text-xs text-criso-muted">
                  <span className={`h-1.5 w-1.5 rounded-full ${status.dot}`} aria-hidden="true" />
                  {status.text}
                </span>
              </span>
            </button>
            <button
              onMouseDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onClick={() => setSettingsOpen((v) => !v)}
              className={`rounded-lg p-2 text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text ${hide}`}
              aria-label="Configurações"
              title="Configurações"
            >
              <Settings size={18} strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}
