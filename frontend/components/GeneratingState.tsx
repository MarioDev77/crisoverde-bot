"use client";

import { Check } from "lucide-react";
import { FuturisticLoader } from "@/components/FuturisticLoader";
import { Mascot } from "@/components/chat/Mascot";

/** Mascote animado + etapas, usado enquanto a CRISO.AI gera ou monta um PDF. */
export function GeneratingState({ steps, phase, className = "" }: { steps: string[]; phase: number; className?: string }) {
  const current = Math.min(Math.max(phase, 0), steps.length - 1);
  return (
    <div role="status" aria-live="polite" className={`flex h-full min-h-[300px] flex-col items-center justify-center gap-5 px-6 py-8 text-center ${className}`}>
      <div className="criso-gen-halo">
        <span className="criso-gen-ring criso-gen-ring--a" aria-hidden="true" />
        <span className="criso-gen-ring criso-gen-ring--b" aria-hidden="true" />
        <span className="criso-gen-scan" aria-hidden="true" />
        <Mascot size={84} decorative animated />
      </div>
      <div>
        <p className="text-base font-semibold">{steps[current]}…</p>
        <p className="mt-1 text-sm text-criso-muted">Isso pode levar alguns segundos.</p>
        <div className="mx-auto mt-3 flex w-56 gap-1.5" aria-hidden="true">
          {steps.map((step, i) => (
            <span key={step} className={`h-1 flex-1 rounded-full ${i < current ? "bg-criso-accent" : i === current ? "criso-energy" : "bg-criso-line"}`} />
          ))}
        </div>
      </div>
      <ol className="w-full max-w-xs space-y-2.5 text-left text-sm">
        {steps.map((step, i) => (
          <li key={step} className={`flex items-center gap-3 ${i > current ? "text-criso-faint" : i === current ? "text-criso-text" : "text-criso-muted"}`}>
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${i < current ? "border-criso-accent bg-criso-accent text-criso-primary-fg" : i === current ? "border-criso-accent" : "border-criso-line"}`}>
              {i < current ? <Check size={12} strokeWidth={3} /> : i === current ? <FuturisticLoader variant="think" size={16} /> : null}
            </span>
            {step}
          </li>
        ))}
      </ol>
    </div>
  );
}
