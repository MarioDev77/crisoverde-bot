/**
 * Testes das regras de anexo do campo de mensagem (frontend/lib/attachments.ts).
 */
import assert from "assert";
import { MAX_FILE_BYTES, guessMime, validateFile } from "../../frontend/lib/attachments";

const results: { name: string; pass: boolean; err?: string }[] = [];
function t(name: string, fn: () => void) {
  try { fn(); results.push({ name, pass: true }); }
  catch (e) { results.push({ name, pass: false, err: String((e as Error)?.message ?? e) }); }
}

t("aceita imagem, PDF e texto dentro do limite", () => {
  assert.strictEqual(validateFile({ name: "a.png", size: 1000, type: "image/png" }), null);
  assert.strictEqual(validateFile({ name: "a.pdf", size: 1000, type: "application/pdf" }), null);
  assert.strictEqual(validateFile({ name: "notas.md", size: 10, type: "" }), null); // tipo vazio: vale a extensão
});
t("recusa arquivo acima de 5 MB, com o nome no aviso", () => {
  const msg = validateFile({ name: "grande.pdf", size: MAX_FILE_BYTES + 1, type: "application/pdf" });
  assert.ok(msg && msg.includes("grande.pdf") && msg.includes("5 MB"));
  assert.strictEqual(validateFile({ name: "ok.pdf", size: MAX_FILE_BYTES, type: "application/pdf" }), null);
});
t("recusa formatos não suportados (executável, zip)", () => {
  assert.ok(validateFile({ name: "setup.exe", size: 10, type: "application/x-msdownload" }));
  assert.ok(validateFile({ name: "a.zip", size: 10, type: "application/zip" }));
});
t("guessMime por extensão", () => {
  assert.strictEqual(guessMime("a.ts"), "text/javascript");
  assert.strictEqual(guessMime("a.PY"), "text/plain");
  assert.strictEqual(guessMime("a.csv"), "text/csv");
  assert.strictEqual(guessMime("a.bin"), "application/octet-stream");
});

const failed = results.filter((r) => !r.pass);
for (const r of results) console.log(r.pass ? `✅ ${r.name}` : `❌ ${r.name}\n   ${r.err}`);
console.log(`\n${results.length - failed.length}/${results.length} testes de anexos passaram`);
if (failed.length) process.exit(1);
