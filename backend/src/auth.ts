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

import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { createHash, randomBytes } from "node:crypto";
import { logger } from "./logger";
import { createPool } from "./db";

const pool = createPool();

const JWT_SECRET = process.env.JWT_SECRET as string;
const JWT_EXPIRES_IN = "2h";
const BCRYPT_COST = 12;
const ACTION_TOKEN_TTL_MINUTES = 30;
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(randomBytes(32).toString("hex"), BCRYPT_COST);

export type UserRole = "user" | "admin";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: Date;
  emailVerified: boolean;
  tokenVersion: number;
}

export interface JwtPayload {
  sub: string; // user id
  role: UserRole;
  tv: number;
}

export function isTokenVersionCurrent(tokenVersion: unknown, currentVersion: number): boolean {
  return Number.isInteger(tokenVersion) && Number(tokenVersion) === currentVersion;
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
      last_login_at  TIMESTAMPTZ,
      token_version  INTEGER NOT NULL DEFAULT 0 CHECK (token_version >= 0),
      email_verified BOOLEAN NOT NULL DEFAULT FALSE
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
          last_login_at  TIMESTAMPTZ,
          token_version  INTEGER NOT NULL DEFAULT 0 CHECK (token_version >= 0),
          email_verified BOOLEAN NOT NULL DEFAULT FALSE
        )
      `);
    } else {
      throw err;
    }
  });

  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0`);
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS auth_action_tokens (
      id BIGSERIAL PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL CHECK (purpose IN ('verify_email','reset_password')),
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_auth_action_tokens_user ON auth_action_tokens(user_id, purpose, expires_at)`);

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
      cost_usd NUMERIC,
      is_pending BOOLEAN NOT NULL DEFAULT FALSE,
      quota_exempt BOOLEAN NOT NULL DEFAULT FALSE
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
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS is_pending BOOLEAN NOT NULL DEFAULT FALSE`);
  await pool.query(`ALTER TABLE chat_events ADD COLUMN IF NOT EXISTS quota_exempt BOOLEAN NOT NULL DEFAULT FALSE`);
  await pool.query(`UPDATE chat_events SET quota_exempt=TRUE FROM users WHERE users.id=chat_events.user_id AND users.role='admin' AND chat_events.quota_exempt=FALSE`);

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
     RETURNING id, name, email, role, created_at, email_verified, token_version`,
    [name.trim(), normalizedEmail, passwordHash]
  );

  const row = res.rows[0];
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
    emailVerified: row.email_verified,
    tokenVersion: row.token_version,
  };
}

export async function findUserByEmail(
  email: string
): Promise<(AuthUser & { passwordHash: string }) | null> {
  const res = await pool.query(
    `SELECT id, name, email, role, password_hash, created_at, email_verified, token_version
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
    emailVerified: row.email_verified,
    tokenVersion: row.token_version,
  };
}

