/**
 * learning.test.ts — Etapa 3 (frontend, lógica pura): partida do quiz, pontuação, resultado,
 * mensagem de "explique meus erros" e mensagens das ferramentas de aprendizagem.
 */
import assert from "node:assert";
import * as quizLib from "../../frontend/lib/quiz";
import * as learning from "../../frontend/lib/learning";

const results: { name: string; pass: boolean; err?: string }[] = [];
function t(name: string, fn: () => void) {
  try { fn(); results.push({ name, pass: true }); }
  catch (e) { results.push({ name, pass: false, err: String((e as Error)?.message ?? e) }); }
}

const quiz: quizLib.Quiz = {
  id: "q1", topic: "Reciclagem", level: "iniciante", source: "general",
  questions: [0, 1, 2].map((i) => ({
    question: `Pergunta ${i}?`, options: ["a", "b", "c", "d"].map((o) => `${o}${i}`), correctIndex: i, explanation: `Porque ${i}.`,
  })),
};
const play = (answers: number[]) => {
  let run = quizLib.startRun(quiz);
  for (const a of answers) { run = quizLib.quizReducer(quiz, run, { type: "select", option: a }); run = quizLib.quizReducer(quiz, run, { type: "next" }); }
  return run;
};

t("partida: começa na 1ª pergunta, sem respostas", () => {
  const r = quizLib.startRun(quiz);
  assert.deepStrictEqual(r, { index: 0, answers: [null, null, null], revealed: false, finished: false });
});
t("partida: responder revela o feedback; não dá para trocar a resposta nem avançar sem responder", () => {
  let r = quizLib.startRun(quiz);
  assert.strictEqual(quizLib.quizReducer(quiz, r, { type: "next" }), r);
  r = quizLib.quizReducer(quiz, r, { type: "select", option: 2 });
  assert.ok(r.revealed && r.answers[0] === 2);
  assert.strictEqual(quizLib.quizReducer(quiz, r, { type: "select", option: 0 }).answers[0], 2);
});
t("partida: ignora alternativa inexistente", () => {
  const r = quizLib.startRun(quiz);
  for (const bad of [-1, 4, 1.5, NaN]) assert.strictEqual(quizLib.quizReducer(quiz, r, { type: "select", option: bad }), r);
});
t("partida: avança pergunta a pergunta e termina na última", () => {
  let r = quizLib.startRun(quiz);
  r = quizLib.quizReducer(quiz, r, { type: "select", option: 0 });
  r = quizLib.quizReducer(quiz, r, { type: "next" });
  assert.ok(r.index === 1 && !r.revealed && !r.finished);
  const done = play([0, 1, 2]);
  assert.ok(done.finished && done.answers.join() === "0,1,2");
  assert.strictEqual(quizLib.quizReducer(quiz, done, { type: "select", option: 0 }), done); // terminada: imutável
});
t("pontuação: acertos, porcentagem e lista de erros", () => {
  const s = quizLib.scoreQuiz(quiz, [0, 3, 2]);
  assert.deepStrictEqual(s, { correct: 2, total: 3, pct: 67, wrong: [1] });
  assert.deepStrictEqual(quizLib.scoreQuiz(quiz, [null, null, null]).wrong, [0, 1, 2]);
  assert.strictEqual(quizLib.scoreQuiz({ ...quiz, questions: [] }, []).pct, 0);
});
t("resultado: faixas de mensagem cobrem 0–100 sem lacunas", () => {
  const titles = new Set<string>();
  for (let p = 0; p <= 100; p++) { const r = quizLib.resultTier(p); assert.ok(r.title && r.message); titles.add(r.title); }
  assert.strictEqual(titles.size, 5);
  assert.strictEqual(quizLib.resultTier(100).title, "Perfeito!");
});
t("explicar erros: lista só as erradas, com a resposta da pessoa e a certa", () => {
  const m = quizLib.buildReviewMessage(quiz, [0, 3, null]);
  assert.ok(m.includes("Reciclagem") && m.includes("iniciante"));
  assert.ok(m.includes("Pergunta 1?") && m.includes("Minha resposta: d1") && m.includes("Resposta certa: b1"));
  assert.ok(m.includes("(não respondi)") && !m.includes("Pergunta 0?"));
  assert.strictEqual(quizLib.buildReviewMessage(quiz, [0, 1, 2]), "");
});
t("explicar erros: nunca passa de 2000 caracteres (limite do chat) e avisa o que ficou de fora", () => {
  const long: quizLib.Quiz = { ...quiz, questions: Array.from({ length: 10 }, (_, i) => ({
    question: "P".repeat(250) + i, options: ["x".repeat(150), "y".repeat(150), "z".repeat(150), "w".repeat(150)], correctIndex: 0, explanation: "e".repeat(20),
  })) };
  const m = quizLib.buildReviewMessage(long, long.questions.map(() => 1));
  assert.ok(m.length <= 2000, String(m.length));
  assert.ok(/ficaram de fora/.test(m));
});
t("ferramentas: 7 recursos, cada um (menos o quiz) com modo do chat", () => {
  assert.strictEqual(learning.LEARNING_TOOLS.length, 7);
  assert.strictEqual(new Set(learning.LEARNING_TOOLS.map((x) => x.id)).size, 7);
  for (const tool of learning.LEARNING_TOOLS) assert.strictEqual(!!tool.mode, tool.id !== "quiz");
});
t("ferramentas: mensagem traz tema e nível; tema é limpo e limitado a 80", () => {
  const m = learning.buildLearningMessage("challenge", "  <b>Compostagem</b>  ", "intermediario");
  assert.ok(m.includes("bCompostagem/b") && m.includes("intermediário") && !m.includes("<"));
  assert.ok(learning.normalizeTopic("x".repeat(200)).length === 80);
  for (const tool of learning.LEARNING_TOOLS) if (tool.mode) assert.ok(learning.buildLearningMessage(tool.mode, "Água", "avancado").includes("Água"));
});
t("ferramentas: validação do tema (mínimo 3 letras, ignora espaços e símbolos removidos)", () => {
  assert.ok(learning.isValidTopic("Água") && !learning.isValidTopic("  ab ") && !learning.isValidTopic("<>`"));
  assert.ok(learning.SUGGESTED_TOPICS.every((tp) => learning.isValidTopic(tp) && tp.length <= learning.TOPIC_MAX));
});

const failed = results.filter((r) => !r.pass);
for (const r of results) console.log(`${r.pass ? "✅" : "❌"} ${r.name}${r.err ? `\n     → ${r.err}` : ""}`);
console.log(`\n${results.length - failed.length}/${results.length} testes de aprendizagem passaram`);
process.exit(failed.length ? 1 : 0);
