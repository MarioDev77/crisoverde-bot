/**
 * store.ts — base de conhecimento no PostgreSQL (tabelas `knowledge_entries` e `knowledge_revisions`).
 *
 *  - Primeira execução (tabela vazia): grava os itens iniciais de defaults.ts. Depois disso o banco manda:
 *    mudar defaults.ts não altera nada já gravado, e itens apagados não "ressuscitam".
 *  - Leitura para o chat: cache em memória (KNOWLEDGE_CACHE_TTL, padrão 60 s), invalidado em cada escrita
 *    feita nesta instância. Com várias instâncias, as outras enxergam a mudança em até o TTL.
 *  - Falha de banco nunca derruba o chat: usa o último cache ou os itens iniciais (reserva).
 *  - Toda edição/remoção guarda o estado anterior em `knowledge_revisions` (histórico para desfazer).
 */
import { authPool } from "../auth";
import { logger } from "../logger";
import { DEFAULT_KNOWLEDGE } from "./defaults";
import {
  EntryInput,
  KnowledgeEntry,
  KnowledgeSeed,
  KnowledgeStatus,
  renderKnowledge,
  selectKnowledge,
} from "./core";

let dbReady = false;
let cache: { entries: KnowledgeEntry[]; at: number } | null = null;

function ttlMs(): number {
  const n = parseInt(process.env.KNOWLEDGE_CACHE_TTL ?? "", 10);
  return (Number.isFinite(n) && n >= 0 ? n : 60) * 1000;
}

export function invalidateKnowledgeCache(): void {
  cache = null;
}

/** Só para testes: volta ao estado "banco não inicializado". */
export function _resetKnowledgeStore(): void {
  dbReady = false;
  cache = null;
}

const COLUMNS = `id, slug, category, title, content, keywords, always, priority, status,
  source_note AS "sourceNote", created_at AS "createdAt", updated_at AS "updatedAt", updated_by AS "updatedBy"`;

function toEntry(r: Record<string, unknown>): KnowledgeEntry {
  return {
    id: String(r.id),
    slug: String(r.slug),
    category: String(r.category),
    title: String(r.title),
    content: String(r.content),
    keywords: (r.keywords as string[]) ?? [],
    always: Boolean(r.always),
    priority: Number(r.priority),
    status: r.status as KnowledgeStatus,
    sourceNote: (r.sourceNote as string | null) ?? null,
    createdAt: new Date(r.createdAt as string | Date).toISOString(),
    updatedAt: new Date(r.updatedAt as string | Date).toISOString(),
    updatedBy: (r.updatedBy as string | null) ?? null,
  };
}

export async function initKnowledgeDB(): Promise<void> {
  await authPool.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);
  await authPool.query(`
    CREATE TABLE IF NOT EXISTS knowledge_entries (
      id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      slug        TEXT UNIQUE NOT NULL,
      category    TEXT NOT NULL,
      title       TEXT NOT NULL,
      content     TEXT NOT NULL,
      keywords    TEXT[] NOT NULL DEFAULT '{}',
      always      BOOLEAN NOT NULL DEFAULT FALSE,
      priority    INTEGER NOT NULL DEFAULT 100,
      status      TEXT NOT NULL DEFAULT 'ativo' CHECK (status IN ('ativo','rascunho','arquivado')),
      source_note TEXT,
      created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_by  UUID
    )
  `);
  await authPool.query(`CREATE INDEX IF NOT EXISTS idx_knowledge_status_priority ON knowledge_entries (status, priority)`);
  await authPool.query(`
    CREATE TABLE IF NOT EXISTS knowledge_revisions (
      id          BIGSERIAL PRIMARY KEY,
      entry_id    UUID NOT NULL,
      action      TEXT NOT NULL CHECK (action IN ('update','delete')),
      snapshot    JSONB NOT NULL,
      changed_by  UUID,
      changed_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await authPool.query(`CREATE INDEX IF NOT EXISTS idx_knowledge_revisions_entry ON knowledge_revisions (entry_id, id DESC)`);

  // Itens iniciais só quando a tabela está vazia (não sobrescreve edições nem recria itens apagados).
  const client = await authPool.connect();
  try {
    await client.query("BEGIN");
    await client.query("LOCK TABLE knowledge_entries IN SHARE ROW EXCLUSIVE MODE");
    const { rows } = await client.query(`SELECT COUNT(*)::int AS c FROM knowledge_entries`);
    if (rows[0].c === 0) {
      for (const e of DEFAULT_KNOWLEDGE) {
        await client.query(
          `INSERT INTO knowledge_entries (slug, category, title, content, keywords, always, priority, status, source_note)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [e.slug, e.category, e.title, e.content, e.keywords, e.always, e.priority, e.status, e.sourceNote]
        );
      }
      logger.info(`Base de conhecimento: ${DEFAULT_KNOWLEDGE.length} itens iniciais gravados ✅`);
    }
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    client.release();
  }

  dbReady = true;
  invalidateKnowledgeCache();
}

// ─── Leitura para o chat ──────────────────────────────────────────────────────

async function loadAllForPrompt(): Promise<KnowledgeSeed[]> {
  if (!dbReady) return DEFAULT_KNOWLEDGE;
  if (cache && Date.now() - cache.at < ttlMs()) return cache.entries;
  try {
    const { rows } = await authPool.query(`SELECT ${COLUMNS} FROM knowledge_entries WHERE status = 'ativo'`);
    cache = { entries: rows.map(toEntry), at: Date.now() };
    return cache.entries;
  } catch (e) {
    logger.warn("Base de conhecimento: falha ao ler o banco — usando cache/reserva", { error: String(e) });
    return cache?.entries ?? DEFAULT_KNOWLEDGE;
  }
}

