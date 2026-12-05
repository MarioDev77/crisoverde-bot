"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, FileText, LoaderCircle, RefreshCw } from "lucide-react";
import { AuthGuard } from "@/components/AuthGuard";
import { api } from "@/lib/api";

type Format = "md" | "txt" | "csv" | "json" | "pdf" | "docx" | "xlsx" | "pptx";
type ActionRow = { action: string; status: "completed" | "failed"; createdAt: string };

function ActionsWorkspace() {
  const [format, setFormat] = useState<Format>("md");
  const [filename, setFilename] = useState("relatorio-crisoverde");
  const [content, setContent] = useState("");
  const [actions, setActions] = useState<ActionRow[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const refresh = () => api.get<{ actions: ActionRow[] }>("/actions/history").then((data) => setActions(data.actions)).catch(() => setError("Não foi possível carregar o histórico de ações."));
  useEffect(() => { void refresh(); }, []);

  async function exportContent() {
    if (!content.trim() || busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const savedName = await api.download("/actions/export", { format, filename, content });
      setNotice(`${savedName} foi criado e baixado.`);
      await refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível criar o arquivo."); }
    finally { setBusy(false); }
  }

  return <main className="min-h-screen bg-criso-bg text-criso-text">
    <header className="border-b border-criso-line bg-criso-panel/80 px-5 py-4">
      <div className="mx-auto flex max-w-6xl items-center gap-4">
        <Link href="/chat" aria-label="Voltar ao chat" className="rounded-xl p-2 hover:bg-criso-raised"><ArrowLeft size={18}/></Link>
        <div><p className="text-xs text-criso-muted">CRISO.AI · ferramentas</p><h1 className="text-xl font-semibold">Central de Ações</h1></div>
      </div>
    </header>
    <div className="mx-auto grid max-w-6xl gap-6 p-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <section className="rounded-2xl border border-criso-line bg-criso-panel p-5 shadow-sm sm:p-7">
        <div className="flex items-start gap-3"><span className="rounded-xl bg-criso-soft p-2.5 text-criso-accent"><FileText size={20}/></span><div><h2 className="font-semibold">Exportar um arquivo</h2><p className="mt-1 text-sm text-criso-muted">Cole o conteúdo e baixe um arquivo pronto. O conteúdo é tratado como texto; nenhum código é executado.</p></div></div>
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Formato<select className="mt-1.5 w-full rounded-xl border border-criso-line bg-criso-bg px-3 py-2.5" value={format} onChange={(e)=>setFormat(e.target.value as Format)}><option value="md">Markdown (.md)</option><option value="txt">Texto simples (.txt)</option><option value="csv">CSV (.csv)</option><option value="json">JSON (.json)</option><option value="pdf">Documento PDF (.pdf)</option><option value="docx">Documento Word (.docx)</option><option value="xlsx">Planilha Excel (.xlsx)</option><option value="pptx">Apresentação PowerPoint (.pptx)</option></select></label>
          <label className="text-sm font-medium">Nome do arquivo<input className="mt-1.5 w-full rounded-xl border border-criso-line bg-criso-bg px-3 py-2.5" maxLength={80} value={filename} onChange={(e)=>setFilename(e.target.value)} /></label>
        </div>
        <label className="mt-4 block text-sm font-medium">Conteúdo<textarea className="mt-1.5 min-h-[320px] w-full resize-y rounded-xl border border-criso-line bg-criso-bg p-4 font-mono text-sm leading-relaxed" maxLength={1_000_000} value={content} onChange={(e)=>setContent(e.target.value)} placeholder={format === "csv" || format === "xlsx" ? "Nome,Quantidade\nPapel,12\nPlástico,8" : format === "json" ? '{\n  "titulo": "Relatório",\n  "itens": []\n}' : format === "pptx" ? "# Título da apresentação\n\n## Primeiro assunto\n- Ponto principal\n- Próxima ação" : "Escreva ou cole aqui o conteúdo do arquivo…"}/></label>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-criso-muted">{content.length.toLocaleString("pt-BR")} / 1.000.000 caracteres</p><button onClick={exportContent} disabled={!content.trim() || busy} className="inline-flex items-center gap-2 rounded-xl bg-criso-primary px-4 py-2.5 text-sm font-semibold text-criso-primary-fg disabled:opacity-50">{busy?<LoaderCircle className="animate-spin" size={17}/>:<Download size={17}/>}Criar e baixar</button></div>
        {error&&<p role="alert" className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-600">{error}</p>}{notice&&<p role="status" className="mt-4 rounded-lg bg-criso-soft p-3 text-sm">{notice}</p>}
      </section>
      <aside className="h-fit rounded-2xl border border-criso-line bg-criso-panel p-5">
        <div className="flex items-center justify-between"><div><h2 className="font-semibold">Atividades recentes</h2><p className="mt-1 text-xs text-criso-muted">Operações feitas nesta conta</p></div><button onClick={()=>void refresh()} aria-label="Atualizar histórico" className="rounded-lg p-2 hover:bg-criso-raised"><RefreshCw size={16}/></button></div>
        <ul className="mt-4 divide-y divide-criso-line">{actions.map((action,i)=><li key={`${action.createdAt}-${i}`} className="py-3"><p className="text-sm">{action.action.replace(/^export_/,"Exportar arquivo ").toUpperCase()}</p><p className="mt-1 text-xs text-criso-muted">{action.status === "completed" ? "Concluído" : "Falhou"} · {new Date(action.createdAt).toLocaleString("pt-BR")}</p></li>)}{!actions.length&&<li className="py-5 text-sm text-criso-muted">Nenhuma ação registrada ainda.</li>}</ul>
        <p className="mt-4 border-t border-criso-line pt-4 text-xs leading-relaxed text-criso-muted">O limite é de 1 MB de conteúdo; planilhas aceitam até 10.000 linhas e 200 colunas. As apresentações são organizadas em slides a partir de títulos Markdown e pontos iniciados por hífen.</p>
      </aside>
    </div>
  </main>;
}

export default function ActionsPage() { return <AuthGuard dark><ActionsWorkspace/></AuthGuard>; }
