// Neon PostgreSQL database se connect karne ke liye 'pg' package import kar rahe hain
import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

// Agar .env me DATABASE_URL nahi hai ya example URL hai, toh check helper
const dbUrl = process.env.DATABASE_URL?.trim();
const isDbConfigured = Boolean(dbUrl && !dbUrl.includes("ep-example"));

// Connection Pool banate hain (ek saath multiple SQL queries fast handle karne ke liye)
export const pool = isDbConfigured
  ? new Pool({
      connectionString: dbUrl,
      // Neon cloud database ke liye SSL zaroori hota hai
      ssl: { rejectUnauthorized: false },
    })
  : null;

/**
 * Server start hote hi check karega ki SQL tables ('chats' aur 'messages') bani hain ya nahi.
 * Agar nahi bani hongi, toh automatically bana dega.
 */
export async function initDB() {
  if (!pool) {
    console.log("⚠️  Neon DATABASE_URL abhi .env me set nahi hai (SQL mode pending).");
    return false;
  }

  try {
    // 1. Chats Table: Har user (workspace_id) ke sidebar ki chat list yahan save hogi
    await pool.query(`
      CREATE TABLE IF NOT EXISTS chats (
        id SERIAL PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        title TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // 2. Messages Table: Har chat ke andar ke user & AI messages + Cloudinary image URLs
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

    // Sidebar me chats jaldi load karne ke liye index
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_chats_workspace
      ON chats (workspace_id, updated_at DESC);
    `);

    console.log("✅ Neon PostgreSQL connected & tables ready!");
    return true;
  } catch (err) {
    console.error("❌ Database connection error:", err.message);
    return false;
  }
}
