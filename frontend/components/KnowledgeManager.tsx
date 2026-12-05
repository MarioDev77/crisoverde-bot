"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Save, Trash2, X } from "lucide-react";
import { api, ApiError } from "@/lib/api";

type Status = "ativo" | "rascunho" | "arquivado";
interface Entry {
  id: string;
  slug: string;
  category: string;
  title: string;
  content: string;
  keywords: string[];
  always: boolean;
  priority: number;
  status: Status;
  sourceNote: string | null;
  updatedAt: string;
}
interface Draft {
  slug: string;
  category: string;
  title: string;
  content: string;
  keywords: string;
  always: boolean;
  priority: number;
  status: Status;
  sourceNote: string;
}

const emptyDraft = (): Draft => ({
  slug: "", category: "institucional", title: "", content: "", keywords: "",
  always: false, priority: 100, status: "rascunho", sourceNote: "",
});

const statusLabel: Record<Status, string> = { ativo: "Ativo", rascunho: "Rascunho", arquivado: "Arquivado" };

export function KnowledgeManager() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [filter, setFilter] = useState<"todos" | Status>("todos");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewMessage, setPreviewMessage] = useState("");
  const [preview, setPreview] = useState<{ chars: number; budgetChars: number; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = filter === "todos" ? "" : `?status=${filter}`;
      const [data, cats] = await Promise.all([
        api.get<{ entries: Entry[] }>(`/admin/knowledge${query}`),
        api.get<{ suggested: string[]; inUse: string[] }>("/admin/knowledge/categories"),
      ]);
      setEntries(data.entries);
      setCategories(Array.from(new Set([...cats.suggested, ...cats.inUse])).sort());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Não foi possível carregar a base de conhecimento.");
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { void load(); }, [load]);

  function editEntry(entry: Entry) {
    setEditingId(entry.id);
    setDraft({
      slug: entry.slug, category: entry.category, title: entry.title, content: entry.content,
      keywords: entry.keywords.join(", "), always: entry.always, priority: entry.priority,
      status: entry.status, sourceNote: entry.sourceNote ?? "",
    });
    setNotice("");
  }

  function newEntry() {
    setEditingId(null);
    setDraft(emptyDraft());
    setNotice("");
  }

  async function saveEntry(event: React.FormEvent) {
    event.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError("");
    setNotice("");
    const payload = {
      ...draft,
      slug: draft.slug.trim() || undefined,
      keywords: draft.keywords.split(",").map((v) => v.trim()).filter(Boolean),
      sourceNote: draft.sourceNote.trim() || null,
    };
    try {
      if (editingId) await api.patch(`/admin/knowledge/${editingId}`, payload);
      else await api.post("/admin/knowledge", payload);
      setDraft(null);
      setEditingId(null);
      setNotice("Conteúdo salvo. A atualização pode levar alguns segundos para chegar a todas as instâncias.");
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Não foi possível salvar o conteúdo.");
    } finally {
      setSaving(false);
    }
  }

  async function removeEntry(entry: Entry) {
    if (!window.confirm(`Remover “${entry.title}”? A versão anterior continuará no histórico de revisões.`)) return;
    setError("");
    try {
      await api.del(`/admin/knowledge/${entry.id}`);
      setNotice("Conteúdo removido.");
      if (editingId === entry.id) setDraft(null);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Não foi possível remover o conteúdo.");
    }
  }

  async function runPreview(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    try {
      const result = await api.post<{ chars: number; budgetChars: number; text: string }>("/admin/knowledge/preview", { message: previewMessage });
      setPreview(result);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Não foi possível montar a prévia.");
    }
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-semibold">Base de conhecimento</h1>
          <p className="mt-1 text-sm text-ink/55">Edite informações oficiais. Conteúdos em rascunho não são enviados à IA.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void load()} className="btn-secondary !px-3 !py-2" aria-label="Atualizar">
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          </button>
          <button onClick={newEntry} className="btn-primary inline-flex items-center gap-2 !px-4 !py-2">
            <Plus size={16} /> Novo conteúdo
          </button>
        </div>
      </section>

      {error && <p className="rounded-lg bg-rust/10 px-4 py-3 text-sm text-rust" role="alert">{error}</p>}
      {notice && <p className="rounded-lg bg-forest/10 px-4 py-3 text-sm text-forest" role="status">{notice}</p>}

      {draft && (
        <form onSubmit={saveEntry} className="card space-y-4 p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold">{editingId ? "Editar conteúdo" : "Novo conteúdo"}</h2>
            <button type="button" onClick={() => setDraft(null)} aria-label="Fechar editor" className="rounded-full p-2 text-ink/55 hover:bg-paper"><X size={17} /></button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field-label">Título<input required minLength={3} maxLength={120} className="field-input mt-1" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label>
            <label className="field-label">Slug (identificador)<input maxLength={80} className="field-input mt-1" placeholder="gerado pelo título" value={draft.slug} onChange={(e) => setDraft({ ...draft, slug: e.target.value })} /></label>
            <label className="field-label">Categoria<select className="field-input mt-1" value={draft.category} onChange={(e) => setDraft({ ...draft, category: e.target.value })}>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select></label>
            <label className="field-label">Status<select className="field-input mt-1" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as Status })}><option value="rascunho">Rascunho</option><option value="ativo">Ativo</option><option value="arquivado">Arquivado</option></select></label>
          </div>
          <label className="field-label block">Conteúdo<textarea required maxLength={4000} rows={7} className="field-input mt-1 resize-y" value={draft.content} onChange={(e) => setDraft({ ...draft, content: e.target.value })} /><span className="mt-1 block text-right text-xs text-ink/45">{draft.content.length}/4000</span></label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="field-label">Palavras-chave (separadas por vírgula)<input maxLength={1200} className="field-input mt-1" value={draft.keywords} onChange={(e) => setDraft({ ...draft, keywords: e.target.value })} /></label>
            <label className="field-label">Origem / nota da fonte<input maxLength={300} className="field-input mt-1" value={draft.sourceNote} onChange={(e) => setDraft({ ...draft, sourceNote: e.target.value })} /></label>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-sm">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={draft.always} onChange={(e) => setDraft({ ...draft, always: e.target.checked })} />Incluir sempre (respeitando o orçamento)</label>
            <label className="inline-flex items-center gap-2">Prioridade <input type="number" min={0} max={1000} className="field-input w-24" value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: Number(e.target.value) })} /></label>
          </div>
          <button disabled={saving} className="btn-primary inline-flex items-center gap-2 !px-4 !py-2"><Save size={15} />{saving ? "Salvando..." : "Salvar conteúdo"}</button>
        </form>
      )}

      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <h2 className="font-display text-sm font-semibold">Conteúdos cadastrados</h2>
          <select aria-label="Filtrar por status" className="field-input !w-auto !py-1.5 text-sm" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
            <option value="todos">Todos</option><option value="ativo">Ativos</option><option value="rascunho">Rascunhos</option><option value="arquivado">Arquivados</option>
          </select>
        </div>
        {loading ? <p className="p-5 text-sm text-ink/55">Carregando...</p> : entries.length ? (
          <ul className="divide-y divide-line">
            {entries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <button onClick={() => editEntry(entry)} className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-medium">{entry.title}</span>
                  <span className="mt-1 block text-xs text-ink/50">{entry.category} · {entry.slug} · {entry.keywords.length} palavras-chave</span>
                </button>
                <span className={`rounded-full px-2.5 py-1 text-xs ${entry.status === "ativo" ? "bg-forest/10 text-forest" : "bg-paper text-ink/60"}`}>{statusLabel[entry.status]}</span>
                <button onClick={() => void removeEntry(entry)} className="rounded-full p-2 text-ink/45 hover:bg-rust/10 hover:text-rust" aria-label={`Remover ${entry.title}`}><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
        ) : <p className="p-5 text-sm text-ink/50">Nenhum conteúdo neste filtro.</p>}
      </section>

      <form onSubmit={runPreview} className="card space-y-3 p-4 sm:p-5">
        <div><h2 className="font-display font-semibold">Prévia do contexto</h2><p className="text-sm text-ink/55">Confira quais itens ativos seriam enviados para uma pergunta.</p></div>
        <div className="flex flex-col gap-2 sm:flex-row"><input className="field-input" maxLength={2000} value={previewMessage} onChange={(e) => setPreviewMessage(e.target.value)} placeholder="Ex.: Como funciona a Crisomoeda?" /><button className="btn-secondary !px-4 !py-2">Gerar prévia</button></div>
        {preview && <div className="space-y-2 rounded-xl bg-paper p-3"><p className="text-xs text-ink/55">{preview.chars} de {preview.budgetChars} caracteres do orçamento</p><pre className="max-h-72 overflow-auto whitespace-pre-wrap text-xs leading-relaxed">{preview.text}</pre></div>}
      </form>
    </div>
  );
}
