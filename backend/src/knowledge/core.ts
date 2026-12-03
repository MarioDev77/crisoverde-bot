/**
 * core.ts — lógica PURA da base de conhecimento (sem banco, sem rede): tipos, validação de entrada,
 * seleção do que entra no prompt dentro de um orçamento de caracteres e formatação.
 * Fica separada do acesso ao banco para poder ser testada sem PostgreSQL e importada pelos prompts.
 */
import { DEFAULT_KNOWLEDGE } from "./defaults";

export type KnowledgeStatus = "ativo" | "rascunho" | "arquivado";
export const KNOWLEDGE_STATUSES: KnowledgeStatus[] = ["ativo", "rascunho", "arquivado"];

/** Categorias sugeridas (a categoria é livre, em slug, para novos assuntos não exigirem código). */
export const SUGGESTED_CATEGORIES = [
  "historia_proposito",
  "como_funciona",
  "institucional",
  "crisoapp",
  "crisomoeda",
  "operacao_reciclagem",
  "quiz_sustentavel",
  "reciclagem_sustentabilidade",
  "ods",
  "educacao_ambiental",
  "projetos_campanhas",
  "equipe",
  "regiao_cultura",
  "interpretacao",
];

export interface KnowledgeSeed {
  slug: string;
  category: string;
  title: string;
  content: string;
  keywords: string[];
  /** true = entra em toda resposta (dentro do orçamento); false = só quando a conversa tem relação. */
  always: boolean;
  /** Menor número = mais importante (decide quem entra primeiro e quem sai se faltar espaço). */
  priority: number;
  status: KnowledgeStatus;
  sourceNote: string | null;
}

export interface KnowledgeEntry extends KnowledgeSeed {
  id: string;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
}

// ─── Limites de validação ─────────────────────────────────────────────────────

export const LIMITS = {
  slug: 80,
  category: 40,
  titleMin: 3,
  titleMax: 120,
  content: 4000,
  keywords: 30,
  keyword: 40,
  sourceNote: 300,
  priorityMax: 1000,
};

const SLUG_RE = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/;

export function normalizeText(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

export function slugify(text: string): string {
  return normalizeText(text).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, LIMITS.slug);
}

/** Remove caracteres de controle (mantém \n e \t) e normaliza quebras de linha. */
function cleanText(s: string): string {
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").replace(/\r\n?/g, "\n").trim();
}

export type EntryInput = Partial<Omit<KnowledgeSeed, "sourceNote">> & { sourceNote?: string | null };

export type ValidationResult =
  | { ok: true; value: EntryInput }
  | { ok: false; error: string };

/**
 * Valida o corpo de criação (`partial=false`: título e conteúdo obrigatórios) ou de edição
 * (`partial=true`: só os campos enviados). Campos desconhecidos são ignorados.
 */
export function validateEntryInput(body: unknown, partial: boolean): ValidationResult {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, error: "Corpo da requisição inválido." };
  const b = body as Record<string, unknown>;
  const out: EntryInput = {};

  if (b.title !== undefined || !partial) {
    if (typeof b.title !== "string") return { ok: false, error: "O título é obrigatório." };
    const title = cleanText(b.title).replace(/\s+/g, " ");
    if (title.length < LIMITS.titleMin || title.length > LIMITS.titleMax)
      return { ok: false, error: `O título precisa ter entre ${LIMITS.titleMin} e ${LIMITS.titleMax} caracteres.` };
    out.title = title;
  }

  if (b.content !== undefined || !partial) {
    if (typeof b.content !== "string") return { ok: false, error: "O conteúdo é obrigatório." };
    const content = cleanText(b.content);
    if (!content) return { ok: false, error: "O conteúdo não pode ficar vazio." };
    if (content.length > LIMITS.content) return { ok: false, error: `O conteúdo passa de ${LIMITS.content} caracteres. Divida em mais de um item.` };
    out.content = content;
  }

  if (b.slug !== undefined) {
    if (typeof b.slug !== "string" || !SLUG_RE.test(b.slug) || b.slug.length > LIMITS.slug)
      return { ok: false, error: "Slug inválido: use letras minúsculas, números e hífens (ex.: operacao-reciclagem)." };
    out.slug = b.slug;
  } else if (!partial && out.title) {
    const s = slugify(out.title);
    if (!s) return { ok: false, error: "Não foi possível gerar um slug a partir do título; informe um." };
    out.slug = s;
  }

  if (b.category !== undefined || !partial) {
    const cat = typeof b.category === "string" ? b.category.trim() : "";
    if (!cat || cat.length > LIMITS.category || !SLUG_RE.test(cat))
      return { ok: false, error: "Categoria inválida: use um slug (ex.: crisomoeda, ods, projetos_campanhas)." };
    out.category = cat;
  }

  if (b.keywords !== undefined) {
    if (!Array.isArray(b.keywords) || b.keywords.length > LIMITS.keywords || b.keywords.some((k) => typeof k !== "string"))
      return { ok: false, error: `Palavras-chave: envie uma lista de até ${LIMITS.keywords} textos.` };
    const kws = Array.from(new Set((b.keywords as string[]).map((k) => normalizeText(cleanText(k))).filter(Boolean)));
    if (kws.some((k) => k.length > LIMITS.keyword)) return { ok: false, error: `Cada palavra-chave pode ter até ${LIMITS.keyword} caracteres.` };
    out.keywords = kws;
  }

  if (b.always !== undefined) {
    if (typeof b.always !== "boolean") return { ok: false, error: "O campo 'always' deve ser verdadeiro ou falso." };
    out.always = b.always;
  }

  if (b.priority !== undefined) {
    if (typeof b.priority !== "number" || !Number.isInteger(b.priority) || b.priority < 0 || b.priority > LIMITS.priorityMax)
      return { ok: false, error: `Prioridade: número inteiro entre 0 e ${LIMITS.priorityMax}.` };
    out.priority = b.priority;
  }

  if (b.status !== undefined) {
    if (typeof b.status !== "string" || !KNOWLEDGE_STATUSES.includes(b.status as KnowledgeStatus))
      return { ok: false, error: "Status inválido: use ativo, rascunho ou arquivado." };
    out.status = b.status as KnowledgeStatus;
  }

  if (b.sourceNote !== undefined) {
    if (b.sourceNote !== null && typeof b.sourceNote !== "string") return { ok: false, error: "Nota de fonte inválida." };
    const note = b.sourceNote === null ? null : cleanText(b.sourceNote);
    if (note && note.length > LIMITS.sourceNote) return { ok: false, error: `A nota de fonte passa de ${LIMITS.sourceNote} caracteres.` };
    out.sourceNote = note || null;
  }

  if (partial && Object.keys(out).length === 0) return { ok: false, error: "Nenhum campo para atualizar." };
  return { ok: true, value: out };
}

