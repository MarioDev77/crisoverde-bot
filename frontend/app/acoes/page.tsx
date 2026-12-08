"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Download, Eye, FileText, LoaderCircle, RefreshCw } from "lucide-react";
import { AuthGuard } from "@/components/AuthGuard";
import { Mascot } from "@/components/chat/Mascot";
import { Button, Card, Input, Tabs, Textarea, Toast } from "@/components/ui";
import { api } from "@/lib/api";

type Format = "md" | "txt" | "csv" | "json" | "pdf" | "docx" | "xlsx" | "pptx";
type ActionRow = { action: string; status: "completed" | "failed"; createdAt: string };
type Source = { title: string; url: string };
type Mode = "documento" | "converter";
type View = "preview" | "edit" | "sources";

const STEPS = ["Pesquisando fontes", "Redigindo o conteúdo", "Montando o PDF"];

function actionLabel(action: string) {
  if (action === "create_researched_document") return "Documento pesquisado";
  if (action === "preview_researched_pdf") return "Prévia do PDF";
  if (action.startsWith("export_")) return `Exportação ${action.replace(/^export_/, "").toUpperCase()}`;
  return action;
}

function fileName(title: string) {
  return title.replace(/[^\p{L}\p{N}._-]/gu, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 80) || "relatorio-crisoverde";
}

