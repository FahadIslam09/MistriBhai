import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Pool } from "pg";
import { createPool } from "./pool.js";
import { logger } from "../lib/logger.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const candidateDirs = [
  path.join(__dirname, "migrations"),
  path.resolve(__dirname, "../../src/db/migrations"),
];
const migrationsDir =
  candidateDirs.find((dir) => fs.existsSync(dir)) ?? candidateDirs[0]!;

export async function runMigrations(pool: Pool): Promise<string[]> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const appliedRes = await pool.query<{ filename: string }>(
    "SELECT filename FROM schema_migrations"
  );
  const applied = new Set(appliedRes.rows.map((r) => r.filename));
  const newlyApplied: string[] = [];

  for (const filename of files) {
    if (applied.has(filename)) {
      continue;
    }
    const sql = fs.readFileSync(path.join(migrationsDir, filename), "utf8");
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(sql);
      await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [
        filename,
      ]);
      await client.query("COMMIT");
      newlyApplied.push(filename);
      logger.info(`Applied migration ${filename}`);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  return newlyApplied;
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const pool = createPool();
  runMigrations(pool)
    .then((applied) => {
      console.log(
        applied.length > 0
          ? `Migrations applied: ${applied.join(", ")}`
          : "All migrations are already up to date."
      );
      return pool.end();
    })
    .catch((err) => {
      console.error("Migration failed:", err);
      return pool.end().finally(() => process.exit(1));
    });
}
