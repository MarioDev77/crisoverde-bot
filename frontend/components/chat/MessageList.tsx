"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowDown, Check, Copy, ExternalLink, RotateCw, Square, ThumbsDown, ThumbsUp } from "lucide-react";
import { MessageText } from "@/components/MessageText";
import type { UiMessage } from "@/lib/types";
import type { ChatError } from "@/hooks/useChat";
import { Mascot } from "./Mascot";
import { TypedMessage } from "./TypedMessage";
import { PdfCard } from "./PdfCard";

interface Props {
  messages: UiMessage[];
  /** Id da conversa aberta: trocar de conversa leva direto ao fim, sem animar a rolagem. */
  conversationId: string | null;
  busy: boolean;
  searching: boolean;
  error: ChatError | null;
  retryIn: number;
  /** Há outra requisição em andamento (em outra conversa): bloqueia "tentar de novo". */
  locked: boolean;
  onRetry: () => void;
  onStop: () => void;
  /** Id da resposta que está sendo escrita na tela (null = nenhuma). */
  typingId: string | null;
  /** Encerra o efeito (terminou sozinho ou a pessoa pediu "Mostrar tudo"). */
  onFinishTyping: () => void;
  onRate: (sig: string, rating: 1 | -1) => Promise<void>;
  onTransform: (action: "simplify" | "summarize") => void;
  /** PDF aberto no painel lateral (id da mensagem) e como abrir outro. */
  openPdfId: string | null;
  onOpenPdf: (messageId: string) => void;
}

const NEAR_BOTTOM_PX = 96;

