/**
 * aiErrors.ts — traduz falhas do provedor de IA em respostas públicas seguras.
 * Nunca expõe chave, modelo, stack nem detalhes internos do provedor.
 */
import { Response } from "express";
import { AIProviderError } from "./ai/gemini";
import { logger } from "./logger";
import { ErrorResponse } from "./types";

export interface PublicAIError {
  status: number;
  retryAfterSeconds?: number;
  body: ErrorResponse;
}

export function publicAIError(error: unknown): PublicAIError | null {
  if (!(error instanceof AIProviderError)) return null;
  const now = new Date().toISOString();
  switch (error.kind) {
    case "rate_limit": {
      const retryAfterSeconds = error.daily ? (error.retryAfterSeconds ?? 3600) : (error.retryAfterSeconds ?? 30);
      return {
        status: 429,
        retryAfterSeconds,
        body: {
          error: error.daily
            ? "A cota diária da IA acabou por hoje 🌿 Tenta de novo mais tarde."
            : "Estamos com muita gente conversando agora 🌿 Tenta de novo em alguns segundos.",
          code: error.daily ? "AI_QUOTA_DAILY" : "RATE_LIMIT",
          timestamp: now,
          retryAfterSeconds,
        },
      };
    }
    case "timeout":
    case "unavailable":
      return { status: 503, body: { error: "A IA está instável neste momento 🌿 Tenta de novo em instantes.", code: "AI_UNAVAILABLE", timestamp: now } };
    case "empty":
      return { status: 502, body: { error: "Não consegui montar uma resposta agora. Tenta reformular a pergunta? 🌿", code: "AI_EMPTY", timestamp: now } };
    default:
      return { status: 500, body: { error: "O assistente está indisponível no momento. Tente novamente mais tarde.", code: "AI_ERROR", timestamp: now } };
  }
}

/** Se `error` for falha do provedor, responde e devolve true; senão devolve false. */
export function respondAIProviderError(res: Response, error: unknown, context = "Erro ao chamar Gemini"): boolean {
  if (!(error instanceof AIProviderError)) return false;
  logger.error(context, { kind: error.kind, status: error.status, quotaId: error.quotaId, daily: error.daily, error: error.message });
  const failure = publicAIError(error)!;
  if (failure.retryAfterSeconds) res.set("Retry-After", String(failure.retryAfterSeconds));
  res.status(failure.status).json(failure.body);
  return true;
}