// ─── Seleção e formatação para o prompt ───────────────────────────────────────

export function knowledgeCharBudget(): number {
  const n = parseInt(process.env.KNOWLEDGE_CHAR_BUDGET ?? "", 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, 1000), 40000) : 12000;
}

type Selectable = Pick<KnowledgeSeed, "title" | "content" | "keywords" | "always" | "priority" | "status">;

export interface Selection<T extends Selectable> {
  selected: T[];
  /** Itens ativos que ficaram de fora por falta de espaço (para log/diagnóstico). */
  omitted: T[];
  chars: number;
}

function renderedLength(e: Selectable): number {
  return e.title.length + e.content.length + 8;
}

/** Quantas palavras-chave do item aparecem no texto da conversa (já normalizado). */
function relevance(e: Selectable, normalizedText: string): number {
  let score = 0;
  for (const kw of e.keywords) if (kw && normalizedText.includes(kw)) score++;
  return score;
}

/**
 * Escolhe o que entra no prompt: só itens `ativo`; primeiro os `always` (por prioridade), depois os
 * que têm palavra-chave presente no texto da conversa (por relevância e prioridade), enquanto couber
 * no orçamento. Rascunhos e arquivados nunca entram.
 */
export function selectKnowledge<T extends Selectable>(entries: T[], contextText: string, budget = knowledgeCharBudget()): Selection<T> {
  const text = normalizeText(contextText);
  const active = entries.filter((e) => e.status === "ativo");
  const always = active.filter((e) => e.always).sort((a, b) => a.priority - b.priority);
  const related = active
    .filter((e) => !e.always)
    .map((e) => ({ e, score: relevance(e, text) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.e.priority - b.e.priority)
    .map((x) => x.e);

  const selected: T[] = [];
  const omitted: T[] = [];
  let chars = 0;
  for (const e of [...always, ...related]) {
    const len = renderedLength(e);
    if (chars + len <= budget) { selected.push(e); chars += len; } else omitted.push(e);
  }
  return { selected, omitted, chars };
}

/** Texto do prompt. Títulos `##` dentro do conteúdo viram `###` para não imitar seções de instruções. */
export function renderKnowledge(entries: Pick<KnowledgeSeed, "title" | "content">[]): string {
  if (!entries.length) {
    return "## BASE DE CONHECIMENTO OFICIAL DA CRISOVERDE\n(Nenhum item oficial disponível agora: diga que não tem a informação confirmada sobre o projeto.)";
  }
  const body = entries
    .map((e) => `### ${e.title}\n${e.content.replace(/^#{1,2}\s/gm, "### ")}`)
    .join("\n\n");
  return `## BASE DE CONHECIMENTO OFICIAL DA CRISOVERDE\n${body}`;
}

/** Itens iniciais que valem como reserva (ativos), sem acesso ao banco. */
export function defaultActiveEntries(): KnowledgeSeed[] {
  return DEFAULT_KNOWLEDGE.filter((e) => e.status === "ativo");
}

/** Texto padrão usado quando nenhum conhecimento é injetado (testes, avaliação offline, banco fora do ar). */
export function renderDefaultKnowledge(contextText = ""): string {
  const { selected } = selectKnowledge(defaultActiveEntries(), contextText);
  return renderKnowledge(selected);
}