/** Mascote animado enquanto a CRISO.AI trabalha, com as etapas da geração. */
function Generating({ phase }: { phase: number }) {
  return (
    <div role="status" aria-live="polite" className="flex min-h-[420px] flex-col items-center justify-center gap-6 px-6 py-12 text-center">
      <div className="criso-gen-halo"><Mascot size={104} decorative animated /></div>
      <div>
        <p className="text-base font-semibold">{STEPS[phase]}…</p>
        <p className="mt-1 text-sm text-criso-muted">Isso pode levar alguns segundos.</p>
      </div>
      <ol className="w-full max-w-xs space-y-2.5 text-left text-sm">
        {STEPS.map((step, i) => (
          <li key={step} className={`flex items-center gap-3 ${i > phase ? "text-criso-faint" : i === phase ? "text-criso-text" : "text-criso-muted"}`}>
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${i < phase ? "border-criso-accent bg-criso-accent text-criso-primary-fg" : i === phase ? "border-criso-accent" : "border-criso-line"}`}>
              {i < phase ? <Check size={12} strokeWidth={3} /> : i === phase ? <LoaderCircle size={12} className="animate-spin text-criso-accent" /> : null}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </div>
  );
}

function History({ actions, onRefresh }: { actions: ActionRow[]; onRefresh: () => void }) {
  return (
    <Card as="section" className="p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Atividade recente</h2>
        <button onClick={onRefresh} aria-label="Atualizar histórico" className="rounded-lg p-2 text-criso-muted hover:bg-criso-raised hover:text-criso-text"><RefreshCw size={15} /></button>
      </div>
      {actions.length === 0 ? (
        <p className="mt-3 text-sm text-criso-muted">Nada por aqui ainda.</p>
      ) : (
        <ul className="mt-2 divide-y divide-criso-line">
          {actions.slice(0, 6).map((a, i) => (
            <li key={`${a.createdAt}-${i}`} className="flex items-center gap-3 py-2.5">
              <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${a.status === "completed" ? "bg-criso-accent" : "bg-criso-danger"}`} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{actionLabel(a.action)}</p>
                <p className="text-xs text-criso-muted">{a.status === "completed" ? "Concluído" : "Falhou"} · {new Date(a.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ActionsWorkspace() {
  const [mode, setMode] = useState<Mode>("documento");
  const [view, setView] = useState<View>("preview");
  const [prompt, setPrompt] = useState("");
  const [title, setTitle] = useState("relatorio-socioambiental");
  const [content, setContent] = useState("");
  const [sources, setSources] = useState<Source[]>([]);
  const [previewUrl, setPreviewUrl] = useState("");
  const [actions, setActions] = useState<ActionRow[]>([]);
  const [format, setFormat] = useState<Format>("md");
  const [manualContent, setManualContent] = useState("");
  const [manualName, setManualName] = useState("arquivo-crisoverde");
  const [busy, setBusy] = useState(false);
  const [phase, setPhase] = useState(0);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [manualBusy, setManualBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = () => api.get<{ actions: ActionRow[] }>("/actions/history").then((data) => setActions(data.actions)).catch(() => {});
  useEffect(() => { void refresh(); }, []);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  function clearPreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl("");
  }

  async function renderPreview(nextTitle = title, nextContent = content) {
    if (!nextContent.trim() || previewBusy) return;
    setPreviewBusy(true); setError(""); setNotice(""); clearPreview(); setView("preview");
    try {
      const blob = await api.file("/actions/preview", { title: nextTitle, content: nextContent });
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível montar a prévia PDF."); }
    finally { setPreviewBusy(false); void refresh(); }
  }

  async function createDocument() {
    if (!prompt.trim() || busy) return;
    setBusy(true); setPhase(0); setError(""); setNotice(""); clearPreview();
    timer.current = setTimeout(() => setPhase(1), 6000);
    try {
      const draft = await api.post<{ title: string; content: string; sources: Source[] }>("/actions/draft", { prompt, title });
      if (timer.current) clearTimeout(timer.current);
      setPhase(2);
      setTitle(draft.title);
      setContent(draft.content);
      setSources(draft.sources ?? []);
      await renderPreview(draft.title, draft.content);
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível pesquisar e criar o documento."); }
    finally { if (timer.current) clearTimeout(timer.current); setBusy(false); void refresh(); }
  }

  async function exportManual() {
    if (!manualContent.trim() || manualBusy) return;
    setManualBusy(true); setError(""); setNotice("");
    try {
      const savedName = await api.download("/actions/export", { format, filename: manualName, content: manualContent });
      setNotice(`${savedName} foi criado e baixado.`);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível criar o arquivo."); }
    finally { setManualBusy(false); }
  }

  function downloadPreview() {
    if (!previewUrl) return;
    const link = document.createElement("a");
    link.href = previewUrl;
    link.download = `${fileName(title)}.pdf`;
    document.body.appendChild(link); link.click(); link.remove();
  }

  function updateContent(value: string) { setContent(value); clearPreview(); }

  const generating = busy || previewBusy;
  const hasDoc = !!content;
  const viewItems: Array<{ value: View; label: string }> = [
    { value: "preview", label: "Prévia" },
    { value: "edit", label: "Editar texto" },
    ...(sources.length ? [{ value: "sources" as View, label: `Fontes (${sources.length})` }] : []),
  ];

  return <main className="criso-workspace min-h-screen bg-criso-bg text-criso-text">
    <header className="border-b border-criso-line">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-3 px-5 py-4">
        <Link href="/chat" aria-label="Voltar ao chat" className="rounded-xl p-2 text-criso-muted hover:bg-criso-raised hover:text-criso-text"><ArrowLeft size={18} /></Link>
        <h1 className="criso-page-title mr-auto text-xl font-semibold">Central de Ações</h1>
        <Tabs<Mode> label="Tipo de ação" value={mode} onChange={setMode} items={[{ value: "documento", label: "Documento com pesquisa" }, { value: "converter", label: "Converter arquivo" }]} />
      </div>
    </header>

    <div className="mx-auto max-w-6xl space-y-5 px-5 py-6">
      {(error || notice) && <Toast variant={error ? "error" : "success"}>{error || notice}</Toast>}

      {mode === "documento" ? (
        <div className="grid gap-5 lg:grid-cols-[380px_minmax(0,1fr)]">
          <div className="space-y-5">
            <Card as="section" className="p-5">
              <h2 className="text-base font-semibold">Novo documento</h2>
              <p className="mt-1 text-sm text-criso-muted">A CRISO.AI pesquisa, redige e monta o PDF.</p>
              <label className="mt-5 block text-sm font-medium">Tema e instruções
                <Textarea className="mt-1.5 min-h-40" maxLength={700} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Ex.: relatório introdutório sobre justiça ambiental no Brasil, com dados atuais e recomendações práticas." />
              </label>
              <p className="mt-1 text-right text-xs text-criso-faint">{prompt.length}/700</p>
              <label className="mt-3 block text-sm font-medium">Título
                <Input className="mt-1.5" maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <Button variant="primary" className="mt-5 w-full" onClick={() => void createDocument()} disabled={!prompt.trim() || generating}>
                {busy ? <LoaderCircle className="animate-spin" size={17} /> : <FileText size={17} />}{busy ? "Gerando…" : "Gerar PDF"}
              </Button>
            </Card>
            <History actions={actions} onRefresh={() => void refresh()} />
          </div>

          <Card as="section" className="flex min-w-0 flex-col overflow-hidden">
            {hasDoc && !busy && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-criso-line px-5 py-3">
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold">{title}</h2>
                  <p className="text-xs text-criso-muted">{content.length.toLocaleString("pt-BR")} caracteres</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Tabs<View> label="Visualização" value={view} onChange={setView} items={viewItems} />
                  <Button variant="primary" size="compact" onClick={downloadPreview} disabled={!previewUrl || generating}><Download size={16} />Baixar PDF</Button>
                </div>
              </div>
            )}

            {generating ? <Generating phase={busy ? phase : 2} /> : !hasDoc ? (
              <div className="flex min-h-[420px] flex-1 flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                <span className="rounded-2xl border border-criso-line bg-criso-bg p-4 text-criso-muted"><FileText size={26} strokeWidth={1.5} /></span>
                <p className="text-sm font-medium">Seu documento aparece aqui</p>
                <p className="max-w-xs text-sm text-criso-muted">Descreva o tema ao lado e gere o PDF para revisar, editar e baixar.</p>
              </div>
            ) : view === "preview" ? (
              previewUrl
                ? <iframe title={`Prévia do PDF: ${title}`} src={previewUrl} className="h-[72vh] min-h-[480px] w-full border-0 bg-neutral-200" />
                : <div className="flex min-h-[420px] flex-col items-center justify-center gap-3 text-center"><p className="text-sm text-criso-muted">A prévia está desatualizada.</p><Button size="compact" onClick={() => void renderPreview()}><Eye size={16} />Atualizar prévia</Button></div>
            ) : view === "edit" ? (
              <div className="p-5">
                <label className="block text-sm font-medium">Título do PDF
                  <Input className="mt-1.5" maxLength={140} value={title} onChange={(e) => { setTitle(e.target.value); clearPreview(); }} />
                </label>
                <label className="mt-4 block text-sm font-medium">Conteúdo
                  <Textarea className="mt-1.5 min-h-[420px] font-mono text-sm" maxLength={60_000} value={content} onChange={(e) => updateContent(e.target.value)} />
                </label>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-criso-muted">{content.length.toLocaleString("pt-BR")}/60.000 caracteres</p>
                  <Button variant="primary" onClick={() => void renderPreview()} disabled={!content.trim()}><Eye size={17} />Atualizar prévia</Button>
                </div>
              </div>
            ) : (
              <ol className="list-decimal space-y-2 p-5 pl-10 text-sm">
                {sources.map((s, i) => <li key={`${s.url}-${i}`}><a href={s.url} target="_blank" rel="noreferrer" className="text-criso-link underline decoration-criso-line underline-offset-2 hover:decoration-criso-accent">{s.title}</a></li>)}
              </ol>
            )}
          </Card>
        </div>
      ) : (
        <div className="mx-auto max-w-2xl space-y-5">
          <Card as="section" className="p-5 sm:p-6">
            <h2 className="text-base font-semibold">Converter arquivo</h2>
            <p className="mt-1 text-sm text-criso-muted">Transforme um texto ou dados que você já tem em outro formato. Sem pesquisa e sem IA.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium">Formato
                <select className="mt-1.5 w-full rounded-[var(--ds-radius-control)] border border-criso-line bg-criso-bg px-3 py-2.5 text-base outline-none focus:border-criso-accent focus:ring-2 focus:ring-criso-accent/20" value={format} onChange={(e) => setFormat(e.target.value as Format)}>
                  <option value="md">Markdown (.md)</option><option value="txt">Texto (.txt)</option><option value="csv">CSV (.csv)</option><option value="json">JSON (.json)</option><option value="pdf">PDF (.pdf)</option><option value="docx">Word (.docx)</option><option value="xlsx">Excel (.xlsx)</option><option value="pptx">PowerPoint (.pptx)</option>
                </select>
              </label>
              <label className="text-sm font-medium">Nome do arquivo
                <Input className="mt-1.5" maxLength={80} value={manualName} onChange={(e) => setManualName(e.target.value)} />
              </label>
            </div>
            <label className="mt-4 block text-sm font-medium">Conteúdo
              <Textarea className="mt-1.5 min-h-52 font-mono text-sm" maxLength={1_000_000} value={manualContent} onChange={(e) => setManualContent(e.target.value)} placeholder="Cole aqui o texto ou os dados…" />
            </label>
            <Button variant="primary" className="mt-5 w-full sm:w-auto" onClick={() => void exportManual()} disabled={!manualContent.trim() || manualBusy}>
              {manualBusy ? <LoaderCircle className="animate-spin" size={17} /> : <Download size={17} />}Criar e baixar
            </Button>
          </Card>
          <History actions={actions} onRefresh={() => void refresh()} />
        </div>
      )}
    </div>
  </main>;
}

export default function ActionsPage() { return <AuthGuard dark><ActionsWorkspace /></AuthGuard>; }
