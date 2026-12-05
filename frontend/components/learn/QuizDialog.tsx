"use client";

import { useEffect, useRef } from "react";
import { Check, RotateCcw, Sparkles, X } from "lucide-react";
import { OPTION_LETTERS, levelLabel, resultTier, scoreQuiz, type Quiz, type QuizRun } from "@/lib/quiz";
import type { QuizPhase } from "@/hooks/useQuiz";

interface Props {
  phase: QuizPhase;
  quiz: Quiz | null;
  run: QuizRun | null;
  topic: string;
  error: { message: string; retryable: boolean } | null;
  onSelect: (option: number) => void;
  onNext: () => void;
  onRetry: () => void;
  onClose: () => void;
  /** Gera outro quiz com o mesmo tema e nível. */
  onAgain: () => void;
  /** Volta ao menu de aprendizagem para escolher outro tema. */
  onNewTopic: () => void;
  /** Envia ao chat os erros para a CRISO.AI explicar. */
  onExplainErrors: () => void;
  chatBusy: boolean;
}

/**
 * Quiz em tela cheia no celular e em janela no computador: pergunta, alternativas, feedback com
 * explicação a cada resposta e resultado final com revisão. Acessível: teclado (A–D ou 1–4 e Enter),
 * leitor de tela (feedback anunciado) e o certo/errado nunca depende só da cor.
 */
