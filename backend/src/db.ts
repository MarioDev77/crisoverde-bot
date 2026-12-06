import { Pool, type PoolConfig } from "pg";
import { logger } from "./logger";

const ca = process.env.DB_SSL_CA?.replace(/\\n/g, "\n").trim();
const insecureTls = process.env.DB_SSL_INSECURE === "true";
const databaseUrl = process.env.DATABASE_URL;

// Railway private networking encrypts service-to-service traffic. Its
// PostgreSQL certificate is self-signed, so public-CA validation fails there.
// All non-private database URLs continue to use strict TLS validation.
function usesRailwayPrivateNetwork(connectionString?: string): boolean {
  if (!connectionString) return false;
  try {
    return new URL(connectionString).hostname.toLowerCase().endsWith(".railway.internal");
  } catch {
    return false;
  }
}

const railwayPrivateNetwork = usesRailwayPrivateNetwork(databaseUrl);

if (insecureTls) {
  logger.warn("DB_SSL_INSECURE=true desativa a validação do certificado TLS do PostgreSQL");
}

/** Pool PostgreSQL compartilhado com validação TLS habilitada por padrão. */
export function createPool(config: Omit<PoolConfig, "connectionString" | "ssl"> = {}): Pool {
  const ssl: PoolConfig["ssl"] = railwayPrivateNetwork
    ? false
    : ca
      ? { ca, rejectUnauthorized: true }
      : insecureTls
        ? { rejectUnauthorized: false }
        : { rejectUnauthorized: true };

  return new Pool({
    ...config,
    connectionString: databaseUrl,
    ssl,
  });
}
