// Image Generation & Face-Lock / Reference Service
// Pipeline: Prompt Enhancer (Gemini) -> InstantID / Face-Swap (HF) / Colab -> Cloudflare FLUX fallback -> Cloudinary URL

import { Client } from "@gradio/client";
import { uploadBufferToCloudinary } from "../config/cloudinary.js";

function createDemoPreviewSvg(label) {
  const safe = (label || "Magic AI Preview").replace(/[<>&"]/g, "").slice(0, 48);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="460" viewBox="0 0 720 460">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#27272d"/>
        <stop offset="100%" stop-color="#18181b"/>
      </linearGradient>
    </defs>
    <rect width="720" height="460" fill="url(#bg)"/>
    <circle cx="560" cy="110" r="55" fill="#d97757" opacity="0.25"/>
    <circle cx="360" cy="180" r="56" fill="#d97757" opacity="0.85"/>
    <path d="M250 370 C260 270, 460 270, 470 370 Z" fill="#3f3f46"/>
    <text x="360" y="415" text-anchor="middle" fill="#ececf1" font-family="sans-serif" font-size="18" font-weight="600">${safe}</text>
    <text x="360" y="440" text-anchor="middle" fill="#9a9aa6" font-family="sans-serif" font-size="13">Demo Mode: Real HD image ke liye server/.env me Cloudflare keys add karein</text>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

function getHfOptions() {
  const hfToken = process.env.HF_TOKEN?.trim();
  return hfToken && !hfToken.includes("your_hugging") ? { hf_token: hfToken } : {};
}

function extractGradioImageUrl(result) {
  const items = Array.isArray(result?.data) ? result.data : [];
  for (const item of items) {
    if (typeof item === "string" && item.startsWith("http")) return item;
    if (item?.url) return item.url;
    if (item?.image?.url) return item.image.url;
  }
  return null;
}

async function fetchImageBuffer(url) {
  const res = await fetch(url, { headers: getHfOptions().hf_token ? { Authorization: `Bearer ${getHfOptions().hf_token}` } : {} });
  if (!res.ok) throw new Error(`Failed to fetch generated image (${res.status})`);
  const arr = await res.arrayBuffer();
  return { buffer: Buffer.from(arr), mimeType: res.headers.get("content-type") || "image/png" };
}

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timeout`)), ms)),
  ]);
}

/**
 * Step A: Gemini se short/Hinglish prompt ko detailed English image prompt me convert karna.
 */
export async function enhancePrompt(userPrompt, attachedFiles = []) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  if (!apiKey || apiKey.includes("your_gemini")) {
    return `${userPrompt}, natural lighting, crisp 85mm DSLR photography, realistic textures, high detail`;
  }

  const parts = [
    {
      text: `Convert the user's request into a single vivid, realistic English image-generation prompt (max 70 words, no quotes, no markdown).
Keep the description focused on clothing, pose, scene, lighting, and photography style.
User request: "${userPrompt}"`,
    },
  ];

  attachedFiles.forEach((file, idx) => {
    parts.push({ text: `Attached photo #${idx}:` });
    parts.push({
      inlineData: {
        mimeType: file.mimetype || "image/jpeg",
        data: file.buffer.toString("base64"),
      },
    });
  });

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          generationConfig: { temperature: 0.6, maxOutputTokens: 160 },
        }),
      }
    );
    clearTimeout(timer);
    if (!res.ok) throw new Error(`Gemini enhancer ${res.status}`);
    const data = await res.json();
    const respParts = data?.candidates?.[0]?.content?.parts || [];
    const enhanced = respParts
      .filter((p) => !p.thought && typeof p.text === "string")
      .map((p) => p.text)
      .join("")
      .trim();
    return enhanced || `${userPrompt}, photorealistic, natural lighting, 8k`;
  } catch {
    return `${userPrompt}, photorealistic, natural lighting, sharp focus, high resolution`;
  }
}

/**
 * Cloudflare Workers AI (FLUX.1-schnell) — Normal Text-to-Image
 */
async function generateWithCloudflareFlux(prompt) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim();

  if (
    !accountId ||
    !apiToken ||
    accountId.includes("your_cloudflare") ||
    apiToken.includes("your_cloudflare")
  ) {
    return null;
  }

  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/@cf/black-forest-labs/flux-1-schnell`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    signal: controller.signal,
    body: JSON.stringify({ prompt, steps: 4 }),
  });
  clearTimeout(timer);

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Cloudflare FLUX error (${res.status}): ${err}`);
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const json = await res.json();
    const b64 = json?.result?.image;
    if (!b64) throw new Error("No image returned by Cloudflare");
    return { buffer: Buffer.from(b64, "base64"), mimeType: "image/jpeg" };
  }

  const arrBuf = await res.arrayBuffer();
  return { buffer: Buffer.from(arrBuf), mimeType: contentType || "image/png" };
}