export function QuizDialog(p: Props) {
  const open = p.phase !== "idle";
  const nextRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const finished = !!p.run?.finished;
  const revealed = !!p.run?.revealed;
  const index = p.run?.index ?? 0;

  // Esc fecha; A–D / 1–4 escolhem; Enter avança depois do feedback.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        p.onClose();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || p.phase !== "playing" || !p.quiz || !p.run || p.run.finished) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      const q = p.quiz.questions[p.run.index];
      const k = e.key.toUpperCase();
      const byLetter = OPTION_LETTERS.indexOf(k);
      const byNumber = /^[1-9]$/.test(k) ? parseInt(k, 10) - 1 : -1;
      const choice = byLetter >= 0 ? byLetter : byNumber;
      if (!p.run.revealed && choice >= 0 && choice < q.options.length) {
        e.preventDefault();
        p.onSelect(choice);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, p]);

  // Foco: título da pergunta ao trocar de pergunta; botão "Próxima" depois do feedback.
  useEffect(() => {
    if (!open || p.phase !== "playing") return;
    if (revealed) nextRef.current?.focus();
    else titleRef.current?.focus();
  }, [open, p.phase, index, revealed, finished]);

  if (!open) return null;

  const total = p.quiz?.questions.length ?? 0;
  const q = p.quiz && p.run && !finished ? p.quiz.questions[index] : null;
  const progress = p.phase === "playing" && total ? ((finished ? total : index + (revealed ? 1 : 0)) / total) * 100 : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && p.phase !== "playing" && p.onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Quiz: ${p.topic}`}
        className="animate-criso-in flex max-h-[96dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-criso-line bg-criso-surface shadow-xl sm:max-h-[90dvh] sm:max-w-xl sm:rounded-2xl"
      >
        <header className="flex items-center gap-3 border-b border-criso-line px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold">Quiz: {p.topic}</p>
            {p.quiz && <p className="text-xs text-criso-muted">Nível {levelLabel(p.quiz.level)}</p>}
          </div>
          <button onClick={p.onClose} aria-label="Fechar quiz" className="rounded-lg p-2 text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text">
            <X size={18} />
          </button>
        </header>

        {p.phase === "playing" && (
          <div
            className="h-1 w-full bg-criso-raised"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={finished ? total : index + (revealed ? 1 : 0)}
            aria-label="Progresso do quiz"
          >
            <div className="h-full bg-criso-accent transition-[width] duration-300" style={{ width: `${progress}%` }} />
          </div>
        )}

        <div className="criso-scroll min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
          {p.phase === "loading" && <LoadingState topic={p.topic} onCancel={p.onClose} />}

          {p.phase === "error" && p.error && (
            <div className="flex flex-col items-center gap-4 py-8 text-center" role="alert">
              <p className="text-[15px] font-medium">Não deu para criar o quiz</p>
              <p className="max-w-sm text-sm text-criso-muted">{p.error.message}</p>
              <div className="flex flex-wrap justify-center gap-2">
                {p.error.retryable && (
                  <button onClick={p.onRetry} className="rounded-full bg-criso-primary px-4 py-2 text-sm font-medium text-criso-primary-fg transition-colors hover:bg-criso-primary-hover">
                    Tentar de novo
                  </button>
                )}
                <button onClick={p.onNewTopic} className="rounded-full border border-criso-line px-4 py-2 text-sm transition-colors hover:border-criso-accent hover:text-criso-link">
                  Escolher outro tema
                </button>
              </div>
            </div>
          )}

          {p.phase === "playing" && q && p.run && (
            <div key={index} className="animate-criso-in">
              <p className="text-xs font-medium text-criso-muted" aria-live="polite">
                Pergunta {index + 1} de {total}
              </p>
              <h2 ref={titleRef} tabIndex={-1} className="mt-1.5 text-[1.0625rem] font-semibold leading-snug outline-none sm:text-lg">
                {q.question}
              </h2>

              <div role="group" aria-label="Alternativas" className="mt-4 space-y-2.5">
                {q.options.map((opt, i) => {
                  const chosen = p.run!.answers[index] === i;
                  const correct = q.correctIndex === i;
                  const state = !revealed ? "idle" : correct ? "correct" : chosen ? "wrong" : "dim";
                  return (
                    <button
                      key={i}
                      type="button"
                      disabled={revealed}
                      onClick={() => p.onSelect(i)}
                      aria-pressed={chosen}
                      className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-[15px] leading-snug transition-colors ${
                        state === "idle"
                          ? "border-criso-line hover:border-criso-accent hover:bg-criso-raised"
                          : state === "correct"
                            ? "border-criso-accent bg-criso-soft"
                            : state === "wrong"
                              ? "border-criso-danger bg-criso-danger/10"
                              : "border-criso-line opacity-60"
                      }`}
                    >
                      <span
                        className={`mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${
                          state === "correct" ? "border-criso-accent bg-criso-accent text-criso-primary-fg" : state === "wrong" ? "border-criso-danger text-criso-danger" : "border-criso-line text-criso-muted"
                        }`}
                        aria-hidden="true"
                      >
                        {state === "correct" ? <Check size={14} strokeWidth={3} /> : state === "wrong" ? <X size={14} strokeWidth={3} /> : OPTION_LETTERS[i]}
                      </span>
                      <span className="min-w-0 flex-1">
                        {opt}
                        {revealed && correct && <span className="sr-only"> (resposta correta)</span>}
                        {revealed && chosen && !correct && <span className="sr-only"> (sua resposta, incorreta)</span>}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div aria-live="polite" className="mt-4">
                {revealed && (
                  <div className={`animate-criso-in rounded-xl border px-4 py-3 text-sm leading-relaxed ${p.run.answers[index] === q.correctIndex ? "border-criso-accent/60 bg-criso-soft" : "border-criso-line bg-criso-raised"}`}>
                    <p className="font-semibold">{p.run.answers[index] === q.correctIndex ? "Isso mesmo!" : "Quase! A resposta certa é " + OPTION_LETTERS[q.correctIndex] + "."}</p>
                    <p className="mt-1 text-criso-muted">{q.explanation}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {p.phase === "playing" && finished && p.quiz && p.run && <Result {...p} quiz={p.quiz} run={p.run} />}
        </div>

        {p.phase === "playing" && !finished && (
          <footer className="flex items-center justify-between gap-3 border-t border-criso-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
            <p className="hidden text-xs text-criso-faint sm:block">Dica: use as teclas A–D ou 1–4.</p>
            <button
              ref={nextRef}
              onClick={p.onNext}
              disabled={!revealed}
              className="ml-auto rounded-full bg-criso-primary px-5 py-2.5 text-sm font-semibold text-criso-primary-fg transition-colors hover:bg-criso-primary-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              {index + 1 >= total ? "Ver resultado" : "Próxima"}
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}

function LoadingState({ topic, onCancel }: { topic: string; onCancel: () => void }) {
  return (
    <div className="flex flex-col items-center gap-5 py-8 text-center" role="status" aria-live="polite">
      <Sparkles size={26} className="text-criso-accent" aria-hidden="true" />
      <p className="text-[15px] font-medium">Preparando seu quiz sobre {topic}…</p>
      <div className="w-full max-w-sm space-y-3" aria-hidden="true">
        <div className="criso-skeleton h-4 w-full rounded" />
        <div className="criso-skeleton h-10 w-full rounded-xl" />
        <div className="criso-skeleton h-10 w-full rounded-xl" />
        <div className="criso-skeleton h-10 w-full rounded-xl" />
      </div>
      <p className="text-xs text-criso-faint">Pode levar alguns segundos.</p>
      <button onClick={onCancel} className="rounded-full border border-criso-line px-4 py-1.5 text-sm text-criso-muted transition-colors hover:text-criso-text">
        Cancelar
      </button>
    </div>
  );
}

function Result({ quiz, run, onAgain, onNewTopic, onExplainErrors, onClose, chatBusy }: { quiz: Quiz; run: QuizRun } & Props) {
  const score = scoreQuiz(quiz, run.answers);
  const tier = resultTier(score.pct);
  return (
    <div className="animate-criso-in">
      <div className="flex flex-col items-center text-center">
        <div
          className="flex h-24 w-24 items-center justify-center rounded-full border-4 border-criso-accent text-3xl font-semibold"
          role="img"
          aria-label={`Você acertou ${score.correct} de ${score.total} perguntas`}
        >
          {score.correct}/{score.total}
        </div>
        <h2 className="mt-4 text-xl font-semibold">{tier.title}</h2>
        <p className="mt-1 max-w-sm text-sm text-criso-muted">{tier.message}</p>
        <p className="mt-1 text-xs text-criso-faint">{score.pct}% de acertos</p>
      </div>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:justify-center">
        <button onClick={onAgain} className="inline-flex items-center justify-center gap-2 rounded-full bg-criso-primary px-4 py-2.5 text-sm font-semibold text-criso-primary-fg transition-colors hover:bg-criso-primary-hover">
          <RotateCcw size={15} aria-hidden="true" /> Novo quiz do mesmo tema
        </button>
        <button onClick={onNewTopic} className="rounded-full border border-criso-line px-4 py-2.5 text-sm transition-colors hover:border-criso-accent hover:text-criso-link">
          Escolher outro tema
        </button>
        {score.wrong.length > 0 && (
          <button
            onClick={onExplainErrors}
            disabled={chatBusy}
            title={chatBusy ? "Espere a resposta atual terminar" : undefined}
            className="rounded-full border border-criso-line px-4 py-2.5 text-sm transition-colors hover:border-criso-accent hover:text-criso-link disabled:cursor-not-allowed disabled:opacity-50"
          >
            Pedir à CRISO.AI para explicar meus erros
          </button>
        )}
        <button onClick={onClose} className="rounded-full px-4 py-2.5 text-sm text-criso-muted transition-colors hover:text-criso-text">
          Fechar
        </button>
      </div>

      <h3 className="mt-7 text-sm font-semibold">Revisão</h3>
      <ul className="mt-2 space-y-2">
        {quiz.questions.map((qq, i) => {
          const mine = run.answers[i];
          const ok = mine === qq.correctIndex;
          return (
            <li key={i}>
              <details className="rounded-xl border border-criso-line px-3.5 py-2.5 text-sm">
                <summary className="flex cursor-pointer list-none items-start gap-2.5 leading-snug">
                  <span className={`mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${ok ? "bg-criso-accent text-criso-primary-fg" : "border border-criso-danger text-criso-danger"}`} aria-hidden="true">
                    {ok ? <Check size={12} strokeWidth={3} /> : <X size={12} strokeWidth={3} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="sr-only">{ok ? "Acertou: " : "Errou: "}</span>
                    {qq.question}
                  </span>
                </summary>
                <div className="mt-2 space-y-1 pl-7 text-criso-muted">
                  {!ok && <p>Sua resposta: {mine === null ? "não respondida" : qq.options[mine]}</p>}
                  <p>Resposta certa: {qq.options[qq.correctIndex]}</p>
                  <p>{qq.explanation}</p>
                </div>
              </details>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
