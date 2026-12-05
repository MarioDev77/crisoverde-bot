/**
 * learning.ts — catálogo dos recursos educacionais (Etapa 3) e a mensagem que cada um envia ao chat.
 * Puro (sem React): os ícones são escolhidos pela tela a partir do `id`.
 */
import type { QuizLevel } from "./quiz";

export type LearningToolId = "quiz" | "qa" | "challenge" | "steps" | "exercises" | "activities" | "resources";
/** Modo do /chat que cada ferramenta usa (o quiz tem rota própria). */
export type LearningMode = "qa" | "challenge" | "steps" | "exercises" | "activities" | "resources";

export interface LearningTool {
  id: LearningToolId;
  label: string;
  desc: string;
  mode?: LearningMode;
  /** Texto do botão de ação no formulário. */
  action: string;
}

export const LEARNING_TOOLS: LearningTool[] = [
  { id: "quiz", label: "Quiz", desc: "Perguntas de múltipla escolha com explicação e resultado final.", action: "Começar o quiz" },
  { id: "qa", label: "Perguntas e respostas", desc: "A CRISO.AI pergunta, você responde e ela corrige com carinho.", mode: "qa", action: "Começar" },
  { id: "challenge", label: "Desafio ambiental", desc: "Uma missão prática, segura e simples para cumprir em poucos dias.", mode: "challenge", action: "Pedir desafio" },
  { id: "steps", label: "Passo a passo", desc: "Um assunto explicado em etapas curtas, com exemplos.", mode: "steps", action: "Explicar" },
  { id: "exercises", label: "Exercícios", desc: "Atividades para praticar, com correção comentada.", mode: "exercises", action: "Criar exercícios" },
  { id: "activities", label: "Atividades", desc: "Ideias para fazer em casa, na escola ou na comunidade.", mode: "activities", action: "Sugerir atividades" },
  { id: "resources", label: "Conteúdos", desc: "Onde aprender mais, com fontes confiáveis (e sem links inventados).", mode: "resources", action: "Recomendar" },
];

export const LEVELS: { id: QuizLevel; label: string }[] = [
  { id: "iniciante", label: "Iniciante" },
  { id: "intermediario", label: "Intermediário" },
  { id: "avancado", label: "Avançado" },
];

export const SUGGESTED_TOPICS = [
  "Reciclagem e coleta seletiva",
  "Compostagem",
  "Economia de água",
  "Energia limpa",
  "Mudanças climáticas",
  "Biodiversidade",
  "Consumo consciente",
  "Economia circular",
  "Objetivos de Desenvolvimento Sustentável",
];

export const QUIZ_COUNTS = [3, 5, 10];
export const TOPIC_MIN = 3;
export const TOPIC_MAX = 80;

export function normalizeTopic(raw: string): string {
  return raw.replace(/[<>`{}[\]\\]/g, "").replace(/\s+/g, " ").trim().slice(0, TOPIC_MAX);
}

export function isValidTopic(raw: string): boolean {
  return normalizeTopic(raw).length >= TOPIC_MIN;
}

const LEVEL_TEXT: Record<QuizLevel, string> = { iniciante: "iniciante", intermediario: "intermediário", avancado: "avançado" };

const TEMPLATES: Record<LearningMode, (topic: string, level: string) => string> = {
  qa: (t, l) => `Quero praticar com perguntas e respostas sobre ${t}. Meu nível: ${l}. Pode começar?`,
  challenge: (t, l) => `Quero um desafio ambiental sobre ${t}. Meu nível: ${l}.`,
  steps: (t, l) => `Explique ${t} passo a passo. Meu nível: ${l}.`,
  exercises: (t, l) => `Crie exercícios para eu praticar sobre ${t}. Meu nível: ${l}.`,
  activities: (t, l) => `Sugira atividades educativas sobre ${t}. Nível: ${l}.`,
  resources: (t, l) => `Recomende conteúdos confiáveis para eu aprender sobre ${t}. Meu nível: ${l}.`,
};

/** Mensagem (visível na conversa) que uma ferramenta de aprendizagem envia ao chat. */
export function buildLearningMessage(mode: LearningMode, topic: string, level: QuizLevel): string {
  return TEMPLATES[mode](normalizeTopic(topic), LEVEL_TEXT[level]);
}
