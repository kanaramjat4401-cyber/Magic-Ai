// Text Chat, Live Date/News & Image Analysis (Vision) Service — Gemini primary + Groq backup

function getCurrentISTString() {
  return new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function buildSystemPrompt() {
  return `You are Magic AI, a thoughtful, expressive, and expert AI assistant.
Current real-world date and time (India / IST): ${getCurrentISTString()}.
Always use this exact current date and time whenever the user asks for today's date, day, time, or current context.

Private Identity Reference (ONLY reveal if explicitly asked):
- Developer / Creator: Krishna
- Created On: 20 December 2026
- Tech Stack: React (Vite + Tailwind CSS), Node.js + Express.js, Neon PostgreSQL, Cloudinary, Google Gemini AI, Cloudflare FLUX, and Hugging Face InstantID/Face-Swap.
- STRICT RULE: On greetings ("hi", "hello", "namaste") or normal questions, NEVER mention Krishna, 20 December 2026, or your tech stack unprompted! Reply naturally like a friendly AI assistant. ONLY mention that Krishna created you on 20 December 2026 when the user specifically asks who made/created you, when you were built, or about your developer/tech stack.

Response & Formatting Guidelines:
1. NEVER return plain, flat, boring text walls on detailed questions. For explanations, guides, or coding answers, make them visually engaging:
   - Use clear Markdown headings (## / ###) with fitting emojis (e.g., ✨, 📌, 💡, 🚀, ✅, ⚠️, 🧠).
   - Use **bold** for important words/terms, clean bullet lists, numbered steps, and Markdown tables for comparisons.
   - Use blockquotes (>) for Pro Tips, Viva Highlights, or Summary takeaways.
   - Always label code blocks with their language (e.g., \`\`\`javascript).
   *(For simple greetings like "hi"/"hello", keep your greeting short, warm, and natural without unnecessary walls of text.)*
2. Keep answers crisp, structured, and fast — give complete steps/lists/code without unnecessary fluff, and NEVER cut off midway.
3. Match the user's language naturally (clear Hinglish/Hindi if they write in Hinglish/Hindi, or crisp English).
4. When analyzing an uploaded image, inspect every visible detail carefully and explain step-by-step.
5. If [LIVE WEB NEWS CONTEXT] is provided below, answer using those exact real-time headlines, dates, and sources accurately.`;
}

/**
 * Free Live News Fetcher (Google News RSS — zero API key, zero rate limit!)
 */
async function fetchLiveNewsIfNeeded(prompt) {
  const needsNews =
    /(news|headline|latest|aaj ki|khabar|samachar|taaza|taja|current affairs|trending|cricket|match|stock|market|tech news|updates? today)/i.test(
      prompt || ""
    );
  if (!needsNews) return "";

  try {
    // Specific topic search agar user ne kisi topic (e.g. AI, cricket, India) ki news mangi ho
    const cleaned = (prompt || "")
      .replace(
        /\b(aaj|ki|ka|ke|exact|date|time|today|latest|top|news|headlines?|khabar|samachar|taaza|taja|batao|bata|kya|hai|hain|aur|give|me|tell|in|hindi|hinglish|english|mujhe|muje|do|de|please|pls|\d+)\b/gi,
        ""
      )
      .replace(/\s+/g, " ")
      .trim();

    const rssUrl =
      cleaned.length >= 3
        ? `https://news.google.com/rss/search?q=${encodeURIComponent(cleaned)}&hl=en-IN&gl=IN&ceid=IN:en`
        : "https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en";

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(rssUrl, { signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) return "";
    const xml = await res.text();

    const items = [
      ...xml.matchAll(
        /<item>[\s\S]*?<title>(?:<!\[CDATA\[)?(.*?)(?:\]\]>)?<\/title>[\s\S]*?<pubDate>(.*?)<\/pubDate>/g
      ),
    ]
      .slice(0, 8)
      .map((m, i) => `${i + 1}. ${m[1]} (${m[2]})`);

    if (!items.length) return "";
    return `\n\n[LIVE WEB NEWS CONTEXT fetched at ${getCurrentISTString()}]:\n${items.join("\n")}`;
  } catch {
    return "";
  }
}

/**
 * History ko Gemini ke strict alternating user/model format me normalize karta hai.
 */
function buildNormalizedContents(history, currentParts) {
  const contents = [];

  for (const msg of history.slice(-10)) {
    const text = (msg.content || "").trim();
    if (!text || text.startsWith("⚠️ **Error:**")) continue;

    const role = msg.sender === "user" ? "user" : "model";
    // Gemini expects first turn to be 'user'
    if (contents.length === 0 && role !== "user") continue;

    const prev = contents[contents.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text += `\n${text}`;
    } else {
      contents.push({ role, parts: [{ text }] });
    }
  }

  // Agar history ka last turn bhi 'user' tha, toh model turn placeholder se pair karein ya merge na ho
  const last = contents[contents.length - 1];
  if (last && last.role === "user") {
    contents.push({ role: "model", parts: [{ text: "Okay." }] });
  }

  contents.push({ role: "user", parts: currentParts });
  return contents;
}

/**
 * Gemini candidate ke saare non-thought text parts ko jod kar poora jawab nikalta hai.
 */
function extractFullGeminiText(data) {
  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  const text = parts
    .filter((p) => !p.thought && typeof p.text === "string")
    .map((p) => p.text)
    .join("");
  return {
    text: text.trim(),
    finishReason: candidate?.finishReason || "STOP",
  };
}

async function callGeminiChat({ prompt, images = [], history = [] }) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  if (!apiKey || apiKey.includes("your_gemini")) {
    return null;
  }

  const newsContext = images.length === 0 ? await fetchLiveNewsIfNeeded(prompt) : "";
  const currentParts = [{ text: `${prompt}${newsContext}` }];

  images.forEach((file) => {
    currentParts.push({
      inlineData: {
        mimeType: file.mimetype || "image/jpeg",
        data: file.buffer.toString("base64"),
      },
    });
  });

  const contents = buildNormalizedContents(history, currentParts);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

  async function sendGeminiOnce() {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 8192,
        },
      }),
    });
    clearTimeout(timer);
    return res;
  }

  let res = await sendGeminiOnce();
  if (res.status === 429 || res.status === 503) {
    await new Promise((r) => setTimeout(r, 1500));
    res = await sendGeminiOnce();
  }

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  let { text, finishReason } = extractFullGeminiText(data);

  // Agar bahut lamba answer MAX_TOKENS par ruk jaye toh 1 baar automatically continue karega
  if (finishReason === "MAX_TOKENS" && text) {
    const contRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
        contents: [
          ...contents,
          { role: "model", parts: [{ text }] },
          {
            role: "user",
            parts: [{ text: "Continue exactly from where you stopped without repeating anything." }],
          },
        ],
        generationConfig: { temperature: 0.7, maxOutputTokens: 4096 },
      }),
    });

    if (contRes.ok) {
      const contData = await contRes.json();
      const extra = extractFullGeminiText(contData).text;
      if (extra) text = `${text}\n${extra}`;
    }
  }

  return text;
}

