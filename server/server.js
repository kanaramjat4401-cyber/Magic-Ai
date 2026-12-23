// Main Backend Entry File — Magic AI Server
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { initDB, checkDbHealth } from "./config/db.js";
import chatRoutes from "./routes/chatRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";

// .env file se saari secret API keys load karne ke liye
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// CORS: Frontend (localhost ya Vercel URL) ko backend call karne ki permission dena
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((u) => u.trim().replace(/\/$/, ""));

app.use(
  cors({
    origin: (origin, cb) => {
      const cleanOrigin = origin ? origin.replace(/\/$/, "") : "";
      if (
        !origin ||
        allowedOrigins.includes(cleanOrigin) ||
        cleanOrigin.startsWith("http://localhost:") ||
        cleanOrigin.endsWith(".vercel.app")
      ) {
        return cb(null, true);
      }
      cb(new Error("Blocked by CORS"));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "10mb" }));

// Health Check Route: Render server ko jagane aur DB status check karne ke liye
app.get("/api/health", async (req, res) => {
  const dbConnected = await checkDbHealth();

  res.json({
    ok: true,
    app: "Magic AI Backend",
    database: dbConnected ? "connected" : "memory_fallback",
    timestamp: new Date().toISOString(),
  });
});

// Project API Routes
app.use("/api/chats", chatRoutes);
app.use("/api/ask", aiRoutes);

// Global error handler (Multer file size errors wagera cleanly dikhane ke liye)
app.use((err, req, res, next) => {
  console.error("Server Error:", err.message);
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ error: "Photo 8 MB se badi hai — chhoti photo attach karein." });
  }
  res.status(400).json({ error: err.message || "Bad Request" });
});

async function startServer() {
  await initDB();
  app.listen(PORT, () => {
    console.log(`🚀 Magic AI server running on http://localhost:${PORT}`);
  });
}

startServer();
