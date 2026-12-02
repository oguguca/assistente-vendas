// Cria ou atualiza um usuário de acesso ao sistema.
// Uso: npm run criar-usuario -- email@exemplo.com "Nome"
// A senha é pedida no terminal (mínimo 10 caracteres).
import { randomBytes, scrypt } from "node:crypto";
import fs from "node:fs";
import { createInterface } from "node:readline/promises";
import pg from "pg";

if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
const [email, name] = process.argv.slice(2);
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
  console.error('Uso: npm run criar-usuario -- email@exemplo.com "Nome"');
  process.exit(1);
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const password = await rl.question("Senha (mínimo 10 caracteres): ");
rl.close();
if (password.length < 10) {
  console.error("Senha muito curta.");
  process.exit(1);
}

const salt = randomBytes(16);
const hash = await new Promise((resolve, reject) =>
  scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => (err ? reject(err) : resolve(key))),
);
const stored = `scrypt$16384$8$1$${salt.toString("base64")}$${hash.toString("base64")}`;

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const { rows } = await client.query("select count(*)::int as n from app_users where email <> $1", [email.toLowerCase()]);
if (rows[0].n >= 2) console.warn("Aviso: já existem 2 outros usuários cadastrados.");
await client.query(
  `insert into app_users (email, name, password_hash) values ($1, $2, $3)
   on conflict (email) do update set password_hash = excluded.password_hash, name = coalesce(excluded.name, app_users.name)`,
  [email.toLowerCase(), name ?? null, stored],
);
await client.end();
console.log(`Usuário ${email.toLowerCase()} pronto. Já pode entrar no sistema.`);
