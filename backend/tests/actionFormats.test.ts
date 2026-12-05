import assert from "assert";
import { generateActionFile, generateDesignedReportPdf } from "../src/actionFormats";

async function main() {
  const plain = await generateActionFile("md", "# Relatório\nTexto");
  assert.strictEqual(plain.mime, "text/markdown; charset=utf-8");
  assert.strictEqual(plain.data.toString("utf8"), "# Relatório\nTexto");

  const pdf = await generateActionFile("pdf", "Relatório de teste");
  assert.strictEqual(pdf.data.subarray(0, 4).toString(), "%PDF");

  for (const format of ["docx", "xlsx", "pptx"] as const) {
    const input = format === "xlsx" ? "Tema,Impacto\nClima,Alto" : "# Relatório\n\n## Contexto\n- Item de teste";
    const generated = await generateActionFile(format, input);
    assert.strictEqual(generated.data.subarray(0, 2).toString(), "PK", `${format} deve ser um pacote Office válido`);
    assert(generated.data.length > 500, `${format} não pode estar vazio`);
  }

  const designed = await generateDesignedReportPdf("Relatório socioambiental", "# Relatório\n\n## Resumo\nConteúdo pesquisado.\n\n| Tema | Ação |\n|---|---|\n| Água | Proteger |\n\n- Incluir recomendações");
  assert.strictEqual(designed.subarray(0, 4).toString(), "%PDF");
  assert(designed.length > 2_000, "a prévia diagramada precisa conter capa e páginas internas");
  assert.strictEqual((designed.toString("latin1").match(/\/Type\s*\/Page\b/g) || []).length, 2, "conteúdo curto deve gerar apenas capa e uma página interna");
  console.log("✅ exportações e prévia PDF diagramada geram arquivos válidos");
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
