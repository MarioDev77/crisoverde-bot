/**
 * routes.ts — recursos educacionais (Etapa 3).
 *
 *   POST /api/education/quiz   { topic?, level?, count?, source? } → { quiz }
 *
 * Os demais recursos (perguntas e respostas, desafios, passo a passo, exercícios, atividades e
 * recomendações) são modos do /chat (education/modes.ts), para aproveitar histórico, memória e
 * base oficial. O quiz é uma rota própria porque devolve dados estruturados para a interface interativa.
 *
 * Cada quiz gerado consome 1 mensagem da cota diária (é uma chamada ao Gemini) e tem limite por
 * minuto próprio. Todas as dependências são injetáveis para testar sem Gemini nem banco.
 */
import { RequestHandler, Router, Request, Response } from "express";
import { respondAIProviderError } from "../aiErrors";
import { generateWithProviders as realGenerate } from "../ai/providers";
import { ChatUsageEvent, logChatEvent as realLogChatEvent } from "../auth";
import { getKnowledgeForConversation as realGetKnowledge } from "../knowledge/store";
import { logger } from "../logger";
import { analyzeMessage } from "../security";
import { checkChatQuota as realCheckQuota } from "../usageLimit";
import {
  buildQuizSystemInstruction,
  buildQuizUserPrompt,
  normalizeQuizRequest,
  parseQuizResponse,
  quizMaxOutputTokens,
} from "./quiz";

export interface EducationDeps {
  generate: typeof realGenerate;
  getKnowledge: (contextText: string) => Promise<string>;
  checkQuota: typeof realCheckQuota;
  logEvent: (userId: string, usage?: ChatUsageEvent) => Promise<void> | void;
  rng?: () => number;
}

const defaultDeps: EducationDeps = {
  generate: realGenerate,
  getKnowledge: realGetKnowledge,
  checkQuota: realCheckQuota,
  logEvent: realLogChatEvent,
};

function fail(res: Response, status: number, error: string, code: string, extra: Record<string, unknown> = {}) {
  return res.status(status).json({ error, code, timestamp: new Date().toISOString(), ...extra });
}

export function createEducationRouter(guards: RequestHandler[], deps: Partial<EducationDeps> = {}): Router {
  const d: EducationDeps = { ...defaultDeps, ...deps };
  const router = Router();

  router.post("/education/quiz", ...guards, async (req: Request, res: Response) => {
    const parsed = normalizeQuizRequest(req.body);
    if (!parsed.ok) return fail(res, 400, parsed.error, "INVALID_QUIZ_REQUEST");
    const quizReq = parsed.value;
    const userId = req.user!.id;

    // O tema é texto livre que vai para o prompt: passa pelos mesmos padrões de prompt injection do chat.
    if (quizReq.source === "general" && analyzeMessage(quizReq.topic).patterns.length > 0) {
      logger.warn("Quiz: tema com padrão de injeção recusado", { userId });
      return fail(res, 400, "Esse tema não é válido para um quiz. Escolha um assunto sobre meio ambiente ou sustentabilidade.", "INVALID_QUIZ_TOPIC");
    }

    const quota = await d.checkQuota(userId, req.user!.role);
    if (!quota.allowed) {
      const retryAfterSeconds = quota.retryAfterSeconds ?? 3600;
      res.set("Retry-After", String(retryAfterSeconds));
      return fail(
        res, 429,
        quota.reason === "global"
          ? "A CRISO.AI atingiu o limite de uso de hoje 🌿 Volte mais tarde."
          : `Você chegou ao limite de ${quota.limit} mensagens por dia 🌿 Volte mais tarde para continuar.`,
        "DAILY_LIMIT", { retryAfterSeconds }
      );
    }

    try {
      const knowledge = quizReq.source === "crisoverde" ? await d.getKnowledge("crisoverde") : undefined;
      const result = await d.generate({
        systemInstruction: buildQuizSystemInstruction(),
        turns: [{ role: "user", text: buildQuizUserPrompt(quizReq, knowledge) }],
        json: true,
        maxOutputTokens: quizMaxOutputTokens(quizReq.count),
        extendedTimeout: true,
        task: "education",
      });

      if (result.blocked || !result.text) {
        return fail(res, 502, "Não consegui montar o quiz agora. Tente outro tema ou tente de novo. 🌿", "QUIZ_UNAVAILABLE");
      }

      const quiz = parseQuizResponse(result.text, quizReq, d.rng);
      if (!quiz.ok) {
        logger.warn("Quiz: saída do modelo rejeitada", { reason: quiz.reason, truncated: result.truncated, usage: result.usage });
        const offTopic = quiz.reason === "off_topic_or_empty";
        return fail(
          res, offTopic ? 422 : 502,
          offTopic
            ? "Não consegui criar um quiz sobre esse tema. Tente um assunto de meio ambiente, reciclagem ou sustentabilidade. 🌿"
            : "Não consegui montar o quiz agora. Tente de novo em instantes. 🌿",
          offTopic ? "QUIZ_OFF_TOPIC" : "QUIZ_INVALID"
        );
      }

      void d.logEvent(userId, {
        ...result.usage,
        model: result.model,
        latencyMs: result.latencyMs,
        topic: "quiz",
      }); // só depois de entregar um quiz válido: falhas não gastam a cota
      return res.status(200).json({ quiz: quiz.quiz, timestamp: new Date().toISOString() });
    } catch (error) {
      if (respondAIProviderError(res, error, "Erro ao gerar quiz")) return;
      logger.error("Erro ao processar /education/quiz", { error: String(error) });
      return fail(res, 500, "Erro interno ao criar o quiz. Tente novamente.", "API_ERROR");
    }
  });

  return router;
}
