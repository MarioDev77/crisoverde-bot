"use client";

import { Check, LoaderCircle } from "lucide-react";
import { Mascot } from "@/components/chat/Mascot";

/** Mascote animado + etapas, usado enquanto a CRISO.AI gera ou monta um PDF. */
export function GeneratingState({ steps, phase, className = "" }: { steps: string[]; phase: number; className?: string }) {
  const current = Math.min(Math.max(phase, 0), steps.length - 1);
  return (
    <div role="status" aria-live="polite" className={`flex h-full min-h-[300px] flex-col items-center justify-center gap-5 px-6 py-8 text-center ${className}`}>
      <div className="criso-gen-halo"><Mascot size={84} decorative animated /></div>
      <div>
        <p className="text-base font-semibold">{steps[current]}…</p>
        <p className="mt-1 text-sm text-criso-muted">Isso pode levar alguns segundos.</p>
      </div>
      <ol className="w-full max-w-xs space-y-2.5 text-left text-sm">
        {steps.map((step, i) => (
          <li key={step} className={`flex items-center gap-3 ${i > current ? "text-criso-faint" : i === current ? "text-criso-text" : "text-criso-muted"}`}>
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${i < current ? "border-criso-accent bg-criso-accent text-criso-primary-fg" : i === current ? "border-criso-accent" : "border-criso-line"}`}>
              {i < current ? <Check size={12} strokeWidth={3} /> : i === current ? <LoaderCircle size={12} className="animate-spin text-criso-accent" /> : null}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </div>
  );
}
