"use client";

import { useRef, useState, type ReactNode } from "react";
import { FuturisticLoader } from "@/components/FuturisticLoader";
import { Bookmark, BookmarkCheck, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useDismiss } from "@/hooks/useDismiss";
import { dayGroup, formatWhen, type DayGroup } from "@/lib/format";
import type { Conversation } from "@/lib/types";

interface Props {
  conversations: Conversation[];
  activeId: string | null;
  pendingId: string | null;
  favorites: Set<string>;
  onSelect: (id: string) => void;
  onRename: (id: string, title: string) => void;
  onRemove: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  /** "sidebar": linhas compactas. "page": linhas maiores, com data, para as telas Histórico/Favoritos. */
  variant?: "sidebar" | "page";
  /** Agrupa por Hoje / Ontem / Anteriores. */
  grouped?: boolean;
  empty?: ReactNode;
}

const ORDER: DayGroup[] = ["Hoje", "Ontem", "Anteriores"];
const MENU_W = 176;
const MENU_H = 136;

export function ConversationList({
  conversations,
  activeId,
  pendingId,
  favorites,
  onSelect,
  onRename,
  onRemove,
  onToggleFavorite,
  variant = "sidebar",
  grouped = false,
  empty,
}: Props) {
  const [menu, setMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  useDismiss(menuRef, !!menu, () => setMenu(null));

  if (!conversations.length) return <>{empty}</>;

  const page = variant === "page";
  const now = Date.now();
  const menuConv = menu ? conversations.find((c) => c.id === menu.id) : null;

  function openMenu(id: string, el: HTMLElement) {
    if (menu?.id === id) return setMenu(null);
    const r = el.getBoundingClientRect();
    const below = r.bottom + 4 + MENU_H < window.innerHeight;
    setMenu({
      id,
      x: Math.max(8, Math.min(r.right - MENU_W, window.innerWidth - MENU_W - 8)),
      y: below ? r.bottom + 4 : Math.max(8, r.top - 4 - MENU_H),
    });
  }

  function commitRename(c: Conversation) {
    const title = draft.trim();
    setRenaming(null);
    if (title && title !== c.title) onRename(c.id, title);
  }

  function row(c: Conversation) {
    const active = c.id === activeId;
    const fav = favorites.has(c.id);

    if (renaming === c.id) {
      return (
        <li key={c.id} className="px-1 py-0.5">
          <input
            autoFocus
            value={draft}
            maxLength={120}
            onChange={(e) => setDraft(e.target.value)}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={() => commitRename(c)}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitRename(c);
              if (e.key === "Escape") setRenaming(null);
            }}
            aria-label="Novo título da conversa"
            className="h-9 w-full rounded-lg border border-criso-accent bg-criso-bg px-3 text-base text-criso-text outline-none ring-2 ring-criso-accent/20"
          />
        </li>
      );
    }

    return (
      <li key={c.id} className="group relative">
        <button
          onClick={() => onSelect(c.id)}
          aria-current={active ? "page" : undefined}
          className={`flex w-full min-w-0 items-center gap-2 rounded-lg text-left transition-colors ${
            page ? "px-4 py-3 pr-12" : "h-9 px-3 pr-9"
          } ${active ? "bg-criso-soft text-criso-text" : "text-criso-text/90 hover:bg-criso-raised"}`}
        >
          {pendingId === c.id && <span role="img" aria-label="Respondendo" className="shrink-0"><FuturisticLoader variant="think" size={16} /></span>}
          <span className="min-w-0 flex-1">
            <span className={`block truncate ${page ? "text-[15px]" : "text-sm"} ${active ? "font-medium" : ""}`}>{c.title}</span>
            {page && <span className="mt-0.5 block text-[13px] text-criso-muted">{formatWhen(c.updatedAt, now)}</span>}
          </span>
        </button>
        {fav && (
          <BookmarkCheck
            size={14}
            aria-label="Favorita"
            className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-criso-accent transition-opacity group-hover:opacity-0 ${page ? "right-4" : "right-3"}`}
          />
        )}
        <button
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onClick={(e) => openMenu(c.id, e.currentTarget)}
          aria-label={`Opções de ${c.title}`}
          aria-haspopup="menu"
          aria-expanded={menu?.id === c.id}
          className={`absolute top-1/2 -translate-y-1/2 rounded-md p-1.5 text-criso-muted transition-opacity hover:bg-criso-line/60 hover:text-criso-text focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 ${
            menu?.id === c.id ? "opacity-100" : "opacity-0"
          } ${page ? "right-2" : "right-1"}`}
        >
          <MoreHorizontal size={16} />
        </button>
      </li>
    );
  }

  const list = grouped
    ? ORDER.map((label) => ({ label, items: conversations.filter((c) => dayGroup(c.updatedAt, now) === label) })).filter(
        (g) => g.items.length
      )
    : [{ label: "", items: conversations }];

  return (
    <>
      <div className={grouped ? "space-y-6" : ""}>
        {list.map((g) => (
          <section key={g.label || "all"}>
            {g.label && <h3 className="px-4 pb-1.5 text-[13px] font-medium text-criso-muted">{g.label}</h3>}
            <ul className="space-y-0.5">{g.items.map(row)}</ul>
          </section>
        ))}
      </div>

      {menu && menuConv && (
        <div
          ref={menuRef}
          role="menu"
          style={{ left: menu.x, top: menu.y, width: MENU_W }}
          className="animate-criso-pop fixed z-[60] rounded-xl border border-criso-line bg-criso-surface p-1 shadow-lg"
        >
          {!menuConv.id.startsWith("local_") && (
            <MenuItem
              icon={favorites.has(menuConv.id) ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
              onClick={() => {
                onToggleFavorite(menuConv.id);
                setMenu(null);
              }}
            >
              {favorites.has(menuConv.id) ? "Remover dos favoritos" : "Favoritar"}
            </MenuItem>
          )}
          <MenuItem
            icon={<Pencil size={15} />}
            onClick={() => {
              setDraft(menuConv.title);
              setRenaming(menuConv.id);
              setMenu(null);
            }}
          >
            Renomear
          </MenuItem>
          <MenuItem
            danger
            icon={<Trash2 size={15} />}
            onClick={() => {
              const id = menuConv.id;
              setMenu(null);
              if (window.confirm("Excluir esta conversa? Esta ação não pode ser desfeita.")) onRemove(id);
            }}
          >
            Excluir
          </MenuItem>
        </div>
      )}
    </>
  );
}

function MenuItem({ icon, danger, onClick, children }: { icon: ReactNode; danger?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      role="menuitem"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors hover:bg-criso-raised ${
        danger ? "text-criso-danger" : "text-criso-text"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
