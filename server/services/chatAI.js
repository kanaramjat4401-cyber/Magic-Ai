// Text Chat & Image Analysis (Vision) Service — Detailed ChatGPT-level replies (Gemini + Groq backup)

const SYSTEM_PROMPT = `You are Magic AI, a thoughtful, thorough, and expert AI assistant.
Follow these response guidelines:
1. Give complete, detailed, and well-structured answers — never give lazy or overly short 1-line replies unless the user explicitly asks for a short/one-line answer.
2. Format cleanly in Markdown: use clear headings, bullet points, comparison tables (when useful), real-world examples, and labeled code blocks.
3. Match the user's language naturally: if they write in Hinglish/Hindi, explain clearly in easy, natural Hinglish with technical terms kept accurate for learning and college/interview prep.
4. When analyzing an uploaded image (screenshot, error, notes, or photo), break down every visible detail, explain what is happening or wrong, and provide step-by-step next actions.`;

async function callGeminiChat({ prompt, images = [], history = [] }) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  if (!apiKey || apiKey.includes("your_gemini")) {
    return null;
  }

  const contents = history.slice(-10).map((msg) => ({
    role: msg.sender === "user" ? "user" : "model",
    parts: [{ text: msg.content || "(image)" }],
  }));

  const currentParts = [{ text: prompt }];
  images.forEach((file) => {
    currentParts.push({
      inlineData: {
        mimeType: file.mimetype || "image/jpeg",
        data: file.buffer.toString("base64"),
      },
    });
  });

  contents.push({ role: "user", parts: currentParts });

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048,
        },
      }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  return data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
}

async function callGroqFallback({ prompt, history = [] }) {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  const model = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";

  if (!apiKey || apiKey.includes("your_groq")) {
    return null;
  }

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history.slice(-10).map((m) => ({
      role: m.sender === "user" ? "user" : "assistant",
      content: m.content || "(image)",
    })),
    { role: "user", content: prompt },
  ];

  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, messages, temperature: 0.7, max_tokens: 2048 }),
  });

  if (!res.ok) {
    throw new Error(`Groq error (${res.status})`);
  }

  const data = await res.json();
  return data?.choices?.[0]?.message?.content || "";
}

export async function generateChatOrVisionReply({ prompt, images = [], history = [] }) {
  try {
    const geminiReply = await callGeminiChat({ prompt, images, history });
    if (geminiReply) {
      return { text: geminiReply, provider: images.length ? "Gemini Vision" : "Gemini AI" };
    }
  } catch (err) {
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

  return {
    provider: "Setup Required",
    text:
      "### Magic AI Demo Mode Active\n\n" +
      "Aapka message aur UI flow bilkul sahi kaam kar raha hai! Real AI answers pane ke liye `server/.env` file me free `GEMINI_API_KEY` (from `aistudio.google.com`) aur backup ke liye `GROQ_API_KEY` paste karke server restart kar dein.",
  };
}
