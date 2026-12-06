import type { GenerateInput, GenerateResult } from "../gemini";
import { AIProviderError } from "../gemini";
import type { AIProviderId, ModelRecord, ProviderAdapter } from "./contracts";

export interface OpenAIProviderConfig {
  id: Exclude<AIProviderId, "gemini">;
  apiKey: string;
  baseUrl: string;
  model: ModelRecord;
  extraHeaders?: Record<string, string>;
  timeoutMs: number;
}

function statusError(status: number, retryAfter: string | null): AIProviderError {
  const retry = Number.parseInt(retryAfter || "", 10);
  if (status === 401 || status === 403) return new AIProviderError("auth", `${status} no provedor`, { status });
  if (status === 429) return new AIProviderError("rate_limit", "Limite do provedor atingido", { status, retryAfterSeconds: Number.isFinite(retry) ? retry : undefined });
  if (status === 408 || status === 504) return new AIProviderError("timeout", `Timeout HTTP ${status}`, { status });
  if (status >= 500) return new AIProviderError("unavailable", `Provedor indisponível (${status})`, { status, retryAfterSeconds: Number.isFinite(retry) ? retry : undefined });
  if (status === 400 || status === 404 || status === 422) return new AIProviderError("bad_request", `Requisição recusada pelo provedor (${status})`, { status });
  return new AIProviderError("unknown", `Falha do provedor (${status})`, { status });
}

function messages(input: GenerateInput) {
  const normalized = [{ role: "system", content: input.systemInstruction }, ...input.turns.map((turn) => {
    if (turn.parts?.some((part) => part.inlineData)) throw new AIProviderError("bad_request", "Este modelo não aceita anexos de imagem/PDF nesta rota");
    return { role: turn.role === "model" ? "assistant" : "user", content: turn.text };
  })];
  return normalized;
}

