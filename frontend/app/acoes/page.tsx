"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Eye, FileText, LoaderCircle, RefreshCw } from "lucide-react";
import { AuthGuard } from "@/components/AuthGuard";
import { DesignPicker } from "@/components/DesignPicker";
import { GeneratingState } from "@/components/GeneratingState";
import { Button, Card, Input, Tabs, Textarea, Toast } from "@/components/ui";
import { api } from "@/lib/api";
import type { PdfDesign } from "@/lib/types";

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

function History({ actions, onRefresh }: { actions: ActionRow[]; onRefresh: () => void }) {
  return (
    <Card as="section" className="p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-criso-muted">Atividade recente</h2>
        <button onClick={onRefresh} aria-label="Atualizar histórico" className="rounded-lg p-1.5 text-criso-muted hover:bg-criso-raised hover:text-criso-text"><RefreshCw size={14} /></button>
      </div>
      {actions.length === 0 ? (
        <p className="mt-2 text-xs text-criso-muted">Nada por aqui ainda.</p>
      ) : (
        <ul className="mt-1 divide-y divide-criso-line">
          {actions.slice(0, 5).map((a, i) => (
            <li key={`${a.createdAt}-${i}`} className="flex items-center gap-2.5 py-2">
              <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${a.status === "completed" ? "bg-criso-accent" : "bg-criso-danger"}`} />
              <p className="min-w-0 flex-1 truncate text-xs">{actionLabel(a.action)}</p>
              <p className="shrink-0 text-xs text-criso-faint">{new Date(a.createdAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</p>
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
  const [pick, setPick] = useState<PdfDesign>({}); // escolha no formulário (vazio = vem do texto do pedido)
  const [design, setDesign] = useState<PdfDesign>({}); // design do PDF atual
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

  async function renderPreview(nextTitle = title, nextContent = content, nextDesign: PdfDesign = design) {
    if (!nextContent.trim() || previewBusy) return;
    setPreviewBusy(true); setError(""); setNotice(""); clearPreview(); setView("preview");
    try {
      const blob = await api.file("/actions/preview", { title: nextTitle, content: nextContent, design: nextDesign });
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível montar a prévia PDF."); }
    finally { setPreviewBusy(false); void refresh(); }
  }

  async function createDocument() {
    if (!prompt.trim() || busy) return;
    setBusy(true); setPhase(0); setError(""); setNotice(""); clearPreview();
    timer.current = setTimeout(() => setPhase(1), 6000);
    try {
      const draft = await api.post<{ title: string; content: string; sources: Source[]; design?: PdfDesign }>("/actions/draft", { prompt, title, ...pick });
      if (timer.current) clearTimeout(timer.current);
      setPhase(2);
      setTitle(draft.title);
      setContent(draft.content);
      setSources(draft.sources ?? []);
      setDesign(draft.design ?? {});
      await renderPreview(draft.title, draft.content, draft.design ?? {});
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

  return <main className="criso-workspace criso-compact min-h-screen bg-criso-bg text-criso-text">
    <header className="border-b border-criso-line">
      <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-4 py-2">
        <Link href="/chat" aria-label="Voltar ao chat" className="rounded-lg p-1.5 text-criso-muted hover:bg-criso-raised hover:text-criso-text"><ArrowLeft size={16} /></Link>
        <h1 className="criso-page-title mr-auto text-base font-semibold">Central de Ações</h1>
        <Tabs<Mode> label="Tipo de ação" value={mode} onChange={setMode} items={[{ value: "documento", label: "Documento com pesquisa" }, { value: "converter", label: "Converter arquivo" }]} />
      </div>
    </header>

    <div className="mx-auto max-w-[1440px] space-y-3 p-4">
      {(error || notice) && <Toast variant={error ? "error" : "success"}>{error || notice}</Toast>}

      {mode === "documento" ? (
        <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div className="space-y-4">
            <Card as="section" className="p-4">
              <h2 className="text-sm font-semibold">Novo documento</h2>
              <label className="mt-3 block text-xs font-medium text-criso-muted">Tema e instruções
                <Textarea className="mt-1 min-h-28 px-3 py-2 text-criso-text" maxLength={700} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="Ex.: relatório sobre justiça ambiental no Brasil, com dados atuais e recomendações." />
              </label>
              <p className="mt-0.5 text-right text-xs text-criso-faint">{prompt.length}/700</p>
              <label className="mt-2 block text-xs font-medium text-criso-muted">Título
                <Input className="mt-1 px-3 py-2 text-criso-text" maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} />
              </label>
              <DesignPicker labeled className="mt-2" value={pick} onChange={setPick} styleAuto="Pelo pedido" paletteAuto="Pelo assunto" />
              <Button variant="primary" className="mt-4 w-full" onClick={() => void createDocument()} disabled={!prompt.trim() || generating}>
                {busy ? <LoaderCircle className="animate-spin" size={16} /> : <FileText size={16} />}{busy ? "Gerando…" : "Gerar PDF"}
              </Button>
              <p className="mt-2 text-center text-xs text-criso-faint">A4 horizontal · também dá para pedir no texto: “estilo executivo, azul”</p>
            </Card>
            <History actions={actions} onRefresh={() => void refresh()} />
          </div>

          <Card as="section" className="flex min-h-[70vh] min-w-0 flex-col overflow-hidden lg:h-[calc(100vh-5.5rem)] lg:min-h-0">
            {hasDoc && !busy && (
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-criso-line px-3 py-2">
                <h2 className="min-w-0 truncate text-sm font-semibold">{title}</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <DesignPicker value={design} styleAuto="Editorial" paletteAuto="Cor do assunto" disabled={generating} onChange={(next) => { setDesign(next); void renderPreview(title, content, next); }} className="w-72" />
                  <Tabs<View> label="Visualização" value={view} onChange={setView} items={viewItems} />
                  <Button variant="primary" size="compact" onClick={downloadPreview} disabled={!previewUrl || generating}><Download size={15} />Baixar PDF</Button>
                </div>
              </div>
            )}

            <div className="relative min-h-0 flex-1">
              {generating ? <GeneratingState steps={STEPS} phase={busy ? phase : 2} /> : !hasDoc ? (
                <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-2 px-6 text-center">
                  <span className="mb-1 flex h-14 w-20 items-center justify-center rounded-md border border-dashed border-criso-line text-criso-muted"><FileText size={20} strokeWidth={1.5} /></span>
                  <p className="text-sm font-medium">Seu documento aparece aqui</p>
                  <p className="max-w-xs text-xs text-criso-muted">Descreva o tema e gere o PDF para revisar, editar e baixar.</p>
                </div>
              ) : view === "preview" ? (
                previewUrl
                  ? <iframe title={`Prévia do PDF: ${title}`} src={`${previewUrl}#view=FitH&navpanes=0`} className="absolute inset-0 h-full w-full border-0 bg-neutral-300" />
                  : <div className="flex h-full min-h-[300px] flex-col items-center justify-center gap-3 text-center"><p className="text-sm text-criso-muted">A prévia está desatualizada.</p><Button size="compact" onClick={() => void renderPreview()}><Eye size={15} />Atualizar prévia</Button></div>
              ) : view === "edit" ? (
                <div className="flex h-full flex-col gap-3 overflow-auto p-4">
                  <label className="block text-xs font-medium text-criso-muted">Título do PDF
                    <Input className="mt-1 px-3 py-2 text-criso-text" maxLength={140} value={title} onChange={(e) => { setTitle(e.target.value); clearPreview(); }} />
                  </label>
                  <label className="flex min-h-[320px] flex-1 flex-col text-xs font-medium text-criso-muted">Conteúdo
                    <Textarea className="mt-1 min-h-0 flex-1 px-3 py-2 font-mono text-criso-text" maxLength={60_000} value={content} onChange={(e) => updateContent(e.target.value)} />
                  </label>
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-criso-faint">{content.length.toLocaleString("pt-BR")}/60.000 caracteres</p>
                    <Button variant="primary" size="compact" onClick={() => void renderPreview()} disabled={!content.trim()}><Eye size={15} />Atualizar prévia</Button>
                  </div>
                </div>
              ) : (
                <ol className="h-full list-decimal space-y-1.5 overflow-auto p-4 pl-9 text-sm">
                  {sources.map((s, i) => <li key={`${s.url}-${i}`}><a href={s.url} target="_blank" rel="noreferrer" className="text-criso-link underline decoration-criso-line underline-offset-2 hover:decoration-criso-accent">{s.title}</a></li>)}
                </ol>
              )}
            </div>
          </Card>
        </div>
      ) : (
        <div className="mx-auto max-w-xl space-y-4">
          <Card as="section" className="p-4">
            <h2 className="text-sm font-semibold">Converter arquivo</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-criso-muted">Formato
                <select className="mt-1 w-full rounded-[var(--ds-radius-control)] border border-criso-line bg-criso-bg px-3 py-2 text-criso-text outline-none focus:border-criso-accent focus:ring-2 focus:ring-criso-accent/20" value={format} onChange={(e) => setFormat(e.target.value as Format)}>
                  <option value="md">Markdown (.md)</option><option value="txt">Texto (.txt)</option><option value="csv">CSV (.csv)</option><option value="json">JSON (.json)</option><option value="pdf">PDF (.pdf)</option><option value="docx">Word (.docx)</option><option value="xlsx">Excel (.xlsx)</option><option value="pptx">PowerPoint (.pptx)</option>
                </select>
              </label>
              <label className="text-xs font-medium text-criso-muted">Nome do arquivo
                <Input className="mt-1 px-3 py-2 text-criso-text" maxLength={80} value={manualName} onChange={(e) => setManualName(e.target.value)} />
              </label>
            </div>
            <label className="mt-3 block text-xs font-medium text-criso-muted">Conteúdo
              <Textarea className="mt-1 min-h-44 px-3 py-2 font-mono text-criso-text" maxLength={1_000_000} value={manualContent} onChange={(e) => setManualContent(e.target.value)} placeholder="Cole aqui o texto ou os dados…" />
            </label>
            <Button variant="primary" className="mt-4" onClick={() => void exportManual()} disabled={!manualContent.trim() || manualBusy}>
              {manualBusy ? <LoaderCircle className="animate-spin" size={16} /> : <Download size={16} />}Criar e baixar
            </Button>
          </Card>
          <History actions={actions} onRefresh={() => void refresh()} />
        </div>
      )}
    </div>
  </main>;
}

export default function ActionsPage() { return <AuthGuard dark><ActionsWorkspace /></AuthGuard>; }
