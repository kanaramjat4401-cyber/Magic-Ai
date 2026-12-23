// Fast Smart Intent Router — Instant 0ms local routing for clear prompts, Gemini Vision only when needed!

const VALID_INTENTS = new Set([
  "chat",
  "analyze_image",
  "generate_image",
  "face_or_ref",
]);

function isExplanatoryQuestion(text) {
  return /\b(kya|kyu|kyun|kaise|kisne|kab|kaha|kahan|kaun|why|how|what|who|when|where|which|explain|samjhao|difference|error|bug|fix|code|tutorial|news|date|time|khabar|samachar|meaning)\b/i.test(
    text
  );
}

function isImageCreationCommand(text) {
  // Hinglish + English visual creation verbs (e.g. "1 red frari car bna", "ek sher banao", "draw a cat")
  const hasCreateVerb =
    /\b(bna|bnaa|bnado|bnade|bnake|bana|banao|banado|banade|banake|bana\s*do|bana\s*de|bnva|bnvao|banwa|banwao|banvao|generate|create|draw|paint|sketch|render|imagine|design|make)\b/i.test(
      text
    );
  const hasVisualKeyword =
    /\b(image|photo|pic|picture|tasveer|wallpaper|logo|poster|portrait|illustration|art|cartoon|anime|avatar)\b/i.test(
      text
    );
  const isPureCodeOrTextTask =
    /\b(app|website|function|component|api|query|sql|html|css|js|javascript|react|node|express|python|java|program|script|essay|letter|email|resume|notes|summary|list|table|sentence|paragraph|story|poem)\b/i.test(
      text
    );

  if (isPureCodeOrTextTask && !hasVisualKeyword) return false;
  if (isExplanatoryQuestion(text)) return false;
  return hasCreateVerb || hasVisualKeyword;
}

function localFastRoute(prompt, imageCount) {
  const text = (prompt || "").trim();
  const defaultEnhanced = `${text}, realistic photography, natural lighting, sharp focus, high detail`;

  if (imageCount === 0) {
    if (isImageCreationCommand(text)) {
      return {
        intent: "generate_image",
        referenceIndex: null,
        faceIndex: null,
        enhancedPrompt: null, // imageAI will enhance quickly with a 4s timeout
        reason: "Fast-routed image creation",
      };
    }
    return {
      intent: "chat",
      referenceIndex: null,
      faceIndex: null,
      enhancedPrompt: null,
      reason: "Fast-routed text chat",
    };
  }

  if (imageCount === 1) {
    const wantsEditOrGen =
      /\b(bna|bnaa|bnado|bnade|bana|banao|bnva|banwa|generate|create|edit|face|lagao|laga|swap|portrait|style|convert|suit|background|change|restyle)\b/i.test(
        text
      );
    const asksQuestionAboutPhoto =
      /\b(error|bug|fix|read|likha|kya|kitne|kitna|kitni|kaun|kahan|who|what|which|where|how|why|explain|samjhao|check|analyze|describe|identify|tell)\b/i.test(
        text
      );
    if (wantsEditOrGen && !asksQuestionAboutPhoto) {
      return {
        intent: "face_or_ref",
        referenceIndex: null,
        faceIndex: 0,
        enhancedPrompt: defaultEnhanced,
        reason: "Fast-routed 1-photo face/style generation",
      };
    }
    return {
      intent: "analyze_image",
      referenceIndex: 0,
      faceIndex: null,
      enhancedPrompt: null,
      reason: "Fast-routed image analysis",
    };
  }

  return {
    intent: "face_or_ref",
    referenceIndex: 0,
    faceIndex: 1,
    enhancedPrompt: defaultEnhanced,
    reason: "2 photos attached — reference + face workflow",
  };
}

/**
 * 0 ya 1 photo par 0ms me fast route karta hai (extra Gemini round-trip bachane ke liye).
 * Sirf 2 photos par Gemini Vision se Face vs Reference index detect karta hai.
 */
export async function routeIntent({ prompt, images = [], history = [] }) {
  if (images.length < 2) {
    return localFastRoute(prompt, images.length);
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  if (!apiKey || apiKey.includes("your_gemini")) {
    return localFastRoute(prompt, images.length);
  }

  const systemInstruction = `You are a fast router for a 2-photo multimodal AI request.
Return ONLY valid JSON:
{
  "intent": "face_or_ref" | "analyze_image",
  "faceIndex": 0 | 1,
  "referenceIndex": 0 | 1,
  "enhancedPrompt": "vivid 40-60 word English photorealistic prompt",
  "reason": "short 1-line reason"
}
Rules:
- Identify which photo is the close-up person's face ("faceIndex") and which is the pose/style/scene target ("referenceIndex"), respecting user words like "photo 1", "photo 2", "pehli", "doosri".
- If user is clearly asking to compare/analyze both photos without generating a new image, return "analyze_image".`;

  const parts = [{ text: `${systemInstruction}\nUser prompt: "${prompt}"` }];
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
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
          },
        }),
      }
    );
    clearTimeout(timer);

    if (!res.ok) return localFastRoute(prompt, images.length);

    const data = await res.json();
    const respParts = data?.candidates?.[0]?.content?.parts || [];
    const rawText =
      respParts
        .filter((p) => !p.thought && typeof p.text === "string")
        .map((p) => p.text)
        .join("") || "{}";
    const parsed = JSON.parse(rawText);

    if (!VALID_INTENTS.has(parsed.intent)) {
      return localFastRoute(prompt, images.length);
    }

    return {
      intent: parsed.intent,
      faceIndex: Number.isInteger(parsed.faceIndex) ? parsed.faceIndex : 1,
      referenceIndex: Number.isInteger(parsed.referenceIndex) ? parsed.referenceIndex : 0,
      enhancedPrompt: parsed.enhancedPrompt || null,
      reason: parsed.reason || "Routed by Gemini Vision",
    };
  } catch {
    return localFastRoute(prompt, images.length);
  }
}
