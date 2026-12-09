"use client";

import { AlertCircle, Download, ExternalLink, FileText } from "lucide-react";
import type { PdfArtifact } from "@/lib/types";
import { Mascot } from "./Mascot";

const STEPS = ["Pesquisando fontes", "Redigindo o conteúdo", "Montando o PDF"];
const fileName = (title: string) => (title.replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 80) || "documento-crisoverde") + ".pdf";

/** PDF dentro da conversa: progresso com o mascote, depois prévia horizontal com baixar/abrir. */
export function PdfCard({ pdf }: { pdf: PdfArtifact }) {
  if (pdf.status === "working") {
    return (
      <div role="status" aria-live="polite" className="flex max-w-md items-center gap-4 rounded-2xl border border-criso-line bg-criso-surface p-4">
        <Mascot size={56} decorative animated className="shrink-0" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{STEPS[pdf.phase]}…</p>
          <div className="mt-2 flex gap-1.5" aria-hidden="true">
            {STEPS.map((step, i) => (
              <span key={step} className={`h-1 flex-1 rounded-full ${i <= pdf.phase ? "bg-criso-accent" : "bg-criso-line"} ${i === pdf.phase ? "animate-pulse" : ""}`} />
            ))}
          </div>
          <p className="mt-2 text-xs text-criso-muted">Isso pode levar alguns segundos.</p>
        </div>
      </div>
    );
  }

  if (pdf.status === "error") {
    return (
      <div role="alert" className="flex max-w-md items-start gap-3 rounded-xl border border-criso-danger/30 bg-criso-danger/5 px-4 py-3">
        <AlertCircle size={18} className="mt-0.5 shrink-0 text-criso-danger" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm font-medium">Não consegui gerar o PDF</p>
          <p className="mt-0.5 text-sm text-criso-muted">{pdf.error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-criso-line bg-criso-surface">
      <div className="flex items-center gap-3 border-b border-criso-line px-4 py-3">
        <FileText size={18} className="shrink-0 text-criso-accent" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{pdf.title}</p>
          <p className="text-xs text-criso-muted">PDF · A4 horizontal</p>
        </div>
      </div>
      <iframe title={`Prévia do PDF: ${pdf.title}`} src={`${pdf.url}#toolbar=0&navpanes=0&view=Fit`} className="block aspect-[297/210] w-full border-0 bg-neutral-300" />
      <div className="flex flex-wrap items-center gap-2 px-4 py-3">
        <a href={pdf.url} download={fileName(pdf.title)} className="inline-flex items-center gap-1.5 rounded-full bg-criso-accent px-4 py-2 text-sm font-semibold text-criso-primary-fg hover:opacity-90"><Download size={15} aria-hidden="true" />Baixar PDF</a>
        <a href={pdf.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full border border-criso-line px-4 py-2 text-sm font-medium hover:border-criso-accent hover:text-criso-link"><ExternalLink size={15} aria-hidden="true" />Abrir</a>
      </div>
    </div>
  );
}
