import assert from "node:assert/strict";
import { matchesAdminBootstrapEmail } from "../src/auth";

const previous = process.env.ADMIN_BOOTSTRAP_EMAIL;
delete process.env.ADMIN_BOOTSTRAP_EMAIL;
assert.equal(matchesAdminBootstrapEmail("Joao@Example.com", " joao@example.com "), true);
assert.equal(matchesAdminBootstrapEmail("joao@example.com", "outro@example.com"), false);
assert.equal(matchesAdminBootstrapEmail("joao@example.com", ""), false);
assert.equal(matchesAdminBootstrapEmail("joao@example.com", undefined), false);
if (previous === undefined) delete process.env.ADMIN_BOOTSTRAP_EMAIL;
else process.env.ADMIN_BOOTSTRAP_EMAIL = previous;
console.log("✅ Bootstrap admin: promoção exige e-mail configurado exato, sem comparação sensível a caixa/espaços");
