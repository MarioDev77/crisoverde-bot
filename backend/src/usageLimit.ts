/** Reserva a cota antes da chamada externa e confirma ou remove a reserva ao terminar. */
import { authPool } from "./auth";
import { logger } from "./logger";
import type { PoolClient } from "pg";

const DAY_SECONDS = 86_400;
const STALE_RESERVATION_MINUTES = 10;

function envInt(name: string, fallback: number): number {
  const value = parseInt(process.env[name] ?? "", 10);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

export interface QuotaResult {
  allowed: boolean;
  reason?: "user" | "global";
  used: number;
  limit: number;
  retryAfterSeconds?: number;
  reservationId?: number | null;
}

function secondsUntilWindowFrees(oldest: unknown): number {
  const time = oldest ? new Date(oldest as string | Date).getTime() : NaN;
  if (!Number.isFinite(time)) return 3600;
  return Math.max(60, Math.ceil((time + DAY_SECONDS * 1000 - Date.now()) / 1000));
}

/**
 * A trava global serializa as reservas para não exceder o teto entre usuários;
 * a segunda trava isola também as reservas do mesmo usuário.
 */
export async function reserveChatQuota(userId: string, role?: string): Promise<QuotaResult> {
  const perUser = envInt("CHAT_DAILY_LIMIT_PER_USER", 100);
  const global = envInt("CHAT_DAILY_LIMIT_GLOBAL", 0);
  let client: PoolClient | null = null;
  try {
    client = await authPool.connect();
    await client.query("BEGIN");
    if (global > 0) await client.query("SELECT pg_advisory_xact_lock(hashtext('criso-chat-quota'), hashtext('global'))");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('criso-chat-quota'), hashtext($1))", [userId]);
    await client.query(
      `DELETE FROM chat_events WHERE is_pending=TRUE AND created_at < NOW()-($1::text || ' minutes')::interval`,
      [STALE_RESERVATION_MINUTES]
    );

    const { rows } = await client.query(
      `SELECT COUNT(*) FILTER (WHERE user_id=$1)::int AS u,
              COUNT(*)::int AS g,
              MIN(created_at) FILTER (WHERE user_id=$1) AS oldest_user,
              MIN(created_at) AS oldest_all
         FROM chat_events
        WHERE created_at > NOW()-INTERVAL '24 hours'
          AND quota_exempt=FALSE
          AND (is_pending=FALSE OR created_at > NOW()-($2::text || ' minutes')::interval)`,
      [userId, STALE_RESERVATION_MINUTES]
    );
    const row = rows[0] ?? {};
    const usedByUser = Number(row.u ?? 0);
    const usedGlobal = Number(row.g ?? 0);

    if (role !== "admin" && perUser > 0 && usedByUser >= perUser) {
      await client.query("ROLLBACK");
      return { allowed: false, reason: "user", used: usedByUser, limit: perUser, retryAfterSeconds: secondsUntilWindowFrees(row.oldest_user) };
    }
    if (role !== "admin" && global > 0 && usedGlobal >= global) {
      await client.query("ROLLBACK");
      return { allowed: false, reason: "global", used: usedGlobal, limit: global, retryAfterSeconds: secondsUntilWindowFrees(row.oldest_all) };
    }

    const inserted = await client.query("INSERT INTO chat_events(user_id,is_pending,quota_exempt) VALUES($1,TRUE,$2) RETURNING id", [userId, role === "admin"]);
    await client.query("COMMIT");
    return { allowed: true, used: usedByUser, limit: perUser, reservationId: Number(inserted.rows[0].id) };
  } catch (error) {
    if (client) await client.query("ROLLBACK").catch(() => undefined);
    // Política fail-open solicitada: apenas falha de banco libera sem reserva.
    logger.error("Falha ao reservar cota de chat; liberando por indisponibilidade do banco", { error: String(error), userId });
    return { allowed: true, used: 0, limit: perUser, reservationId: null };
  } finally {
    client?.release();
  }
}

/** Checagem não reservada mantida para recursos que não chamam o modelo no chat. */
export async function checkChatQuota(userId: string, role?: string): Promise<QuotaResult> {
  const perUser = envInt("CHAT_DAILY_LIMIT_PER_USER", 100);
  const global = envInt("CHAT_DAILY_LIMIT_GLOBAL", 0);
  if (role === "admin" || (perUser === 0 && global === 0)) return { allowed: true, used: 0, limit: perUser };
  try {
    const { rows } = await authPool.query(
      `SELECT COUNT(*) FILTER (WHERE user_id=$1)::int AS u, COUNT(*)::int AS g,
              MIN(created_at) FILTER (WHERE user_id=$1) AS oldest_user, MIN(created_at) AS oldest_all
         FROM chat_events WHERE created_at>NOW()-INTERVAL '24 hours' AND quota_exempt=FALSE
         AND (is_pending=FALSE OR created_at>NOW()-($2::text || ' minutes')::interval)`,
      [userId, STALE_RESERVATION_MINUTES]
    );
    const row = rows[0] ?? {};
    const used = Number(row.u ?? 0);
    const total = Number(row.g ?? 0);
    if (perUser > 0 && used >= perUser) return { allowed: false, reason: "user", used, limit: perUser, retryAfterSeconds: secondsUntilWindowFrees(row.oldest_user) };
    if (global > 0 && total >= global) return { allowed: false, reason: "global", used: total, limit: global, retryAfterSeconds: secondsUntilWindowFrees(row.oldest_all) };
    return { allowed: true, used, limit: perUser };
  } catch (error) {
    logger.error("Falha ao checar limite diário; liberando por indisponibilidade do banco", { error: String(error), userId });
    return { allowed: true, used: 0, limit: perUser };
  }
}

export async function releaseChatQuotaReservation(reservationId: number, userId: string): Promise<void> {
  try {
    await authPool.query("DELETE FROM chat_events WHERE id=$1 AND user_id=$2 AND is_pending=TRUE", [reservationId, userId]);
  } catch (error) {
    logger.error("Falha ao remover reserva pendente de chat", { error: String(error), userId, reservationId });
  }
}
