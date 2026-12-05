import type { GenerateInput, GenerateResult } from "../gemini";

export type AIProviderId = "gemini" | "groq" | "openrouter" | "nvidia" | "cloudflare";
export type AITask = "conversation" | "education" | "code" | "reasoning" | "research" | "file_analysis";
export type PriceKind = "free" | "paid" | "unknown";

export interface ModelCapabilities {
  text: boolean;
  vision: boolean;
  streaming: boolean;
  json: boolean;
  tools: boolean;
  embeddings: boolean;
}

export interface ModelRecord {
  provider: AIProviderId;
  modelId: string;
  capabilities: ModelCapabilities;
  maxContextTokens: number | null;
  priceKind: PriceKind;
  inputUsdPerMillion: number | null;
  outputUsdPerMillion: number | null;
  priceVerifiedAt: string | null;
  configured: boolean;
  allowedByCostPolicy: boolean;
  status: "ready" | "missing_credentials" | "blocked_paid" | "unsupported";
}

export interface ProviderAdapter {
  readonly id: AIProviderId;
  readonly model: ModelRecord;
  generate(input: GenerateInput): Promise<GenerateResult>;
  healthCheck(): Promise<{ ok: boolean; latencyMs: number; detail: string }>;
}
