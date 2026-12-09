"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Download, FilePlus2, FileText, ListOrdered, List, LoaderCircle, Save, Search, Trash2, Upload, Heading2, Heading3 } from "lucide-react";
import { AuthGuard } from "@/components/AuthGuard";
import { DesignPicker } from "@/components/DesignPicker";
import { GeneratingState } from "@/components/GeneratingState";
import { Badge, Button, Input, Tabs, Textarea, Toast } from "@/components/ui";
import { api } from "@/lib/api";
import type { PdfDesign } from "@/lib/types";

type Project = { id: string; name: string; description: string; status: string };
type ProjectFile = { path: string; content: string; updatedAt: string };
type ProjectMemory = { id: string; content: string; createdAt: string };
type ProjectData = { project: Project; files: ProjectFile[]; memories: ProjectMemory[] };
type Revision = { id: number; path: string; content: string; createdAt: string };
type View = "edit" | "preview";
type Side = "notes" | "versions";

const STEPS = ["Organizando o conteúdo", "Montando as páginas", "Finalizando o PDF"];
const MAX_CHARS = 256_000;

const docName = (path: string) => path.replace(/\.[^./]+$/, "");
const pdfTitle = (path: string, content: string) => content.match(/^#\s+(.+)$/m)?.[1].trim().slice(0, 140) || docName(path).slice(0, 140);
const safeFile = (value: string) => value.replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 80) || "documento";

