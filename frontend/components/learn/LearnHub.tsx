"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, BookOpenCheck, Compass, FileQuestion, GraduationCap, Leaf, ListChecks, MessagesSquare, Puzzle, X } from "lucide-react";
import {
  LEARNING_TOOLS,
  LEVELS,
  QUIZ_COUNTS,
  SUGGESTED_TOPICS,
  TOPIC_MAX,
  isValidTopic,
  normalizeTopic,
  type LearningMode,
  type LearningTool,
  type LearningToolId,
} from "@/lib/learning";
import type { QuizLevel, QuizRequest } from "@/lib/quiz";

interface Props {
  open: boolean;
  onClose: () => void;
  onStartQuiz: (req: QuizRequest) => void;
  onStartTool: (mode: LearningMode, topic: string, level: QuizLevel) => void;
  /** O chat está respondendo: as ferramentas que usam o chat esperam. */
  chatBusy: boolean;
}

const ICONS: Record<LearningToolId, typeof Leaf> = {
  quiz: FileQuestion,
  qa: MessagesSquare,
  challenge: Leaf,
  steps: ListChecks,
  exercises: BookOpenCheck,
  activities: Puzzle,
  resources: Compass,
};

/**
 * Menu "Aprender com a CRISO.AI": escolhe o recurso (quiz, perguntas e respostas, desafio, passo a passo,
 * exercícios, atividades, conteúdos), o tema e o nível. Bottom sheet no celular, janela no computador.
 */
