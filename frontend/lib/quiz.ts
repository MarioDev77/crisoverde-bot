/**
 * quiz.ts — lógica pura do quiz (sem React e sem rede): tipos, estado da partida, pontuação e a
 * mensagem de "explique meus erros". Mantida separada da tela para ser testada sem navegador.
 */

export type QuizLevel = "iniciante" | "intermediario" | "avancado";
export type QuizSource = "general" | "crisoverde";

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface Quiz {
  id: string;
  topic: string;
  level: QuizLevel;
  source: QuizSource;
  questions: QuizQuestion[];
}

export interface QuizRequest {
  topic?: string;
  level: QuizLevel;
  count: number;
  source: QuizSource;
}

// ─── Partida ──────────────────────────────────────────────────────────────────

export interface QuizRun {
  /** Pergunta atual (0-based). */
  index: number;
  /** Alternativa escolhida em cada pergunta (null = ainda não respondida). */
  answers: (number | null)[];
  /** A pergunta atual já foi respondida e o feedback está à mostra. */
  revealed: boolean;
  finished: boolean;
}

export type QuizAction = { type: "select"; option: number } | { type: "next" };

export function startRun(quiz: Quiz): QuizRun {
  return { index: 0, answers: quiz.questions.map(() => null), revealed: false, finished: false };
}

/** Transição pura: escolher uma alternativa (só vale uma vez por pergunta) ou avançar. */
export function quizReducer(quiz: Quiz, run: QuizRun, action: QuizAction): QuizRun {
  if (run.finished) return run;
  if (action.type === "select") {
    if (run.revealed) return run; // não dá para trocar a resposta depois do feedback
    const q = quiz.questions[run.index];
    if (!q || !Number.isInteger(action.option) || action.option < 0 || action.option >= q.options.length) return run;
    const answers = run.answers.slice();
    answers[run.index] = action.option;
    return { ...run, answers, revealed: true };
  }
  // next
  if (!run.revealed) return run; // precisa responder antes de avançar
  if (run.index + 1 >= quiz.questions.length) return { ...run, finished: true };
  return { ...run, index: run.index + 1, revealed: false };
}

// ─── Resultado ────────────────────────────────────────────────────────────────

export interface QuizScore {
  correct: number;
  total: number;
  /** 0–100, arredondado. */
  pct: number;
  /** Índices das perguntas erradas ou não respondidas. */
  wrong: number[];
}

export function scoreQuiz(quiz: Quiz, answers: (number | null)[]): QuizScore {
  const total = quiz.questions.length;
  const wrong: number[] = [];
  let correct = 0;
  quiz.questions.forEach((q, i) => {
    if (answers[i] === q.correctIndex) correct++;
    else wrong.push(i);
  });
  return { correct, total, pct: total ? Math.round((correct / total) * 100) : 0, wrong };
}

export function resultTier(pct: number): { title: string; message: string } {
  if (pct === 100) return { title: "Perfeito!", message: "Você acertou tudo. Que tal subir o nível ou tentar outro tema?" };
  if (pct >= 80) return { title: "Muito bem!", message: "Você domina bem esse assunto. Veja o que escapou e fica ainda melhor." };
  if (pct >= 60) return { title: "Bom caminho!", message: "Você já sabe boa parte. Revise as explicações das que errou." };
  if (pct >= 40) return { title: "Está aprendendo!", message: "Errar faz parte. Leia as explicações e tente de novo." };
  return { title: "Vamos com calma", message: "Esse tema é novo para você, e tudo bem. Peça à CRISO.AI para explicar os pontos que errou." };
}

const LEVEL_LABEL: Record<QuizLevel, string> = { iniciante: "iniciante", intermediario: "intermediário", avancado: "avançado" };
export function levelLabel(level: QuizLevel): string {
  return LEVEL_LABEL[level];
}

const MAX_REVIEW_CHARS = 1800; // o campo de mensagem do chat aceita 2000

/**
 * Mensagem enviada ao chat (modo professor) para a CRISO.AI explicar o que a pessoa errou.
 * Cabe no limite de 2000 caracteres do chat: perguntas além do limite são omitidas, com aviso.
 */
export function buildReviewMessage(quiz: Quiz, answers: (number | null)[]): string {
  const { wrong } = scoreQuiz(quiz, answers);
  if (!wrong.length) return "";
  const head = `Fiz um quiz sobre ${quiz.topic} (nível ${levelLabel(quiz.level)}) e errei algumas perguntas. Pode me explicar cada uma, em linguagem simples?\n`;
  let text = head;
  let included = 0;
  for (const i of wrong) {
    const q = quiz.questions[i];
    const mine = answers[i] === null ? "(não respondi)" : q.options[answers[i] as number];
    const block = `\n${included + 1}) ${q.question}\nMinha resposta: ${mine}\nResposta certa: ${q.options[q.correctIndex]}\n`;
    if (text.length + block.length > MAX_REVIEW_CHARS) break;
    text += block;
    included++;
  }
  if (included < wrong.length) text += `\n(Mais ${wrong.length - included} pergunta(s) ficaram de fora por causa do limite de tamanho.)`;
  return text.trim();
}

export const OPTION_LETTERS = ["A", "B", "C", "D", "E"];
