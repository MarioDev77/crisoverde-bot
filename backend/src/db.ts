import { Pool, type PoolConfig } from "pg";
import { logger } from "./logger";

const ca = process.env.DB_SSL_CA?.replace(/\\n/g, "\n").trim();
const insecureTls = process.env.DB_SSL_INSECURE === "true";

if (insecureTls) {
  logger.warn("DB_SSL_INSECURE=true desativa a validação do certificado TLS do PostgreSQL");
}

/** Pool PostgreSQL compartilhado com validação TLS habilitada por padrão. */
export function createPool(config: Omit<PoolConfig, "connectionString" | "ssl"> = {}): Pool {
  const ssl: PoolConfig["ssl"] = ca
    ? { ca, rejectUnauthorized: true }
    : insecureTls
      ? { rejectUnauthorized: false }
      : { rejectUnauthorized: true };

  return new Pool({
    ...config,
    connectionString: process.env.DATABASE_URL,
    ssl,
  });
}
