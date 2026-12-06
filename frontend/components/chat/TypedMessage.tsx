"use client";

import { useEffect, useRef, useState } from "react";
import { MessageText } from "@/components/MessageText";
import { balancePartial } from "@/lib/typing";

interface Props {
  text: string;
  /** Mantém a animação ativa enquanto ainda chegam fragmentos do servidor. */
  streaming: boolean;
  /** Chamado uma vez quando o texto terminou de aparecer. */
  onDone: () => void;
  /** Chamado a cada atualização (a lista usa para acompanhar a rolagem). */
  onTick?: () => void;
}

/**
 * Mostra a resposta da IA sendo escrita aos poucos. O texto completo é a fonte da verdade: leitores de tela
 * recebem tudo de uma vez (a parte animada fica oculta para eles) e quem pediu menos movimento no sistema
 * vê a resposta inteira na hora.
 */
export function TypedMessage({ text, streaming, onDone, onTick }: Props) {
  const [shown, setShown] = useState(0);
  const shownRef = useRef(0);
  const targetRef = useRef(text);
  const streamingRef = useRef(streaming);
  const frameRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);
  const creditRef = useRef(0);
  const completedRef = useRef(false);
  const doneRef = useRef(onDone);
  const tickRef = useRef(onTick);
  targetRef.current = text;
  streamingRef.current = streaming;
  doneRef.current = onDone;
  tickRef.current = onTick;

  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const finish = () => {
      if (!completedRef.current) {
        completedRef.current = true;
        doneRef.current();
      }
    };
    if (reduce) {
      shownRef.current = text.length;
      setShown(text.length);
      if (!streaming) finish();
      return;
    }
    if (frameRef.current !== null) return;
    const frame = (now: number) => {
      const current = targetRef.current;
      const available = current.length - shownRef.current;
      if (available <= 0) {
        frameRef.current = null;
        lastFrameRef.current = 0;
        if (!streamingRef.current) finish();
        return;
      }
      const elapsed = lastFrameRef.current ? Math.min(now - lastFrameRef.current, 80) : 0;
      lastFrameRef.current = now;
      const charsPerSecond = Math.min(160, Math.max(85, current.length / 3.5));
      creditRef.current += elapsed * charsPerSecond / 1000;
      const step = Math.max(1, Math.floor(creditRef.current));
      creditRef.current = Math.max(0, creditRef.current - step);
      let next = Math.min(current.length, shownRef.current + step);
      if (next < current.length) {
        const code = current.charCodeAt(next - 1);
        if (code >= 0xd800 && code <= 0xdbff) next++;
      }
      shownRef.current = next;
      setShown(next);
      tickRef.current?.();
      frameRef.current = requestAnimationFrame(frame);
    };
    frameRef.current = requestAnimationFrame(frame);
  }, [text, streaming]);

  useEffect(() => () => {
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = null;
  }, []);

  const partial = balancePartial(text.slice(0, shown));
  return (
    <>
      <span className="sr-only">{text}</span>
      <div aria-hidden="true">
        <MessageText text={partial} />
        {shown < text.length && (
          <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-criso-accent align-baseline" />
        )}
      </div>
    </>
  );
}
