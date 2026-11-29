/**
 * Testes do realce de sintaxe (frontend/lib/highlight.ts). A propriedade mais importante: nunca perder nem
 * alterar o código — concatenar os trechos devolve exatamente o original, mesmo com entradas hostis.
 */
import assert from "assert";
import { highlight } from "../../frontend/lib/highlight";

const results: { name: string; pass: boolean; err?: string }[] = [];
function t(name: string, fn: () => void) {
  try { fn(); results.push({ name, pass: true }); }
  catch (e) { results.push({ name, pass: false, err: String((e as Error)?.message ?? e) }); }
}
const join = (code: string, lang: string) => highlight(code, lang).map((x) => x.v).join("");
const kinds = (code: string, lang: string) => highlight(code, lang).filter((x) => x.k !== "plain").map((x) => `${x.k}:${x.v}`);

t("JS: palavras-chave, string, número, comentário e chamada de função", () => {
  assert.deepStrictEqual(kinds('const x = foo(42, "a"); // fim', "ts"), ["kw:const", "fn:foo", "num:42", 'str:"a"', "com:// fim"]);
});
t("Python: def/return, comentário # e docstring tripla", () => {
  const k = kinds('def f(x):\n    """doc\nlinha"""\n    return x  # ok', "python");
  assert.ok(k.includes("kw:def") && k.includes("kw:return") && k.includes("com:# ok"));
  assert.ok(k.some((x) => x.startsWith('str:"""doc')));
});
t("SQL: palavras-chave sem diferenciar maiúsculas", () => {
  assert.deepStrictEqual(kinds("select * from t where id = 1", "sql"), ["kw:select", "kw:from", "kw:where", "num:1"]);
  assert.ok(kinds("SELECT 1", "sql").includes("kw:SELECT"));
});
t("shell: # só é comentário no começo de uma palavra (URL com # não vira comentário)", () => {
  assert.ok(!kinds("curl http://a/b#frag", "bash").some((x) => x.startsWith("com:")));
  assert.ok(kinds("ls # lista", "bash").includes("com:# lista"));
});
t("número dentro de identificador não é número (var1, x2)", () => {
  assert.deepStrictEqual(kinds("var1 + x2", "js"), []);
});
t("linguagem desconhecida: só strings e números, sem inventar palavras-chave", () => {
  assert.deepStrictEqual(kinds('if x == "a" then 3', "klingon"), ['str:"a"', "num:3"]);
});
t("string sem fechamento termina na linha (não engole o resto do código)", () => {
  const toks = highlight('x = "abc\ny = 2', "py");
  assert.ok(toks.some((x) => x.k === "num" && x.v === "2"));
});
t("invariante: o texto original nunca muda (várias linguagens e entradas estranhas)", () => {
  const samples = ["", " ", "\n\n", "/* aberto", '"', "'''", "`${a}`", "a\\", "🙂 const é = 1", "<script>alert(1)</script>", "// só comentário", "\"\\\"", "0x1F.5e3_9"];
  for (const lang of ["js", "python", "sql", "bash", "java", "json", "css", "html", "", "x"]) {
    for (const s of samples) assert.strictEqual(join(s, lang), s, `${lang}: ${JSON.stringify(s)}`);
  }
});
t("HTML nunca é interpretado: <script> permanece texto nos trechos", () => {
  assert.strictEqual(join("<img src=x onerror=alert(1)>", "html"), "<img src=x onerror=alert(1)>");
});
t("desempenho: entrada hostil grande processa rápido; acima do teto vira um trecho só", () => {
  const start = Date.now();
  const hostile = '"\\'.repeat(9000) + "/*".repeat(900);
  assert.strictEqual(join(hostile, "js"), hostile);
  const huge = "a".repeat(50_000);
  assert.strictEqual(highlight(huge, "js").length, 1);
  assert.ok(Date.now() - start < 1500, `lento: ${Date.now() - start}ms`);
});

const failed = results.filter((r) => !r.pass);
for (const r of results) console.log(r.pass ? `✅ ${r.name}` : `❌ ${r.name}\n   ${r.err}`);
console.log(`\n${results.length - failed.length}/${results.length} testes de realce de sintaxe passaram`);
if (failed.length) process.exit(1);
