import { generate as generateGemini, getGeminiConfig, AIProviderError, type GenerateInput, type GenerateResult } from "../gemini";
import { OpenAICompatibleAdapter } from "./openaiCompatible";
import { classifyWithCloudflare, cloudflareModelsHealthCheck } from "./cloudflare";
import type { AIProviderId, AITask, ModelCapabilities, ModelRecord, ProviderAdapter } from "./contracts";
export type { AIProviderId, AITask, ModelRecord } from "./contracts";

const day = "2026-12-05";
const textCapabilities: ModelCapabilities = { text: true, vision: false, streaming: true, json: false, tools: false, embeddings: false };
// Cloudflare Workers AI model IDs use the documented `@cf/namespace/model` form.
const MODEL_ID = /^@?[A-Za-z0-9][A-Za-z0-9._:/@-]{0,179}$/;
const paidAllowed = (provider?: AIProviderId) => process.env.AI_ALLOW_PAID_MODELS === "true"
  || (!!provider && process.env[`AI_ALLOW_PAID_${provider.toUpperCase()}`] === "true");
const configuredRetries = () => {
  const parsed = Number.parseInt(process.env.AI_MAX_RETRIES || "2", 10);
  return Number.isFinite(parsed) ? Math.min(MAX_FALLBACK_ATTEMPTS - 1, Math.max(0, parsed)) : 2;
};
const envModel = (name: string, fallback: string) => (process.env[name] || fallback).trim();
const envKey = (name: string) => (process.env[name] || "").trim();

function status(provider: AIProviderId, configured: boolean, priceKind: ModelRecord["priceKind"], capabilities: ModelCapabilities): ModelRecord["status"] {
  if (!capabilities.text) return "unsupported";
  if (!configured) return "missing_credentials";
  if (priceKind !== "free" && !paidAllowed(provider)) return "blocked_paid";
  return "ready";
}

function record(input: Omit<ModelRecord, "allowedByCostPolicy" | "status">): ModelRecord {
  const allowedByCostPolicy = input.priceKind === "free" || paidAllowed(input.provider) || input.provider === "gemini";
  const modelStatus = input.provider === "gemini" && input.configured
    ? "ready"
    : status(input.provider, input.configured, input.priceKind, input.capabilities);
  return { ...input, allowedByCostPolicy, status: modelStatus };
}

function createGeminiModel(): ModelRecord {
  const cfg = getGeminiConfig();
  return record({ provider: "gemini", modelId: cfg.model, capabilities: { text: true, vision: true, streaming: true, json: true, tools: false, embeddings: false }, maxContextTokens: null, priceKind: "unknown", inputUsdPerMillion: null, outputUsdPerMillion: null, priceVerifiedAt: null, configured: !!cfg.apiKey });
}

function safeBaseUrl(raw: string, fallback: string): string {
  try {
    const parsed = new URL(raw || fallback);
    if (parsed.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(parsed.hostname)) return fallback;
    return parsed.toString().replace(/\/+$/, "");
  } catch { return fallback; }
}