export function LearnHub({ open, onClose, onStartQuiz, onStartTool, chatBusy }: Props) {
  const [toolId, setToolId] = useState<LearningToolId | null>(null);
  const [topic, setTopic] = useState("");
  const [level, setLevel] = useState<QuizLevel>("iniciante");
  const [count, setCount] = useState(5);
  const [aboutCriso, setAboutCriso] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const topicRef = useRef<HTMLInputElement>(null);

  const tool = LEARNING_TOOLS.find((t) => t.id === toolId) ?? null;

  useEffect(() => {
    if (!open) return;
    setToolId(null);
    setAboutCriso(false);
    closeRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (tool) requestAnimationFrame(() => topicRef.current?.focus());
  }, [tool]);

  if (!open) return null;

  const topicOk = isValidTopic(topic);
  const isQuiz = tool?.id === "quiz";
  const canStart = !!tool && (aboutCriso && isQuiz ? true : topicOk) && (isQuiz || !chatBusy);

  function submit() {
    if (!tool || !canStart) return;
    if (isQuiz) {
      onStartQuiz(aboutCriso ? { source: "crisoverde", level, count } : { source: "general", topic: normalizeTopic(topic), level, count });
    } else if (tool.mode) {
      onStartTool(tool.mode, topic, level);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Aprender com a CRISO.AI"
        className="animate-criso-in flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-criso-line bg-criso-surface shadow-xl sm:max-w-2xl sm:rounded-2xl"
      >
        <header className="flex items-center gap-2 border-b border-criso-line px-4 py-3 sm:px-5">
          {tool ? (
            <button onClick={() => setToolId(null)} aria-label="Voltar para os recursos" className="-ml-1 rounded-lg p-2 text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text">
              <ArrowLeft size={18} />
            </button>
          ) : (
            <GraduationCap size={20} className="text-criso-accent" aria-hidden="true" />
          )}
          <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold">{tool ? tool.label : "Aprender com a CRISO.AI"}</h2>
          <button ref={closeRef} onClick={onClose} aria-label="Fechar" className="rounded-lg p-2 text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text">
            <X size={18} />
          </button>
        </header>

        <div className="criso-scroll min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
          {!tool && (
            <>
              <p className="mb-4 text-sm text-criso-muted">Escolha como quer aprender sobre sustentabilidade e meio ambiente.</p>
              <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {LEARNING_TOOLS.map((t) => (
                  <li key={t.id}>
                    <ToolTile tool={t} onPick={() => setToolId(t.id)} />
                  </li>
                ))}
              </ul>
            </>
          )}

          {tool && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
              className="space-y-5"
            >
              <p className="text-sm text-criso-muted">{tool.desc}</p>

              {isQuiz && (
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-criso-line px-3.5 py-3 text-sm transition-colors hover:bg-criso-raised">
                  <input type="checkbox" checked={aboutCriso} onChange={(e) => setAboutCriso(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[rgb(var(--c-accent))]" />
                  <span>
                    <span className="block font-medium">Quiz sobre a Crisoverde</span>
                    <span className="mt-0.5 block text-xs text-criso-muted">Usa só informações oficiais que a CRISO.AI tem sobre o projeto. Se faltar informação, faz menos perguntas.</span>
                  </span>
                </label>
              )}

              {!(isQuiz && aboutCriso) && (
                <div>
                  <label htmlFor="learn-topic" className="text-sm font-medium">
                    Sobre qual assunto?
                  </label>
                  <input
                    id="learn-topic"
                    ref={topicRef}
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    maxLength={TOPIC_MAX}
                    placeholder="Ex.: compostagem, energia solar…"
                    autoComplete="off"
                    className="mt-1.5 h-11 w-full rounded-xl border border-criso-line bg-criso-bg px-3.5 text-[15px] outline-none transition-colors placeholder:text-criso-faint focus:border-criso-accent"
                  />
                  <div className="mt-2.5 flex flex-wrap gap-1.5" role="group" aria-label="Sugestões de assunto">
                    {SUGGESTED_TOPICS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setTopic(s)}
                        aria-pressed={topic === s}
                        className={`rounded-full border px-3 py-1.5 text-[13px] transition-colors ${topic === s ? "border-criso-accent bg-criso-soft text-criso-link" : "border-criso-line text-criso-muted hover:border-criso-accent hover:text-criso-text"}`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <Segmented label="Seu nível" value={level} onChange={(v) => setLevel(v as QuizLevel)} options={LEVELS.map((l) => ({ value: l.id, label: l.label }))} />
              {isQuiz && <Segmented label="Número de perguntas" value={String(count)} onChange={(v) => setCount(parseInt(v, 10))} options={QUIZ_COUNTS.map((c) => ({ value: String(c), label: String(c) }))} />}

              {!isQuiz && chatBusy && <p className="text-xs text-criso-muted">A CRISO.AI está respondendo agora. Espere terminar para começar.</p>}
              {tool.id === "resources" && <p className="text-xs text-criso-muted">Dica: com a pesquisa na internet ativa, a CRISO.AI mostra as fontes consultadas. Confira sempre os links no site oficial.</p>}

              <button
                type="submit"
                disabled={!canStart}
                className="h-11 w-full rounded-full bg-criso-primary text-sm font-semibold text-criso-primary-fg transition-colors hover:bg-criso-primary-hover disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto sm:px-8"
              >
                {tool.action}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function ToolTile({ tool, onPick }: { tool: LearningTool; onPick: () => void }) {
  const Icon = ICONS[tool.id];
  return (
    <button onClick={onPick} className="flex h-full w-full items-start gap-3 rounded-xl border border-criso-line px-3.5 py-3 text-left transition-colors hover:border-criso-accent hover:bg-criso-raised">
      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-criso-soft text-criso-link">
        <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-[15px] font-medium">{tool.label}</span>
        <span className="mt-0.5 block text-xs leading-snug text-criso-muted">{tool.desc}</span>
      </span>
    </button>
  );
}

function Segmented({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <fieldset>
      <legend className="text-sm font-medium">{label}</legend>
      <div className="mt-1.5 inline-flex w-full rounded-xl border border-criso-line p-1 sm:w-auto" role="radiogroup">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={value === o.value}
            onClick={() => onChange(o.value)}
            className={`flex-1 rounded-lg px-3.5 py-1.5 text-sm transition-colors sm:flex-none ${value === o.value ? "bg-criso-primary text-criso-primary-fg" : "text-criso-muted hover:text-criso-text"}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
