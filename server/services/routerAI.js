// Smart AI Intent Router — 1 hi fast call me Intent + Face/Reference Index + Enhanced Prompt nikalta hai

const VALID_INTENTS = new Set([
  "chat",
  "analyze_image",
  "generate_image",
  "face_or_ref",
]);

function fallbackRoute(prompt, imageCount) {
  const text = (prompt || "").toLowerCase();
  const wantsImage =
    /(banao|bana|banva|generate|create|draw|edit|face|lagao|laga|swap|portrait|selfie|style|convert|make an image|make a photo)/.test(
      text
    );
  const wantsAnalyze =
    /(kya|error|explain|batao|samjhao|read|check|analyze|likha|describe|what is|fix)/.test(
      text
    );

  const defaultEnhanced = `${prompt}, natural DSLR lighting, crisp textures, realistic depth of field, high detail`;

  if (imageCount >= 2) {
    return {
      intent: "face_or_ref",
      referenceIndex: 0,
      faceIndex: 1,
      enhancedPrompt: defaultEnhanced,
      reason: "2 photos attached — reference + face workflow selected",
    };
  }

  if (imageCount === 1) {
    if (wantsImage && !wantsAnalyze) {
      return {
        intent: "face_or_ref",
        referenceIndex: null,
        faceIndex: 0,
        enhancedPrompt: defaultEnhanced,
        reason: "1 photo + image edit/generation request",
      };
    }
    return {
      intent: "analyze_image",
      referenceIndex: 0,
      faceIndex: null,
      enhancedPrompt: null,
      reason: "1 photo + analysis/question",
    };
  }

  if (wantsImage && !wantsAnalyze) {
    return {
      intent: "generate_image",
      referenceIndex: null,
      faceIndex: null,
      enhancedPrompt: defaultEnhanced,
      reason: "Text-to-image request detected",
    };
  }

  return {
    intent: "chat",
    referenceIndex: null,
    faceIndex: null,
    enhancedPrompt: null,
    reason: "Normal text conversation",
  };
}

/**
 * Gemini ko 1 single call bhej kar Intent + Face/Ref Index + Enhanced Image Prompt ek saath leta hai.
 */
export async function routeIntent({ prompt, images = [], history = [] }) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  if (!apiKey || apiKey.includes("your_gemini")) {
    return fallbackRoute(prompt, images.length);
  }

  const recentContext = history
    .slice(-3)
    .map((m) => `${m.sender}: ${m.content.slice(0, 100)}`)
    .join("\n");

  const systemInstruction = `You are a fast router for a multimodal AI app (English & Hinglish).
Return ONLY valid JSON:
{
  "intent": "chat" | "analyze_image" | "generate_image" | "face_or_ref",
  "faceIndex": number | null,
  "referenceIndex": number | null,
  "enhancedPrompt": string | null,
  "reason": "short 1-line reason"
}
Rules:
- 0 photos + normal question/coding/chat -> "chat", enhancedPrompt: null
- 0 photos + draw/create/generate photo -> "generate_image", enhancedPrompt: vivid 45-65 word English photorealistic prompt (lighting, lens, composition, textures)
- 1 photo + ask/read/explain/debug -> "analyze_image", enhancedPrompt: null
- 1 photo + edit/restyle/make photo keeping face -> "face_or_ref" (faceIndex: 0), enhancedPrompt: vivid 45-65 word English prompt describing the new scene/outfit
- 2 photos -> "face_or_ref": identify close-up person's face ("faceIndex") and pose/style target ("referenceIndex") from user text & images, plus enhancedPrompt.`;

  const parts = [
    {
      text: `${systemInstruction}\nAttached photos count: ${images.length}\nRecent chat:\n${recentContext || "(none)"}\nUser prompt: "${prompt}"`,
    },
  ];

  images.forEach((file, idx) => {
    parts.push({ text: `Photo #${idx}:` });
    parts.push({
      inlineData: {
        mimeType: file.mimetype || "image/jpeg",
        data: file.buffer.toString("base64"),
      },
    });
  });

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.2,
          },
        }),
      }
    );

    if (!res.ok) return fallbackRoute(prompt, images.length);

    const data = await res.json();
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const rawText =
      parts
        .filter((p) => !p.thought && typeof p.text === "string")
        .map((p) => p.text)
        .join("") || "{}";
    const parsed = JSON.parse(rawText);

    if (!VALID_INTENTS.has(parsed.intent)) {
      return fallbackRoute(prompt, images.length);
    }

    return {
      intent: parsed.intent,
      faceIndex: Number.isInteger(parsed.faceIndex) ? parsed.faceIndex : null,
      referenceIndex: Number.isInteger(parsed.referenceIndex)
        ? parsed.referenceIndex
        : null,
      enhancedPrompt: parsed.enhancedPrompt || null,
      reason: parsed.reason || "Routed by Gemini",
    };
  } catch {
    return fallbackRoute(prompt, images.length);
  }
}
