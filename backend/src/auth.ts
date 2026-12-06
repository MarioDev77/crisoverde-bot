/**
 * auth.ts — Cadastro, login e emissão de tokens de sessão
 *
 * Modelo de segurança:
 *  - Senhas nunca são guardadas em texto puro — usamos bcrypt (custo 12).
 *  - A sessão do usuário é um JWT assinado (HS256) guardado em cookie
 *    HttpOnly + Secure em produção + SameSite=Lax, encaminhado pelo BFF
 *    same-origin do Next.js.
 *  - Como o cookie é HttpOnly, JS no navegador não consegue lê-lo nem roubá-lo
 *    via XSS — isso é intencional e é a principal defesa da sessão.
 *  - Um segundo cookie, NÃO HttpOnly (`cv_role`), guarda só o papel do usuário
 *    ("user" | "admin") para o middleware do Next.js decidir se mostra ou
 *    esconde rotas. Ele NUNCA é usado para autorizar nada no backend — é
 *    só uma dica de UI. A autorização real sempre valida o JWT assinado.
 */

import { Pool } from "pg";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { logger } from "./logger";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

const JWT_SECRET = process.env.JWT_SECRET as string;
const JWT_EXPIRES_IN = "7d";
const BCRYPT_COST = 12;

export type UserRole = "user" | "admin";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

export interface JwtPayload {
  sub: string; // user id
  role: UserRole;
}

// ─── Inicialização da tabela ──────────────────────────────────────────────────

export async function initAuthDB(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name           TEXT NOT NULL,
      email          CITEXT UNIQUE NOT NULL,
      password_hash  TEXT NOT NULL,
      role           TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      last_login_at  TIMESTAMPTZ
    )
  `).catch(async (err) => {
    // CITEXT pode não estar habilitado — tenta criar a extensão e refazer.
    if (String(err).includes("citext")) {
      await pool.query(`CREATE EXTENSION IF NOT EXISTS citext`);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name           TEXT NOT NULL,
          email          CITEXT UNIQUE NOT NULL,
          password_hash  TEXT NOT NULL,
          role           TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
          created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          last_login_at  TIMESTAMPTZ
        )
      `);
    } else {
      throw err;
    }
  });

  await pool.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`); // gen_random_uuid()

  await pool.query(`
    CREATE TABLE IF NOT EXISTS chat_events (
      id         SERIAL PRIMARY KEY,
      user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      prompt_tokens INTEGER NOT NULL DEFAULT 0,
      output_tokens INTEGER NOT NULL DEFAULT 0,
      total_tokens INTEGER NOT NULL DEFAULT 0,
      model TEXT,
      latency_ms INTEGER,
      request_latency_ms INTEGER,
      first_token_latency_ms INTEGER,
      search_latency_ms INTEGER,
      knowledge_latency_ms INTEGER,
      prompt_prep_latency_ms INTEGER,
      attempts INTEGER,
      topic TEXT,
      provider TEXT,
      cost_usd NUMERIC
    )
  `);

  // Migração aditiva e segura para instalações existentes.
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS prompt_tokens INTEGER NOT NULL DEFAULT 0`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS output_tokens INTEGER NOT NULL DEFAULT 0`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS total_tokens INTEGER NOT NULL DEFAULT 0`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS model TEXT`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS latency_ms INTEGER`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS request_latency_ms INTEGER`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS first_token_latency_ms INTEGER`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS search_latency_ms INTEGER`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS knowledge_latency_ms INTEGER`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS prompt_prep_latency_ms INTEGER`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS attempts INTEGER`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS topic TEXT`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS provider TEXT`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS cost_usd NUMERIC`);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_chat_events_created_at ON chat_events (created_at)
  `);

  logger.info("AuthDB: tabelas users e chat_events prontas ✅");
}

// ─── Validação de entrada ─────────────────────────────────────────────────────

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateRegisterInput(input: {
  name?: unknown;
  email?: unknown;
  password?: unknown;
}): string | null {
  const { name, email, password } = input;

  if (typeof name !== "string" || name.trim().length < 2 || name.trim().length > 80) {
    return "Nome precisa ter entre 2 e 80 caracteres.";
  }
  if (typeof email !== "string" || !EMAIL_REGEX.test(email) || email.length > 254) {
    return "E-mail inválido.";
  }
  if (typeof password !== "string" || password.length < 8 || password.length > 128) {
    return "Senha precisa ter entre 8 e 128 caracteres.";
  }
  // Exige ao menos uma letra e um número — barato de checar, reduz senhas triviais.
  if (!/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
    return "Senha precisa conter letras e números.";
  }
  return null;
}

// ─── Cadastro ──────────────────────────────────────────────────────────────────

