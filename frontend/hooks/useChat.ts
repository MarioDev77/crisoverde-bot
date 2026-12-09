"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { uid } from "@/lib/format";
import type { ChatResponse, UiMessage } from "@/lib/types";
import type { ConversationsStore } from "./useConversations";

// Mesma heurística leve usada no backend — aqui só liga o indicador visual
// "Pesquisando na internet...", nunca decide o que é enviado. Só aparece se /health disser search: "on".
const SEARCH_HINT_KEYWORDS = [
  "hoje", "agora", "atual", "notícia", "noticia", "última", "ultima", "recente",
  "resultado", "placar", "cotação", "cotacao", "dólar", "dolar", "clima",
  "temperatura", "previsão do tempo", "previsao do tempo", "quem ganhou",
  "está funcionando", "esta funcionando", "caiu", "fora do ar",
];

function looksLikeSearch(message: string): boolean {
  const normalized = message.toLowerCase();
  return SEARCH_HINT_KEYWORDS.some((kw) => normalized.includes(kw));
}

export interface ChatAttachment { name: string; mimeType: string; data: string; }
export type ChatMode =
  | "auto" | "developer" | "teacher" | "sustainability"
  | "qa" | "challenge" | "steps" | "exercises" | "activities" | "resources" | "pdf";

export interface ChatError {
  convId: string;
  message: string;
  /** Código do erro vindo do servidor (ex.: DAILY_LIMIT, AI_QUOTA_DAILY, RATE_LIMITED): ajuda a saber a causa pelo print. */
  code?: string;
  /** Mostra "Tentar de novo" (falhas temporárias: rede, 5xx, 429 de instabilidade, resposta interrompida). */
  retryable: boolean;
}

/**
 * Envio de mensagens. A lógica é a mesma que existia em app/chat/page.tsx (trava síncrona contra
 * envio duplo, "tentar de novo" sem duplicar o balão, contagem regressiva, 429 diário sem retry),
 * agora ligada à conversa ativa e com botão de interromper.
 */
