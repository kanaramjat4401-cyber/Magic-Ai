// Main AI Ask Route — Ek single endpoint jo 0, 1, ya 2 photos + text lekar khud route karta hai
import express from "express";
import multer from "multer";
import { ensureDbReady, markDbDown } from "../config/db.js";
import { uploadBufferToCloudinary } from "../config/cloudinary.js";
import { createMemoryChat, getMemoryChat, addMemoryMessage } from "../config/memoryStore.js";
import { routeIntent } from "../services/routerAI.js";
import { generateChatOrVisionReply } from "../services/chatAI.js";
import { generateNormalImageFlow, generateFaceOrRefFlow } from "../services/imageAI.js";

const router = express.Router();

// Multer RAM memory me max 2 photos (8 MB each) pakdega
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 2 },
});

/**
 * Helper: DB (Neon SQL) ya Memory Store me message save karne ke liye
 */
async function saveMessage({ chatId, sender, routeType, content, imageUrls, enhancedPrompt }) {
  const db = await ensureDbReady();
  if (!db) {
    return addMemoryMessage(chatId, {
      sender,
      routeType,
      content,
      imageUrls,
      enhancedPrompt,
    });
  }

  try {
    const res = await db.query(
      `INSERT INTO messages (chat_id, sender, route_type, content, image_urls, enhanced_prompt)
       VALUES ($1, $2, $3, $4, $5::jsonb, $6)
       RETURNING id, chat_id, sender, route_type, content, image_urls, enhanced_prompt, created_at`,
      [
        chatId,
        sender,
        routeType || "chat",
        content || "",
        JSON.stringify(imageUrls || []),
        enhancedPrompt || null,
      ]
    );

    await db.query(`UPDATE chats SET updated_at = NOW() WHERE id = $1`, [chatId]);
    return res.rows[0];
  } catch (err) {
    markDbDown(err);
    return addMemoryMessage(chatId, {
      sender,
      routeType,
      content,
      imageUrls,
      enhancedPrompt,
    });
  }
}

/**
 * POST /api/ask — Accepts FormData (prompt, workspaceId, chatId?, images[0..2])
 */
router.post("/", upload.array("images", 2), async (req, res) => {
  try {
    const workspaceId = (req.body.workspaceId || "default").trim();
    const prompt = (req.body.prompt || "").trim();
    const files = req.files || [];
    let chatId = req.body.chatId ? Number(req.body.chatId) : null;

    if (!prompt && files.length === 0) {
      return res.status(400).json({ error: "Please enter a prompt or attach a photo." });
    }

    const effectivePrompt =
      prompt || (files.length === 1 ? "Is photo ko detail me analyze karo." : "Photo 1 ke style me Photo 2 wala face lagao.");

    // 1. Chat thread create ya load karo
    let chatTitle =
      effectivePrompt.length > 38
        ? effectivePrompt.slice(0, 38) + "..."
        : effectivePrompt;
    let history = [];

    const db = await ensureDbReady();
    if (!db) {
      let chat = chatId ? getMemoryChat(chatId, workspaceId) : null;
      if (!chat) {
        chat = createMemoryChat(workspaceId, chatTitle);
        chatId = chat.id;
      } else {
        chatTitle = chat.title;
        history = chat.messages;
      }
    } else {
      try {
        if (chatId) {
          const existing = await db.query(
            `SELECT id, title FROM chats WHERE id = $1 AND workspace_id = $2`,
            [chatId, workspaceId]
          );
          if (existing.rows.length > 0) {
            chatTitle = existing.rows[0].title;
            const histRes = await db.query(
              `SELECT sender, content FROM messages WHERE chat_id = $1 ORDER BY created_at ASC, id ASC`,
              [chatId]
            );
            history = histRes.rows;
          } else {
            chatId = null;
          }
        }

        if (!chatId) {
          const created = await db.query(
            `INSERT INTO chats (workspace_id, title) VALUES ($1, $2) RETURNING id, title`,
            [workspaceId, chatTitle]
          );
          chatId = created.rows[0].id;
          chatTitle = created.rows[0].title;
        }
      } catch (dbErr) {
        markDbDown(dbErr);
        const chat = createMemoryChat(workspaceId, chatTitle);
        chatId = chat.id;
      }
    }

    // 2. Cloudinary upload aur Smart AI Router ko PARALLEL me chalate hain (speed ke liye)
    const [uploadedUrls, routeDecision] = await Promise.all([
      Promise.all(files.map((f) => uploadBufferToCloudinary(f.buffer, f.mimetype))),
      routeIntent({
        prompt: effectivePrompt,
        images: files,
        history,
      }),
    ]);

    // User message SQL me save karo
    const userMessage = await saveMessage({
      chatId,
      sender: "user",
      routeType: routeDecision.intent,
      content: effectivePrompt,
      imageUrls: uploadedUrls,
      enhancedPrompt: null,
    });

    // 4. Route ke hisaab se AI service chalao
    let aiContent = "";
    let aiImageUrls = [];
    let enhancedPrompt = null;
    let provider = "Magic AI";

    if (routeDecision.intent === "generate_image") {
      const imgResult = await generateNormalImageFlow(
        effectivePrompt,
        routeDecision.enhancedPrompt
      );
      aiContent = `${imgResult.note}`;
      aiImageUrls = [imgResult.imageUrl];
      enhancedPrompt = imgResult.enhancedPrompt;
      provider = imgResult.provider;
    } else if (routeDecision.intent === "face_or_ref") {
      const imgResult = await generateFaceOrRefFlow({
        prompt: effectivePrompt,
        images: files,
        faceIndex: routeDecision.faceIndex,
        referenceIndex: routeDecision.referenceIndex,
        preEnhancedPrompt: routeDecision.enhancedPrompt,
      });
      aiContent = `${imgResult.note}`;
      aiImageUrls = [imgResult.imageUrl];
      enhancedPrompt = imgResult.enhancedPrompt;
      provider = imgResult.provider;
    } else {
      // 'chat' ya 'analyze_image'
      const chatResult = await generateChatOrVisionReply({
        prompt: effectivePrompt,
        images: files,
        history,
      });
      aiContent = chatResult.text;
      provider = chatResult.provider;
    }

    // 5. AI reply SQL me save karo
    const aiMessage = await saveMessage({
      chatId,
      sender: "ai",
      routeType: `${routeDecision.intent} • ${provider}`,
      content: aiContent,
      imageUrls: aiImageUrls,
      enhancedPrompt,
    });

    res.json({
      chatId,
      chatTitle,
      intent: routeDecision.intent,
      routeReason: routeDecision.reason,
      provider,
      userMessage,
      aiMessage,
    });
  } catch (err) {
    console.error("❌ /api/ask error:", err);
    res.status(500).json({ error: err.message || "Something went wrong on server." });
  }
});

export default router;
