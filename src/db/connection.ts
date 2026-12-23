import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle as remote } from "drizzle-orm/postgres-js";
import postgres from "postgres";

export type Database = PgDatabase<PgQueryResultHKT>;

async function connect(): Promise<Database> {
  if (process.env.DATABASE_URL) {
    const sql = postgres(process.env.DATABASE_URL, {
      prepare: false,
      max: 2,
      ssl: "require",
      idle_timeout: 20,
    });
    return remote(sql);
  }
  if (process.env.VERCEL || process.env.BETTER_AUTH_URL)
    throw new Error("Configure DATABASE_URL for hosted storage.");
  // Keep the embedded database and migration runner off hosted request paths.
  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
  ]);
  const client = new PGlite(path.resolve("vault-data"));
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: path.resolve("drizzle") });
  return db;
}

// PGlite needs one writer per data directory, including during hot reload.
const runtime = globalThis as typeof globalThis & {
  vaultDb?: ReturnType<typeof connect>;
};
export function database() {
  runtime.vaultDb ??= connect();
  return runtime.vaultDb;
}
