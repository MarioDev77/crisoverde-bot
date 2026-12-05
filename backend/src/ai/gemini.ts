/**
 * gemini.ts — cliente da API Gemini (REST `generateContent`), sem dependências extras.
 *
 * - A chave vai no header `x-goog-api-key` (nunca na URL, para não vazar em logs).
 * - Instruções confiáveis vão em `systemInstruction`; mensagens do usuário em `contents`.
 * - Tudo configurável por variável de ambiente (ver .env.example).
 * - Erros são normalizados em AIProviderError, para a rota não depender de detalhes do provedor.
 */
import { logger } from "../logger";

// ─── Configuração ─────────────────────────────────────────────────────────────

function envInt(name: string, fallback: number, min: number, max: number): number {
  const n = parseInt(process.env[name] ?? "", 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

function envFloat(name: string, min: number, max: number): number | undefined {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return undefined;
  const n = parseFloat(raw);
  if (!Number.isFinite(n)) return undefined;
  return Math.min(Math.max(n, min), max);
}

export type ThinkingLevel = "minimal" | "low" | "medium" | "high";
const THINKING_LEVELS: ThinkingLevel[] = ["minimal", "low", "medium", "high"];

export interface GeminiConfig {
  /** true quando GEMINI_THINKING_LEVEL=default: não envia nível e deixa o padrão do modelo (no 3.8 Flash é "medium"). */
  thinkingDefault: boolean;
  apiKey: string;
  baseUrl: string;
  model: string;
  /** Modelos reserva, na ordem de preferência (cada modelo tem cota e capacidade próprias). */
  fallbackModels: string[];
  maxOutputTokens: number;
  timeoutMs: number;
  /** Teto de chamadas por minuto ao Gemini neste servidor (0 = sem controle). Evita estourar a cota (429). */
  maxRpm: number;
  temperature?: number;
  thinkingLevel?: ThinkingLevel;
}

/**
 * Modelos reserva padrão (GA, listados na página oficial de modelos/deprecações do Gemini API).
 * Usados quando GEMINI_FALLBACK_MODEL está vazio ou ausente — assim o chat não cai só porque o
 * modelo principal está com alta demanda (503) ou sem cota (429). Para DESLIGAR: GEMINI_FALLBACK_MODEL=none.
 */
export const DEFAULT_FALLBACK_MODELS = ["gemini-3.6-flash", "gemini-3.5-flash-lite"];

export function parseFallbackModels(raw: string | undefined, primary: string): string[] {
  const v = (raw ?? "").trim();
  if (/^(none|off|false|0|-)$/i.test(v)) return [];
  const list = v ? v.split(",") : DEFAULT_FALLBACK_MODELS;
  return [...new Set(list.map((m) => m.trim()).filter((m) => m && m !== primary))];
}

/** Lê a configuração no momento da chamada (permite testes e troca de modelo sem rebuild). */
export function getGeminiConfig(): GeminiConfig {
  const level = (process.env.GEMINI_THINKING_LEVEL || "").trim().toLowerCase();
  const model = (process.env.GEMINI_MODEL || "gemini-3.8-flash").trim();
  return {
    apiKey: (process.env.GEMINI_API_KEY || "").trim(),
    baseUrl: (process.env.GEMINI_API_BASE_URL || "https://generativelanguage.googleapis.com/v1beta").replace(/\/+$/, ""),
    model,
    fallbackModels: parseFallbackModels(process.env.GEMINI_FALLBACK_MODEL, model),
    maxOutputTokens: envInt("GEMINI_MAX_OUTPUT_TOKENS", 1536, 64, 65536),
    timeoutMs: envInt("GEMINI_TIMEOUT_MS", 20000, 2000, 120000),
    maxRpm: envInt("GEMINI_MAX_RPM", 0, 0, 10000),
    temperature: envFloat("GEMINI_TEMPERATURE", 0, 2),
    thinkingLevel: (THINKING_LEVELS as string[]).includes(level) ? (level as ThinkingLevel) : undefined,
    thinkingDefault: level === "default",
  };
}

// ─── Tipos ────────────────────────────────────────────────────────────────────

export interface GeminiTurn {
  role: "user" | "model";
  text: string;
  parts?: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }>;
}

export interface GenerateInput {
  systemInstruction: string;
  turns: GeminiTurn[];
  /** Pede ao Gemini uma resposta em JSON (responseMimeType). O chamador valida o conteúdo. */
  json?: boolean;
  /** Teto de tokens de saída desta chamada (sobrescreve GEMINI_MAX_OUTPUT_TOKENS; ex.: quiz com várias perguntas). */
  maxOutputTokens?: number;
  /** Dobra o tempo limite por chamada (saídas longas e estruturadas, como o quiz). */
  extendedTimeout?: boolean;
  /** Optional incremental text sink for interactive chat; never include thought parts. */
  onText?: (chunk: string) => void;
  /** Tied to a disconnected browser request so generation stops and does not waste quota. */
  signal?: AbortSignal;
  /** Categoria fornecida por um fluxo confiável; nunca decidida por instruções do modelo. */
  task?: "conversation" | "education" | "code" | "reasoning" | "research" | "file_analysis";
}

export interface UsageInfo {
  promptTokens?: number;
  outputTokens?: number;
  thoughtsTokens?: number;
  totalTokens?: number;
}

export interface GenerateResult {
  text: string;
  /** true se a resposta foi cortada pelo limite de tokens de saída */
  truncated: boolean;
  /** true se o provedor bloqueou o conteúdo (política de segurança do modelo) */
  blocked: boolean;
  model: string;
  usage: UsageInfo;
  latencyMs: number;
  attempts: number;
  /** ID normalizado do provedor, quando gerado pelo roteador multi-modelo. */
  provider?: string;
  /** Custo efetivo reportado pelo provedor; null/ausente significa desconhecido. */
  costUsd?: number | null;
}

export type AIErrorKind =
  | "rate_limit"   // 429 / cota
  | "unavailable"  // 5xx, rede, instabilidade
  | "timeout"
  | "auth"         // chave inválida / sem permissão
  | "bad_request"  // 400 (ex.: parâmetro não suportado)
  | "empty"        // resposta sem texto
  | "unknown";

export class AIProviderError extends Error {
  kind: AIErrorKind;
  status?: number;
  retryAfterSeconds?: number;
  /** 429 por cota DIÁRIA (esperar segundos não resolve). */
  daily?: boolean;
  /** Identificador da cota estourada, como o Google informa (útil nos logs). */
  quotaId?: string;

  constructor(
    kind: AIErrorKind,
    message: string,
    opts: { status?: number; retryAfterSeconds?: number; daily?: boolean; quotaId?: string } = {}
  ) {
    super(message);
    this.name = "AIProviderError";
    this.kind = kind;
    this.status = opts.status;
    this.retryAfterSeconds = opts.retryAfterSeconds;
    this.daily = opts.daily;
    this.quotaId = opts.quotaId;
  }
}

// ─── Utilitários ──────────────────────────────────────────────────────────────

const sleep = (ms: number): Promise<void> => new Promise<void>((resolve) => setTimeout(resolve, ms));
function sleepWithSignal(ms: number, signal?: AbortSignal): Promise<void> {
  if (!signal) return sleep(ms);
  if (signal.aborted) return Promise.reject(new AIProviderError("timeout", "Requisição cancelada"));
  return new Promise((resolve, reject) => {
    const onAbort = () => { clearTimeout(timer); reject(new AIProviderError("timeout", "Requisição cancelada")); };
    const timer = setTimeout(() => { signal.removeEventListener("abort", onAbort); resolve(); }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
    if (signal.aborted) onAbort();
  });
}

/** Extrai "30s" / "30.5s" de error.details[].retryDelay, quando o Google informa. */
function parseRetryDelay(body: any): number | undefined {
  const details = body?.error?.details;
  if (!Array.isArray(details)) return undefined;
  for (const d of details) {
    const m = String(d?.retryDelay ?? "").match(/^([\d.]+)s$/);
    if (m) return Math.max(1, Math.ceil(parseFloat(m[1])));
  }
  return undefined;
}

/** Lê error.details[].violations[].quotaId (QuotaFailure) para saber QUAL cota estourou (minuto x dia). */
function parseQuota(body: any, apiMsg: string): { quotaId?: string; daily: boolean } {
  const details = body?.error?.details;
  let quotaId: string | undefined;
  if (Array.isArray(details)) {
    for (const d of details) {
      const v = Array.isArray(d?.violations) ? d.violations[0] : undefined;
      if (v?.quotaId) { quotaId = String(v.quotaId).slice(0, 120); break; }
    }
  }
  const daily = /PerDay/i.test(quotaId ?? "") || /per day|requests per day/i.test(apiMsg);
  return { quotaId, daily };
}

function classifyHttpError(status: number, body: any, headers: Headers): AIProviderError {
  const apiMsg = String(body?.error?.message ?? "").slice(0, 300);
  const apiStatus = String(body?.error?.status ?? "");
  const retryHeader = parseInt(headers.get("retry-after") ?? "", 10);
  const retryAfterSeconds = parseRetryDelay(body) ?? (Number.isFinite(retryHeader) ? retryHeader : undefined);

  if (status === 429 || apiStatus === "RESOURCE_EXHAUSTED") {
    const q = parseQuota(body, apiMsg);
    return new AIProviderError("rate_limit", `Gemini 429: ${apiMsg}`, { status, retryAfterSeconds, daily: q.daily, quotaId: q.quotaId });
  }
  if (status === 401 || status === 403 || /API_KEY|API key/i.test(apiMsg)) {
    return new AIProviderError("auth", `Gemini ${status}: ${apiMsg}`, { status });
  }
  if (status === 400) {
    return new AIProviderError("bad_request", `Gemini 400: ${apiMsg}`, { status });
  }
  if (status >= 500 || apiStatus === "UNAVAILABLE" || apiStatus === "DEADLINE_EXCEEDED") {
    return new AIProviderError("unavailable", `Gemini ${status}: ${apiMsg}`, { status, retryAfterSeconds });
  }
  return new AIProviderError("unknown", `Gemini ${status}: ${apiMsg}`, { status });
}

// ─── Uma chamada HTTP ─────────────────────────────────────────────────────────

interface CallOptions {
  model: string;
  thinkingLevel?: ThinkingLevel;
  timeoutMs: number;
  /** Sobrescreve GEMINI_MAX_OUTPUT_TOKENS (usado ao recuperar de resposta vazia por limite de tokens). */
  maxOutputTokens?: number;
  onText?: (chunk: string) => void;
  signal?: AbortSignal;
}

async function parseSseResponse(res: Response, model: string, onText: (chunk: string) => void): Promise<Omit<GenerateResult, "latencyMs" | "attempts">> {
  if (!res.body) throw new AIProviderError("unavailable", "Gemini retornou um fluxo vazio");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  let finishReason = "";
  let blockReason = "";
  let usageMetadata: any = {};

  const consume = (line: string) => {
    if (!line.startsWith("data:")) return;
    const raw = line.slice(5).trim();
    if (!raw || raw === "[DONE]") return;
    let data: any;
    try { data = JSON.parse(raw); } catch { return; }
    const candidate = data?.candidates?.[0];
    if (candidate?.finishReason) finishReason = String(candidate.finishReason);
    if (data?.promptFeedback?.blockReason) blockReason = String(data.promptFeedback.blockReason);
    if (data?.usageMetadata) usageMetadata = data.usageMetadata;
    const parts: any[] = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    for (const part of parts) {
      if (typeof part?.text !== "string" || part.thought) continue;
      text += part.text;
      onText(part.text);
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) consume(line.replace(/\r$/, ""));
      if (done) break;
    }
    if (buffer) consume(buffer.replace(/\r$/, ""));
  } finally {
    reader.releaseLock();
  }

  const um = usageMetadata ?? {};
  const usage: UsageInfo = {
    promptTokens: um.promptTokenCount,
    outputTokens: um.candidatesTokenCount,
    thoughtsTokens: um.thoughtsTokenCount,
    totalTokens: um.totalTokenCount,
  };
  const cleanText = text.trim();
  if (!finishReason && !blockReason) throw new AIProviderError("unavailable", "O fluxo do Gemini terminou antes do evento final");
  const blockedFinish = ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "IMAGE_SAFETY"].includes(finishReason);
  const blocked = (!!blockReason && blockReason !== "BLOCK_REASON_UNSPECIFIED") || (blockedFinish && !cleanText);
  return { text: cleanText, truncated: finishReason === "MAX_TOKENS", blocked, model, usage };
}

