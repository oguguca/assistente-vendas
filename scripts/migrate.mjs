// Aplica as migrations de db/migrations no banco de DATABASE_URL.
// Uso: npm run db:migrate            (só migrations pendentes)
//      npm run db:migrate -- --seed  (e também os dados de exemplo, uma vez)
import fs from "node:fs";
import path from "node:path";
import pg from "pg";

if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
if (!process.env.DATABASE_URL) {
  console.error("Defina DATABASE_URL no .env.local");
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
await client.query(`create table if not exists public.schema_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
)`);
const done = new Set((await client.query("select name from public.schema_migrations")).rows.map((r) => r.name));

const files = fs.readdirSync("db/migrations").filter((f) => f.endsWith(".sql")).sort();
if (process.argv.includes("--seed")) files.push("../seed.sql");

let applied = 0;
for (const file of files) {
  const name = file === "../seed.sql" ? "seed" : file;
  if (done.has(name)) continue;
  const text = fs.readFileSync(path.join("db/migrations", file), "utf8");
  try {
    await client.query("begin");
    await client.query(text);
    await client.query("insert into public.schema_migrations (name) values ($1)", [name]);
    await client.query("commit");
    console.log(`aplicada: ${name}`);
    applied++;
  } catch (e) {
    await client.query("rollback");
    console.error(`ERRO em ${name}: ${e.message}`);
    await client.end();
    process.exit(1);
  }
}
console.log(applied ? `${applied} migration(s) aplicada(s).` : "Banco já está atualizado.");
await client.end();