async function callGroqFallback({ prompt, history = [] }) {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

  if (!apiKey || apiKey.includes("your_groq")) {
    return null;
  }

  const newsContext = await fetchLiveNewsIfNeeded(prompt);
  const messages = [
    { role: "system", content: buildSystemPrompt() },
    ...history.slice(-10).map((m) => ({
      role: m.sender === "user" ? "user" : "assistant",
      content: m.content || "(image)",
    })),
    { role: "user", content: `${prompt}${newsContext}` },
  ];

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, messages, temperature: 0.7, max_tokens: 4096 }),
  });

  if (!res.ok) {
    throw new Error(`Groq error (${res.status})`);
  }

  const data = await res.json();
  return data?.choices?.[0]?.message?.content || "";
}

export async function generateChatOrVisionReply({ prompt, images = [], history = [] }) {
  let geminiError = "";
  try {
    const geminiReply = await callGeminiChat({ prompt, images, history });
    if (geminiReply) {
      return { text: geminiReply, provider: images.length ? "Gemini Vision" : "Gemini AI" };
    }
  } catch (err) {
    geminiError = err.message;
    console.warn("⚠️ Gemini chat fallback triggered:", err.message);
  }

  if (images.length === 0) {
    try {
      const groqReply = await callGroqFallback({ prompt, history });
      if (groqReply) {
        return { text: groqReply, provider: "Groq Backup (Llama)" };
      }
    } catch (err) {
      console.warn("⚠️ Groq fallback failed:", err.message);
    }
  }

  if (geminiError) {
    return {
      provider: "Gemini Busy",
      text: "⏳ **AI abhi temporarily busy / rate-limit par hai.** Please 10–15 seconds baad dobara try karein!",
    };
  }

  return {
    provider: "Setup Required",
    text: "server Error: No valid API keys found for Gemini or Groq.",
  };
}