export async function findUserById(id: string): Promise<AuthUser | null> {
  const res = await pool.query(
    `SELECT id, name, email, role, created_at, email_verified, token_version FROM users WHERE id = $1`,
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
    emailVerified: row.email_verified,
    tokenVersion: row.token_version,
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
  const result = await pool.query("UPDATE users SET role='admin' WHERE id=$1 AND email_verified=TRUE RETURNING role", [user.id]);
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

export async function verifyLoginPassword(password: string, user: (AuthUser & { passwordHash: string }) | null): Promise<boolean> {
  const hash = user?.passwordHash ?? DUMMY_PASSWORD_HASH;
  const valid = await bcrypt.compare(password, hash);
  return !!user && valid;
}

const LOGIN_EMAIL_FAILURE_LIMIT = 5;
const LOGIN_EMAIL_WINDOW_MS = 15 * 60 * 1000;
const failedLoginByEmail = new Map<string, number[]>();

export function normalizeLoginEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function loginEmailRetryAfter(email: string, now = Date.now()): number {
  const key = normalizeLoginEmail(email);
  const recent = (failedLoginByEmail.get(key) || []).filter((at) => at > now - LOGIN_EMAIL_WINDOW_MS);
  if (recent.length) failedLoginByEmail.set(key, recent);
  else failedLoginByEmail.delete(key);
  if (recent.length < LOGIN_EMAIL_FAILURE_LIMIT) return 0;
  return Math.max(1, Math.ceil((recent[0] + LOGIN_EMAIL_WINDOW_MS - now) / 1000));
}

export function recordFailedLogin(email: string, now = Date.now()): number {
  const key = normalizeLoginEmail(email);
  if (!failedLoginByEmail.has(key) && failedLoginByEmail.size >= 10_000) {
    const oldestKey = failedLoginByEmail.keys().next().value;
    if (oldestKey) failedLoginByEmail.delete(oldestKey);
  }
  const recent = (failedLoginByEmail.get(key) || []).filter((at) => at > now - LOGIN_EMAIL_WINDOW_MS);
  recent.push(now);
  failedLoginByEmail.set(key, recent);
  return loginEmailRetryAfter(key, now);
}

export function clearFailedLogin(email: string): void {
  failedLoginByEmail.delete(normalizeLoginEmail(email));
}

export async function incrementTokenVersion(userId: string): Promise<number> {
  const result = await pool.query("UPDATE users SET token_version=token_version+1 WHERE id=$1 RETURNING token_version", [userId]);
  if (!result.rowCount) throw new Error("USER_NOT_FOUND");
  return result.rows[0].token_version;
}

function hashActionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export type AuthActionPurpose = "verify_email" | "reset_password";

export async function createAuthActionToken(userId: string, purpose: AuthActionPurpose): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = hashActionToken(token);
  await pool.query("DELETE FROM auth_action_tokens WHERE user_id=$1 AND purpose=$2 AND used_at IS NULL", [userId, purpose]);
  await pool.query(
    `INSERT INTO auth_action_tokens(user_id,purpose,token_hash,expires_at)
     VALUES($1,$2,$3,NOW()+($4::text || ' minutes')::interval)`,
    [userId, purpose, tokenHash, ACTION_TOKEN_TTL_MINUTES]
  );
  return token;
}

/** Consome o token de forma atômica: um token só pode ser usado uma vez. */
export async function consumeAuthActionToken(token: string, purpose: AuthActionPurpose): Promise<string | null> {
  const result = await pool.query(
    `UPDATE auth_action_tokens SET used_at=NOW()
     WHERE token_hash=$1 AND purpose=$2 AND used_at IS NULL AND expires_at>NOW()
     RETURNING user_id`,
    [hashActionToken(token), purpose]
  );
  return result.rows[0]?.user_id ?? null;
}

export async function markEmailVerified(userId: string): Promise<void> {
  await pool.query("UPDATE users SET email_verified=TRUE WHERE id=$1", [userId]);
}

export async function updatePasswordAndRevokeSessions(userId: string, password: string): Promise<number> {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const result = await pool.query(
    "UPDATE users SET password_hash=$2, token_version=token_version+1 WHERE id=$1 RETURNING token_version",
    [userId, passwordHash]
  );
  if (!result.rowCount) throw new Error("USER_NOT_FOUND");
  return result.rows[0].token_version;
}

export async function deleteUserAccount(userId: string): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Memória legada usa o ID da conta como session_id e ainda não possui FK.
    await client.query("DELETE FROM memories WHERE session_id=$1", [userId]);
    await client.query("DELETE FROM security_users WHERE user_id=$1", [userId]);
    await client.query("DELETE FROM users WHERE id=$1", [userId]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

// ─── JWT ──────────────────────────────────────────────────────────────────────

export function signToken(user: AuthUser): string {
  const payload: JwtPayload = { sub: user.id, role: user.role, tv: user.tokenVersion ?? 0 };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN, algorithm: "HS256" });
}

export function verifyToken(token: string): JwtPayload | null {
  try {
    // Fixamos o algoritmo esperado (HS256) para não aceitar tokens assinados
    // com "alg: none" ou trocados por outro algoritmo (ataque clássico de JWT).
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: ["HS256"] });
    if (typeof decoded === "string") return null;
    if (!Number.isInteger(decoded.tv) || Number(decoded.tv) < 0) return null;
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

/** Confirma a linha reservada antes da chamada ao modelo, sem criar uma segunda contagem. */
export async function finalizeChatEvent(reservationId: number, userId: string, usage: ChatUsageEvent = {}): Promise<void> {
  try {
    const safeInt = (value: number | null | undefined) => Number.isFinite(value) && value! > 0 ? Math.floor(value!) : 0;
    const result = await pool.query(
      `UPDATE chat_events SET prompt_tokens=$3, output_tokens=$4, total_tokens=$5, model=$6, latency_ms=$7,
        request_latency_ms=$8, first_token_latency_ms=$9, search_latency_ms=$10, knowledge_latency_ms=$11,
        prompt_prep_latency_ms=$12, attempts=$13, topic=$14, provider=$15, cost_usd=$16, is_pending=FALSE
       WHERE id=$1 AND user_id=$2 AND is_pending=TRUE`,
      [reservationId, userId, safeInt(usage.promptTokens), safeInt(usage.outputTokens), safeInt(usage.totalTokens),
        usage.model?.slice(0, 100) ?? null, safeInt(usage.latencyMs) || null, safeInt(usage.requestLatencyMs) || null,
        usage.firstTokenLatencyMs === 0 ? 0 : safeInt(usage.firstTokenLatencyMs) || null,
        safeInt(usage.searchLatencyMs) || null, safeInt(usage.knowledgeLatencyMs) || null,
        safeInt(usage.promptPrepLatencyMs) || null, safeInt(usage.attempts) || null,
        usage.topic?.slice(0, 40) ?? null, usage.provider?.slice(0, 40) ?? null,
        Number.isFinite(usage.costUsd) && usage.costUsd! >= 0 ? usage.costUsd : null]
    );
    if (!result.rowCount) logger.error("Reserva de chat não encontrada ao finalizar", { userId, reservationId });
  } catch (error) {
    logger.error("Falha ao finalizar chat_event reservado", { error: String(error), userId, reservationId });
  }
}

export { pool as authPool };