/**
 * Texto da base de conhecimento para esta conversa: itens `always` + itens relacionados ao assunto,
 * dentro do orçamento (KNOWLEDGE_CHAR_BUDGET).
 */
export async function getKnowledgeForConversation(contextText: string): Promise<string> {
  const all = await loadAllForPrompt();
  const { selected, omitted } = selectKnowledge(all, contextText);
  if (omitted.length) {
    logger.warn("Base de conhecimento acima do orçamento — itens de fora", { omitted: omitted.map((o) => o.title) });
  }
  return renderKnowledge(selected);
}

// ─── Administração (CRUD) ─────────────────────────────────────────────────────

export interface ListFilter {
  status?: KnowledgeStatus;
  category?: string;
}

export async function listEntries(filter: ListFilter = {}): Promise<KnowledgeEntry[]> {
  const where: string[] = [];
  const params: unknown[] = [];
  if (filter.status) { params.push(filter.status); where.push(`status = $${params.length}`); }
  if (filter.category) { params.push(filter.category); where.push(`category = $${params.length}`); }
  const { rows } = await authPool.query(
    `SELECT ${COLUMNS} FROM knowledge_entries ${where.length ? "WHERE " + where.join(" AND ") : ""}
     ORDER BY priority ASC, title ASC`,
    params
  );
  return rows.map(toEntry);
}

export async function getEntry(id: string): Promise<KnowledgeEntry | null> {
  const { rows } = await authPool.query(`SELECT ${COLUMNS} FROM knowledge_entries WHERE id = $1`, [id]);
  return rows[0] ? toEntry(rows[0]) : null;
}

export class KnowledgeConflictError extends Error {}

export async function createEntry(input: EntryInput, adminId: string): Promise<KnowledgeEntry> {
  try {
    const { rows } = await authPool.query(
      `INSERT INTO knowledge_entries (slug, category, title, content, keywords, always, priority, status, source_note, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING ${COLUMNS}`,
      [
        input.slug, input.category, input.title, input.content, input.keywords ?? [],
        input.always ?? false, input.priority ?? 100, input.status ?? "rascunho", input.sourceNote ?? null, adminId,
      ]
    );
    invalidateKnowledgeCache();
    return toEntry(rows[0]);
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new KnowledgeConflictError("Já existe um item com esse slug.");
    throw e;
  }
}

const FIELD_TO_COLUMN: Record<string, string> = {
  slug: "slug", category: "category", title: "title", content: "content", keywords: "keywords",
  always: "always", priority: "priority", status: "status", sourceNote: "source_note",
};

export async function updateEntry(id: string, input: EntryInput, adminId: string): Promise<KnowledgeEntry | null> {
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [field, value] of Object.entries(input)) {
    const col = FIELD_TO_COLUMN[field];
    if (!col) continue;
    params.push(value);
    sets.push(`${col} = $${params.length}`);
  }
  if (!sets.length) return getEntry(id);

  const client = await authPool.connect();
  try {
    await client.query("BEGIN");
    const old = await client.query(`SELECT ${COLUMNS} FROM knowledge_entries WHERE id = $1 FOR UPDATE`, [id]);
    if (!old.rowCount) { await client.query("ROLLBACK"); return null; }
    await client.query(
      `INSERT INTO knowledge_revisions (entry_id, action, snapshot, changed_by) VALUES ($1,'update',$2,$3)`,
      [id, JSON.stringify(toEntry(old.rows[0])), adminId]
    );
    params.push(adminId, id);
    const { rows } = await client.query(
      `UPDATE knowledge_entries SET ${sets.join(", ")}, updated_at = NOW(), updated_by = $${params.length - 1}
       WHERE id = $${params.length} RETURNING ${COLUMNS}`,
      params
    );
    await client.query("COMMIT");
    invalidateKnowledgeCache();
    return toEntry(rows[0]);
  } catch (e) {
    await client.query("ROLLBACK").catch(() => undefined);
    if ((e as { code?: string }).code === "23505") throw new KnowledgeConflictError("Já existe um item com esse slug.");
    throw e;
  } finally {
    client.release();
  }
}

export async function deleteEntry(id: string, adminId: string): Promise<boolean> {
  const client = await authPool.connect();
  try {
    await client.query("BEGIN");
    const old = await client.query(`SELECT ${COLUMNS} FROM knowledge_entries WHERE id = $1 FOR UPDATE`, [id]);
    if (!old.rowCount) { await client.query("ROLLBACK"); return false; }
    await client.query(
      `INSERT INTO knowledge_revisions (entry_id, action, snapshot, changed_by) VALUES ($1,'delete',$2,$3)`,
      [id, JSON.stringify(toEntry(old.rows[0])), adminId]
    );
    await client.query(`DELETE FROM knowledge_entries WHERE id = $1`, [id]);
    await client.query("COMMIT");
    invalidateKnowledgeCache();
    return true;
  } catch (e) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw e;
  } finally {
    client.release();
  }
}

export interface Revision {
  id: number;
  action: "update" | "delete";
  snapshot: KnowledgeEntry;
  changedBy: string | null;
  changedAt: string;
}

export async function listRevisions(entryId: string, limit = 20): Promise<Revision[]> {
  const { rows } = await authPool.query(
    `SELECT id, action, snapshot, changed_by AS "changedBy", changed_at AS "changedAt"
       FROM knowledge_revisions WHERE entry_id = $1 ORDER BY id DESC LIMIT $2`,
    [entryId, Math.min(Math.max(limit, 1), 100)]
  );
  return rows.map((r) => ({
    id: Number(r.id), action: r.action, snapshot: r.snapshot, changedBy: r.changedBy ?? null,
    changedAt: new Date(r.changedAt).toISOString(),
  }));
}