async function callOnce(cfg: GeminiConfig, input: GenerateInput, opts: CallOptions): Promise<Omit<GenerateResult, "latencyMs" | "attempts">> {
  const generationConfig: Record<string, unknown> = { maxOutputTokens: opts.maxOutputTokens ?? input.maxOutputTokens ?? cfg.maxOutputTokens };
  if (input.json) generationConfig.responseMimeType = "application/json";
  if (cfg.temperature !== undefined) generationConfig.temperature = cfg.temperature;
  if (opts.thinkingLevel) generationConfig.thinkingConfig = { thinkingLevel: opts.thinkingLevel };

  const body = {
    systemInstruction: { parts: [{ text: input.systemInstruction }] },
    contents: input.turns.map((t) => ({ role: t.role, parts: t.parts?.length ? t.parts : [{ text: t.text }] })),
    generationConfig,
  };

  const streaming = !!opts.onText;
  const controller = new AbortController();
  const forwardAbort = () => controller.abort(opts.signal?.reason);
  if (opts.signal?.aborted) forwardAbort();
  else opts.signal?.addEventListener("abort", forwardAbort, { once: true });
  const timeout = setTimeout(() => controller.abort(new DOMException("Request timed out", "TimeoutError")), opts.timeoutMs);
  try {
    const res = await fetch(`${cfg.baseUrl}/models/${encodeURIComponent(opts.model)}:${streaming ? "streamGenerateContent?alt=sse" : "generateContent"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.apiKey },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      let errorBody: any = null;
      try { errorBody = await res.json(); } catch { /* classifica pelo status */ }
      throw classifyHttpError(res.status, errorBody, res.headers);
    }
    if (opts.onText) return await parseSseResponse(res, opts.model, opts.onText);

    const data: any = await res.json().catch(() => null);
    const candidate = data?.candidates?.[0];
    const finishReason: string = String(candidate?.finishReason ?? "");
    const blockReason: string = String(data?.promptFeedback?.blockReason ?? "");
    // Ignora partes de "pensamento" — só o texto final vai ao usuário.
    const parts: any[] = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    const text = parts.filter((p) => typeof p?.text === "string" && !p?.thought).map((p) => p.text).join("").trim();
    const um = data?.usageMetadata ?? {};
    const usage: UsageInfo = { promptTokens: um.promptTokenCount, outputTokens: um.candidatesTokenCount, thoughtsTokens: um.thoughtsTokenCount, totalTokens: um.totalTokenCount };
    const blockedFinish = ["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "IMAGE_SAFETY"].includes(finishReason);
    const blocked = (!!blockReason && blockReason !== "BLOCK_REASON_UNSPECIFIED") || (blockedFinish && !text);
    return { text, truncated: finishReason === "MAX_TOKENS", blocked, model: opts.model, usage };
  } catch (err) {
    if (err instanceof AIProviderError) throw err;
    const name = (err as Error)?.name;
    if (name === "TimeoutError" || name === "AbortError") throw new AIProviderError("timeout", `Gemini excedeu ${opts.timeoutMs}ms`);
    // erros de rede (ECONNRESET, "fetch failed", "other side closed"...) → instabilidade transitória
    throw new AIProviderError("unavailable", `Falha de rede ao chamar Gemini: ${String((err as Error)?.message ?? err)}`);
  } finally {
    clearTimeout(timeout);
    opts.signal?.removeEventListener("abort", forwardAbort);
  }
}

// ─── Chamada com retry, fallback e prazo total ───────────────────────────────

const BACKOFF_MS = [400, 1200];
/** Espera máxima (s) para repetir UMA vez depois de um 429 por minuto. Antes eram 8s; o Google costuma pedir 10-15s. */
const RATE_RETRY_MAX_WAIT_S = 15;
const MODEL_MAX_OUTPUT_TOKENS = 65536; // teto de saída dos modelos Gemini 3.x (documentação oficial)

/**
 * Combinações modelo+nível que a API já recusou com 400 (ex.: "minimal" no gemini-3.8-flash).
 * Evita repetir a chamada falha — e pagar a latência dupla — a cada mensagem.
 */
const rejectedThinking = new Set<string>();

/** Instantes das últimas chamadas HTTP ao Gemini (janela de 60s), para o controle GEMINI_MAX_RPM. */
const callTimes: number[] = [];
const RPM_WINDOW_MS = 60_000;
const RPM_MAX_WAIT_MS = 8_000;

/**
 * "Disjuntor" por modelo: depois que um modelo falha por instabilidade (503/timeout) ou cota (429),
 * as próximas mensagens já vão direto ao modelo reserva durante alguns segundos, em vez de cada
 * pessoa esperar as tentativas no modelo doente. Passado o tempo, o principal volta a ser o primeiro.
 */
const modelCooldown = new Map<string, number>();
const COOLDOWN_UNAVAILABLE_MS = 30_000;
const COOLDOWN_DAILY_MS = 10 * 60_000;
const COOLDOWN_NOT_FOUND_MS = 10 * 60_000;

const isCoolingDown = (model: string, now = Date.now()) => (modelCooldown.get(model) ?? 0) > now;
const jitter = (ms: number) => Math.round(ms * (0.75 + Math.random() * 0.5));

function markCooldown(model: string, e: AIProviderError): void {
  let ms = 0;
  if (e.kind === "rate_limit" && e.status) {
    // (sem status = controle LOCAL de ritmo, que vale para todos os modelos: não esfria um modelo específico)
    ms = e.daily ? COOLDOWN_DAILY_MS : Math.min(Math.max((e.retryAfterSeconds ?? 30) * 1000, 10_000), 60_000);
  } else if (e.kind === "unavailable" || e.kind === "timeout") {
    ms = COOLDOWN_UNAVAILABLE_MS;
  } else if (e.kind === "unknown" && e.status === 404) {
    ms = COOLDOWN_NOT_FOUND_MS; // modelo inexistente para esta chave: não insistir
  }
  if (ms > 0) {
    modelCooldown.set(model, Date.now() + ms);
    logger.warn("Gemini: modelo em pausa temporária — próximas mensagens usam o reserva", { model, kind: e.kind, status: e.status, seconds: Math.round(ms / 1000) });
  }
}

export function _resetGeminiState(): void {
  rejectedThinking.clear();
  callTimes.length = 0;
  modelCooldown.clear();
}

/**
 * Reserva uma "vaga" de chamada. Com GEMINI_MAX_RPM definido, espera (até RPM_MAX_WAIT_MS) a janela
 * liberar em vez de mandar a requisição e tomar 429; se a espera for maior, falha logo com rate_limit
 * e o tempo que falta — a pessoa vê "tente em Xs" em vez de esperar à toa.
 */
async function reserveCallSlot(maxRpm: number, budgetMs: number, signal?: AbortSignal): Promise<void> {
  if (maxRpm <= 0) return;
  while (true) {
    const now = Date.now();
    while (callTimes.length && callTimes[0] <= now - RPM_WINDOW_MS) callTimes.shift();
    if (callTimes.length < maxRpm) {
      callTimes.push(now);
      return;
    }
    const waitMs = callTimes[0] + RPM_WINDOW_MS - now;
    if (waitMs > Math.min(RPM_MAX_WAIT_MS, budgetMs)) {
      throw new AIProviderError("rate_limit", `Controle local de ritmo (${maxRpm}/min)`, { retryAfterSeconds: Math.ceil(waitMs / 1000) });
    }
    await sleepWithSignal(waitMs + 20, signal);
  }
}

/**
 * Estratégia:
 *  1. Modelo principal; falhas TRANSITÓRIAS (rede, 5xx) são repetidas com pausa curta e variação aleatória
 *     (3 tentativas se não houver reserva; 2 se houver, para não segurar a pessoa num modelo sobrecarregado).
 *  2. 429 não é repetido no mesmo modelo quando há reserva (a cota não volta em milissegundos): vai ao
 *     próximo modelo. Timeout também (repetir só gasta o prazo).
 *  3. Modelos reserva: GEMINI_FALLBACK_MODEL (lista separada por vírgula). Vazio = padrão do projeto
 *     (DEFAULT_FALLBACK_MODELS); "none" = sem reserva.
 *  4. Disjuntor: modelo que falhou por 503/429/timeout fica em pausa por alguns segundos e as próximas
 *     mensagens já começam pelo reserva (sem latência extra).
 *  5. 400 com thinkingConfig → repete uma vez sem thinkingConfig (o modelo pode não aceitar o nível).
 *  6. Resposta vazia por MAX_TOKENS é repetida uma vez com raciocínio reduzido e mais tokens.
 *  7. Prazo total de 2 × GEMINI_TIMEOUT_MS (o dobro de cada, se houver anexo de imagem/PDF).
 *  8. 429 por cota POR MINUTO com espera curta (≤ 15s) e SEM reserva disponível: espera e repete uma vez.
 *     Cota DIÁRIA: não repete.
 *  9. GEMINI_MAX_RPM (opcional): segura as chamadas no servidor para não estourar a cota por minuto.
 * 10. Se o reserva falhar por motivo "menos útil" (ex.: 404), o erro devolvido é o do problema real
 *     (503/429 do principal), não o do reserva.
 */
export async function generate(input: GenerateInput): Promise<GenerateResult> {
  const cfg = getGeminiConfig();
  if (!cfg.apiKey) throw new AIProviderError("auth", "GEMINI_API_KEY não configurada");

  const startedAt = Date.now();
  // Com anexos (imagem/PDF) o modelo demora mais: dobra o tempo por chamada.
  const hasMedia = input.turns.some((t) => t.parts?.some((p) => p.inlineData));
  const callTimeoutMs = hasMedia || input.extendedTimeout ? cfg.timeoutMs * 2 : cfg.timeoutMs;
  const deadline = startedAt + callTimeoutMs * 2;
  let rateRetried = false;
  let attempts = 0;
  let lastError: AIProviderError | undefined;
  const modelErrors: AIProviderError[] = [];
  let streamedAny = false;

  // Modelos que NÃO estão em pausa vêm primeiro (mantendo a ordem de preferência); os em pausa ficam por último.
  const all = [cfg.model, ...cfg.fallbackModels];
  const nowTs = Date.now();
  const models = [...all.filter((m) => !isCoolingDown(m, nowTs)), ...all.filter((m) => isCoolingDown(m, nowTs))];

  for (let mi = 0; mi < models.length; mi++) {
    const model = models[mi];
    // Há outro modelo saudável depois deste? (os em pausa estão no fim da lista)
    const hasAlternative = models.slice(mi + 1).some((m) => !isCoolingDown(m));
    const maxTransientRetries = hasAlternative ? 1 : BACKOFF_MS.length;

    if (mi > 0) {
      logger.warn("Gemini: usando modelo reserva", { from: models[mi - 1], to: model, reason: lastError?.kind, status: lastError?.status });
    }

    // Sem GEMINI_THINKING_LEVEL, modelos Gemini 3.x usam "low": o padrão do 3.8 Flash é "medium", mais lento e caro,
    // e para chat "low" basta (documentação oficial: "minimiza latência e custo"). Use GEMINI_THINKING_LEVEL=default para voltar ao padrão.
    let thinkingLevel: ThinkingLevel | undefined =
      cfg.thinkingLevel ?? (!cfg.thinkingDefault && /^gemini-3/i.test(model) ? "low" : undefined);
    let maxOutputTokens: number | undefined;
    let transientTries = 0;
    let emptyRetried = false;

    while (true) {
      const remaining = deadline - Date.now();
      if (remaining < 1500) {
        throw lastError ?? new AIProviderError("timeout", "Prazo total esgotado");
      }
      attempts++;

      // Nível já recusado por este modelo → não tenta de novo.
      if (thinkingLevel && rejectedThinking.has(`${model}|${thinkingLevel}`)) thinkingLevel = undefined;

      try {
        await reserveCallSlot(cfg.maxRpm, remaining, input.signal);
        const out = await callOnce(cfg, input, {
          model, thinkingLevel, maxOutputTokens, timeoutMs: Math.min(callTimeoutMs, remaining),
          onText: input.onText ? (chunk) => { streamedAny = true; input.onText!(chunk); } : undefined,
          signal: input.signal,
        });

        if (out.text || out.blocked) {
          const result: GenerateResult = { ...out, latencyMs: Date.now() - startedAt, attempts };
          logger.info("Gemini respondeu", {
            model, attempts, latencyMs: result.latencyMs, truncated: out.truncated, blocked: out.blocked, usage: out.usage,
          });
          return result;
        }

        // Sem texto e sem bloqueio
        if (out.truncated && !emptyRetried) {
          emptyRetried = true;
          thinkingLevel = "low";
          maxOutputTokens = Math.min((maxOutputTokens ?? cfg.maxOutputTokens) * 2, MODEL_MAX_OUTPUT_TOKENS);
          logger.warn("Gemini sem texto (limite de tokens consumido) — repetindo com thinkingLevel=low e mais tokens", {
            model, maxOutputTokens, usage: out.usage,
          });
          continue;
        }
        lastError = new AIProviderError("empty", "Gemini retornou resposta vazia");
        modelErrors.push(lastError);
        break; // tenta próximo modelo, se houver
      } catch (err) {
        const e = err instanceof AIProviderError ? err : new AIProviderError("unknown", String((err as Error)?.message ?? err));
        lastError = e;

        // Depois de enviar texto parcial não podemos repetir/fazer fallback: isso duplicaria a resposta.
        if (input.signal?.aborted || streamedAny) throw e;

        if (e.kind === "bad_request" && thinkingLevel) {
          logger.warn("Gemini recusou thinkingConfig — repetindo sem ele", { model, level: thinkingLevel, error: e.message });
          rejectedThinking.add(`${model}|${thinkingLevel}`);
          thinkingLevel = undefined;
          continue;
        }
        // Timeout com reserva disponível: repetir no mesmo modelo só gasta o prazo — vai direto ao reserva.
        const retryable = e.kind === "unavailable" || (e.kind === "timeout" && !hasAlternative);
        if (retryable && transientTries < maxTransientRetries) {
          const wait = jitter(BACKOFF_MS[transientTries++]);
          logger.warn("Falha transitória no Gemini — tentando de novo", { model, kind: e.kind, wait, error: e.message });
          await sleepWithSignal(wait, input.signal);
          continue;
        }
        if (e.kind === "rate_limit" && !hasAlternative && !e.daily && !rateRetried && e.retryAfterSeconds && e.retryAfterSeconds <= RATE_RETRY_MAX_WAIT_S && deadline - Date.now() > e.retryAfterSeconds * 1000 + 1700) {
          // Cota por MINUTO com espera curta e SEM reserva: vale esperar e repetir uma vez (cota diária não volta em segundos).
          rateRetried = true;
          logger.warn("Gemini 429 por minuto — esperando e repetindo uma vez", { model, wait: e.retryAfterSeconds, quotaId: e.quotaId });
          await sleepWithSignal(e.retryAfterSeconds * 1000 + 200, input.signal);
          continue;
        }
        if (e.kind === "auth") throw e; // a chave vale para todos os modelos
        if (e.kind === "bad_request" && mi === 0) throw e; // requisição inválida: reserva não resolve
        modelErrors.push(e);
        markCooldown(model, e);
        break; // rate_limit, esgotou retries, 404 ou unknown → tenta próximo modelo
      }
    }
  }

  // Devolve o erro do problema REAL (instabilidade/cota), não o de um reserva que nem existe na conta.
  const meaningful = [...modelErrors].reverse().find((e) => e.kind === "unavailable" || e.kind === "timeout" || e.kind === "rate_limit");
  throw meaningful ?? lastError ?? new AIProviderError("unknown", "Falha desconhecida ao chamar Gemini");
}

/** Verificação NÃO fatal no boot: confirma que o modelo configurado existe para esta chave. */
export async function checkModelAvailable(): Promise<void> {
  const cfg = getGeminiConfig();
  try {
    const res = await fetch(`${cfg.baseUrl}/models/${encodeURIComponent(cfg.model)}`, {
      headers: { "x-goog-api-key": cfg.apiKey },
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) {
      logger.info(`Gemini: modelo "${cfg.model}" disponível ✅`);
    } else {
      logger.warn(`Gemini: não foi possível confirmar o modelo "${cfg.model}" (HTTP ${res.status}). Confira GEMINI_MODEL e a chave.`);
    }
  } catch (err) {
    logger.warn("Gemini: verificação do modelo falhou (rede/timeout) — seguindo mesmo assim", { error: String(err) });
  }
}
