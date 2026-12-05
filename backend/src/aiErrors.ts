/**
 * aiErrors.ts — traduz falhas do provedor de IA (Gemini) em respostas HTTP para o usuário.
 * Usado por /chat e pelas rotas educacionais. Nunca expõe chave, modelo, stack nem detalhes do provedor.
 */
import { Response } from "express";
import { AIProviderError } from "./ai/gemini";
import { logger } from "./logger";
import { ErrorResponse } from "./types";

/** Se `error` for falha do provedor, responde e devolve true; senão devolve false (o chamador trata). */
export function respondAIProviderError(res: Response, error: unknown, context = "Erro ao chamar Gemini"): boolean {
  if (!(error instanceof AIProviderError)) return false;
  logger.error(context, {
    kind: error.kind,
    status: error.status,
    quotaId: error.quotaId,
    daily: error.daily,
    error: error.message,
  });
  const now = new Date().toISOString();
  switch (error.kind) {
    case "rate_limit": {
      if (error.daily) {
        const retryAfterSeconds = error.retryAfterSeconds ?? 3600;
        const err: ErrorResponse = {
          error: "A cota diária da IA acabou por hoje 🌿 Tenta de novo mais tarde.",
          code: "AI_QUOTA_DAILY",
          timestamp: now,
          retryAfterSeconds,
        };
        res.set("Retry-After", String(retryAfterSeconds));
        res.status(429).json(err);
        return true;
      }
      const retryAfterSeconds = error.retryAfterSeconds ?? 30;
      const err: ErrorResponse = {
        error: "Estamos com muita gente conversando agora 🌿 Tenta de novo em alguns segundos.",
        code: "RATE_LIMIT",
        timestamp: now,
        retryAfterSeconds,
      };
      res.set("Retry-After", String(retryAfterSeconds));
      res.status(429).json(err);
      return true;
    }
    case "timeout":
    case "unavailable": {
      const err: ErrorResponse = { error: "A IA está instável neste momento 🌿 Tenta de novo em instantes.", code: "AI_UNAVAILABLE", timestamp: now };
      res.status(503).json(err);
      return true;
    }
    case "empty": {
      const err: ErrorResponse = { error: "Não consegui montar uma resposta agora. Tenta reformular a pergunta? 🌿", code: "AI_EMPTY", timestamp: now };
      res.status(502).json(err);
      return true;
    }
    default: {
      // auth / bad_request / unknown → problema de configuração nosso, não do usuário
      const err: ErrorResponse = { error: "O assistente está indisponível no momento. Tente novamente mais tarde.", code: "AI_ERROR", timestamp: now };
      res.status(500).json(err);
      return true;
    }
  }
}
