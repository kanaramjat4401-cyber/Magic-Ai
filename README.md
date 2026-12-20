# Magic AI — Multimodal Chat, Vision & Face-Preserving Studio

**Magic AI** ek full-stack PERN/SQL Multimodal AI Web Application hai jisme user ek hi ChatGPT-style unified prompt box se:
1. **Smart Text Chat** (Coding, Q&A, Hinglish/English conversations)
2. **Image Analysis (Vision)** (Screenshots, errors, notes padhwana)
3. **Text-to-Image Generation** (Prompt Enhancer + FLUX)
4. **Same-Face & Reference Image Creation** (0, 1 ya 2 photos — Gallery upload ya Live Camera Selfie se)

sab kuch **bina alag mode buttons dabaye** chala sakta hai. Backend ka **LLM Intent Router** khud samajh leta hai ki user kya chahta hai!

---

## Tech Stack (100% Free-Tier Architecture)

| Layer | Technology | Hosting / Service |
| :--- | :--- | :--- |
| **Frontend** | React (Vite) + Tailwind CSS + `react-markdown` + `lucide-react` | Vercel (Free) |
| **Backend** | Node.js + Express.js + `multer` + `@gradio/client` | Render (Free) |
| **Database** | PostgreSQL (`pg` raw SQL queries) | Neon.tech (Free, never expires) |
| **Image Storage** | Cloudinary SDK | Cloudinary (Free Tier) |
| **AI Brain & Router** | Google Gemini API (`gemini-2.5-flash`) + Groq Llama Backup | Google AI Studio / Groq (Free) |
| **Image Generation** | Cloudflare Workers AI (`FLUX.1-schnell`) + HF Face-Lock Space | Cloudflare / Hugging Face (Free) |

---

## Architecture & Data Flow

```text
[React Frontend (client/)]
  ├─ Unified Composer (0, 1, or 2 compressed photos + text/voice/camera)
  ├─ Collapsible Sidebar (Search + Click-to-Resume SQL history)
  └─ Dark (Warm Charcoal) / Light (Warm Linen) Theme
         │
         ▼  POST /api/ask (FormData)
[Node.js + Express Server (server/)]
  ├─ 1. Multer (RAM buffer) -> Cloudinary (permanent image URL)
  ├─ 2. routerAI.js -> Gemini JSON Intent Classifier
  │      ├── "chat" / "analyze_image" -> chatAI.js (Gemini + Groq fallback)
  │      ├── "generate_image"         -> imageAI.js (Gemini Enhancer -> FLUX)
  │      └── "face_or_ref"            -> imageAI.js (Colab / HF Face-Lock / Vision+FLUX)
  └─ 3. PostgreSQL (Neon) -> chats & messages tables me save
```

---

## Folder Structure

```text
MagicAI/
├── .gitignore
├── README.md
├── server/
│   ├── server.js               # Express app, CORS, /api/health & routes
│   ├── config/
│   │   ├── db.js               # Neon PostgreSQL Pool + auto table creation
│   │   ├── cloudinary.js       # Image buffer -> Cloudinary URL
│   │   └── memoryStore.js      # Local fallback jab tak DATABASE_URL set na ho
│   ├── services/
│   │   ├── routerAI.js         # Smart LLM Intent Router
│   │   ├── chatAI.js           # Gemini Chat + Vision + Groq fallback
│   │   └── imageAI.js          # Prompt Enhancer + FLUX + Face-Lock 3-layer fallback
│   └── routes/
│       ├── chatRoutes.js       # GET/PATCH/DELETE chat history & search
│       └── aiRoutes.js         # POST /api/ask unified endpoint
└── client/
    ├── vercel.json             # SPA refresh 404 fix
    ├── public/favicon.svg      # Custom SVG brand icon
    └── src/
        ├── App.jsx             # Main layout & state coordinator
        ├── index.css           # Warm Charcoal & Warm Linen color tokens
        ├── utils/
        │   ├── api.js          # Backend fetch wrappers + workspace_id
        │   └── imageCompress.js# Client-side <canvas> image compression
        └── components/
            ├── Header.jsx      # Top-left sidebar toggle, logo, Dark/Light toggle
            ├── Sidebar.jsx     # + New Chat, Search, Today/Yesterday history
            ├── ChatFeed.jsx    # Markdown, Code Copy, View Prompt, Download
            ├── Composer.jsx    # Single unified box (Upload, Camera, Mic, Send)
            └── CameraModal.jsx # Live getUserMedia selfie capture
```

---

## Local Setup Guide (Step-by-Step)

### 1. Free API Keys Add Karein (`server/.env`)
`server/.env` file me ye free keys paste karein:
1. `DATABASE_URL` → [neon.tech](https://neon.tech) (PostgreSQL connection string)
2. `GEMINI_API_KEY` → [aistudio.google.com](https://aistudio.google.com)
3. `GROQ_API_KEY` → [console.groq.com](https://console.groq.com)
4. `CLOUDFLARE_ACCOUNT_ID` & `CLOUDFLARE_API_TOKEN` → [dash.cloudflare.com](https://dash.cloudflare.com)
5. `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` → [cloudinary.com](https://cloudinary.com)
6. `HF_TOKEN` → [huggingface.co](https://huggingface.co)

*(Note: Keys ke bina bhi app **Demo Mode** me chalti hai taaki UI aur Chat History flow check kar sakein.)*

### 2. Backend Run Karein
```bash
cd server
npm install
npm run dev
```

### 3. Frontend Run Karein
```bash
cd client
npm install
npm run dev
```
Browser me kholein: `http://localhost:5173`

---

## Viva Preparation (Teacher ke Top 4 Questions)

1. **Q: Alag-alag modes ke buttons kyun nahi rakhe?**
   **A:** Real ChatGPT ki tarah clean UX dene ke liye humne ek single input box banaya hai, aur Express backend me **Gemini Intent Router** lagaya hai jo prompt + attached photos se khud route (`chat`, `analyze_image`, `generate_image`, `face_or_ref`) decide karta hai.
2. **Q: Seedha React se AI API call kyun nahi ki?**
   **A:** Frontend me API keys dalne se browser DevTools me keys leak ho jati hain aur CORS issues aate hain. Express backend saari keys `.env` me secure rakhta hai.
3. **Q: Photos SQL Database me kyun nahi store ki?**
   **A:** Raw/Base64 images database ko slow aur full kar deti hain. Hum photos **Cloudinary** par upload karke sirf unka short HTTPS URL PostgreSQL me save karte hain.
4. **Q: Agar koi API rate-limit ya down ho jaye toh?**
   **A:** Humne **3-layer graceful fallback** lagaya hai — Chat ke liye Gemini → Groq; aur Face/Image ke liye Colab → Hugging Face Space → Gemini Vision + Cloudflare FLUX.
