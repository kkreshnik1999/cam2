// Applies supabase/migrations/*.sql to the project database (via the Supabase pooler, IPv4-safe).
// Usage: node scripts/migrate.cjs [file.sql]
require("dotenv").config({ path: ".env.local", quiet: true });
const fs = require("node:fs");
const path = require("node:path");
const { Client } = require("pg");

const POOLER_HOST = process.env.SUPABASE_POOLER_HOST ?? "aws-1-eu-west-1.pooler.supabase.com";

async function main() {
  const ref = new URL(process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
  const password = process.env.SUPABASE_DB_PASSWORD;
  if (!password) throw new Error("SUPABASE_DB_PASSWORD is missing.");

  const client = new Client({
    host: POOLER_HOST,
    port: 5432,
    user: `postgres.${ref}`,
    password,
    database: "postgres",
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 15000,
  });
  await client.connect();

  const dir = path.join(__dirname, "..", "supabase", "migrations");
  const files = process.argv[2] ? [path.resolve(process.argv[2])] : fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort().map((f) => path.join(dir, f));
  for (const file of files) {
    await client.query(fs.readFileSync(file, "utf8"));
    console.log("applied", path.basename(file));
  }

  const { rows } = await client.query("select column_name from information_schema.columns where table_name='goal_requests' order by ordinal_position");
  console.log("goal_requests columns:", rows.map((r) => r.column_name).join(", "));
  await client.end();
}

main().catch((error) => { console.error("MIGRATION FAILED:", error.code ?? "", error.message); process.exit(1); });
