/**
 * Núcleo determinístico de orquestração. O texto do usuário nunca define nomes de
 * ferramentas, permissões ou parâmetros executáveis; essas decisões vêm do código.
 */
import { logger } from "../logger";
import { isSearchProviderConfigured, needsWebSearch, webSearch, type SearchOutcome } from "../search";

export type TaskIntent = "greeting" | "research" | "file_analysis" | "creation" | "technical" | "conversation";
export type ToolPermission = "automatic_read" | "user_confirmation";

export interface OrchestrationInput {
  message: string;
  searchQuery?: string;
  hasAttachments?: boolean;
  forceSearch?: boolean;
}

export interface OrchestrationPlan {
  intent: TaskIntent;
  complexity: "simple" | "multi_step";
  steps: Array<{ id: string; kind: "tool" | "response"; toolId?: string; status: "planned" }>;
}

export interface ToolContext {
  signal: AbortSignal;
}

export interface ActionTool<TInput = unknown, TOutput = unknown> {
  id: string;
  permission: ToolPermission;
  timeoutMs: number;
  maxAttempts: number;
  validate(input: unknown): input is TInput;
  run(input: TInput, context: ToolContext): Promise<TOutput>;
  verify(output: unknown): output is TOutput;
}

const MAX_STEPS = 3;
const MAX_ATTEMPTS = 2;
const MAX_QUERY_LENGTH = 500;

function normalize(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Classificador inicial intencionalmente determinístico; não chama um LLM para decidir permissões. */
export function classifyIntent(input: OrchestrationInput): TaskIntent {
  const text = normalize(input.message);
  if (!input.hasAttachments && /^(oi|ola|bom dia|boa tarde|boa noite|e ai|opa|hello|hi|hey|tudo bem|como vai)[!?.…\s]*$/.test(text.trim())) return "greeting";
  if (input.hasAttachments) return "file_analysis";
  if (input.forceSearch || needsWebSearch(input.searchQuery ?? input.message)) return "research";
  if (/\b(crie|criar|gere|gerar|monte|montar|escreva|escrever|produza|produzir)\b/.test(text)) return "creation";
  if (/\b(codigo|bug|erro|sistema|api|banco de dados|programa|site|seguranca)\b/.test(text)) return "technical";
  return "conversation";
}

export function createPlan(intent: TaskIntent, canSearch: boolean): OrchestrationPlan {
  const steps: OrchestrationPlan["steps"] = [];
  if (intent === "research" && canSearch) steps.push({ id: "search", kind: "tool", toolId: "web_search", status: "planned" });
  steps.push({ id: "answer", kind: "response", status: "planned" });
  return { intent, complexity: steps.length > 1 ? "multi_step" : "simple", steps: steps.slice(0, MAX_STEPS) };
}

function isSearchInput(value: unknown): value is { query: string } {
  return !!value && typeof value === "object" && typeof (value as { query?: unknown }).query === "string"
    && (value as { query: string }).query.trim().length > 0
    && (value as { query: string }).query.length <= MAX_QUERY_LENGTH;
}

function isSearchOutput(value: unknown): value is SearchOutcome {
  if (!value || typeof value !== "object" || !Array.isArray((value as SearchOutcome).results)) return false;
  return (value as SearchOutcome).results.length <= 5 && (value as SearchOutcome).results.every((item) => {
    try {
      const url = new URL(item.url);
      return (url.protocol === "https:" || url.protocol === "http:") && typeof item.title === "string"
        && typeof item.snippet === "string" && item.title.length <= 500 && item.snippet.length <= 5000;
    } catch { return false; }
  });
}

const tools: Record<string, ActionTool<any, any>> = {
  web_search: {
    id: "web_search",
    permission: "automatic_read",
    timeoutMs: 6500,
    maxAttempts: 1,
    validate: isSearchInput,
    run: async ({ query }) => webSearch(query),
    verify: isSearchOutput,
  },
};

/** Execute only registered tools; malformed results and tool errors stop the plan safely. */
export async function executeTool<T>(toolId: string, input: unknown): Promise<T | null> {
  const tool = tools[toolId];
  if (!tool || tool.permission !== "automatic_read" || !tool.validate(input)) {
    logger.warn("Ferramenta recusada pelo contrato", { toolId });
    return null;
  }

  const attempts = Math.min(Math.max(1, tool.maxAttempts), MAX_ATTEMPTS);
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), tool.timeoutMs);
    const started = Date.now();
    try {
      const output = await Promise.race([
        tool.run(input, { signal: controller.signal }),
        new Promise<never>((_, reject) => controller.signal.addEventListener("abort", () => reject(new Error("tool_timeout")), { once: true })),
      ]);
      if (!tool.verify(output)) throw new Error("tool_output_invalid");
      logger.info("Ferramenta concluída", { toolId, attempt, elapsedMs: Date.now() - started });
      return output as T;
    } catch (error) {
      logger.warn("Falha na ferramenta", { toolId, attempt, elapsedMs: Date.now() - started, error: String(error) });
      if (attempt === attempts) return null;
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}

export async function orchestrate(input: OrchestrationInput): Promise<{ plan: OrchestrationPlan; search: SearchOutcome | null; searchLatencyMs: number }> {
  const intent = classifyIntent(input);
  const requestedSearch = intent === "research";
  const canSearch = requestedSearch && isSearchProviderConfigured();
  const plan = createPlan(intent, canSearch);
  let search: SearchOutcome | null = null;
  let searchLatencyMs = 0;
  for (const step of plan.steps) {
    if (step.kind !== "tool" || !step.toolId) continue;
    // Query vem da mensagem explícita e recebe limite antes de alcançar a integração externa.
    const query = (input.searchQuery ?? input.message).trim().slice(0, MAX_QUERY_LENGTH);
    const started = Date.now();
    search = await executeTool<SearchOutcome>(step.toolId, { query });
    searchLatencyMs += Date.now() - started;
  }
  logger.info("Plano do orquestrador", { intent: plan.intent, complexity: plan.complexity, steps: plan.steps.map((step) => step.id) });
  return { plan, search, searchLatencyMs };
}