function StudioWorkspace() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<ProjectData | null>(null);
  const [selected, setSelected] = useState("");
  const [draft, setDraft] = useState("");
  const [view, setView] = useState<View>("edit");
  const [side, setSide] = useState<Side>("notes");
  const [previewUrl, setPreviewUrl] = useState("");
  const [phase, setPhase] = useState(0);
  const [design, setDesign] = useState<PdfDesign>({});
  const [rendering, setRendering] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newName, setNewName] = useState("");
  const [filter, setFilter] = useState("");
  const [note, setNote] = useState("");
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const editor = useRef<HTMLTextAreaElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const active = data?.files.find((f) => f.path === selected);
  const dirty = !!selected && draft !== (active?.content ?? "");
  const files = useMemo(() => (data?.files ?? []).filter((f) => f.path.toLowerCase().includes(filter.toLowerCase())), [data, filter]);

  const load = useCallback(async () => {
    try {
      const result = await api.get<ProjectData>(`/projects/${id}`);
      setData(result);
      setSelected((current) => {
        const keep = result.files.find((f) => f.path === current) ?? result.files[0];
        setDraft(keep?.content ?? "");
        return keep?.path ?? "";
      });
      setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível abrir o projeto."); }
    finally { setLoading(false); }
  }, [id]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function clearPreview() {
    setPreviewUrl((url) => { if (url) URL.revokeObjectURL(url); return ""; });
  }

  async function saveFile(path: string, content: string) {
    await api.put(`/projects/${id}/files`, { path, content });
    setData((d) => {
      if (!d) return d;
      const now = new Date().toISOString();
      const exists = d.files.some((f) => f.path === path);
      const files = exists ? d.files.map((f) => (f.path === path ? { ...f, content, updatedAt: now } : f)) : [...d.files, { path, content, updatedAt: now }];
      return { ...d, files };
    });
  }

  async function save() {
    if (!selected || saving || !dirty) return;
    setSaving(true); setError(""); setNotice("");
    try { await saveFile(selected, draft); setNotice("Documento salvo."); }
    catch (e) { setError(e instanceof Error ? e.message : "Não foi possível salvar."); }
    finally { setSaving(false); }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); void save(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function open(path: string) {
    if (path === selected) return;
    if (dirty && !window.confirm("Descartar as alterações não salvas?")) return;
    setSelected(path); setDraft(data?.files.find((f) => f.path === path)?.content ?? ""); setView("edit"); setNotice(""); clearPreview(); setRevisions([]);
  }

  async function createDoc(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim().replace(/[\\/]+/g, "-");
    if (!name) return;
    if (dirty && !window.confirm("Descartar as alterações não salvas?")) return;
    const path = `${name}.md`.slice(0, 180);
    try {
      await saveFile(path, `# ${name}\n\n`);
      setNewName(""); setSelected(path); setDraft(`# ${name}\n\n`); setView("edit"); clearPreview();
      setTimeout(() => editor.current?.focus(), 0);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível criar o documento."); }
  }

  async function importText(file?: File) {
    if (!file) return;
    if (file.size > MAX_CHARS) { setError("O arquivo passa do limite de 256 KB."); return; }
    try {
      const text = await file.text();
      const path = (/\.(md|txt)$/i.test(file.name) ? file.name : `${file.name}.md`).slice(0, 180);
      await saveFile(path, text);
      setSelected(path); setDraft(text); setView("edit"); clearPreview(); setNotice(`“${docName(path)}” importado.`);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível importar o arquivo."); }
  }

  async function removeDoc() {
    if (!selected || !window.confirm(`Excluir “${docName(selected)}”?`)) return;
    try {
      await api.del(`/projects/${id}/files/${selected.split("/").map(encodeURIComponent).join("/")}`);
      setSelected(""); setDraft(""); clearPreview();
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível excluir o documento."); }
  }

  async function renderPdf(nextDesign: PdfDesign = design): Promise<string> {
    if (!draft.trim() || rendering) return "";
    setRendering(true); setPhase(0); setError(""); setNotice("");
    timers.current.push(setTimeout(() => setPhase(1), 1500), setTimeout(() => setPhase(2), 4000));
    try {
      const blob = await api.file("/actions/preview", { title: pdfTitle(selected, draft), content: draft, design: nextDesign });
      const url = URL.createObjectURL(blob);
      setPreviewUrl((old) => { if (old) URL.revokeObjectURL(old); return url; });
      return url;
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível montar o PDF."); return ""; }
    finally { timers.current.forEach(clearTimeout); timers.current = []; setRendering(false); }
  }

  async function showPreview() {
    setView("preview");
    if (!previewUrl) await renderPdf();
  }

  async function downloadPdf() {
    const url = previewUrl || (await renderPdf());
    if (!url) return;
    const link = document.createElement("a");
    link.href = url; link.download = `${safeFile(pdfTitle(selected, draft))}.pdf`;
    document.body.appendChild(link); link.click(); link.remove();
  }

  function format(prefix: string) {
    const el = editor.current;
    if (!el) return;
    const start = el.selectionStart;
    const lineStart = draft.lastIndexOf("\n", start - 1) + 1;
    const next = draft.slice(0, lineStart) + prefix + draft.slice(lineStart);
    setDraft(next); clearPreview();
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + prefix.length, start + prefix.length); });
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim()) return;
    try { await api.post("/me/records", { category: "project", projectId: id, content: note }); setNote(""); await refreshNotes(); }
    catch (err) { setError(err instanceof Error ? err.message : "Não foi possível salvar a nota."); }
  }
  async function refreshNotes() {
    const result = await api.get<ProjectData>(`/projects/${id}`);
    setData((d) => (d ? { ...d, memories: result.memories } : d));
  }
  async function removeNote(noteId: string) {
    try { await api.del(`/me/records/${noteId}`); await refreshNotes(); }
    catch (err) { setError(err instanceof Error ? err.message : "Não foi possível excluir a nota."); }
  }

  async function openVersions() {
    setSide("versions");
    if (!selected) return;
    try {
      const result = await api.get<{ revisions: Revision[] }>(`/projects/${id}/revisions?path=${encodeURIComponent(selected)}`);
      setRevisions(result.revisions);
    } catch (err) { setError(err instanceof Error ? err.message : "Não foi possível carregar as versões."); }
  }

  function restore(revision: Revision) {
    if (dirty && !window.confirm("Substituir as alterações atuais por esta versão?")) return;
    setDraft(revision.content); setView("edit"); clearPreview(); setNotice("Versão carregada. Salve para aplicá-la.");
  }

  const toolbar = [
    { label: "Seção", icon: <Heading2 size={16} />, prefix: "## " },
    { label: "Subseção", icon: <Heading3 size={16} />, prefix: "### " },
    { label: "Lista", icon: <List size={16} />, prefix: "- " },
    { label: "Lista numerada", icon: <ListOrdered size={16} />, prefix: "1. " },
  ];

  return (
    <main className="criso-workspace flex min-h-screen flex-col bg-criso-bg text-criso-text">
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-criso-line px-4 py-3">
        <Link href="/projetos" aria-label="Voltar aos projetos" className="rounded-xl p-2 text-criso-muted hover:bg-criso-raised hover:text-criso-text"><ArrowLeft size={18} /></Link>
        <h1 className="criso-page-title mr-auto min-w-0 truncate text-lg font-semibold">{data?.project.name ?? "Studio"}</h1>
        {selected && <Badge variant={dirty ? "warning" : "success"}>{dirty ? "Não salvo" : "Salvo"}</Badge>}
        <Button size="compact" onClick={() => void save()} disabled={!dirty || saving}>{saving ? <LoaderCircle size={16} className="animate-spin" /> : <Save size={16} />}Salvar</Button>
        <Button variant="primary" size="compact" onClick={() => void downloadPdf()} disabled={!draft.trim() || rendering}><Download size={16} />Baixar PDF</Button>
      </header>

      {(error || notice) && <Toast variant={error ? "error" : "success"} className="mx-4 mt-3">{error || notice}</Toast>}

      {loading ? (
        <div className="flex flex-1 items-center justify-center text-sm text-criso-muted"><LoaderCircle className="mr-2 animate-spin" size={18} />Abrindo projeto…</div>
      ) : data && (
        <div className="grid min-h-0 flex-1 lg:grid-cols-[240px_minmax(0,1fr)_280px]">
          {/* Documentos */}
          <aside className="border-b border-criso-line p-4 lg:border-b-0 lg:border-r">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-criso-muted">Documentos</h2>
            <form onSubmit={createDoc} className="mt-3 flex gap-1.5">
              <Input aria-label="Nome do novo documento" className="min-w-0 flex-1 px-3 py-2 text-sm" placeholder="Novo documento" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={120} />
              <Button type="submit" variant="primary" size="compact" aria-label="Criar documento" title="Criar documento" disabled={!newName.trim()}><FilePlus2 size={16} /></Button>
            </form>
            {data.files.length > 8 && (
              <label className="relative mt-2 block">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-criso-muted" />
                <Input aria-label="Buscar documento" className="py-2 pl-8 text-sm" placeholder="Buscar" value={filter} onChange={(e) => setFilter(e.target.value)} />
              </label>
            )}
            <ul className="mt-3 max-h-60 space-y-0.5 overflow-y-auto lg:max-h-[calc(100vh-280px)]">
              {files.map((f) => (
                <li key={f.path}>
                  <button onClick={() => open(f.path)} className={`w-full rounded-lg px-3 py-2 text-left ${selected === f.path ? "bg-criso-soft" : "hover:bg-criso-raised"}`}>
                    <span className={`block truncate text-sm ${selected === f.path ? "font-semibold text-criso-text" : "text-criso-text"}`}>{docName(f.path)}</span>
                    <span className="text-xs text-criso-faint">{new Date(f.updatedAt).toLocaleDateString("pt-BR")}</span>
                  </button>
                </li>
              ))}
            </ul>
            {data.files.length === 0 && <p className="mt-3 text-sm text-criso-muted">Crie seu primeiro documento acima.</p>}
            <label className="mt-4 flex min-h-[var(--ds-target-size)] cursor-pointer items-center justify-center gap-2 rounded-[var(--ds-radius-control)] border border-dashed border-criso-line px-3 py-2 text-sm text-criso-muted hover:border-criso-accent hover:text-criso-text">
              <Upload size={15} />Importar texto
              <input type="file" accept=".md,.txt,text/plain,text/markdown" className="sr-only" onChange={(e) => { void importText(e.target.files?.[0]); e.currentTarget.value = ""; }} />
            </label>
          </aside>

          {/* Editor / prévia */}
          <section className="flex min-h-[70vh] min-w-0 flex-col">
            {selected ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-criso-line px-4 py-2">
                  <Tabs<View> label="Modo do documento" value={view} onChange={(v) => (v === "preview" ? void showPreview() : setView("edit"))} items={[{ value: "edit", label: "Editar" }, { value: "preview", label: "Prévia PDF" }]} />
                  <div className="flex items-center gap-1">
                    {view === "preview" && <DesignPicker value={design} styleAuto="Editorial" paletteAuto="Cor do assunto" disabled={rendering} className="mr-2 w-72" onChange={(next) => { setDesign(next); void renderPdf(next); }} />}
                    {view === "edit" && toolbar.map((t) => (
                      <Button key={t.label} variant="quiet" size="compact" onClick={() => format(t.prefix)} aria-label={t.label} title={t.label}>{t.icon}</Button>
                    ))}
                    <Button variant="quiet" size="compact" onClick={() => void removeDoc()} aria-label="Excluir documento" title="Excluir documento" className="text-criso-danger hover:bg-criso-danger/10"><Trash2 size={16} /></Button>
                  </div>
                </div>
                {view === "edit" ? (
                  <div className="flex min-h-0 flex-1 flex-col">
                    <textarea ref={editor} aria-label="Texto do documento" spellCheck value={draft} onChange={(e) => { setDraft(e.target.value); clearPreview(); }} maxLength={MAX_CHARS}
                      className="min-h-[60vh] w-full flex-1 resize-none bg-transparent px-6 py-5 text-[15px] leading-7 text-criso-text outline-none placeholder:text-criso-faint sm:px-10" placeholder="Escreva aqui…" />
                    <p className="border-t border-criso-line px-6 py-2 text-xs text-criso-faint">A primeira linha com “# ” vira o título da capa · “## ” cria seções · “- ” cria listas · {draft.length.toLocaleString("pt-BR")} caracteres</p>
                  </div>
                ) : rendering ? (
                  <GeneratingState steps={STEPS} phase={phase} />
                ) : previewUrl ? (
                  <iframe title={`Prévia do PDF: ${docName(selected)}`} src={previewUrl} className="min-h-[70vh] w-full flex-1 border-0 bg-neutral-200" />
                ) : (
                  <div className="flex min-h-[420px] flex-1 flex-col items-center justify-center gap-3 text-center">
                    <p className="text-sm text-criso-muted">Não foi possível montar a prévia.</p>
                    <Button size="compact" onClick={() => void renderPdf()} disabled={!draft.trim()}>Tentar novamente</Button>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-16 text-center">
                <span className="rounded-2xl border border-criso-line bg-criso-bg p-4 text-criso-muted"><FileText size={26} strokeWidth={1.5} /></span>
                <p className="text-sm font-medium">Nenhum documento aberto</p>
                <p className="max-w-xs text-sm text-criso-muted">Escolha um documento na lista ou crie um novo para editar e gerar o PDF.</p>
              </div>
            )}
          </section>

          {/* Notas / versões */}
          <aside className="border-t border-criso-line p-4 lg:border-l lg:border-t-0">
            <Tabs<Side> label="Painel lateral" value={side} onChange={(v) => (v === "versions" ? void openVersions() : setSide("notes"))} items={[{ value: "notes", label: "Notas" }, { value: "versions", label: "Versões" }]} />
            {side === "notes" ? (
              <div className="mt-4">
                <form onSubmit={addNote}>
                  <Textarea className="min-h-24 text-sm" value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} placeholder="Anotações deste projeto…" aria-label="Nova nota" />
                  <Button type="submit" size="compact" className="mt-2" disabled={!note.trim()}>Salvar nota</Button>
                </form>
                <ul className="mt-4 space-y-2">
                  {data.memories.map((m) => (
                    <li key={m.id} className="rounded-xl border border-criso-line p-3">
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">{m.content}</p>
                      <button onClick={() => void removeNote(m.id)} className="mt-2 text-xs text-criso-danger hover:underline">Excluir</button>
                    </li>
                  ))}
                </ul>
                {data.memories.length === 0 && <p className="mt-4 text-sm text-criso-muted">Sem notas ainda.</p>}
              </div>
            ) : (
              <div className="mt-4">
                {!selected ? <p className="text-sm text-criso-muted">Abra um documento para ver as versões.</p> : revisions.length === 0 ? <p className="text-sm text-criso-muted">Cada vez que você salva, a versão anterior fica guardada aqui (até 10).</p> : (
                  <ul className="divide-y divide-criso-line rounded-xl border border-criso-line">
                    {revisions.map((r) => (
                      <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                        <span className="text-sm">{new Date(r.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</span>
                        <button onClick={() => restore(r)} className="text-sm font-semibold text-criso-link hover:underline">Restaurar</button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </main>
  );
}

export default function StudioPage() { return <AuthGuard dark><StudioWorkspace /></AuthGuard>; }
