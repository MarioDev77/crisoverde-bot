/**
 * prompt.test.ts — Etapa 1 (inteligência): garante que o prompt de sistema carrega as regras de
 * interpretação, adaptação de nível, variedade e honestidade, e que as regras anteriores
 * (segurança, pesquisa honesta, fatos do projeto) continuam presentes.
 */
import assert from "node:assert";
process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || "test";

const results: { name: string; pass: boolean; err?: string }[] = [];
function t(name: string, fn: () => void) {
  try { fn(); results.push({ name, pass: true }); }
  catch (e) { results.push({ name, pass: false, err: String((e as Error).message) }); }
}

async function main() {
  const { buildSystemPrompt } = await import("../src/prompts");
  const base = buildSystemPrompt({ searchStatus: "not_needed" });

  t("interpretação: resolve referências pelo histórico e declara suposições", () => {
    assert.ok(base.includes("Resolva referências com o histórico"));
    assert.ok(base.includes("diga a suposição em uma frase"));
  });
  t("nível: adapta ao conhecimento da pessoa e troca de caminho quando não entendeu", () => {
    assert.ok(base.includes("NÍVEL DE CONHECIMENTO DA PESSOA"));
    assert.ok(base.includes("NÃO repita a mesma explicação"));
  });
  t("variedade: proíbe fecho/abertura repetidos", () => {
    assert.ok(base.includes("NATURALIDADE E VARIEDADE"));
    assert.ok(base.includes("Varie a forma de começar e de terminar"));
  });
  t("honestidade: não inventa e admite incerteza", () => {
    assert.ok(base.includes("NUNCA invente fatos, números, datas, nomes, leis, citações, links"));
    assert.ok(base.includes('Prefira "não tenho certeza"'));
  });
  t("projeto: só afirma o que consta na base e indica canais oficiais", () => {
    assert.ok(base.includes("afirme SOMENTE o que está escrito na BASE DE CONHECIMENTO OFICIAL abaixo"));
    assert.ok(base.includes("Informações da internet não são informações oficiais da Crisoverde"));
    assert.ok(base.indexOf("COMO USAR ESTAS INFORMAÇÕES") < base.indexOf("## BASE DE CONHECIMENTO OFICIAL DA CRISOVERDE"));
  });
  t("fatos do projeto preservados (valor da Crisomoeda, fundador, emancipação)", () => {
    assert.ok(base.includes("R$0,25") && base.includes("Eduardo Soares") && base.includes("12/03/1962"));
  });
  t("segurança e pesquisa honesta preservadas", () => {
    assert.ok(base.includes("SEGURANÇA E LIMITES"));
    const off = buildSystemPrompt({ searchStatus: "unavailable" });
    assert.ok(off.includes("NÃO tem acesso à internet") && off.includes("Nunca diga que pesquisou"));
    assert.ok(!base.includes("obtidos de verdade"));
  });
  t("memória descrita com fidelidade: histórico salvo na conta e controles do usuário", () => {
    assert.ok(base.includes("As conversas ficam salvas na conta da pessoa"));
    assert.ok(!base.includes("só existe enquanto a página estiver aberta"));
    assert.ok(base.includes('botão "Memória"'));
  });
  t("tamanho do prompt estático dentro do orçamento (≤ 18000 caracteres)", () => {
    assert.ok(base.length <= 18000, `tamanho atual: ${base.length}`);
  });

  const failed = results.filter((r) => !r.pass);
  for (const r of results) console.log(`${r.pass ? "✅" : "❌"} ${r.name}${r.err ? `\n     → ${r.err}` : ""}`);
  console.log(`\n${results.length - failed.length}/${results.length} testes de prompt passaram (prompt: ${base.length} chars)`);
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
