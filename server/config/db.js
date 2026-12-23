// Neon PostgreSQL database se connect karne ke liye 'pg' package import kar rahe hain
import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

const dbUrl = process.env.DATABASE_URL?.trim();
const isDbConfigured = Boolean(dbUrl && !dbUrl.includes("ep-example"));

export const pool = isDbConfigured
  ? new Pool({
      connectionString: dbUrl,
      ssl: { rejectUnauthorized: false },
      connectionTimeoutMillis: 6000,
    })
  : null;

if (pool) {
  // Idle client error par Node process crash hone se bachane ke liye
  pool.on("error", (err) => {
    console.warn("⚠️ PostgreSQL pool warning:", err.message);
  });
}

let dbReady = false;
let lastRetryAt = 0;

export function getPool() {
  return pool && dbReady ? pool : null;
}

export async function ensureDbReady() {
  if (!pool) return null;
  if (dbReady) return pool;
  const now = Date.now();
  if (now - lastRetryAt < 30000) return null;
  lastRetryAt = now;
  const ok = await initDB();
  return ok ? pool : null;
}

export function markDbDown(err) {
  dbReady = false;
  console.warn("⚠️ Neon DB unreachable (using memory fallback):", err?.message || "");
}

export async function checkDbHealth() {
  if (!pool) {
    dbReady = false;
    return false;
  }
  try {
    await pool.query("SELECT 1");
    dbReady = true;
    return true;
  } catch (err) {
    dbReady = false;
    return false;
  }
}

export async function initDB() {
  if (!pool) {
    dbReady = false;
    console.log("⚠️  Neon DATABASE_URL abhi .env me set nahi hai (SQL mode pending).");
    return false;
  }

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS chats (
        id SERIAL PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        title TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS messages (
        id SERIAL PRIMARY KEY,
        chat_id INTEGER NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
        sender TEXT NOT NULL CHECK (sender IN ('user', 'ai')),
        route_type TEXT DEFAULT 'chat',
        content TEXT NOT NULL DEFAULT '',
        image_urls JSONB DEFAULT '[]'::jsonb,
        enhanced_prompt TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_chats_workspace
      ON chats (workspace_id, updated_at DESC);
    `);

    dbReady = true;
    console.log("✅ Neon PostgreSQL connected & tables ready!");
    return true;
  } catch (err) {
    dbReady = false;
    console.error("⚠️ Database unavailable, running in memory fallback:", err.message);
    return false;
  }
}
