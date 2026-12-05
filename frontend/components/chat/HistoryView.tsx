"use client";

import { useMemo, useState, type RefObject } from "react";
import { Search, X } from "lucide-react";
import type { Conversation } from "@/lib/types";
import { ConversationList } from "./ConversationList";

interface Props {
  kind: "history" | "favorites";
  /** Todas as conversas, da mais recente para a mais antiga. */
  conversations: Conversation[];
  favorites: Set<string>;
  activeId: string | null;
  pendingId: string | null;
  searchRef: RefObject<HTMLInputElement | null>;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onRemove: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onNewChat: () => void;
}

/** Histórico completo (com busca pelo título) e Favoritos. Reaproveita a mesma lista da sidebar. */
export function HistoryView({ kind, conversations, favorites, activeId, pendingId, searchRef, onSelect, onRename, onRemove, onToggleFavorite, onNewChat }: Props) {
  const [query, setQuery] = useState("");
  const isFav = kind === "favorites";

  const shown = useMemo(() => {
    const base = isFav ? conversations.filter((c) => favorites.has(c.id)) : conversations;
    const q = query.trim().toLowerCase();
    return q ? base.filter((c) => c.title.toLowerCase().includes(q)) : base;
  }, [conversations, favorites, isFav, query]);

  const searching = query.trim().length > 0;

  const empty = searching ? (
    <p className="px-4 py-10 text-center text-sm text-criso-muted">Nenhuma conversa encontrada para “{query.trim()}”.</p>
  ) : isFav ? (
    <div className="px-4 py-12 text-center">
      <p className="text-[15px] font-medium">Nenhuma conversa favorita</p>
      <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-criso-muted">
        Abra o menu (⋯) de uma conversa e escolha Favoritar. Os favoritos ficam salvos neste navegador.
      </p>
    </div>
  ) : (
    <div className="px-4 py-12 text-center">
      <p className="text-[15px] font-medium">Você ainda não tem conversas</p>
      <button
        onClick={onNewChat}
        className="mt-3 rounded-full bg-criso-primary px-4 py-2 text-sm font-medium text-criso-primary-fg transition-colors hover:bg-criso-primary-hover"
      >
        Começar uma conversa
      </button>
    </div>
  );

  return (
    <div className="criso-scroll min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto w-full max-w-3xl px-4 pb-10 pt-2 sm:px-6">
        <div className="relative mb-5">
          <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-criso-faint" aria-hidden="true" />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isFav ? "Buscar nos favoritos" : "Buscar nas conversas"}
            aria-label={isFav ? "Buscar nos favoritos" : "Buscar nas conversas"}
            className="h-11 w-full rounded-xl border border-criso-line bg-criso-surface pl-11 pr-10 text-base text-criso-text placeholder:text-criso-faint focus:border-criso-accent/60 focus:outline-none focus:ring-4 focus:ring-criso-accent/10 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-criso-muted hover:bg-criso-raised hover:text-criso-text"
              aria-label="Limpar busca"
            >
              <X size={15} />
            </button>
          )}
        </div>

        <ConversationList
          variant="page"
          grouped
          conversations={shown}
          activeId={activeId}
          pendingId={pendingId}
          favorites={favorites}
          onSelect={onSelect}
          onRename={onRename}
          onRemove={onRemove}
          onToggleFavorite={onToggleFavorite}
          empty={empty}
        />
      </div>
    </div>
  );
}
