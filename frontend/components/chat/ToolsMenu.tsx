"use client";

import { useRef, useState } from "react";
import { Check, ChevronDown, Globe, SlidersHorizontal } from "lucide-react";
import { useDismiss } from "@/hooks/useDismiss";
import type { ChatMode } from "@/hooks/useChat";

export const MODE_INFO: Record<ChatMode, { label: string; desc: string }> = {
  auto: { label: "Automático", desc: "A CRISO.AI escolhe o jeito de responder pelo assunto da pergunta." },
  developer: { label: "Desenvolvedor", desc: "Foco técnico: causa provável do erro, correções seguras, código e comandos." },
  teacher: { label: "Professor", desc: "Explica passo a passo, em linguagem simples, com exemplos." },
  sustainability: { label: "Socioambiental", desc: "Prioriza sustentabilidade e impacto ambiental, separando fatos de estimativas." },
  qa: { label: "Perguntas e respostas", desc: "A CRISO.AI faz uma pergunta por vez e corrige suas respostas." },
  challenge: { label: "Desafio ambiental", desc: "Propõe uma missão prática, segura e simples." },
  steps: { label: "Passo a passo", desc: "Explica o assunto em etapas curtas, com exemplos." },
  exercises: { label: "Exercícios", desc: "Cria exercícios e corrige com explicação." },
  activities: { label: "Atividades", desc: "Sugere atividades para casa, escola ou comunidade." },
  resources: { label: "Conteúdos", desc: "Recomenda onde aprender, sem inventar fontes." },
  pdf: { label: "Gerar PDF", desc: "Descreva o tema e, se quiser, o estilo e a cor (ex.: “executivo, azul”). O PDF aparece aqui na conversa." },
};

const RESPONSE_MODES: ChatMode[] = ["auto", "developer", "teacher", "sustainability"];
const LEARNING_MODES: ChatMode[] = ["qa", "challenge", "steps", "exercises", "activities", "resources"];
const DOCUMENT_MODES: ChatMode[] = ["pdf"];

interface Props {
  mode: ChatMode;
  onChange: (m: ChatMode) => void;
  searchEnabled: boolean;
}

/** Botão "Ferramentas": modo de resposta + estado da pesquisa na internet. */
export function ToolsMenu({ mode, onChange, searchEnabled }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  const custom = mode !== "auto";

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Ferramentas"
        className={`inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[13px] transition-colors hover:bg-criso-raised sm:px-3 ${
          custom ? "text-criso-link" : "text-criso-muted hover:text-criso-text"
        }`}
      >
        <SlidersHorizontal size={16} strokeWidth={1.75} />
        <span className={custom ? "" : "hidden sm:inline"}>{custom ? MODE_INFO[mode].label : "Ferramentas"}</span>
        <ChevronDown size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Ferramentas"
          className="animate-criso-pop criso-scroll absolute bottom-full left-0 z-50 mb-2 max-h-[min(28rem,60dvh)] w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-criso-line bg-criso-surface p-1.5 shadow-lg"
        >
          {[
            { title: "Modo de resposta", modes: RESPONSE_MODES },
            { title: "Documentos", modes: DOCUMENT_MODES },
            { title: "Aprendizagem", modes: LEARNING_MODES },
          ].map((g, gi) => (
            <div key={g.title} role="group" aria-label={g.title}>
              {gi > 0 && <div className="my-1 h-px bg-criso-line" />}
              <p className="px-2.5 pb-1 pt-1.5 text-xs font-medium text-criso-muted">{g.title}</p>
              {g.modes.map((k) => (
                <button
                  key={k}
                  role="menuitemradio"
                  aria-checked={mode === k}
                  onClick={() => {
                    onChange(k);
                    setOpen(false);
                  }}
                  className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-criso-raised"
                >
                  <span className="mt-0.5 w-4 shrink-0 text-criso-accent">{mode === k && <Check size={16} />}</span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium">{MODE_INFO[k].label}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-criso-muted">{MODE_INFO[k].desc}</span>
                  </span>
                </button>
              ))}
            </div>
          ))}
          <div className="my-1 h-px bg-criso-line" />
          <p className="flex items-start gap-2.5 px-2.5 py-2 text-xs leading-snug text-criso-muted">
            <Globe size={16} className="mt-px shrink-0" aria-hidden="true" />
            <span>
              <span className="block text-sm font-medium text-criso-text">Pesquisa na internet</span>
              {searchEnabled ? "Ativa: a CRISO.AI pesquisa sozinha quando a pergunta precisa de dados atuais." : "Não está configurada neste servidor."}
            </span>
          </p>
        </div>
      )}
    </div>
  );
}