export function useChat(store: ConversationsStore, searchEnabled: boolean) {
  const { active, create, append } = store;
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<ChatError | null>(null);
  const [retryIn, setRetryIn] = useState(0);
  // Id da resposta que está sendo "escrita" na tela (efeito visual; só respostas novas, nunca o histórico).
  const [typingId, setTypingId] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  // Trava síncrona: setState é assíncrono, então dois Enter rápidos poderiam enviar duas vezes.
  const sendingRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  // Último envio (texto, anexos, modo): "Tentar de novo" reenvia exatamente isso, sem perder os arquivos.
  const lastSendRef = useRef<{ text: string; attachments: ChatAttachment[]; mode: ChatMode } | null>(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  // Contagem regressiva do "tentar de novo" (quando o backend informa retryAfterSeconds)
  useEffect(() => {
    if (retryIn <= 0) return;
    const id = setTimeout(() => setRetryIn((v) => v - 1), 1000);
    return () => clearTimeout(id);
  }, [retryIn]);

  // Cancela uma requisição em andamento se a página for fechada
  useEffect(() => () => abortRef.current?.abort(), []);

  /** `base` = histórico ANTES da mensagem do usuário (já exibida). Não acrescenta o balão do usuário. */
  const submit = useCallback(
    async (convId: string, text: string, base: UiMessage[], attachments: ChatAttachment[] = [], mode: ChatMode = "auto") => {
      if (sendingRef.current) return;
      sendingRef.current = true;
      const controller = new AbortController();
      abortRef.current = controller;

      setError(null);
      setRetryIn(0);
      setTypingId(null); // um novo envio completa na hora a resposta anterior
      setPendingId(convId);
      setSearching(searchEnabled && looksLikeSearch(text));
      let partialReplyId: string | null = null;
      let partialReplyText = "";

      try {
        const data = await api.stream<ChatResponse>(
          "/chat",
          {
            message: text,
            ...(convId.startsWith("local_") ? {} : { conversationId: convId }),
            attachments,
            mode,
            history: base
              .slice(-20)
              .map((m) =>
                m.role === "assistant"
                  ? { role: m.role, content: m.content, sig: m.sig }
                  : { role: m.role, content: m.content }
              ),
          },
          {
            signal: controller.signal,
            onText: (chunk) => {
              setSearching(false);
              partialReplyText += chunk;
              if (!partialReplyId) {
                partialReplyId = uid();
                setTypingId(partialReplyId);
                append(convId, { id: partialReplyId, role: "assistant", content: partialReplyText });
              } else {
                store.updateMessage(convId, partialReplyId, {
                  content: partialReplyText,
                });
              }
            },
          }
        );
        const finalId = data.conversationId && data.conversationId !== convId ? data.conversationId : convId;
        if (finalId !== convId) { store.replaceId(convId, finalId); }
        const replyId = partialReplyId ?? uid();
        if (partialReplyId) store.updateMessage(finalId, replyId, { content: data.reply, sources: data.sources, sig: data.sig });
        else {
          setTypingId(replyId);
          append(finalId, { id: replyId, role: "assistant", content: data.reply, sources: data.sources, sig: data.sig });
        }
        if (data.conversationId) void store.refresh();
      } catch (err) {
        if (controller.signal.aborted) {
          setError({ convId, message: "Resposta interrompida.", retryable: true });
        } else if (err instanceof ApiError) {
          // 429 por limite DIÁRIO e erros 4xx (mensagem inválida, bloqueio) não adiantam repetir.
          const retryable = err.code !== "DAILY_LIMIT" && err.code !== "AI_QUOTA_DAILY" && (err.status === 429 || err.status >= 500);
          setError({ convId, message: err.message, code: err.code, retryable });
          if (retryable && err.retryAfterSeconds) setRetryIn(Math.min(err.retryAfterSeconds, 120));
        } else {
          setError({ convId, message: "Erro de conexão. Tente novamente.", retryable: true });
        }
        // a mensagem do usuário continua na tela; só não há resposta
      } finally {
        sendingRef.current = false;
        abortRef.current = null;
        setPendingId(null);
        setSearching(false);
      }
    },
    [append, searchEnabled, store]
  );

  /** Envia `text` na conversa ativa, ou cria uma conversa nova se não houver ativa. */
  const send = useCallback(
    (text: string, attachments: ChatAttachment[] = [], mode: ChatMode = "auto") => {
      const trimmed = text.trim();
      if (!trimmed || sendingRef.current) return;
      const userMsg: UiMessage = { id: uid(), role: "user", content: trimmed };
      const current = activeRef.current;
      let convId: string;
      let base: UiMessage[];
      if (current) {
        convId = current.id;
        base = current.messages;
        append(convId, userMsg);
      } else {
        convId = create(userMsg);
        base = [];
      }
      lastSendRef.current = { text: trimmed, attachments, mode };
      void submit(convId, trimmed, base, attachments, mode);
    },
    [append, create, submit]
  );

  /** Gera um PDF pesquisado dentro da conversa: pesquisa, redige e monta a prévia, mostrando o progresso na mensagem. */
  const sendPdf = useCallback(
    async (topic: string, onStart?: (messageId: string) => void, shownText?: string) => {
      const prompt = topic.trim().slice(0, 700);
      if (!prompt || sendingRef.current) return;
      sendingRef.current = true;
      setPdfBusy(true);
      setError(null);
      const userMsg: UiMessage = { id: uid(), role: "user", content: shownText?.trim() || prompt };
      const current = activeRef.current;
      const convId = current ? current.id : create(userMsg);
      if (current) append(convId, userMsg);
      const replyId = uid();
      append(convId, { id: replyId, role: "assistant", content: "", pdf: { status: "working", phase: 0, title: "" } });
      onStart?.(replyId);
      const timer = setTimeout(() => store.updateMessage(convId, replyId, { pdf: { status: "working", phase: 1, title: "" } }), 6000);
      try {
        const draft = await api.post<{ title: string; content: string; design?: Record<string, string> }>("/actions/draft", { prompt, title: "" });
        clearTimeout(timer);
        store.updateMessage(convId, replyId, { pdf: { status: "working", phase: 2, title: draft.title } });
        const blob = await api.file("/actions/preview", { title: draft.title, content: draft.content, design: draft.design ?? {} });
        store.updateMessage(convId, replyId, { content: `PDF “${draft.title}” gerado.`, pdf: { status: "ready", phase: 2, title: draft.title, url: URL.createObjectURL(blob) } });
      } catch (err) {
        clearTimeout(timer);
        const message = err instanceof Error ? err.message : "Não foi possível gerar o PDF agora.";
        store.updateMessage(convId, replyId, { content: "Não consegui gerar o PDF.", pdf: { status: "error", phase: 0, title: "", error: message } });
      } finally {
        sendingRef.current = false;
        setPdfBusy(false);
      }
    },
    [append, create, store]
  );

  /** Reenvia a última mensagem do usuário (a que ficou sem resposta) sem duplicar o balão. */
  const retry = useCallback(() => {
    const current = activeRef.current;
    if (!current || sendingRef.current) return;
    const userIndex = current.messages.map((message) => message.role).lastIndexOf("user");
    if (userIndex < 0) return;
    const last = current.messages[userIndex];
    const prev = lastSendRef.current && lastSendRef.current.text === last.content ? lastSendRef.current : null;
    const partial = current.messages[userIndex + 1];
    const base = current.messages.slice(0, userIndex);
    if (partial?.role === "assistant" && !partial.sig) store.removeMessage(current.id, partial.id);
    void submit(current.id, last.content, base, prev?.attachments ?? [], prev?.mode ?? "auto");
  }, [submit, store]);

  /** Interrompe a espera pela resposta. O servidor pode já ter contado a mensagem na cota diária. */
  const stop = useCallback(() => abortRef.current?.abort(), []);

  /** Termina o efeito de escrita: o texto completo aparece (ou já terminou sozinho). */
  const finishTyping = useCallback(() => setTypingId(null), []);

  return { pendingId, searching, error, retryIn, typingId, finishTyping, locked: pendingId !== null || pdfBusy, send, sendPdf, retry, stop };
}