/**
 * Optional Viva Backup: Private Google Colab URL (.env me COLAB_FACE_API_URL)
 */
async function tryColabFaceApi(prompt, faceFile, refFile) {
  const colabUrl = process.env.COLAB_FACE_API_URL?.trim();
  if (!colabUrl) return null;

  const form = new FormData();
  form.append("prompt", prompt);
  if (faceFile) form.append("face", new Blob([faceFile.buffer]), "face.jpg");
  if (refFile) form.append("reference", new Blob([refFile.buffer]), "ref.jpg");

  const res = await fetch(`${colabUrl.replace(/\/$/, "")}/generate`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) return null;
  const arr = await res.arrayBuffer();
  return { buffer: Buffer.from(arr), mimeType: "image/png" };
}

/**
 * 2-Photo Exact Face Swap: tonyassi/face-swap (/swap_faces)
 */
async function tryTonyassiFaceSwap(faceFile, refFile) {
  if (!faceFile || !refFile) return null;

  return withTimeout(
    (async () => {
      const client = await Client.connect("tonyassi/face-swap", getHfOptions());
      const result = await client.predict("/swap_faces", {
        src_img: new Blob([faceFile.buffer], { type: faceFile.mimetype || "image/jpeg" }),
        dest_img: new Blob([refFile.buffer], { type: refFile.mimetype || "image/jpeg" }),
      });
      const outUrl = extractGradioImageUrl(result);
      if (!outUrl) throw new Error("No output URL from tonyassi/face-swap");
      return fetchImageBuffer(outUrl);
    })(),
    90000,
    "HF Face-Swap"
  );
}

/**
 * 1-Photo or 2-Photo Identity Preservation: InstantX/InstantID (/generate_image)
 */
async function tryInstantID(prompt, faceFile, refFile) {
  if (!faceFile) return null;

  return withTimeout(
    (async () => {
      const client = await Client.connect("InstantX/InstantID", getHfOptions());
      const result = await client.predict("/generate_image", {
        face_image_path: new Blob([faceFile.buffer], { type: faceFile.mimetype || "image/jpeg" }),
        pose_image_path: refFile
          ? new Blob([refFile.buffer], { type: refFile.mimetype || "image/jpeg" })
          : null,
        prompt,
        negative_prompt:
          "(lowres, low quality, worst quality:1.2), deformed, mutated, blurry, cartoon, bad anatomy",
        style_name: "(No style)",
        num_steps: 8,
        identitynet_strength_ratio: 0.85,
        adapter_strength_ratio: 0.8,
        canny_strength: 0.4,
        depth_strength: 0.4,
        controlnet_selection: ["depth"],
        guidance_scale: 5,
        seed: Math.floor(Math.random() * 1000000),
        scheduler: "EulerDiscreteScheduler",
        enable_LCM: true,
        enhance_face_region: true,
      });
      const outUrl = extractGradioImageUrl(result);
      if (!outUrl) throw new Error("No output URL from InstantX/InstantID");
      return fetchImageBuffer(outUrl);
    })(),
    90000,
    "HF InstantID"
  );
}

/**
 * Public Function 1: Normal Text-to-Image Pipeline
 */
export async function generateNormalImageFlow(userPrompt, preEnhancedPrompt = null) {
  const enhancedPrompt = preEnhancedPrompt || (await enhancePrompt(userPrompt));
  let fluxError = "";
  try {
    const generated = await generateWithCloudflareFlux(enhancedPrompt);
    if (generated) {
      const imageUrl = await uploadBufferToCloudinary(generated.buffer, generated.mimeType);
      return {
        imageUrl,
        enhancedPrompt,
        provider: "Gemini Enhancer + Cloudflare FLUX",
        note: "Image prompt enhance karke Cloudflare FLUX se generate ki gayi hai.",
      };
    }
  } catch (err) {
    fluxError = err.message;
    console.warn("⚠️ Cloudflare FLUX error:", err.message);
  }

  return {
    imageUrl: createDemoPreviewSvg(userPrompt),
    enhancedPrompt,
    provider: fluxError ? "Image Service Busy" : "Demo Preview (Keys Pending)",
    note: fluxError
      ? `⚠️ Image generation temporarily failed (${fluxError}). Please try again.`
      : "Real image ke liye `server/.env` me `CLOUDFLARE_ACCOUNT_ID` aur `CLOUDFLARE_API_TOKEN` add karein.",
  };
}