function createOpenAIAdapter(id: "groq" | "openrouter" | "nvidia" | "cloudflare"): OpenAICompatibleAdapter {
  const cloudflareReady = !!envKey("CLOUDFLARE_API_TOKEN") && !!envKey("CLOUDFLARE_ACCOUNT_ID");
  const account = encodeURIComponent(envKey("CLOUDFLARE_ACCOUNT_ID"));
  const configs = {
    groq: {
      apiKey: envKey("GROQ_API_KEY"), modelId: envModel("GROQ_MODEL", "openai/gpt-oss-20b"),
      base: "https://api.groq.com/openai/v1", configured: !!envKey("GROQ_API_KEY"), priceKind: "paid" as const,
      input: 0.17, output: 0.36, context: 131072, json: true, displayName: "Groq GPT OSS 20B",
    },
    openrouter: {
      apiKey: envKey("OPENROUTER_API_KEY"), modelId: envModel("OPENROUTER_MODEL", "openrouter/free"),
      base: "https://openrouter.ai/api/v1", configured: !!envKey("OPENROUTER_API_KEY"), priceKind: "unknown" as const,
      input: null, output: null, context: null, json: true, displayName: "OpenRouter",
    },
    nvidia: {
      apiKey: envKey("NVIDIA_API_KEY"), modelId: envModel("NVIDIA_MODEL", "nvidia/nemotron-3-super-120b-a12b"),
      base: safeBaseUrl(envModel("NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1"), "https://integrate.api.nvidia.com/v1"), configured: !!envKey("NVIDIA_API_KEY"), priceKind: "unknown" as const,
      input: null, output: null, context: null, json: false, displayName: "NVIDIA NIM",
    },
    cloudflare: {
      apiKey: envKey("CLOUDFLARE_API_TOKEN"), modelId: envModel("CLOUDFLARE_CHAT_MODEL", "@cf/qwen/qwen3.8-27b"),
      base: `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1`, configured: cloudflareReady, priceKind: "paid" as const,
      input: 0.45, output: 3.20, context: 262144, json: false, displayName: "Cloudflare Workers AI",
    },
  };
  const cfg = configs[id];
  const configured = cfg.configured && MODEL_ID.test(cfg.modelId);
  const isOpenRouterFree = id === "openrouter" && (cfg.modelId === "openrouter/free" || cfg.modelId.endsWith(":free"));
  const priceKind = isOpenRouterFree ? "free" : cfg.priceKind;
  const capabilities = { ...textCapabilities, json: cfg.json, embeddings: id === "cloudflare" };
  const model = record({ provider: id, modelId: MODEL_ID.test(cfg.modelId) ? cfg.modelId : "invalid-model-id", capabilities,
    maxContextTokens: cfg.context, priceKind, inputUsdPerMillion: cfg.input, outputUsdPerMillion: cfg.output,
    priceVerifiedAt: id === "groq" || isOpenRouterFree || id === "cloudflare" ? day : null, configured });
  const extraHeaders = id === "openrouter" ? { "HTTP-Referer": "https://crisoverde-bot.vercel.app", "X-Title": "CRISO.AI" } : undefined;
  return new OpenAICompatibleAdapter({ id, apiKey: cfg.apiKey, baseUrl: cfg.base, model, extraHeaders, timeoutMs: Number(process.env.AI_PROVIDER_TIMEOUT_MS) || 25_000 });
}

export function listAIModels(): ModelRecord[] {
  return [createGeminiModel(), createOpenAIAdapter("groq").model, createOpenAIAdapter("openrouter").model,
    createOpenAIAdapter("nvidia").model, createOpenAIAdapter("cloudflare").model];
}

export async function testAIProvider(id: AIProviderId): Promise<{ ok: boolean; latencyMs: number; detail: string }> {
  if (id === "gemini") {
    const cfg = getGeminiConfig();
    if (!cfg.apiKey) return { ok: false, latencyMs: 0, detail: "Credencial não configurada" };
    const started = Date.now();
    const { checkModelAvailable } = await import("../gemini");
    await checkModelAvailable();
    return { ok: true, latencyMs: Date.now() - started, detail: "Modelo Gemini respondeu ao teste" };
  }
  if (id === "cloudflare") return cloudflareModelsHealthCheck();
  return createOpenAIAdapter(id).healthCheck();
}

export function classifyTask(text: string, hasAttachments = false): AITask {
  if (hasAttachments) return "file_analysis";
  const value = text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/\b(codigo|bug|programa|programacao|typescript|javascript|python|sql|regex|corrija|debug)\b/.test(value)) return "code";
  if (/\b(prove|demonstre|deduza|calcule|analise tecnicamente|raciocinio|complexo|passo a passo)\b/.test(value)) return "reasoning";
  if (/\b(pesquise|pesquisa|fontes atuais|dados atuais|noticias|hoje|atualmente)\b/.test(value)) return "research";
  if (/\b(quiz|professor|aluno|escola|explique|resumo|atividade|exercicio|educacao)\b/.test(value)) return "education";
  return "conversation";
}

function candidateOrder(task: AITask): AIProviderId[] {
  const defaults: Record<AITask, AIProviderId[]> = {
    conversation: ["groq", "openrouter", "nvidia", "gemini", "cloudflare"],
    education: ["groq", "openrouter", "gemini", "nvidia", "cloudflare"],
    code: ["openrouter", "nvidia", "groq", "gemini", "cloudflare"],
    reasoning: ["nvidia", "openrouter", "groq", "gemini", "cloudflare"],
    research: ["groq", "openrouter", "gemini", "nvidia", "cloudflare"],
    file_analysis: ["gemini"],
  };
  const configured = (process.env.AI_PROVIDER_PRIORITY || "").split(",").map((id) => id.trim()).filter((id): id is AIProviderId => ["gemini", "groq", "openrouter", "nvidia", "cloudflare"].includes(id));
  const base = configured.length ? [...configured, ...defaults[task]] : defaults[task];
  const unique = [...new Set(base)];
  const preferred = (process.env.AI_DEFAULT_PROVIDER || "groq").trim();
  if (task === "conversation" && ["gemini", "groq", "openrouter", "nvidia", "cloudflare"].includes(preferred)) {
    return [preferred as AIProviderId, ...unique.filter((id) => id !== preferred)];
  }
  return unique;
}

