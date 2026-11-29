/**
 * Testes do parser de markdown do frontend (função pura, sem React). Foco: segurança dos links,
 * ausência de HTML interpretado, blocos de código e desempenho com entradas hostis.
 */
import assert from "assert";
import { parseInline, parseMarkdown } from "../../frontend/lib/markdown";

const results: { name: string; pass: boolean; err?: string }[] = [];
function t(name: string, fn: () => void) {
  try { fn(); results.push({ name, pass: true }); }
  catch (e) { results.push({ name, pass: false, err: String((e as Error)?.message ?? e) }); }
}

t("links: só http(s) viram link; javascript:/data: ficam como texto", () => {
  const bad = parseInline("[clique](javascript:alert(1)) e [x](data:text/html,<b>) e [y](//evil.com)");
  assert.ok(!bad.some((i) => i.t === "link"), JSON.stringify(bad));
  const ok = parseInline("veja [site](https://crisoverde.com.br/a?b=1)");
  assert.deepStrictEqual(ok[1], { t: "link", v: "site", href: "https://crisoverde.com.br/a?b=1" });
});

t("URL solta vira link sem a pontuação final", () => {
  const r = parseInline("acesse https://exemplo.com/pagina, ok?");
  assert.deepStrictEqual(r[1], { t: "link", v: "https://exemplo.com/pagina", href: "https://exemplo.com/pagina" });
});

t("HTML nunca é interpretado: <script> e <img onerror> permanecem texto puro", () => {
  const blocks = parseMarkdown('<script>alert(1)</script>\n<img src=x onerror=alert(1)>');
  assert.strictEqual(blocks.length, 1);
  const flat = JSON.stringify(blocks);
  assert.ok(flat.includes("<script>alert(1)</script>"));
  assert.ok(blocks[0].t === "p");
});

t("bloco de código com linguagem, sem formatação interna", () => {
  const b = parseMarkdown("antes\n```ts\nconst a = **b** * 2;\n```\ndepois");
  assert.strictEqual(b.length, 3);
  assert.deepStrictEqual(b[1], { t: "code", lang: "ts", code: "const a = **b** * 2;" });
});

t("bloco de código sem fechamento (resposta cortada) vira código até o fim", () => {
  const b = parseMarkdown("```js\nlet x = 1;\nlet y = 2;");
  assert.deepStrictEqual(b, [{ t: "code", lang: "js", code: "let x = 1;\nlet y = 2;" }]);
});

t("listas, títulos e citações", () => {
  const b = parseMarkdown("## Título\n- a\n- b\n\n1. um\n2. dois\n> citado");
  assert.deepStrictEqual(b.map((x) => x.t), ["heading", "ul", "ol", "quote"]);
  assert.strictEqual((b[1] as any).items.length, 2);
  assert.strictEqual((b[2] as any).items.length, 2);
});

t("negrito, itálico, código inline e Crisomoeda; '2 * 3 * 4' não vira itálico", () => {
  const r = parseInline("**forte** e *leve* e `x` e Crisomoedas");
  assert.deepStrictEqual(r.map((i) => i.t), ["bold", "text", "italic", "text", "code", "text", "badge"]);
  assert.ok(!parseInline("2 * 3 * 4").some((i) => i.t === "italic"));
});

t("parágrafo preserva quebras de linha simples", () => {
  const b = parseMarkdown("linha 1\nlinha 2");
  assert.strictEqual(b.length, 1);
  assert.strictEqual((b[0] as any).lines.length, 2);
});

t("desempenho: entradas hostis grandes processam rápido (sem backtracking catastrófico)", () => {
  const inputs = [
    "*a".repeat(50_000), "**".repeat(50_000), "[".repeat(30_000), "`".repeat(30_000),
    "http://" + "a".repeat(100_000), "[x](" + "h".repeat(100_000), "- ".repeat(20_000),
    "```\n" + "x\n".repeat(20_000),
  ];
  const t0 = Date.now();
  for (const s of inputs) parseMarkdown(s);
  assert.ok(Date.now() - t0 < 2000, `demorou ${Date.now() - t0}ms`);
});

t("tabela: cabeçalho, alinhamento e linhas; células passam pelo parser inline", () => {
  const b = parseMarkdown("| Item | Qtd |\n|:---|---:|\n| **vidro** | 3 |\n| papel | 5 |");
  assert.strictEqual(b.length, 1);
  const tb = b[0] as any;
  assert.strictEqual(tb.t, "table");
  assert.deepStrictEqual(tb.align, ["left", "right"]);
  assert.strictEqual(tb.rows.length, 2);
  assert.strictEqual(tb.rows[0][0][0].t, "bold");
});
t("tabela sem barras nas pontas e linha curta é completada; barra escapada fica no texto", () => {
  const tb = parseMarkdown("a | b\n--|--\nx |\ny \\| z | w")[0] as any;
  assert.strictEqual(tb.t, "table");
  assert.strictEqual(tb.rows[0].length, 2); // linha curta completada com célula vazia
  assert.strictEqual(tb.rows[1][0][0].v, "y | z");
});
t("tabela termina na linha em branco e o parágrafo seguinte continua normal", () => {
  const b = parseMarkdown("| a |\n|---|\n| 1 |\n\ndepois");
  assert.deepStrictEqual(b.map((x) => x.t), ["table", "p"]);
});
t("'a | b' sem linha separadora continua parágrafo; HTML na célula continua texto", () => {
  assert.strictEqual(parseMarkdown("a | b")[0].t, "p");
  const tb = parseMarkdown("| x |\n|---|\n| <script>alert(1)</script> |")[0] as any;
  assert.strictEqual(tb.rows[0][0][0].v, "<script>alert(1)</script>");
});
t("linha horizontal (---, ***) não vira lista; '* * *' é hr, '* item' continua lista", () => {
  assert.deepStrictEqual(parseMarkdown("a\n\n---\n\nb").map((x) => x.t), ["p", "hr", "p"]);
  assert.strictEqual(parseMarkdown("* * *")[0].t, "hr");
  assert.strictEqual(parseMarkdown("* item")[0].t, "ul");
});
t("desempenho: tabela enorme é limitada (200 linhas, 12 colunas) e processa rápido", () => {
  const start = Date.now();
  const cols = Array.from({ length: 40 }, (_, i) => `c${i}`).join(" | ");
  const sep = Array.from({ length: 40 }, () => "---").join("|");
  const rows = Array.from({ length: 5000 }, () => cols).join("\n");
  const tb = parseMarkdown(`${cols}\n${sep}\n${rows}`)[0] as any;
  assert.ok(tb.t === "table" ? tb.rows.length <= 200 && tb.head.length <= 12 : true);
  const hostile = ("|" + "-".repeat(50) + " ").repeat(2000);
  parseMarkdown(`a|b\n${hostile}`);
  assert.ok(Date.now() - start < 1500, `lento: ${Date.now() - start}ms`);
});

const failed = results.filter((r) => !r.pass);
for (const r of results) console.log(`${r.pass ? "✅" : "❌"} ${r.name}${r.err ? `\n     → ${r.err}` : ""}`);
console.log(`\n${results.length - failed.length}/${results.length} testes de markdown passaram`);
process.exit(failed.length ? 1 : 0);
