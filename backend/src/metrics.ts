/**
 * metrics.ts — Agregações para o painel administrativo
 *
 * Todas as queries usam parâmetros ($1, $2...) — nenhuma interpolação de
 * string do usuário entra em SQL aqui.
 */

import { Pool } from "pg";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

export interface SeriesPoint {
  bucket: string; // ISO date do início do período (dia, semana ou mês)
  count: number;
}

export interface OverviewMetrics {
  totalUsers: number;
  newUsersThisWeek: number;
  newUsersThisMonth: number;
  totalChatMessages: number;
  chatMessagesThisWeek: number;
  chatMessagesThisMonth: number;
  blockedIpsActive: number;
  suspiciousEvents7d: number;
  totalCrisomoedas: number;
  activeUsers7d: number;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
  averageLatencyMs: number | null;
  averageRequestLatencyMs: number | null;
  p95RequestLatencyMs: number | null;
  averageSearchLatencyMs: number | null;
  averageFirstTokenLatencyMs: number | null;
  estimatedCostUsd: number | null;
  topTopics: Array<{ topic: string; count: number }>;
  positiveRatings: number;
  negativeRatings: number;
}

/** Série diária de novos usuários nos últimos N dias (para gráfico semanal/mensal). */
export async function getNewUsersSeries(days: number): Promise<SeriesPoint[]> {
  const safeDays = Number.isFinite(days) && days > 0 ? Math.min(Math.floor(days), 365) : 30;
  const res = await pool.query(
    `SELECT date_trunc('day', created_at) AS bucket, COUNT(*)::int AS count
     FROM users
     WHERE created_at >= NOW() - ($1 || ' days')::interval
     GROUP BY bucket
     ORDER BY bucket ASC`,
    [safeDays]
  );
  return res.rows.map((r) => ({ bucket: r.bucket.toISOString(), count: r.count }));
}

/** Série diária de mensagens de chat enviadas nos últimos N dias. */
export async function getChatEventsSeries(days: number): Promise<SeriesPoint[]> {
  const safeDays = Number.isFinite(days) && days > 0 ? Math.min(Math.floor(days), 365) : 30;
  const res = await pool.query(
    `SELECT date_trunc('day', created_at) AS bucket, COUNT(*)::int AS count
     FROM chat_events
     WHERE created_at >= NOW() - ($1 || ' days')::interval
     GROUP BY bucket
     ORDER BY bucket ASC`,
    [safeDays]
  );
  return res.rows.map((r) => ({ bucket: r.bucket.toISOString(), count: r.count }));
}

/** Série diária de eventos suspeitos de segurança nos últimos N dias. */
export async function getSecurityEventsSeries(days: number): Promise<SeriesPoint[]> {
  const safeDays = Number.isFinite(days) && days > 0 ? Math.min(Math.floor(days), 365) : 30;
  const res = await pool.query(
    `SELECT date_trunc('day', created_at) AS bucket, COUNT(*)::int AS count
     FROM security_logs
     WHERE created_at >= NOW() - ($1 || ' days')::interval
       AND event IN ('SUSPICIOUS_MESSAGE', 'IP_BLOCKED')
     GROUP BY bucket
     ORDER BY bucket ASC`,
    [safeDays]
  );
  return res.rows.map((r) => ({ bucket: r.bucket.toISOString(), count: r.count }));
}

