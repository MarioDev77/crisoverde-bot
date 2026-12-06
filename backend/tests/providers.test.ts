import assert from "node:assert/strict";
import { OpenAICompatibleAdapter } from "../src/ai/providers/openaiCompatible";
import { classifyTask, generateWithProviders, listAIModels, testAIProvider } from "../src/ai/providers";
import { AIProviderError } from "../src/ai/gemini";
import { classifyWithCloudflare, createCloudflareEmbeddings } from "../src/ai/providers/cloudflare";

const envKeys = ["GROQ_API_KEY", "OPENROUTER_API_KEY", "OPENROUTER_MODEL", "NVIDIA_API_KEY", "NVIDIA_MODEL", "CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", "AI_ALLOW_PAID_MODELS", "AI_ALLOW_PAID_GROQ", "AI_ALLOW_PAID_OPENROUTER", "AI_ALLOW_PAID_NVIDIA", "AI_ALLOW_PAID_CLOUDFLARE", "AI_DEFAULT_PROVIDER", "AI_MAX_RETRIES"];
const originalEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
const originalFetch = globalThis.fetch;
function resetEnv() { for (const key of envKeys) delete process.env[key]; }
function jsonResponse(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }); }

async function run() {
  resetEnv();
  const providerModel = {
    provider: "groq" as const, modelId: "openai/gpt-oss-20b", capabilities: { text: true, vision: false, streaming: true, json: true, tools: false, embeddings: false },
    maxContextTokens: 4096, priceKind: "free" as const, inputUsdPerMillion: null, outputUsdPerMillion: null, priceVerifiedAt: null,
    configured: true, allowedByCostPolicy: true, status: "ready" as const,
  };
  let requestBody: any;
  globalThis.fetch = async (input, init) => {
    assert.equal(String(input), "https://provider.test/v1/chat/completions");
    requestBody = JSON.parse(String(init?.body));
    return jsonResponse({ model: "gpt-test", choices: [{ message: { content: "Olá!" } }], usage: { prompt_tokens: 3, completion_tokens: 2, total_tokens: 5 } });
  };
  const adapter = new OpenAICompatibleAdapter({ id: "groq", apiKey: "test-secret", baseUrl: "https://provider.test/v1", model: providerModel, timeoutMs: 2000 });
  const result = await adapter.generate({ systemInstruction: "Sistema", turns: [{ role: "user", text: "Oi" }] });
  assert.equal(result.text, "Olá!");
  assert.equal(result.provider, "groq");
  assert.equal(result.usage.totalTokens, 5);
  assert.equal(requestBody.stream, false);
  assert.equal(requestBody.messages[1].content, "Oi");

  await assert.rejects(() => adapter.generate({ systemInstruction: "", turns: [{ role: "user", text: "x", parts: [{ inlineData: { mimeType: "image/png", data: "AA==" } }] }] }), AIProviderError);
  globalThis.fetch = async () => jsonResponse({ error: { message: "secret-bearing body" } }, 429);
  await assert.rejects(() => adapter.generate({ systemInstruction: "", turns: [{ role: "user", text: "x" }] }), (error: unknown) => error instanceof AIProviderError && error.kind === "rate_limit" && !error.message.includes("secret-bearing"));

  resetEnv();
  process.env.OPENROUTER_API_KEY = "fake-test-key";
  let routedUrl = "";
  globalThis.fetch = async (input) => {
    routedUrl = String(input);
    return jsonResponse({ model: "free-test-model", choices: [{ message: { content: "Resposta via OpenRouter" } }] });
  };
  const routed = await generateWithProviders({ systemInstruction: "", turns: [{ role: "user", text: "Oi" }] });
  assert.equal(routed.provider, "openrouter");
  assert.equal(routed.text, "Resposta via OpenRouter");
  assert.match(routedUrl, /openrouter\.ai\/api\/v1\/chat\/completions$/);

  resetEnv();
  process.env.GROQ_API_KEY = "configured-but-cost-blocked";
  const groq = listAIModels().find((model) => model.provider === "groq");
  assert.equal(groq?.status, "blocked_paid");
  assert.equal(groq?.allowedByCostPolicy, false);
  process.env.AI_ALLOW_PAID_GROQ = "true";
  process.env.NVIDIA_API_KEY = "configured-but-still-blocked";
  assert.equal(listAIModels().find((model) => model.provider === "groq")?.status, "ready");
  assert.equal(listAIModels().find((model) => model.provider === "nvidia")?.status, "blocked_paid");
  delete process.env.AI_ALLOW_PAID_GROQ;
  delete process.env.NVIDIA_API_KEY;
  assert.equal(classifyTask("corrija este bug em TypeScript"), "code");
  assert.equal(classifyTask("explique o ciclo da água para a escola"), "education");
  assert.equal(classifyTask("analise tecnicamente este cenário"), "reasoning");

  // Verifica cada configuração de endpoint com fetch simulado. Nenhuma credencial real é usada.
  resetEnv();
  process.env.GROQ_API_KEY = "fake-groq-key";
  process.env.OPENROUTER_API_KEY = "fake-openrouter-key";
  process.env.NVIDIA_API_KEY = "fake-nvidia-key";
  process.env.CLOUDFLARE_API_TOKEN = "fake-cloudflare-token";
  process.env.CLOUDFLARE_ACCOUNT_ID = "fake-account";
  process.env.AI_ALLOW_PAID_MODELS = "true";
  const cloudflareModel = listAIModels().find((model) => model.provider === "cloudflare");
  assert.equal(cloudflareModel?.modelId, "@cf/qwen/qwen3.8-27b");
  assert.equal(cloudflareModel?.configured, true);
  const calls: Array<{ url: string; method: string }> = [];
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calls.push({ url, method: String(init?.method || "GET") });
    if (url.includes("/chat/completions")) return jsonResponse({ model: "test-model", choices: [{ message: { content: "conversation" } }], usage: { prompt_tokens: 2, completion_tokens: 1 } });
    if (url.includes("/ai/run/")) return jsonResponse({ result: { data: [[0.1, 0.2, 0.3]] } });
    return jsonResponse({ success: true, result: [] });
  };
  assert.equal((await testAIProvider("groq")).ok, true);
  assert.equal((await testAIProvider("openrouter")).ok, true);
  assert.equal((await testAIProvider("nvidia")).ok, true);
  assert.equal((await testAIProvider("cloudflare")).ok, true);
  assert.equal(await classifyWithCloudflare("oi"), "conversation");
  assert.deepEqual(await createCloudflareEmbeddings("texto teste"), [[0.1, 0.2, 0.3]]);
  assert(calls.some((call) => call.url.startsWith("https://api.groq.com/openai/v1/models")));
  assert(calls.some((call) => call.url.startsWith("https://openrouter.ai/api/v1/models")));
  assert(calls.some((call) => call.url.startsWith("https://integrate.api.nvidia.com/v1/chat/completions")));
  assert(calls.some((call) => call.url.startsWith("https://api.cloudflare.com/client/v4/accounts/fake-account/ai/models/search")));
  assert(calls.some((call) => call.url.startsWith("https://api.cloudflare.com/client/v4/accounts/fake-account/ai/v1/chat/completions")));
  assert(calls.some((call) => call.url.startsWith("https://api.cloudflare.com/client/v4/accounts/fake-account/ai/run/@cf/qwen/qwen3-embedding-0.6b")));
  console.log("✅ Provedores: contrato, sanitização de erro, anexo incompatível, roteamento gratuito e bloqueio de custos validados");
}

run().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => {
  globalThis.fetch = originalFetch;
  for (const key of envKeys) originalEnv[key] === undefined ? delete process.env[key] : process.env[key] = originalEnv[key]!;
});
