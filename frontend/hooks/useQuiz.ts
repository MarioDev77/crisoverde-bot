"use client";

import { useCallback, useEffect, useReducer, useRef } from "react";
import { api, ApiError } from "@/lib/api";
import { quizReducer, startRun, type Quiz, type QuizRequest, type QuizRun } from "@/lib/quiz";

export type QuizPhase = "idle" | "loading" | "playing" | "error";

interface State {
  phase: QuizPhase;
  quiz: Quiz | null;
  run: QuizRun | null;
  request: QuizRequest | null;
  error: { message: string; retryable: boolean } | null;
}

type Action =
  | { type: "load"; request: QuizRequest }
  | { type: "loaded"; quiz: Quiz }
  | { type: "failed"; message: string; retryable: boolean }
  | { type: "select"; option: number }
  | { type: "next" }
  | { type: "reset" };

const initial: State = { phase: "idle", quiz: null, run: null, request: null, error: null };

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "load":
      return { phase: "loading", quiz: null, run: null, request: action.request, error: null };
    case "loaded":
      return { ...state, phase: "playing", quiz: action.quiz, run: startRun(action.quiz), error: null };
    case "failed":
      return { ...state, phase: "error", error: { message: action.message, retryable: action.retryable } };
    case "select":
    case "next":
      if (!state.quiz || !state.run) return state;
      return { ...state, run: quizReducer(state.quiz, state.run, action) };
    case "reset":
      return initial;
  }
}

/** Falhas temporárias podem ser repetidas; limite diário, tema inválido etc. não. */
function isRetryable(err: unknown): boolean {
  if (!(err instanceof ApiError)) return true; // rede
  if (err.code === "DAILY_LIMIT" || err.code === "AI_QUOTA_DAILY") return false;
  if (err.status === 400 || err.status === 422) return false;
  return true;
}

/** Estado e chamadas do quiz: pedir ao servidor, responder, avançar, refazer. */
export function useQuiz() {
  const [state, dispatch] = useReducer(reducer, initial);
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);

  useEffect(() => () => abortRef.current?.abort(), []);

  const start = useCallback(async (request: QuizRequest) => {
    if (busyRef.current) return;
    busyRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    dispatch({ type: "load", request });
    try {
      const data = await api.post<{ quiz: Quiz }>("/education/quiz", request, { signal: controller.signal });
      dispatch({ type: "loaded", quiz: data.quiz });
    } catch (err) {
      if (controller.signal.aborted) return; // a pessoa cancelou ou fechou
      dispatch({
        type: "failed",
        message: err instanceof ApiError ? err.message : "Sem conexão com a CRISO.AI. Confira sua internet e tente de novo.",
        retryable: isRetryable(err),
      });
    } finally {
      busyRef.current = false;
    }
  }, []);

  const close = useCallback(() => {
    abortRef.current?.abort();
    busyRef.current = false;
    dispatch({ type: "reset" });
  }, []);

  const retry = useCallback(() => {
    if (state.request) void start(state.request);
  }, [state.request, start]);

  const select = useCallback((option: number) => dispatch({ type: "select", option }), []);
  const next = useCallback(() => dispatch({ type: "next" }), []);

  return { ...state, start, close, retry, select, next };
}
