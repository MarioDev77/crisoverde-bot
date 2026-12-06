import assert from "node:assert/strict";
import { clearFailedLogin, isTokenVersionCurrent, loginEmailRetryAfter, recordFailedLogin } from "../src/auth";

const email = `login-limit-${Date.now()}@example.test`;
const now = 1_800_000_000_000;
for (let i = 0; i < 5; i++) recordFailedLogin(email, now + i);
assert.ok(loginEmailRetryAfter(email, now + 10) > 0, "cinco falhas devem bloquear tentativas seguintes dentro de 15 minutos");
assert.equal(loginEmailRetryAfter(email, now + 15 * 60 * 1000 + 10), 0, "o bloqueio deve expirar após 15 minutos");
clearFailedLogin(email);
assert.equal(loginEmailRetryAfter(email, now + 20), 0, "login bem-sucedido deve limpar falhas anteriores");

assert.equal(isTokenVersionCurrent(4, 4), true);
assert.equal(isTokenVersionCurrent(3, 4), false, "versão antiga deve revogar a sessão");
assert.equal(isTokenVersionCurrent("4", 4), false, "versão em formato inválido deve ser recusada");
console.log("✅ limite de login por e-mail (5/15 min) e revogação por token_version");
