// Mostra a versão do Postgres e as tabelas existentes (somente leitura).
import fs from "node:fs";
import pg from "pg";
if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const v = await client.query("select version()");
const t = await client.query("select table_name from information_schema.tables where table_schema = 'public' order by 1");
console.log(v.rows[0].version);
console.log("tabelas:", t.rows.map((r) => r.table_name).join(", ") || "(nenhuma)");
await client.end();
