"use client";

import { AlertCircle, Download, FileText } from "lucide-react";
import type { PdfArtifact } from "@/lib/types";
import { Mascot } from "./Mascot";
import { FuturisticLoader } from "@/components/FuturisticLoader";

export const PDF_STEPS = ["Pesquisando fontes", "Redigindo o conteúdo", "Montando o PDF"];
export const pdfFileName = (title: string) => (title.replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 80) || "documento-crisoverde") + ".pdf";

/** Cartão compacto na conversa: o PDF em si abre no painel ao lado. */
export function PdfCard({ pdf, open, onOpen }: { pdf: PdfArtifact; open: boolean; onOpen: () => void }) {
  if (pdf.status === "working") {
    return (
      <button type="button" onClick={onOpen} aria-label="Ver o PDF sendo gerado" className="flex w-full max-w-md items-center gap-3.5 rounded-2xl border border-criso-line bg-criso-surface p-3.5 text-left transition-colors hover:border-criso-accent/60">
        <Mascot size={40} decorative animated className="shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{PDF_STEPS[pdf.phase]}…</span>
          <span className="mt-2 flex gap-1.5" aria-hidden="true">
            {PDF_STEPS.map((step, i) => (
              <span key={step} className={`h-1 flex-1 rounded-full ${i < pdf.phase ? "bg-criso-accent" : i === pdf.phase ? "" : "bg-criso-line"} ${i === pdf.phase ? "criso-energy" : ""}`} />
            ))}
          </span>
        </span>
        <FuturisticLoader variant="build" size={24} className="shrink-0" />
      </button>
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
    <div className={`flex w-full max-w-md items-center gap-1 rounded-2xl border bg-criso-surface transition-colors ${open ? "border-criso-accent/60" : "border-criso-line hover:border-criso-accent/60"}`}>
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3.5 p-3.5 text-left">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-criso-accent/15 text-criso-accent"><FileText size={20} aria-hidden="true" /></span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{pdf.title}</span>
          <span className="block text-xs text-criso-muted">PDF · A4 horizontal · {open ? "aberto ao lado" : "clique para abrir"}</span>
        </span>
      </button>
      <a href={pdf.url} download={pdfFileName(pdf.title)} aria-label="Baixar PDF" title="Baixar PDF" className="mr-2.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text"><Download size={17} aria-hidden="true" /></a>
    </div>
  );
}
