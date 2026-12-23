// Chat History CRUD Routes — Sidebar list, Search, Click-to-Resume, Rename & Delete
import express from "express";
import { getPool, markDbDown } from "../config/db.js";
import {
  listMemoryChats,
  getMemoryChat,
  renameMemoryChat,
  deleteMemoryChat,
} from "../config/memoryStore.js";

const router = express.Router();

// 1. Saari purani chats ki list lana (Search filter 'q' ke saath)
router.get("/", async (req, res) => {
  const workspaceId = req.query.workspaceId || "default";
  const q = (req.query.q || "").trim();
  const db = getPool();

  if (!db) {
    return res.json({ chats: listMemoryChats(workspaceId, q), storage: "memory" });
  }

  try {
    const result = q
      ? await db.query(
          `SELECT DISTINCT c.id, c.title, c.created_at, c.updated_at
           FROM chats c
           LEFT JOIN messages m ON m.chat_id = c.id
           WHERE c.workspace_id = $1
             AND (c.title ILIKE $2 OR m.content ILIKE $2)
           ORDER BY c.updated_at DESC`,
          [workspaceId, `%${q}%`]
        )
      : await db.query(
          `SELECT id, title, created_at, updated_at
           FROM chats
           WHERE workspace_id = $1
           ORDER BY updated_at DESC`,
          [workspaceId]
        );

    res.json({ chats: result.rows, storage: "neon_postgres" });
  } catch (err) {
    markDbDown(err);
    res.json({ chats: listMemoryChats(workspaceId, q), storage: "memory" });
  }
});

// 2. Kisi 1 chat par click karne par uske saare purane messages load karna (Resume Chat)
router.get("/:id", async (req, res) => {
  const workspaceId = req.query.workspaceId || "default";
  const chatId = req.params.id;
  const db = getPool();

  if (!db) {
    const chat = getMemoryChat(chatId, workspaceId);
    if (!chat) return res.status(404).json({ error: "Chat not found" });
    return res.json({ chat, messages: chat.messages });
  }

  try {
    const chatRes = await db.query(
      `SELECT id, title, created_at, updated_at FROM chats WHERE id = $1 AND workspace_id = $2`,
      [chatId, workspaceId]
    );
    if (chatRes.rows.length === 0) {
      return res.status(404).json({ error: "Chat not found" });
    }

    const msgRes = await db.query(
      `SELECT id, chat_id, sender, route_type, content, image_urls, enhanced_prompt, created_at
       FROM messages
       WHERE chat_id = $1
       ORDER BY created_at ASC, id ASC`,
      [chatId]
    );

    res.json({ chat: chatRes.rows[0], messages: msgRes.rows });
  } catch (err) {
    markDbDown(err);
    const chat = getMemoryChat(chatId, workspaceId);
    if (!chat) return res.status(404).json({ error: "Chat not found" });
    res.json({ chat, messages: chat.messages });
  }
});

// 3. Chat ka title rename karna
router.patch("/:id", async (req, res) => {
  const workspaceId = req.body.workspaceId || "default";
  const title = (req.body.title || "").trim();
  const chatId = req.params.id;

  if (!title) return res.status(400).json({ error: "Title is required" });

  const db = getPool();
  if (!db) {
    const chat = renameMemoryChat(chatId, workspaceId, title);
    if (!chat) return res.status(404).json({ error: "Chat not found" });
    return res.json({ chat });
  }

  try {
    const result = await db.query(
      `UPDATE chats SET title = $1, updated_at = NOW()
       WHERE id = $2 AND workspace_id = $3
       RETURNING id, title, created_at, updated_at`,
      [title, chatId, workspaceId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Chat not found" });
    }
    res.json({ chat: result.rows[0] });
  } catch (err) {
    markDbDown(err);
    const chat = renameMemoryChat(chatId, workspaceId, title);
    if (!chat) return res.status(404).json({ error: "Chat not found" });
    res.json({ chat });
  }
});

// 4. Chat delete karna (CASCADE se messages bhi delete ho jate hain)
router.delete("/:id", async (req, res) => {
  const workspaceId = req.query.workspaceId || "default";
  const chatId = req.params.id;
  const db = getPool();

  if (!db) {
    const ok = deleteMemoryChat(chatId, workspaceId);
    if (!ok) return res.status(404).json({ error: "Chat not found" });
    return res.json({ ok: true });
  }

  try {
    const result = await db.query(
      `DELETE FROM chats WHERE id = $1 AND workspace_id = $2 RETURNING id`,
      [chatId, workspaceId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: "Chat not found" });
    }
    res.json({ ok: true });
  } catch (err) {
    markDbDown(err);
    const ok = deleteMemoryChat(chatId, workspaceId);
    if (!ok) return res.status(404).json({ error: "Chat not found" });
    res.json({ ok: true });
  }
});

export default router;
