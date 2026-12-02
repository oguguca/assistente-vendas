import "server-only";
import { Pool, types, type PoolClient, type QueryResultRow } from "pg";

// numeric → number, bigint → number, date → "aaaa-mm-dd", timestamptz → ISO
types.setTypeParser(1700, (v) => parseFloat(v));
types.setTypeParser(20, (v) => parseInt(v, 10));
types.setTypeParser(1082, (v) => v);
types.setTypeParser(1184, (v) => new Date(v).toISOString());

/** Algo que executa SQL: o pool ou um cliente dentro de transação. */
export interface Queryable {
  query<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

const g = globalThis as unknown as { __pgPool?: Pool };

export function isDatabaseConfigured() {
  return Boolean(process.env.DATABASE_URL);
}

export function pool(): Pool {
  if (!process.env.DATABASE_URL) {
    throw new Error("Configure DATABASE_URL (string de conexão do Neon) no arquivo .env.local");
  }
  if (!g.__pgPool) {
    g.__pgPool = new Pool({ connectionString: process.env.DATABASE_URL, max: 5, idleTimeoutMillis: 10_000 });
  }
  return g.__pgPool;
}

export async function sql<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T[]> {
  const res = await pool().query<T>(text, params);
  return res.rows;
}

export async function one<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<T | null> {
  const rows = await sql<T>(text, params);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool().connect();
  try {
    await client.query("begin");
    const out = await fn(client);
    await client.query("commit");
    return out;
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}

/** Mensagens amigáveis para erros comuns do Postgres. */
export function dbMessage(e: unknown, fallback = "Erro no banco de dados"): string {
  const err = e as { code?: string; message?: string };
  if (err?.code === "23505") return "Já existe um registro com esse valor (duplicado).";
  if (err?.code === "23503") return "Este item está sendo usado em outro cadastro e não pode ser removido.";
  return err?.message ?? fallback;
}