function textFromDelta(value: unknown): string {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value.map((part) => part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string" ? (part as { text: string }).text : "").join("");
}

export class OpenAICompatibleAdapter implements ProviderAdapter {
  readonly id: OpenAIProviderConfig["id"];
  readonly model: ModelRecord;
  private readonly cfg: OpenAIProviderConfig;

  constructor(config: OpenAIProviderConfig) { this.cfg = config; this.id = config.id; this.model = config.model; }

  async generate(input: GenerateInput): Promise<GenerateResult> {
    if (!this.cfg.apiKey) throw new AIProviderError("auth", `${this.id} não está configurado`);
    if (this.model.status === "blocked_paid") throw new AIProviderError("auth", "Modelo bloqueado pela política de custos");
    const started = Date.now();
    const controller = new AbortController();
    const forwardAbort = () => controller.abort(input.signal?.reason);
    if (input.signal?.aborted) forwardAbort();
    else input.signal?.addEventListener("abort", forwardAbort, { once: true });
    // Long, explicitly detailed requests get a larger generation window so a
    // healthy stream is not cut off at the normal short-turn deadline.
    const requestTimeoutMs = input.extendedTimeout
      ? Math.min(this.cfg.timeoutMs * 2, 90_000)
      : this.cfg.timeoutMs;
    const timer = setTimeout(() => controller.abort(new DOMException("Timeout", "TimeoutError")), requestTimeoutMs);
    let streamedText = "";
    try {
      const response = await fetch(`${this.cfg.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${this.cfg.apiKey}`, "Content-Type": "application/json", ...this.cfg.extraHeaders },
        body: JSON.stringify({
          model: this.model.modelId,
          messages: messages(input),
          stream: !!input.onText,
          ...(input.json ? { response_format: { type: "json_object" } } : {}),
          ...(input.maxOutputTokens ? { max_tokens: input.maxOutputTokens } : {}),
        }),
        signal: controller.signal,
      });
      if (!response.ok) throw statusError(response.status, response.headers.get("retry-after"));
      let text = "";
      let usage: Record<string, unknown> = {};
      let responseModel = this.model.modelId;
      if (input.onText) {
        if (!response.body) throw new AIProviderError("unavailable", "O provedor não retornou fluxo de dados");
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        const consume = (line: string) => {
          if (!line.startsWith("data:")) return;
          const raw = line.slice(5).trim();
          if (!raw || raw === "[DONE]") return;
          let chunk: Record<string, any>;
          try { chunk = JSON.parse(raw); } catch { return; }
          if (chunk.model) responseModel = String(chunk.model).slice(0, 160);
          if (chunk.usage && typeof chunk.usage === "object") usage = chunk.usage;
          const delta = textFromDelta(chunk.choices?.[0]?.delta?.content);
          if (delta) { text += delta; streamedText += delta; input.onText?.(delta); }
        };
        try {
          while (true) {
            const { value, done } = await reader.read();
            buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
            const lines = buffer.split("\n"); buffer = lines.pop() ?? "";
            lines.forEach((line) => consume(line.replace(/\r$/, "")));
            if (done) break;
          }
          if (buffer) consume(buffer.replace(/\r$/, ""));
        } finally { reader.releaseLock(); }
      } else {
        const body = await response.json().catch(() => null) as Record<string, any> | null;
        const choice = body?.choices?.[0];
        text = textFromDelta(choice?.message?.content).trim();
        responseModel = typeof body?.model === "string" ? body.model.slice(0, 160) : responseModel;
        usage = body?.usage && typeof body.usage === "object" ? body.usage : {};
      }
      if (!text.trim()) throw new AIProviderError("empty", "O provedor retornou uma resposta vazia");
      const inputTokens = Number(usage.prompt_tokens);
      const outputTokens = Number(usage.completion_tokens);
      const totalTokens = Number(usage.total_tokens);
      const reportedCost = Number(usage.cost);
      const tokenCost = Number.isFinite(inputTokens) && Number.isFinite(outputTokens)
        && this.model.inputUsdPerMillion !== null && this.model.outputUsdPerMillion !== null
        ? (inputTokens * this.model.inputUsdPerMillion + outputTokens * this.model.outputUsdPerMillion) / 1_000_000
        : undefined;
      return {
        text: text.trim(), truncated: false, blocked: false, model: responseModel,
        provider: this.id,
        usage: {
          ...(Number.isFinite(inputTokens) ? { promptTokens: inputTokens } : {}),
          ...(Number.isFinite(outputTokens) ? { outputTokens } : {}),
          ...(Number.isFinite(totalTokens) ? { totalTokens } : {}),
        },
        ...(Number.isFinite(reportedCost) && reportedCost >= 0 ? { costUsd: reportedCost } : tokenCost !== undefined ? { costUsd: tokenCost } : this.model.priceKind === "free" ? { costUsd: 0 } : {}),
        latencyMs: Date.now() - started, attempts: 1,
      };
    } catch (error) {
      if (error instanceof AIProviderError) throw error;
      if (error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError")) throw new AIProviderError("timeout", `Timeout em ${this.id} após ${requestTimeoutMs}ms`);
      // Do not include request body, headers, provider response body, or API secrets in errors/logs.
      if (streamedText) throw new AIProviderError("unavailable", `Fluxo de ${this.id} interrompido após início`);
      throw new AIProviderError("unavailable", `Falha de rede em ${this.id}`);
    } finally {
      clearTimeout(timer);
      input.signal?.removeEventListener("abort", forwardAbort);
    }
  }

  async healthCheck(): Promise<{ ok: boolean; latencyMs: number; detail: string }> {
    if (!this.cfg.apiKey) return { ok: false, latencyMs: 0, detail: "Credencial não configurada" };
    if (this.id === "nvidia") {
      if (this.model.status === "blocked_paid") return { ok: false, latencyMs: 0, detail: "Modelo bloqueado pela política de custos; habilite uso pago explicitamente para testar" };
      const result = await this.generate({ systemInstruction: "Responda apenas OK.", turns: [{ role: "user", text: "OK" }], maxOutputTokens: 2 });
      return { ok: !!result.text, latencyMs: result.latencyMs, detail: `Resposta recebida do modelo ${result.model}` };
    }
    const started = Date.now();
    const response = await fetch(`${this.cfg.baseUrl.replace(/\/+$/, "")}/models`, {
      headers: { Authorization: `Bearer ${this.cfg.apiKey}`, ...this.cfg.extraHeaders },
      signal: AbortSignal.timeout(this.cfg.timeoutMs),
    });
    if (!response.ok) throw statusError(response.status, response.headers.get("retry-after"));
    return { ok: true, latencyMs: Date.now() - started, detail: "Credencial válida; catálogo de modelos acessível" };
  }
}