export async function getOverview(): Promise<OverviewMetrics> {
  const [
    totalUsersRes,
    newUsersWeekRes,
    newUsersMonthRes,
    totalChatRes,
    chatWeekRes,
    chatMonthRes,
    blockedIpsRes,
    suspiciousRes,
    crisomoedasRes,
    usageRes,
    topicsRes,
    feedbackRes,
  ] = await Promise.all([
    pool.query(`SELECT COUNT(*)::int AS c FROM users`),
    pool.query(`SELECT COUNT(*)::int AS c FROM users WHERE created_at >= NOW() - INTERVAL '7 days'`),
    pool.query(`SELECT COUNT(*)::int AS c FROM users WHERE created_at >= NOW() - INTERVAL '30 days'`),
    pool.query(`SELECT COUNT(*)::int AS c FROM chat_events`),
    pool.query(`SELECT COUNT(*)::int AS c FROM chat_events WHERE created_at >= NOW() - INTERVAL '7 days'`),
    pool.query(`SELECT COUNT(*)::int AS c FROM chat_events WHERE created_at >= NOW() - INTERVAL '30 days'`),
    pool.query(`SELECT COUNT(*)::int AS c FROM security_ips WHERE blocked_until IS NOT NULL AND blocked_until > NOW()`),
    pool.query(`SELECT COUNT(*)::int AS c FROM security_logs WHERE created_at >= NOW() - INTERVAL '7 days' AND event = 'SUSPICIOUS_MESSAGE'`),
    pool.query(`SELECT COALESCE(SUM((data->>'pontuacao_crisomoeda')::numeric), 0)::float AS c FROM memories`),
    pool.query(`SELECT
      COUNT(DISTINCT user_id) FILTER (WHERE created_at >= NOW() - INTERVAL '7 days')::int AS active_users_7d,
      COALESCE(SUM(prompt_tokens), 0)::bigint AS prompt_tokens,
      COALESCE(SUM(output_tokens), 0)::bigint AS output_tokens,
      COALESCE(SUM(total_tokens), 0)::bigint AS total_tokens,
      ROUND(AVG(latency_ms) FILTER (WHERE latency_ms IS NOT NULL))::int AS average_latency_ms,
      ROUND(AVG(request_latency_ms) FILTER (WHERE request_latency_ms > 0))::int AS average_request_latency_ms,
      (PERCENTILE_DISC(0.95) WITHIN GROUP (ORDER BY request_latency_ms)
        FILTER (WHERE request_latency_ms > 0))::int AS p95_request_latency_ms,
      ROUND(AVG(search_latency_ms) FILTER (WHERE search_latency_ms > 0))::int AS average_search_latency_ms,
      ROUND(AVG(first_token_latency_ms) FILTER (WHERE first_token_latency_ms IS NOT NULL))::int AS average_first_token_latency_ms
      FROM chat_events`),
    pool.query(`SELECT topic, COUNT(*)::int AS count FROM chat_events
      WHERE topic IS NOT NULL GROUP BY topic ORDER BY count DESC, topic ASC LIMIT 8`),
    pool.query(`SELECT COUNT(*) FILTER (WHERE rating = 1)::int AS positive,
      COUNT(*) FILTER (WHERE rating = -1)::int AS negative FROM conversation_feedback`),
  ]);

  const promptPrice = Number(process.env.TOKEN_PRICE_INPUT_PER_MTOK);
  const outputPrice = Number(process.env.TOKEN_PRICE_OUTPUT_PER_MTOK);
  const pricesConfigured = Number.isFinite(promptPrice) && promptPrice >= 0 && Number.isFinite(outputPrice) && outputPrice >= 0
    && process.env.TOKEN_PRICE_INPUT_PER_MTOK?.trim() !== "" && process.env.TOKEN_PRICE_OUTPUT_PER_MTOK?.trim() !== "";
  const usage = usageRes.rows[0];
  const promptTokens = Number(usage.prompt_tokens ?? 0);
  const outputTokens = Number(usage.output_tokens ?? 0);

  return {
    totalUsers: totalUsersRes.rows[0].c,
    newUsersThisWeek: newUsersWeekRes.rows[0].c,
    newUsersThisMonth: newUsersMonthRes.rows[0].c,
    totalChatMessages: totalChatRes.rows[0].c,
    chatMessagesThisWeek: chatWeekRes.rows[0].c,
    chatMessagesThisMonth: chatMonthRes.rows[0].c,
    blockedIpsActive: blockedIpsRes.rows[0].c,
    suspiciousEvents7d: suspiciousRes.rows[0].c,
    totalCrisomoedas: crisomoedasRes.rows[0].c,
    activeUsers7d: Number(usage.active_users_7d ?? 0),
    promptTokens,
    outputTokens,
    totalTokens: Number(usage.total_tokens ?? 0),
    averageLatencyMs: usage.average_latency_ms === null ? null : Number(usage.average_latency_ms),
    averageRequestLatencyMs: usage.average_request_latency_ms === null ? null : Number(usage.average_request_latency_ms),
    p95RequestLatencyMs: usage.p95_request_latency_ms === null ? null : Number(usage.p95_request_latency_ms),
    averageSearchLatencyMs: usage.average_search_latency_ms === null ? null : Number(usage.average_search_latency_ms),
    averageFirstTokenLatencyMs: usage.average_first_token_latency_ms === null ? null : Number(usage.average_first_token_latency_ms),
    estimatedCostUsd: pricesConfigured ? (promptTokens * promptPrice + outputTokens * outputPrice) / 1_000_000 : null,
    topTopics: topicsRes.rows.map((row) => ({ topic: row.topic, count: Number(row.count) })),
    positiveRatings: Number(feedbackRes.rows[0].positive ?? 0),
    negativeRatings: Number(feedbackRes.rows[0].negative ?? 0),
  };
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
  lastLoginAt: string | null;
}

export async function listUsers(limit = 100, offset = 0): Promise<AdminUserRow[]> {
  const safeLimit = Math.min(Math.max(Math.floor(limit) || 100, 1), 200);
  const safeOffset = Math.max(Math.floor(offset) || 0, 0);
  const res = await pool.query(
    `SELECT id, name, email, role, created_at, last_login_at
     FROM users ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
    [safeLimit, safeOffset]
  );
  return res.rows.map((r) => ({
    id: r.id,
    name: r.name,
    email: r.email,
    role: r.role,
    createdAt: r.created_at.toISOString(),
    lastLoginAt: r.last_login_at ? r.last_login_at.toISOString() : null,
  }));
}

export { pool as metricsPool };
