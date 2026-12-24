<div align="center">

# 🎨 ExplainIT
### Turn Any Complex Idea into an Illustrated, Grounded 3-Panel Visual Explainer

[![FastAPI](https://img.shields.io/badge/FastAPI-005571?style=for-the-badge&logo=fastapi)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://reactjs.org/)
[![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white)](https://tailwindcss.com/)
[![Google Gemini](https://img.shields.io/badge/Google_Gemini-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://aistudio.google.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](https://opensource.org/licenses/MIT)

**ExplainIT bridges complex scientific and technical concepts into clear, beautiful, 3-panel visual narratives — backed by universal live grounding, interactive AI tutoring, synchronized multi-lingual audio narration, and 1-click LinkedIn publishing.**

[Features](#-key-features) • [Architecture](#-system-architecture) • [Quickstart](#-quickstart) • [API Reference](#-api-endpoints) • [Performance](#-performance--optimizations)

<a href="promo/"><img src="promo/preview.gif" alt="ExplainIT in action: type a topic, watch the live progress checklist, get a 3-panel comic" width="720"></a>

<sub>A highlight from the 32-second promo video, made in code with Remotion. See <a href="promo/"><code>promo/</code></a> to render the full video with narration and music.</sub>

</div>

---

## 🌟 Key Features

### 1. 🌐 Source Grounding with Honest Labels
- **Grounding Order:** Each topic is grounded in your uploaded notes first, then a live Wikipedia article. If neither is available, Gemini writes a background summary.
- **Honest Source Badges:** Only explainers backed by your document or Wikipedia are marked **Verified Source** (with a link to the Wikipedia article). An explainer built on a Gemini-written summary is labelled **AI-Generated Summary**, so learners know to double-check it.
- **Local Document Ingestion:** Upload custom `.pdf` or `.txt` notes to explain proprietary architecture, textbooks, or research papers with non-blocking vector embedding via FAISS and `sentence-transformers`.

### 2. 🎨 Animated Comic Panels
- **Friendly Comic Style:** Each step is drawn as a bright comic panel (thick ink outlines, flat colours, a cute character with a speech bubble) that shows the idea happening, in plain everyday words.
- **One Character, Three Panels:** The script describes a main character once, and every panel draws that same character, along with a concrete scene and a short line of dialogue.
- **Gentle Animation:** Panels move with CSS only: floating characters, blinking eyes, flowing arrows, and bubbles that pop in. The model only tags parts (`a-bob`, `a-blink`, `a-flow`...); one shared stylesheet does the motion, and it stops for users who turn on "reduce motion". Readers can switch animation off, which shows a still PNG instead.
- **Readable Text, Every Time:** After drawing, the backend widens speech bubbles and labels to fit their text, pulls text back inside the panel, moves bubbles out of the title area, and draws the "STEP n" title box itself.
- **Session-Scoped Files:** Every explainer writes its own `{timestamp}_{id}_panel_n.svg/png` files, and LinkedIn posts only ever use that explainer's images.
- **Safe SVG Output:** Gemini-written SVG is stripped of scripts, event handlers, `foreignObject` and external links, and `/images` is served with a strict Content-Security-Policy.

### 🛰️ Live Progress While It Works
- **A Real Checklist:** While an explainer is made, a checklist shows what the backend is actually doing (looking in your notes, searching Wikipedia, writing the script, drawing the panels with an "n of 3 ready" count), streamed from `/generate-stream`. Nothing is ticked off on a timer.
- **Honest About Sources:** The source step turns green only for your notes or Wikipedia. An AI-written summary gets an amber "!" instead.
- **30-Second Product Tour:** A "Watch the 30-second tour" button on the home screen, and a "While you wait" card on the loading screen, open the promo video in a pop-up player. Captions follow the language switcher in all 10 languages (built in the browser from the UI translations); phones get the vertical cut. Nothing plays by itself.
- **Inviting Home Screen:** A prompt box with a light travelling round its border, example topics that type themselves in (English UI), and slow glowing background shapes. All of it stops when "reduce motion" is on.

### 3. 💬 "Ask the Panel" — Interactive AI Tutor Drawer
- **Context-Aware Deep Dives:** Slide-out drawer on every panel allowing learners to ask *"Why does this step happen?"* or *"Can you give a real-world analogy?"*.
- **Dynamic Suggested Follow-ups:** Automatically suggests context-specific inquiry questions grounded in the active step's caption and visual diagram.
- **Multi-Lingual Tutor:** Automatically responds and offers suggestions in the user's currently selected language.

### 4. 🧠 Grounded 3-Question Knowledge Check (Synchronized i18n)
- **Post-Comic Retention Quiz:** Tests conceptual retention with 3 dynamically generated multiple-choice questions grounded in the comic's content.
- **Unified Global Translation:** Powered by the header's 1-click language switcher; questions, options, explanations, and results translate instantly without losing progress.
- **Clean Uncluttered UI:** Streamlined interface with single unified top-right language control and zero redundant buttons inside the quiz card.

### 5. 🎙️ Synchronized AI Voice Narrator (Native Accents)
- **Automated Language Synchronization:** When you change the text language, the voice narrator automatically switches to the corresponding native voice and BCP-47 locale (`en-US`, `es-ES`, `fr-FR`, `de-DE`, `hi-IN`, `ur-PK`, `ar-SA`, `ja-JP`, `zh-CN`, `pt-BR`).
- **Natural Pronunciation:** Intelligent voice resolution prioritizes high-fidelity neural/natural voices (Google, Microsoft Natural, Apple) without forcing mismatched English fallbacks.
- **Mid-Playback Graceful Transition:** Switching languages during playback immediately pauses audio, shows a localized `Translating...` status, and seamlessly resumes with the translated caption once ready.
- **Streamlined Player Capsule:** Completely removed manual mic selector clutter; includes interactive animated equalizer, adjustable playback rate (0.75x–2.0x), story reel auto-advance, and quick stop control.

### 6. 🌍 Full-System Multi-Language Engine (10 World Languages)
- **System-Wide Internationalization (i18n):** Switching languages translates the interface text — navigation bar, source badges, panel badges, buttons, AI Tutor drawer, suggested follow-ups, LinkedIn Share Studio and the retention quiz — into **English, Spanish, French, German, Hindi, Urdu, Arabic, Japanese, Chinese, or Portuguese**. Urdu and Arabic switch the page to right-to-left.
- **In-Memory Zero-Latency Cache:** Instantaneous (0ms) re-switching across previously translated languages with persistent language preference via `localStorage`.

### 7. 💼 LinkedIn Carousel & Share Studio
- **5-Slide PDF Document Carousel:** 1-Click export of 4:5 aspect-ratio carousels optimized for LinkedIn document swiping.
- **Direct 1-Click Publishing:** OAuth 2.0 (with `state` verification) to publish individual panels or entire multi-slide carousels to your LinkedIn feed. Publishing endpoints are CSRF-protected. ExplainIT is a local, single-user app: one LinkedIn connection is stored in `backend/data/linkedin_session.json`.
- **AI Copywriter:** Generates catchy, hashtag-optimized post copy and thread hooks in any selected language.

---

## 🧠 System Architecture

```mermaid
flowchart TD
    User(["User Query / Document"]) --> Hero["Hero Interface (React / Vite)"]
    
    subgraph LanguageEngine ["🌍 Global i18n & Voice Sync"]
        LangContext["LanguageContext (10 World Languages)"]
        LangSwitcher["1-Click Language Switcher"]
        SpeechSync["Automated Native BCP-47 Speech Synthesis"]
        LangSwitcher --> LangContext
        LangContext --> SpeechSync
    end
    
    subgraph Backend ["FastAPI Backend (Port 8000)"]
        LRU[("LRU Grounding Cache\n(Cap: 250, TTL: 24h,\ncleared on upload)")]
        FAISS[("Uploaded Document\nFAISS + MiniLM")]
        Wiki["Wikipedia\nLive Article Extract"]
        Synth["Gemini-Written Summary\n(labelled unverified)"]

        LRU -- Cache Miss --> FAISS
        FAISS -- No close match --> Wiki
        Wiki -- Not found --> Synth

        LLM["Google Gemini Client Pool\n(flash-lite / 3.5-flash-lite / 3.8-flash)"]
        LRU -- Cache Hit --> LLM
        FAISS --> LLM
        Wiki --> LLM
        Synth --> LLM
        
        Script["3-Panel Structured Script"]
        LLM --> Script
        
        subgraph Visuals ["Animated Comic Panels"]
            SVG["Comic SVG Drawing (3.5-flash, lite fallback)\nText fitting + CSS animation"]
            Raster["resvg-py + Pillow\nRGB PNG Rasterization"]
            Session["Session-Scoped Files\n{gen_id}_panel_{n}.svg/png"]
            SVG --> Raster --> Session
        end
        Script --> Visuals
    end
    
    Session --> Reader["ComicReader Interface (Port 5173)"]
    LangContext --> Reader
    Reader --> Tutor["AI Tutor Drawer (/ask-panel)"]
    Reader --> QuizMod["Grounded Quiz (/generate-quiz & /translate-quiz)"]
    Reader --> Audio["Synchronized Native Voice Narrator"]
    Reader --> Studio["LinkedIn Carousel Studio (/generate-linkedin-copy)"]
```

---

## ⚡ Performance & Optimizations

| Metric | Previous State | Optimized State | Achievement |
| :--- | :--- | :--- | :--- |
| **Backend Startup Time** | ~9.8s (Cold start weight freeze) | **< 0.4s** | **⚡ 95% Faster Boot** (Lazy embeddings singleton) |
| **Idle Memory Footprint** | ~520 MB RAM | **~85 MB RAM** | **💾 ~400 MB RAM Saved** |
| **Initial JS Bundle Size** | 801.27 kB (Monolithic chunk) | **433 kB (139 kB gzip)** | **📉 46% Payload Reduction** (`React.lazy` code-splitting; Share Studio, Tutor and Quiz load on demand) |
| **Language Switching** | Uncached roundtrips | **0ms (Instantaneous)** | **⚡ In-memory memoization + auto-voice sync** |
| **Slide Flip Transition** | Network latency on flip | **0ms (Instantaneous)** | **🎬 60fps Native Feel** (Eager browser prefetching) |
| **LLM Call Latency** | TLS handshake on every call | **Pooled keep-alive socket** | **Persistent client connection pooling** |
| **Linter Score** | Multiple ESLint / React warnings | **0 warnings, 0 errors** | **Clean `oxlint` with `no-undef` enforced** |

---

## 📁 Repository Structure

```
explainit/
├── backend/                         # FastAPI Application & ML Pipelines
│   ├── main.py                      # Core API routes, LLM failover, SVG & session engine
│   ├── panel_art.py                 # Comic art direction, text fitting and panel animation
│   ├── ingest.py                    # PDF/Text extraction & atomic FAISS index build
│   ├── requirements.txt             # Pinned runtime dependencies
│   ├── requirements-dev.txt         # + pytest and pyflakes
│   ├── tests/                       # Offline pytest suite (no network or API key needed)
│   ├── venv/                        # Python virtual environment (not committed)
│   └── data/
│       ├── faiss_index/             # Active vector embeddings
│       ├── images/                  # Session-scoped SVGs and rasterized PNGs
│       └── linkedin_session.json    # Thread-safe persistent OAuth session
│
├── frontend/                        # React 19 + Vite SPA
│   ├── src/
│   │   ├── components/
│   │   │   ├── Hero.jsx             # Topic input, trending pills & document upload
│   │   │   ├── ComicReader.jsx      # Slide viewer, prefetching & route lazy loader
│   │   │   ├── PanelTutorDrawer.jsx # Context-grounded Q&A tutor drawer
│   │   │   ├── Quiz.jsx             # Grounded 3-question retention quiz (i18n-synced)
│   │   │   ├── AudioNarrationPlayer.jsx # Auto-synced native voice speech synthesizer
│   │   │   ├── LanguageSwitcher.jsx # 1-Click language picker with flags & native names
│   │   │   └── ShareStudioModal.jsx # 5-Slide PDF carousel builder & LinkedIn publisher
│   │   ├── context/
│   │   │   ├── languageContextInstance.js # Dedicated React context instance
│   │   │   └── LanguageContext.jsx        # Provider with persistence & t() translator
│   │   ├── hooks/
│   │   │   ├── useLanguage.js       # Fast Refresh-compliant language hook
│   │   │   └── useDialogA11y.js     # Escape, focus trap & focus restore for dialogs
│   │   ├── config/
│   │   │   ├── api.js               # Centralized endpoints & dynamic baseURL config
│   │   │   ├── languages.js         # 10 Supported languages with BCP-47 & voice matchers
│   │   │   └── translations.js      # Complete UI translations dictionary across 10 languages
│   │   ├── App.jsx                  # Main application container wrapped in LanguageProvider
│   │   └── main.jsx                 # React root DOM mount
│   ├── package.json                 # Dependencies & scripts
│   └── vite.config.js               # Vite build & bundler configuration
│
└── README.md                        # Documentation & setup guide
```

---

## 🚀 Quickstart

### Prerequisites
- **Python 3.10+**
- **Node.js 18+ & npm**
- **Google Gemini API Key** ([Get your free key here](https://aistudio.google.com/apikey))

---

### 1. Backend Setup

```bash
# Clone the repository
git clone https://github.com/SafdarAliRajpura/explainit.git
cd explainit/backend

# Create and activate virtual environment
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

Create a `.env` file in the `backend/` directory:
```env
GOOGLE_API_KEY=your_gemini_api_key_here

# Optional: contact details sent to Wikipedia in the User-Agent, as Wikimedia asks
WIKIPEDIA_CONTACT=you@example.com

# Optional: LinkedIn 1-Click Publishing
LINKEDIN_CLIENT_ID=your_linkedin_client_id
LINKEDIN_CLIENT_SECRET=your_linkedin_client_secret
LINKEDIN_REDIRECT_URI=http://localhost:8000/auth/linkedin/callback

# Only when the frontend is deployed: its address(es), comma-separated
ALLOWED_ORIGINS=https://your-frontend.vercel.app
```

> **Free-tier note:** panels are drawn with `gemini-3.5-flash`, which the Gemini free tier allows only about 20 times a day (3 per explainer). After that, panels are drawn by the lite models automatically: still comic-style, just simpler. The backend reads Google's retry time and stops asking the rate-limited model until then.

Start the backend server:
```bash
python -m uvicorn main:app --port 8000
```
> The backend boots in **< 0.5s** and is accessible at `http://localhost:8000`.
> The first document upload downloads the MiniLM embedding model from Hugging Face (about 90 MB).

---

### 2. Frontend Setup

In a new terminal:
```bash
cd explainit/frontend

# Install dependencies
npm install

# Start development server
npm run dev
```
> The frontend will be available at **`http://localhost:5173`**.

---

## 🔌 API Endpoints

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| **`/`** | `GET` | Health check and backend status |
| **`/generate`** | `POST` | Generates 3 panels, each with a `title`, an animated SVG (`image_url`) and a still PNG (`static_image_url`). `grounded` is `true` only for document/Wikipedia sources. Errors return 502/503 with a `detail` message |
| **`/generate-stream`** | `POST` | Same as `/generate`, streamed as newline-delimited JSON so the UI can show real progress: `grounding`, `checking` (`notes` / `wikipedia` / `summary`), `source`, `script`, `drawing`, `panel` (`done`/`total`), then one final `done` (with the `/generate` body as `result`) or `error` (`status`, `detail`) event. The web app uses this one |
| **`/upload-source`** | `POST` | Asynchronous non-blocking document upload (`.txt`, `.pdf` up to 15MB) |
| **`/ask-panel`** | `POST` | Step-grounded Q&A tutor with follow-up suggestions in the target language. Returns 503 `{success: false}` if Gemini fails |
| **`/translate-comic`** | `POST` | Translates all comic panels into any target language preserving technical depth |
| **`/translate-quiz`** | `POST` | Translates quiz questions, options, and explanations into target language |
| **`/generate-quiz`** | `POST` | Generates a 3-question grounded retention quiz for the topic |
| **`/generate-linkedin-copy`** | `POST` | Creates LinkedIn post text and hashtags in the selected language (`target_language`, `target_code`) |
| **`/auth/linkedin/status`** | `GET` | Returns connection status and profile details safely without crash |
| **`/auth/linkedin/login`** | `GET` | Initiates OAuth 2.0 flow for LinkedIn integration |
| **`/auth/linkedin/callback`** | `GET` | Verifies the OAuth `state`, exchanges the code and stores the connection |
| **`/linkedin/post-panel`** | `POST` | JSON body `{panel_number, caption, image_filename}`; requires header `X-ExplainIT-Client: web` |
| **`/linkedin/post-carousel`** | `POST` | Multipart PDF (max 20 MB); requires header `X-ExplainIT-Client: web` |
| **`/images/{filename}`** | `GET` | Serves session-scoped SVGs and PNGs with a strict Content-Security-Policy |

---

## 💼 LinkedIn Integration Setup (Optional)

1. Create a developer application at [developer.linkedin.com](https://developer.linkedin.com).
2. Attach it to your LinkedIn Company Page.
3. Under the **Products** tab, request access to:
   - **Sign In with LinkedIn using OpenID Connect** (`openid`, `profile`, `email`)
   - **Share on LinkedIn** (`w_member_social`)
4. In the **Auth** tab, add `http://localhost:8000/auth/linkedin/callback` as an **Authorized Redirect URL**.
5. Copy your Client ID and Client Secret into `backend/.env`.

---

## 🧪 Testing & Verification

Run the backend tests (offline, no API key needed):
```bash
cd explainit/backend
pip install -r requirements-dev.txt
python -m pytest tests
python -m pyflakes main.py ingest.py
```
Run frontend linting & production build:
```bash
cd explainit/frontend
npm run lint             # oxlint: 0 warnings, 0 errors
npm run build            # code-split production build
```

---

## ☁️ Deployment

The frontend and backend deploy separately.

**Backend (FastAPI).** Use a host with at least 1 GB of RAM, because document uploads load the MiniLM embedding model with PyTorch. Free 512 MB plans tend to run out of memory.

- Root directory: `backend`
- Build: `pip install -r requirements.txt --extra-index-url https://download.pytorch.org/whl/cpu` (CPU-only PyTorch keeps the install small)
- Start: `uvicorn main:app --host 0.0.0.0 --port $PORT`
- Environment: `GOOGLE_API_KEY`, `ALLOWED_ORIGINS` set to the frontend's address, plus the optional `WIKIPEDIA_CONTACT` and LinkedIn values

Generated panels (`data/images`) and the uploaded-notes index (`data/faiss_index`) live on local disk, so on hosts without a persistent disk they reset when the server restarts.

**Frontend (Vite + React) on Vercel.**

- Root directory: `frontend` (Vercel detects Vite)
- Environment: `VITE_API_BASE_URL` set to the backend's address, for example `https://explainit-api.onrender.com`

## 👥 Team

ExplainIT is our final-year capstone at L.J. University, built by a team of four:

| Member | Role |
|---|---|
| **Zeba Zaveri** | Team lead, QA |
| **Safdar Ali Rajpura** | Frontend (React, Vite, Tailwind) |
| **Riya Sharma** | Backend |
| **Vivek Adwani** | QA |

## 📄 License
This project is open-source under the [MIT License](LICENSE).

<div align="center">
  <sub>Built with ❤️ for Generative AI & Visual Learning</sub>
</div>
