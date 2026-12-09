"use client";

import { AlertCircle, Download, ExternalLink, X } from "lucide-react";
import { GeneratingState } from "@/components/GeneratingState";
import type { PdfArtifact } from "@/lib/types";
import { PDF_STEPS, pdfFileName } from "./PdfCard";

/** Painel à direita (tela dividida): mostra o PDF em tamanho grande, com baixar e abrir. Em telas menores cobre a tela toda. */
export function PdfPanel({ pdf, onClose }: { pdf: PdfArtifact; onClose: () => void }) {
  const ready = pdf.status === "ready" && !!pdf.url;
  return (
    <aside aria-label="Prévia do PDF" className="animate-criso-pop fixed inset-0 z-40 flex min-w-0 flex-col bg-criso-bg pt-[env(safe-area-inset-top)] xl:static xl:z-auto xl:w-[min(46%,760px)] xl:shrink-0 xl:border-l xl:border-criso-line xl:pt-0">
      <header className="flex shrink-0 items-center gap-2 border-b border-criso-line px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold">{pdf.title || "Novo PDF"}</h2>
          <p className="text-xs text-criso-muted">{pdf.status === "working" ? "Gerando…" : pdf.status === "error" ? "Não foi possível gerar" : "PDF · A4 horizontal"}</p>
        </div>
        {ready && (
          <>
            <a href={pdf.url} download={pdfFileName(pdf.title)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-criso-accent px-4 text-sm font-semibold text-criso-primary-fg hover:opacity-90"><Download size={15} aria-hidden="true" />Baixar</a>
            <a href={pdf.url} target="_blank" rel="noopener noreferrer" aria-label="Abrir em nova aba" title="Abrir em nova aba" className="flex h-9 w-9 items-center justify-center rounded-full text-criso-muted hover:bg-criso-raised hover:text-criso-text"><ExternalLink size={17} aria-hidden="true" /></a>
          </>
        )}
        <button onClick={onClose} aria-label="Fechar painel" title="Fechar" className="flex h-9 w-9 items-center justify-center rounded-full text-criso-muted hover:bg-criso-raised hover:text-criso-text"><X size={18} aria-hidden="true" /></button>
      </header>
      <div className="relative min-h-0 flex-1">
        {pdf.status === "working" ? (
          <GeneratingState steps={PDF_STEPS} phase={pdf.phase} />
        ) : pdf.status === "error" ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-8 text-center">
            <AlertCircle size={22} className="text-criso-danger" aria-hidden="true" />
            <p className="text-sm font-medium">Não consegui gerar o PDF</p>
            <p className="max-w-sm text-sm text-criso-muted">{pdf.error}</p>
          </div>
        ) : (
          <iframe title={`PDF: ${pdf.title}`} src={`${pdf.url}#view=FitH&navpanes=0`} className="absolute inset-0 h-full w-full border-0 bg-neutral-300" />
        )}
      </div>
    </aside>
  );
}
