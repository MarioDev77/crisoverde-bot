import assert from "node:assert/strict";
import { authPool } from "../src/auth";
import { reserveChatQuota } from "../src/usageLimit";

async function main(): Promise<void> {
  const previousUser = process.env.CHAT_DAILY_LIMIT_PER_USER;
  const previousGlobal = process.env.CHAT_DAILY_LIMIT_GLOBAL;
  const originalConnect = authPool.connect.bind(authPool);
  try {
    process.env.CHAT_DAILY_LIMIT_PER_USER = "1";
    process.env.CHAT_DAILY_LIMIT_GLOBAL = "5";
    let currentUsage = { u: 1, g: 1, oldest_user: new Date(), oldest_all: new Date() };
    const sql: string[] = [];
    (authPool as any).connect = async () => ({
      query: async (statement: string) => {
        sql.push(statement);
        if (statement.includes("COUNT(*)")) return { rows: [currentUsage] };
        if (statement.includes("INSERT INTO chat_events")) return { rows: [{ id: 42 }] };
        return { rows: [], rowCount: 1 };
      },
      release() {},
    });
    const denied = await reserveChatQuota("user-a");
    assert.equal(denied.allowed, false, "reserva deve negar quando a cota já foi atingida");
    assert.ok(sql.some((statement) => statement.includes("pg_advisory_xact_lock")));
    assert.ok(sql.includes("ROLLBACK"));

    currentUsage = { u: 0, g: 0, oldest_user: null as any, oldest_all: null as any };
    sql.length = 0;
    const allowed = await reserveChatQuota("user-b");
    assert.equal(allowed.allowed, true);
    assert.equal(allowed.reservationId, 42);
    assert.ok(sql.some((statement) => statement.includes("INSERT INTO chat_events")));
    assert.ok(sql.includes("COMMIT"));
    console.log("✅ cota reservada em transação com advisory lock antes da IA");
  } finally {
    (authPool as any).connect = originalConnect;
    if (previousUser === undefined) delete process.env.CHAT_DAILY_LIMIT_PER_USER; else process.env.CHAT_DAILY_LIMIT_PER_USER = previousUser;
    if (previousGlobal === undefined) delete process.env.CHAT_DAILY_LIMIT_GLOBAL; else process.env.CHAT_DAILY_LIMIT_GLOBAL = previousGlobal;
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