function getAdapter(id: AIProviderId): ProviderAdapter | null {
  if (id === "gemini") return {
    id, model: createGeminiModel(),
    generate: async (input) => {
      const result = await generateGemini(input);
      const inputPrice = Number(process.env.TOKEN_PRICE_INPUT_PER_MTOK);
      const outputPrice = Number(process.env.TOKEN_PRICE_OUTPUT_PER_MTOK);
      const hasPrices = Number.isFinite(inputPrice) && inputPrice >= 0 && Number.isFinite(outputPrice) && outputPrice >= 0
        && process.env.TOKEN_PRICE_INPUT_PER_MTOK?.trim() !== "" && process.env.TOKEN_PRICE_OUTPUT_PER_MTOK?.trim() !== "";
      const costUsd = hasPrices && Number.isFinite(result.usage.promptTokens) && Number.isFinite(result.usage.outputTokens)
        ? (result.usage.promptTokens! * inputPrice + result.usage.outputTokens! * outputPrice) / 1_000_000
        : undefined;
      return { ...result, provider: "gemini", ...(costUsd !== undefined ? { costUsd } : {}) };
    },
    healthCheck: async () => { const result = await testAIProvider("gemini"); return result; },
  };
  if (id === "cloudflare") return createOpenAIAdapter("cloudflare");
  return createOpenAIAdapter(id);
}

const MAX_FALLBACK_ATTEMPTS = 4;

/** Capability-aware provider routing. Every provider is attempted at most once per request. */
export async function generateWithProviders(input: GenerateInput): Promise<GenerateResult> {
  const currentUser = [...input.turns].reverse().find((turn) => turn.role === "user");
  let task = input.task ?? classifyTask(currentUser?.text || "", !!currentUser?.parts?.some((part) => part.inlineData));
  if (!input.task && !currentUser?.parts?.some((part) => part.inlineData)
    && process.env.AI_CLASSIFIER_PROVIDER === "cloudflare" && paidAllowed() && currentUser?.text) {
    try { task = await classifyWithCloudflare(currentUser.text, input.signal); } catch { /* classificação local rápida permanece como fallback */ }
  }
  const providers = candidateOrder(task);
  const maxAttempts = configuredRetries() + 1;
  const reasons: string[] = [];
  let previousError: AIProviderError | undefined;
  let attempts = 0;

  for (const id of providers) {
    if (attempts >= maxAttempts) break;
    const adapter = getAdapter(id);
    if (!adapter) continue;
    const model = adapter.model;
    const needsVision = !!currentUser?.parts?.some((part) => part.inlineData);
    if (!model.configured || model.status === "missing_credentials") { reasons.push(`${id}:missing_credentials`); continue; }
    if (needsVision && !model.capabilities.vision) { reasons.push(`${id}:vision_unsupported`); continue; }
    if (input.json && !model.capabilities.json) { reasons.push(`${id}:json_unsupported`); continue; }
    if (model.status === "blocked_paid" || !model.allowedByCostPolicy) { reasons.push(`${id}:blocked_by_cost_policy`); continue; }
    attempts++;
    try {
      const result = await adapter.generate(input);
      return { ...result, provider: id, attempts: Math.max(result.attempts, attempts) };
    } catch (error) {
      if (!(error instanceof AIProviderError)) throw error;
      previousError = error;
      reasons.push(`${id}:${error.kind}${error.status ? `_${error.status}` : ""}`);
      const recoverable = ["rate_limit", "timeout", "unavailable", "auth", "empty", "bad_request"].includes(error.kind) || error.status === 404;
      if (!recoverable || input.signal?.aborted) throw error;
      // A partial stream cannot be replaced by a second provider without duplicating/corrupting UI text.
      if (input.onText && error.message.includes("após início")) throw error;
    }
  }
  if (previousError) throw previousError;
  throw new AIProviderError("auth", `Nenhum modelo configurado e compatível pode atender a solicitação (${reasons.join(",") || "sem provedores"})`);
}

export function getAIProviderStatus() {
  return {
    defaultProvider: (process.env.AI_DEFAULT_PROVIDER || "groq").trim(),
    allowPaidModels: paidAllowed(),
    paidProvidersAllowed: (["groq", "openrouter", "nvidia", "cloudflare"] as const).filter((provider) => paidAllowed(provider)),
    maxRetries: configuredRetries(),
    priority: (process.env.AI_PROVIDER_PRIORITY || "groq,openrouter,nvidia,gemini").split(",").map((item) => item.trim()).filter(Boolean),
    providers: listAIModels(),
  };
}