export function MessageList({ messages, conversationId, busy, searching, error, retryIn, locked, onRetry, onStop, typingId, onFinishTyping, onRate, onTransform, openPdfId, onOpenPdf }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  /** Verdadeiro enquanto a pessoa está perto do fim. Se ela rolou para cima para reler, a tela não a puxa para baixo. */
  const stickRef = useRef(true);
  const prevLen = useRef(0);
  const prevConv = useRef<string | null>(null);
  const [atBottom, setAtBottom] = useState(true);

  const scrollToBottom = useCallback((smooth: boolean) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    stickRef.current = near;
    setAtBottom((prev) => (prev === near ? prev : near));
  };

  /** Durante a escrita, acompanha o fim da conversa — só se a pessoa não rolou para cima. */
  const followTyping = () => {
    const el = scrollRef.current;
    if (el && stickRef.current) el.scrollTop = el.scrollHeight;
  };

  useEffect(() => {
    const last = messages[messages.length - 1];
    const switched = prevConv.current !== conversationId || messages.length - prevLen.current > 1;
    const grewByOne = !switched && messages.length === prevLen.current + 1;
    prevLen.current = messages.length;
    prevConv.current = conversationId;
    // mensagem que a própria pessoa acabou de enviar, ou outra conversa: sempre vai ao fim
    if (last?.role === "user" || switched) stickRef.current = true;
    if (stickRef.current) scrollToBottom(grewByOne);
  }, [messages, busy, error, conversationId, scrollToBottom]);

  const lastAssistantId = [...messages].reverse().find((m) => m.role === "assistant")?.id;

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={scrollRef} onScroll={onScroll} className="criso-scroll h-full overflow-y-auto" role="log" aria-live="polite" aria-label="Conversa">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-4 pb-8 pt-4 sm:px-6">
          {messages.map((m) => (
            <Message
              key={m.id}
              message={m}
              typing={m.id === typingId}
              streaming={busy && m.id === typingId}
              showActions={m.id === lastAssistantId}
              onTick={followTyping}
              onFinishTyping={onFinishTyping}
              canRate={m.id === lastAssistantId && !!conversationId && !conversationId.startsWith("local_")}
              onRate={onRate}
              onTransform={onTransform}
              openPdfId={openPdfId}
              onOpenPdf={onOpenPdf}
            />
          ))}

          {busy && !typingId && (
            <div className="flex items-center gap-3.5" role="status">
              <Mascot size={28} decorative animated className="shrink-0" />
              <span className="sr-only">A CRISO.AI está respondendo</span>
              <div className="flex items-center gap-2.5 text-sm text-criso-muted" aria-hidden="true">
                <ThinkingGlyph searching={searching} />
                {searching ? "Pesquisando na internet…" : "Pensando…"}
              </div>
              <button
                onClick={onStop}
                className="ml-1 inline-flex items-center gap-1.5 rounded-full border border-criso-line px-3 py-1 text-xs text-criso-muted transition-colors hover:border-criso-danger/50 hover:text-criso-danger"
              >
                <Square size={10} fill="currentColor" aria-hidden="true" />
                Parar
              </button>
            </div>
          )}

          {error && (
            <div role="alert" className="flex items-start gap-3 rounded-xl border border-criso-danger/30 bg-criso-danger/5 px-4 py-3">
              <AlertCircle size={18} className="mt-0.5 shrink-0 text-criso-danger" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-sm">{error.message}</p>
                {error.code && <p className="mt-0.5 text-[11px] text-criso-faint">código: {error.code}</p>}
                {error.retryable && (
                  <button
                    onClick={onRetry}
                    disabled={busy || locked || retryIn > 0}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-criso-line bg-criso-surface px-3.5 py-1.5 text-xs font-medium transition-colors hover:border-criso-accent hover:text-criso-link disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RotateCw size={13} aria-hidden="true" />
                    {retryIn > 0 ? `Tentar de novo em ${retryIn}s` : "Tentar de novo"}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {!atBottom && (
        <button
          onClick={() => {
            stickRef.current = true;
            scrollToBottom(true);
          }}
          className="animate-criso-pop absolute bottom-3 left-1/2 flex h-9 w-9 -translate-x-1/2 items-center justify-center rounded-full border border-criso-line bg-criso-surface text-criso-muted shadow-md transition-colors hover:text-criso-text"
          aria-label="Ir para o fim da conversa"
          title="Ir para o fim"
        >
          <ArrowDown size={17} />
        </button>
      )}
    </div>
  );
}

function Message({
  message: m,
  typing,
  streaming,
  showActions,
  canRate,
  onRate,
  onTransform,
  onTick,
  onFinishTyping,
  openPdfId,
  onOpenPdf,
}: {
  message: UiMessage;
  typing: boolean;
  streaming: boolean;
  showActions: boolean;
  canRate: boolean;
  onRate: Props["onRate"];
  onTransform: Props["onTransform"];
  onTick: () => void;
  onFinishTyping: () => void;
  openPdfId: string | null;
  onOpenPdf: (messageId: string) => void;
}) {
  const [rating, setRating] = useState<1 | -1 | null>(null);
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingError, setRatingError] = useState(false);
  if (m.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="min-w-0 max-w-[88%] rounded-3xl bg-criso-soft px-4 py-2.5 text-[15.5px] leading-relaxed sm:max-w-[80%]">
          <MessageText text={m.content} plain />
        </div>
      </div>
    );
  }

  if (m.pdf) {
    return (
      <div className="flex gap-3.5">
        <Mascot size={28} decorative className="mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1"><PdfCard pdf={m.pdf} open={openPdfId === m.id} onOpen={() => onOpenPdf(m.id)} /></div>
      </div>
    );
  }

  return (
    <div className="group flex gap-3.5">
      <Mascot size={28} decorative className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-[15.5px] leading-[1.75]">
          {typing ? (
            <>
              <TypedMessage text={m.content} streaming={streaming} onDone={onFinishTyping} onTick={onTick} />
              <button
                onClick={onFinishTyping}
                className="mt-2 text-xs text-criso-muted underline-offset-2 transition-colors hover:text-criso-link hover:underline"
              >
                Mostrar tudo
              </button>
            </>
          ) : (
            <MessageText text={m.content} />
          )}
        </div>

        {!typing && m.sources && m.sources.length > 0 && (
          <div className="mt-3 text-xs text-criso-muted">
            <p className="mb-1.5 font-medium">Fontes</p>
            <ul className="flex flex-wrap gap-1.5">
              {m.sources.map((s, i) => (
                <li key={i} className="max-w-full">
                  <a
                    href={s.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-1.5 rounded-full border border-criso-line px-2.5 py-1 transition-colors hover:border-criso-accent hover:text-criso-link"
                  >
                    <ExternalLink size={11} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">{s.title}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        )}

        {!typing && (
          <div
            className={`-ml-2 mt-1.5 flex items-center transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100 ${
              showActions ? "opacity-100" : "opacity-0"
            }`}
          >
            <CopyButton text={m.content} />
            <button onClick={() => onTransform("simplify")} className="rounded-lg px-2 py-1.5 text-xs text-criso-muted hover:bg-criso-raised hover:text-criso-text">Simplificar</button>
            <button onClick={() => onTransform("summarize")} className="rounded-lg px-2 py-1.5 text-xs text-criso-muted hover:bg-criso-raised hover:text-criso-text">Resumir</button>
            {canRate && m.sig && (
              <>
                <button disabled={ratingBusy} onClick={async () => { setRatingBusy(true); setRatingError(false); try { await onRate(m.sig!, 1); setRating(1); } catch { setRatingError(true); } finally { setRatingBusy(false); } }} aria-label="Avaliar resposta como útil" aria-pressed={rating === 1} className={`rounded-lg p-1.5 ${rating === 1 ? "text-criso-accent" : "text-criso-muted hover:bg-criso-raised"}`}><ThumbsUp size={14} /></button>
                <button disabled={ratingBusy} onClick={async () => { setRatingBusy(true); setRatingError(false); try { await onRate(m.sig!, -1); setRating(-1); } catch { setRatingError(true); } finally { setRatingBusy(false); } }} aria-label="Avaliar resposta como não útil" aria-pressed={rating === -1} className={`rounded-lg p-1.5 ${rating === -1 ? "text-criso-danger" : "text-criso-muted hover:bg-criso-raised"}`}><ThumbsDown size={14} /></button>
                {ratingError && <span role="status" className="px-1 text-[11px] text-criso-danger">Não foi possível salvar</span>}
                {rating !== null && !ratingError && <span role="status" className="px-1 text-[11px] text-criso-muted">Obrigado pela avaliação</span>}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard bloqueado (HTTP, WebView): o texto continua selecionável.
    }
  }
  return (
    <button
      onClick={copy}
      className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-criso-muted transition-colors hover:bg-criso-raised hover:text-criso-text"
      aria-label={copied ? "Resposta copiada" : "Copiar resposta"}
    >
      {copied ? <Check size={14} className="text-criso-accent" /> : <Copy size={14} />}
      {copied ? "Copiado" : "Copiar"}
    </button>
  );
}

function ThinkingGlyph({ searching }: { searching: boolean }) {
  return (
    <svg className={`criso-thinking-glyph ${searching ? "criso-thinking-glyph--search" : ""}`} viewBox="0 0 28 24" width="28" height="24" fill="none">
      {searching ? (
        <>
          <circle className="criso-glyph-orbit" cx="11" cy="10" r="7" />
          <path className="criso-glyph-handle" d="m16.2 15.2 5 5" />
          <path className="criso-glyph-scan" d="M4 10h14" />
          <circle className="criso-glyph-node criso-glyph-node--one" cx="7" cy="10" r="1.5" />
          <circle className="criso-glyph-node criso-glyph-node--two" cx="11" cy="10" r="1.5" />
          <circle className="criso-glyph-node criso-glyph-node--three" cx="15" cy="10" r="1.5" />
        </>
      ) : (
        <>
          <path className="criso-glyph-wire" d="m5 18 9-14 9 14H5Z" />
          <path className="criso-glyph-trace" d="m5 18 9-14 9 14H5Z" />
          <circle className="criso-glyph-node criso-glyph-node--one" cx="5" cy="18" r="2" />
          <circle className="criso-glyph-node criso-glyph-node--two" cx="14" cy="4" r="2" />
          <circle className="criso-glyph-node criso-glyph-node--three" cx="23" cy="18" r="2" />
        </>
      )}
    </svg>
  );
}
