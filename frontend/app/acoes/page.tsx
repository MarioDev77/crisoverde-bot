"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Eye, FileText, LoaderCircle, RefreshCw, Search, Sparkles } from "lucide-react";
import { AuthGuard } from "@/components/AuthGuard";
import { api } from "@/lib/api";

type Format = "md" | "txt" | "csv" | "json" | "pdf" | "docx" | "xlsx" | "pptx";
type ActionRow = { action: string; status: "completed" | "failed"; createdAt: string };
type Source = { title: string; url: string };

const inputClass = "mt-1.5 w-full rounded-xl border border-criso-line bg-criso-bg px-3 py-2.5 text-sm outline-none focus:border-criso-accent";
const buttonClass = "inline-flex items-center justify-center gap-2 rounded-xl bg-criso-primary px-4 py-2.5 text-sm font-semibold text-criso-primary-fg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50";

function ActionsWorkspace() {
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
  const [previewBusy, setPreviewBusy] = useState(false);
  const [manualBusy, setManualBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = () => api.get<{ actions: ActionRow[] }>("/actions/history").then((data) => setActions(data.actions)).catch(() => {});
  useEffect(() => { void refresh(); }, []);
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  function clearPreview() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl("");
  }

  async function renderPreview(nextTitle = title, nextContent = content) {
    if (!nextContent.trim() || previewBusy) return;
    setPreviewBusy(true); setError(""); setNotice(""); clearPreview();
    try {
      const blob = await api.file("/actions/preview", { title: nextTitle, content: nextContent });
      setPreviewUrl(URL.createObjectURL(blob));
      setNotice("Prévia atualizada. Revise o documento antes de baixar.");
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível montar a prévia PDF."); }
    finally { setPreviewBusy(false); }
  }

  async function createDocument() {
    if (!prompt.trim() || busy) return;
    setBusy(true); setError(""); setNotice(""); clearPreview();
    try {
      const draft = await api.post<{ title: string; content: string; sources: Source[] }>("/actions/draft", { prompt, title });
      setTitle(draft.title);
      setContent(draft.content);
      setSources(draft.sources ?? []);
      setNotice("Pesquisa concluída. Vou montar a prévia do PDF para você revisar.");
      await renderPreview(draft.title, draft.content);
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível pesquisar e criar o documento."); }
    finally { setBusy(false); void refresh(); }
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
    link.download = `${(title.replace(/[^\p{L}\p{N}._-]/gu, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 80) || "relatorio-crisoverde")}.pdf`;
    document.body.appendChild(link); link.click(); link.remove();
  }

  function updateContent(value: string) {
    setContent(value); clearPreview();
  }

  return <main className="min-h-screen bg-criso-bg text-criso-text">
    <header className="border-b border-criso-line bg-criso-panel/80 px-5 py-4">
      <div className="mx-auto flex max-w-7xl items-center gap-4">
        <Link href="/chat" aria-label="Voltar ao chat" className="rounded-xl p-2 hover:bg-criso-raised"><ArrowLeft size={18}/></Link>
        <div><p className="text-xs text-criso-muted">CRISO.AI · ferramentas</p><h1 className="text-xl font-semibold">Central de Ações</h1></div>
      </div>
    </header>

    <div className="mx-auto grid max-w-7xl gap-6 p-5 xl:grid-cols-[minmax(0,1fr)_310px]">
      <div className="space-y-6">
        <section className="rounded-2xl border border-criso-line bg-criso-panel p-5 shadow-sm sm:p-7">
          <div className="flex items-start gap-3"><span className="rounded-xl bg-criso-soft p-2.5 text-criso-accent"><Sparkles size={20}/></span><div><h2 className="text-lg font-semibold">Crie um documento com pesquisa</h2><p className="mt-1 text-sm leading-relaxed text-criso-muted">Descreva o tema e o que você precisa. A CRISO.AI pesquisa fontes, redige o material e monta um PDF diagramado para você revisar.</p></div></div>
          <div className="mt-6 grid gap-4 sm:grid-cols-[minmax(0,1fr)_280px]">
            <label className="text-sm font-medium">O que o documento deve abordar?<textarea className={`${inputClass} min-h-28 resize-y leading-relaxed`} maxLength={700} value={prompt} onChange={(e)=>setPrompt(e.target.value)} placeholder="Ex.: Crie um relatório introdutório sobre o mundo socioambiental, explicando justiça ambiental, mudanças climáticas, impactos nas comunidades e propostas de ação no Brasil. Inclua dados atuais e recomendações práticas." /></label>
            <div className="space-y-4"><label className="block text-sm font-medium">Título do material<input className={inputClass} maxLength={140} value={title} onChange={(e)=>setTitle(e.target.value)} placeholder="Relatório socioambiental" /></label><div className="rounded-xl border border-criso-line bg-criso-bg p-3 text-xs leading-relaxed text-criso-muted">A pesquisa atual depende de SEARCH_PROVIDER e SEARCH_API_KEY no backend. As fontes usadas aparecem no documento e abaixo da edição.</div></div>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-criso-muted">{prompt.length}/700 caracteres · a geração pode levar alguns segundos</p><button className={buttonClass} onClick={()=>void createDocument()} disabled={!prompt.trim()||busy}><span>{busy?<LoaderCircle className="animate-spin" size={17}/>:<Search size={17}/>}</span>{busy?"Pesquisando e redigindo…":"Pesquisar e criar PDF"}</button></div>
        </section>

        {!!content && <section className="rounded-2xl border border-criso-line bg-criso-panel p-5 shadow-sm sm:p-7">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Revise e edite o documento</h2><p className="mt-1 text-sm text-criso-muted">Edite o texto abaixo. Ao alterar o conteúdo, atualize a prévia antes de baixar.</p></div><button className={buttonClass} onClick={()=>void renderPreview()} disabled={!content.trim()||previewBusy}>{previewBusy?<LoaderCircle className="animate-spin" size={17}/>:<Eye size={17}/>}Atualizar prévia</button></div>
          <label className="mt-5 block text-sm font-medium">Título do PDF<input className={inputClass} maxLength={140} value={title} onChange={(e)=>{setTitle(e.target.value);clearPreview();}} /></label>
          <label className="mt-4 block text-sm font-medium">Conteúdo editável<textarea className={`${inputClass} min-h-[360px] resize-y font-mono text-xs leading-relaxed`} maxLength={60_000} value={content} onChange={(e)=>updateContent(e.target.value)} /></label>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-criso-muted">{content.length.toLocaleString("pt-BR")}/60.000 caracteres · {sources.length} fontes consultadas</p><button className={buttonClass} onClick={downloadPreview} disabled={!previewUrl}><Download size={17}/>Baixar PDF</button></div>
          {sources.length>0&&<div className="mt-5 rounded-xl border border-criso-line bg-criso-bg p-4"><h3 className="text-sm font-semibold">Fontes consultadas</h3><ol className="mt-2 list-decimal space-y-1 pl-5 text-xs text-criso-muted">{sources.map((source,i)=><li key={`${source.url}-${i}`}><a href={source.url} target="_blank" rel="noreferrer" className="underline decoration-criso-line underline-offset-2 hover:text-criso-accent">{source.title}</a></li>)}</ol></div>}
        </section>}

        {(previewUrl||previewBusy)&&<section className="overflow-hidden rounded-2xl border border-criso-line bg-criso-panel shadow-sm"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-criso-line px-5 py-3"><div><h2 className="font-semibold">Prévia do PDF</h2><p className="text-xs text-criso-muted">Esta visualização corresponde ao arquivo que será baixado.</p></div>{previewUrl&&<button className={buttonClass} onClick={downloadPreview}><Download size={16}/>Baixar PDF</button>}</div><div className="relative h-[70vh] min-h-[480px] bg-neutral-200">{previewBusy&&<div className="absolute inset-0 z-10 flex items-center justify-center bg-criso-panel/80"><span className="flex items-center gap-2 rounded-xl bg-criso-panel p-4 text-sm"><LoaderCircle className="animate-spin" size={18}/>Montando páginas e ilustrações…</span></div>}{previewUrl&&<iframe title={`Prévia do PDF: ${title}`} src={previewUrl} className="h-full w-full border-0" />}</div></section>}

        <details className="rounded-2xl border border-criso-line bg-criso-panel p-5 shadow-sm"><summary className="flex cursor-pointer list-none items-center gap-3 font-semibold"><FileText size={18} className="text-criso-accent"/>Exportar conteúdo que já está pronto</summary><p className="mt-3 text-sm text-criso-muted">Use esta opção para converter um texto ou dados que você já escreveu. Ela não pesquisa nem cria conteúdo com IA.</p><div className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-sm font-medium">Formato<select className={inputClass} value={format} onChange={(e)=>setFormat(e.target.value as Format)}><option value="md">Markdown (.md)</option><option value="txt">Texto simples (.txt)</option><option value="csv">CSV (.csv)</option><option value="json">JSON (.json)</option><option value="pdf">PDF (.pdf)</option><option value="docx">Word (.docx)</option><option value="xlsx">Excel (.xlsx)</option><option value="pptx">PowerPoint (.pptx)</option></select></label><label className="text-sm font-medium">Nome do arquivo<input className={inputClass} maxLength={80} value={manualName} onChange={(e)=>setManualName(e.target.value)} /></label></div><label className="mt-4 block text-sm font-medium">Texto ou dados<textarea className={`${inputClass} min-h-36 font-mono text-xs`} maxLength={1_000_000} value={manualContent} onChange={(e)=>setManualContent(e.target.value)} placeholder="Cole aqui o conteúdo que deseja converter…" /></label><div className="mt-3 flex justify-end"><button className={buttonClass} onClick={()=>void exportManual()} disabled={!manualContent.trim()||manualBusy}>{manualBusy?<LoaderCircle className="animate-spin" size={17}/>:<Download size={17}/>}Criar e baixar</button></div></details>
        {(error||notice)&&<p role={error?"alert":"status"} className={`rounded-xl p-3 text-sm ${error?"bg-red-500/10 text-red-600":"bg-criso-soft text-criso-text"}`}>{error||notice}</p>}
      </div>

      <aside className="h-fit rounded-2xl border border-criso-line bg-criso-panel p-5">
        <div className="flex items-center justify-between"><div><h2 className="font-semibold">Atividades recentes</h2><p className="mt-1 text-xs text-criso-muted">Operações feitas nesta conta</p></div><button onClick={()=>void refresh()} aria-label="Atualizar histórico" className="rounded-lg p-2 hover:bg-criso-raised"><RefreshCw size={16}/></button></div>
        <ul className="mt-4 divide-y divide-criso-line">{actions.map((action,i)=><li key={`${action.createdAt}-${i}`} className="py-3"><p className="text-sm">{action.action.replace(/^export_/,"Exportar arquivo ").replace("create_researched_document","Criar documento pesquisado").replace("preview_researched_pdf","Prévia PDF").toUpperCase()}</p><p className="mt-1 text-xs text-criso-muted">{action.status === "completed" ? "Concluído" : "Falhou"} · {new Date(action.createdAt).toLocaleString("pt-BR")}</p></li>)}{!actions.length&&<li className="py-5 text-sm text-criso-muted">Nenhuma ação registrada ainda.</li>}</ul>
        <p className="mt-4 border-t border-criso-line pt-4 text-xs leading-relaxed text-criso-muted">Os documentos pesquisados incluem fontes e uma capa ilustrada vetorial. O texto fica editável antes de gerar novamente a prévia.</p>
      </aside>
    </div>
  </main>;
}

export default function ActionsPage() { return <AuthGuard dark><ActionsWorkspace/></AuthGuard>; }
