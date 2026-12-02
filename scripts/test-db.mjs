// Roda os testes de integração com o banco do .env.local (criam e apagam dados TESTE-*).
import { spawnSync } from "node:child_process";
import fs from "node:fs";
if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
const r = spawnSync(process.execPath, ["./node_modules/vitest/vitest.mjs", "run", "src/lib/reconcile/service.db.test.ts"], {
  stdio: "inherit",
  env: { ...process.env, RUN_DB_TESTS: "1" },
});
process.exit(r.status ?? 1);