/**
 * Public Function 2: Face-Lock & Reference Image Pipeline (Real Face Models First!)
 */
export async function generateFaceOrRefFlow({
  prompt,
  images = [],
  faceIndex = 0,
  referenceIndex = null,
  preEnhancedPrompt = null,
}) {
  const safeFaceIdx =
    faceIndex !== null && images[faceIndex] ? faceIndex : images.length > 1 ? 1 : 0;
  const safeRefIdx =
    referenceIndex !== null && images[referenceIndex]
      ? referenceIndex
      : images.length > 1
        ? safeFaceIdx === 0
          ? 1
          : 0
        : null;

  const faceFile = images[safeFaceIdx] || null;
  const refFile = safeRefIdx !== null ? images[safeRefIdx] : null;
  // Router se mila enhancedPrompt reuse karte hain (extra Gemini round-trip bachane ke liye)
  const enhancedPrompt =
    preEnhancedPrompt || `${prompt}, natural lighting, crisp DSLR detail, photorealistic`;

  // Layer 1: Colab Viva URL (agar configured ho)
  try {
    const colabImg = await tryColabFaceApi(enhancedPrompt, faceFile, refFile);
    if (colabImg) {
      const imageUrl = await uploadBufferToCloudinary(colabImg.buffer, colabImg.mimeType);
      return {
        imageUrl,
        enhancedPrompt,
        provider: "Colab Face-Lock (Viva Mode)",
        note: "Private Google Colab GPU se face-preserved image generate hui hai.",
      };
    }
  } catch (err) {
    console.warn("⚠️ Colab fallback skipped:", err.message);
  }

  // Layer 2A: Jab 2 photos hon (Reference + Face), pehle exact Face-Swap try karein
  if (faceFile && refFile) {
    try {
      const swapped = await tryTonyassiFaceSwap(faceFile, refFile);
      if (swapped) {
        const imageUrl = await uploadBufferToCloudinary(swapped.buffer, swapped.mimeType);
        return {
          imageUrl,
          enhancedPrompt,
          provider: "HF Face-Swap (Exact Match)",
          note: "Reference photo par aapka exact face cleanly preserve kiya gaya hai.",
        };
      }
    } catch (err) {
      console.warn("⚠️ HF Face-Swap failed:", err.message);
    }
  }

  // Layer 2B: 1 Photo (Face + Prompt) ya 2-Photo fallback -> InstantX/InstantID (Face-Lock Diffusion)
  if (faceFile) {
    try {
      const instantImg = await tryInstantID(enhancedPrompt, faceFile, refFile);
      if (instantImg) {
        const imageUrl = await uploadBufferToCloudinary(instantImg.buffer, instantImg.mimeType);
        return {
          imageUrl,
          enhancedPrompt,
          provider: "HF InstantID (Same Face)",
          note: "InstantID ne aapke chehre ke features lock karke nayi image banayi hai.",
        };
      }
    } catch (err) {
      console.warn("⚠️ HF InstantID failed:", err.message);
    }
  }

  // Layer 3: Cloudflare FLUX fallback (Honest warning ke saath — kyunki FLUX text-only hai!)
  try {
    const fluxImg = await generateWithCloudflareFlux(enhancedPrompt);
    if (fluxImg) {
      const imageUrl = await uploadBufferToCloudinary(fluxImg.buffer, fluxImg.mimeType);
      return {
        imageUrl,
        enhancedPrompt,
        provider: "Cloudflare FLUX (Face Space Busy)",
        note: "⚠️ Hugging Face Face-Lock Space abhi busy/quota limit par tha, isliye ye general preview FLUX se bana hai (is wajah se exact face alag ho sakta hai).",
      };
    }
  } catch (err) {
    console.warn("⚠️ FLUX fallback error:", err.message);
  }

  return {
    imageUrl: createDemoPreviewSvg("Face-Lock Preview"),
    enhancedPrompt,
    provider: "Demo Preview (Keys Pending)",
    note: "Real face-preserving image ke liye `server/.env` me `GEMINI_API_KEY`, `CLOUDFLARE_*`, aur `HF_TOKEN` check karein.",
  };
}