export async function createUser(
  name: string,
  email: string,
  password: string
): Promise<AuthUser> {
  const normalizedEmail = email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

  const res = await pool.query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'user')
     RETURNING id, name, email, role, created_at`,
    [name.trim(), normalizedEmail, passwordHash]
  );

  const row = res.rows[0];
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

export async function findUserByEmail(
  email: string
): Promise<(AuthUser & { passwordHash: string }) | null> {
  const res = await pool.query(
    `SELECT id, name, email, role, password_hash, created_at
     FROM users WHERE email = $1`,
    [email.trim().toLowerCase()]
  );
  if (!res.rows[0]) return null;

  const row = res.rows[0];
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    passwordHash: row.password_hash,
    createdAt: row.created_at,
  };
}

export async function findUserById(id: string): Promise<AuthUser | null> {
  const res = await pool.query(
    `SELECT id, name, email, role, created_at FROM users WHERE id = $1`,
    [id]
  );
  if (!res.rows[0]) return null;
  const row = res.rows[0];
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

/** Bootstrap promotion is only called after a valid password login and only for this exact ops-configured email. */
export function matchesAdminBootstrapEmail(email: string, configuredEmail = process.env.ADMIN_BOOTSTRAP_EMAIL): boolean {
  const target = (configuredEmail || "").trim().toLowerCase();
  return !!target && email.trim().toLowerCase() === target;
}

/** Promote an already-authenticated account; never exposed as an unauthenticated HTTP operation. */
export async function promoteUserToAdmin(user: AuthUser): Promise<boolean> {
  if (!matchesAdminBootstrapEmail(user.email) || user.role === "admin") return false;
  const result = await pool.query("UPDATE users SET role='admin' WHERE id=$1 RETURNING role", [user.id]);
  if (!result.rowCount) throw new Error("ADMIN_BOOTSTRAP_USER_NOT_FOUND");
  user.role = "admin";
  return true;
}

export async function touchLastLogin(id: string): Promise<void> {
  await pool.query(`UPDATE users SET last_login_at = NOW() WHERE id = $1`, [id]);
}

export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

// ─── JWT ──────────────────────────────────────────────────────────────────────

export function signToken(user: AuthUser): string {
  const payload: JwtPayload = { sub: user.id, role: user.role };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN, algorithm: "HS256" });
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    // Fixamos o algoritmo esperado (HS256) para não aceitar tokens assinados
    // com "alg: none" ou trocados por outro algoritmo (ataque clássico de JWT).
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    if (typeof decoded === "string") return null;
    return decoded as JwtPayload;
  } catch {
    return null;
  }
}

// ─── Registro de uso do chat (para métricas do painel admin) ─────────────────

export interface ChatUsageEvent {
  promptTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  model?: string;
  latencyMs?: number;
  requestLatencyMs?: number;
  firstTokenLatencyMs?: number | null;
  searchLatencyMs?: number;
  knowledgeLatencyMs?: number;
  promptPrepLatencyMs?: number;
  attempts?: number;
  provider?: string;
  costUsd?: number | null;
  /** Categoria agregada, sem guardar a pergunta nem conteúdo pessoal. */
  topic?: string;
}

export async function logChatEvent(userId: string, usage: ChatUsageEvent = {}): Promise<void> {
  try {
    const safeInt = (value: number | null | undefined) => Number.isFinite(value) && value! > 0 ? Math.floor(value!) : 0;
    await pool.query(
      `INSERT INTO chat_events (user_id, prompt_tokens, output_tokens, total_tokens, model, latency_ms,
        request_latency_ms, first_token_latency_ms, search_latency_ms, knowledge_latency_ms, prompt_prep_latency_ms, attempts, topic, provider, cost_usd)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [userId, safeInt(usage.promptTokens), safeInt(usage.outputTokens), safeInt(usage.totalTokens),
        usage.model?.slice(0, 100) ?? null, safeInt(usage.latencyMs) || null,
        safeInt(usage.requestLatencyMs) || null,
        usage.firstTokenLatencyMs === 0 ? 0 : safeInt(usage.firstTokenLatencyMs) || null,
        safeInt(usage.searchLatencyMs) || null, safeInt(usage.knowledgeLatencyMs) || null,
        safeInt(usage.promptPrepLatencyMs) || null, safeInt(usage.attempts) || null,
        usage.topic?.slice(0, 40) ?? null, usage.provider?.slice(0, 40) ?? null,
        Number.isFinite(usage.costUsd) && usage.costUsd! >= 0 ? usage.costUsd : null]
    );
  } catch (err) {
    logger.error("Falha ao registrar chat_event", { err: String(err) });
  }
}

export { pool as authPool };
