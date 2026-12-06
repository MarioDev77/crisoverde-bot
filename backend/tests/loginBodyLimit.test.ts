import assert from "node:assert/strict";
import express from "express";
import { createServer } from "node:http";
import { requestBodyParser } from "../src/bodyParsers";

async function main(): Promise<void> {
  const app = express();
  app.use(requestBodyParser);
  app.post("/api/auth/login", (_req, res) => res.json({ ok: true }));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  try {
    const response = await fetch(`http://127.0.0.1:${address.port}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "person@example.test", password: "a".repeat(21_000) }),
    });
    assert.equal(response.status, 413, "POST /auth/login acima de 20 KB deve ser recusado pelo parser padrão");
    console.log("✅ POST /auth/login retorna 413 para corpo acima de 20 KB");
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
