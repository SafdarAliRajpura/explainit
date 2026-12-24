import os
import asyncio
from collections import OrderedDict
import uuid
import re
import time
import json
import textwrap
import httpx
import urllib.parse
import urllib.request
import threading
import queue
import html
import secrets
from concurrent.futures import ThreadPoolExecutor, as_completed, TimeoutError
import xml.etree.ElementTree as ET
from PIL import Image
from fastapi.responses import RedirectResponse, HTMLResponse, JSONResponse, StreamingResponse
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, UploadFile, File, Form, Request
from ingest import extract_text_from_file, build_vector_store
from panel_art import build_panel_prompt, finish_panel_svg, INK, PAPER
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from langchain_community.vectorstores import FAISS
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_google_genai import ChatGoogleGenerativeAI

load_dotenv()

def cleanup_old_images(directory: str = "data/images", max_age_seconds: int = 86400, max_files: int = 150):
    """
    Prunes generated images older than max_age_seconds, and the oldest ones when there
    are more than max_files.
    """
    try:
        if not os.path.exists(directory):
            return
        now = time.time()
        files = []
        for fname in os.listdir(directory):
            fpath = os.path.join(directory, fname)
            if os.path.isfile(fpath):
                files.append((fpath, os.path.getmtime(fpath)))
        
        # Sort oldest first
        files.sort(key=lambda x: x[1])
        while len(files) > max_files:
            fpath, _ = files.pop(0)
            try:
                os.remove(fpath)
            except Exception:
                pass

        for fpath, mtime in files:
            if now - mtime > max_age_seconds:
                try:
                    os.remove(fpath)
                except Exception:
                    pass
    except Exception as e:
        print(f"[Cleanup] Error pruning images: {e}", flush=True)

def convert_svg_to_png(svg_path: str, png_path: str):
    """
    Renders SVG to PNG using resvg-py with a solid dark background (#0F1117)
    and RGB color mode for maximum compatibility with image upload APIs.
    """
    try:
        import resvg_py
        import io
        if not os.path.exists(svg_path):
            return False
        with open(svg_path, "r", encoding="utf-8") as f:
            svg_content = f.read()
        png_bytes = resvg_py.svg_to_bytes(svg_content)
        img = Image.open(io.BytesIO(png_bytes))
        bg = Image.new("RGB", img.size, (15, 17, 23))
        if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
            bg.paste(img, mask=img.split()[-1] if img.mode in ("RGBA", "LA") else None)
        else:
            bg.paste(img)
        bg.save(png_path, "PNG")
        print(f"[SVG->PNG] Rasterized '{svg_path}' to '{png_path}' successfully ({os.path.getsize(png_path)} bytes).", flush=True)
        return True
    except Exception as e:
        print(f"[SVG->PNG] Error rasterizing '{svg_path}': {e}", flush=True)
        return False

app = FastAPI()

@app.middleware("http")
async def add_cache_control_headers(request, call_next):
    response = await call_next(request)
    if request.url.path.startswith("/images"):
        response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
        # Generated SVGs are images, never documents: block scripts and remote loads
        # even if one is opened directly in a browser tab.
        response.headers["Content-Security-Policy"] = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox"
        response.headers["X-Content-Type-Options"] = "nosniff"
    return response

LOCAL_ORIGINS = [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:4173",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "http://127.0.0.1:4173",
]
# A deployed frontend adds its address here, e.g. ALLOWED_ORIGINS=https://explainit.vercel.app
EXTRA_ORIGINS = [o.strip().rstrip("/") for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=LOCAL_ORIGINS + EXTRA_ORIGINS,
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

os.makedirs("data/images", exist_ok=True)
app.mount("/images", StaticFiles(directory="data/images"), name="images")

_embeddings_instance = None
_embeddings_lock = threading.Lock()

def get_embeddings():
    """Lazy-load HuggingFace embeddings on first demand to prevent a 10s server startup freeze."""
    global _embeddings_instance
    if _embeddings_instance is None:
        with _embeddings_lock:
            if _embeddings_instance is None:
                print("[Embeddings] Initializing MiniLM embeddings model on first demand...", flush=True)
                _embeddings_instance = HuggingFaceEmbeddings(model_name="sentence-transformers/all-MiniLM-L6-v2")
    return _embeddings_instance

ACTIVE_MODELS = ["gemini-flash-lite-latest", "gemini-3.5-flash-lite", "gemini-3.8-flash"]
active_models_lock = threading.Lock()

LLM_CALL_TIMEOUT_SEC = 25

_chat_model_cache = {}
_chat_model_cache_lock = threading.Lock()

def _get_chat_model(model_name: str, temperature: float = 0.4, timeout_sec: int = LLM_CALL_TIMEOUT_SEC,
                    thinking_level: Optional[str] = None):
    """Reuses persistent model instances to keep HTTP connection pools active."""
    key = (model_name, temperature, timeout_sec, thinking_level)
    with _chat_model_cache_lock:
        if key not in _chat_model_cache:
            # Bound each HTTP call and disable the client's own retry loop (default: 6 retries,
            # no timeout). Failover and retries are handled by the callers, so a call
            # abandoned by the hard timeout can't keep retrying in the background.
            kwargs = {}
            if thinking_level:
                kwargs["thinking_config"] = {"thinking_level": thinking_level}
            _chat_model_cache[key] = ChatGoogleGenerativeAI(
                model=model_name,
                temperature=temperature,
                timeout=timeout_sec - 2,
                max_retries=0,
                **kwargs,
            )
        return _chat_model_cache[key]

def _call_model_single(model_name: str, prompt: str):
    model = _get_chat_model(model_name, temperature=0.4)
    return model.invoke(prompt)

# Panel illustrations: the full Flash model draws far better pictures than the
# lite models; with "low" thinking it answers in ~20-30s instead of 90s+.
# The others are fallbacks when it is slow, busy or rate-limited.
ILLUSTRATION_MODELS = [
    # (model, per-call timeout in seconds, thinking level)
    ("gemini-3.5-flash", 45, "low"),
    ("gemini-flash-lite-latest", 20, None),
    ("gemini-3.5-flash-lite", 20, None),
    ("gemini-3.8-flash", 30, "low"),
]
ILLUSTRATION_BUDGET_SEC = 80      # per panel, so /generate stays inside the frontend timeout
RATE_LIMIT_COOLDOWN_SEC = 60      # skip a model this long after it answers 429
_model_cooldown_until: Dict[str, float] = {}
_model_cooldown_lock = threading.Lock()

def invoke_illustration_model(prompt: str):
    """
    One attempt per illustration model, in order, within an overall time budget.
    A model that is rate-limited (429) is skipped by every panel for a minute,
    so the three panels don't each wait on the same exhausted quota.
    """
    deadline = time.monotonic() + ILLUSTRATION_BUDGET_SEC
    last_error: Exception = RuntimeError("no illustration model was available")
    for model_name, timeout_sec, thinking_level in ILLUSTRATION_MODELS:
        with _model_cooldown_lock:
            cooling = _model_cooldown_until.get(model_name, 0) > time.monotonic()
        if cooling:
            continue
        remaining = deadline - time.monotonic()
        if remaining < 8:
            break
        timeout_sec = int(min(timeout_sec, remaining))
        model = _get_chat_model(model_name, temperature=0.7, timeout_sec=timeout_sec, thinking_level=thinking_level)
        print(f"[LLM] Illustration request to '{model_name}' (timeout: {timeout_sec}s)...", flush=True)
        try:
            return invoke_with_hard_timeout(model.invoke, (prompt,), timeout_sec=timeout_sec)
        except Exception as e:
            last_error = e
            message = str(e)
            if "429" in message or "RESOURCE_EXHAUSTED" in message:
                # Google says how long to wait: about a minute for the per-minute limit,
                # hours once the free tier's daily limit (20 a day for Flash) is used up.
                m = re.search(r"retryDelay['\"]?\s*:\s*['\"]?(\d+)", message)
                wait = min(max(int(m.group(1)), RATE_LIMIT_COOLDOWN_SEC), 6 * 3600) if m else RATE_LIMIT_COOLDOWN_SEC
                with _model_cooldown_lock:
                    _model_cooldown_until[model_name] = time.monotonic() + wait
            print(f"[LLM] Illustration model '{model_name}' failed: {message[:160]}. Trying the next one...", flush=True)
    raise last_error

def llm_text(response) -> str:
    """The plain text of a chat model reply (content can be a string or a list of parts)."""
    content = response.content
    if isinstance(content, list):
        return "".join(b.get("text", "") if isinstance(b, dict) else str(b) for b in content)
    return str(content)

def invoke_with_hard_timeout(func, args, timeout_sec=25):
    """
    Executes a function in a daemon thread with an absolute, unbreakable timeout.
    Unlike ThreadPoolExecutor, this never blocks on thread termination if a remote socket hangs.
    """
    res = [None]
    err = [None]
    done = threading.Event()

    def worker():
        try:
            res[0] = func(*args)
        except Exception as e:
            err[0] = e
        finally:
            done.set()

    t = threading.Thread(target=worker, daemon=True)
    t.start()
    if not done.wait(timeout=timeout_sec):
        raise TimeoutError(f"Operation timed out after {timeout_sec}s")
    if err[0] is not None:
        raise err[0]
    return res[0]

def invoke_llm_with_retry(prompt: str, max_retries: int = 2, timeout_per_call: int = LLM_CALL_TIMEOUT_SEC):
    """
    Invokes Google Gemini with a hard timeout per call and failover across ACTIVE_MODELS.
    The model that last answered successfully is tried first.
    """
    last_error = None

    with active_models_lock:
        models_to_try = list(ACTIVE_MODELS)

    for model_name in models_to_try:
        for attempt in range(max_retries):
            print(f"[LLM] Requesting model '{model_name}' (timeout: {timeout_per_call}s)...", flush=True)
            try:
                result = invoke_with_hard_timeout(_call_model_single, (model_name, prompt), timeout_sec=timeout_per_call)

                # Prioritize successfully responding model at head of list
                with active_models_lock:
                    if ACTIVE_MODELS and ACTIVE_MODELS[0] != model_name and model_name in ACTIVE_MODELS:
                        ACTIVE_MODELS.remove(model_name)
                        ACTIVE_MODELS.insert(0, model_name)

                print(f"[LLM] Model '{model_name}' responded successfully.", flush=True)
                return result

            except TimeoutError:
                last_error = TimeoutError(f"Call to '{model_name}' timed out after {timeout_per_call}s")
                print(f"[LLM] Hard timeout ({timeout_per_call}s) on '{model_name}'. Immediate failover to next model...", flush=True)
                with active_models_lock:
                    if model_name in ACTIVE_MODELS:
                        ACTIVE_MODELS.remove(model_name)
                        ACTIVE_MODELS.append(model_name)
                break

            except Exception as e:
                last_error = e
                err_msg = str(e)
                print(f"[LLM] Model '{model_name}' error: {err_msg}", flush=True)

                failover_codes = ["503", "504", "DEADLINE_EXCEEDED", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED", "NOT_FOUND", "TIMEOUT"]
                if any(code in err_msg for code in failover_codes):
                    print(f"[LLM] '{model_name}' experienced capacity/deadline issue. Immediate failover...", flush=True)
                    with active_models_lock:
                        if model_name in ACTIVE_MODELS:
                            ACTIVE_MODELS.remove(model_name)
                            ACTIVE_MODELS.append(model_name)
                    break
                else:
                    time.sleep(0.5)

    raise last_error

STYLE_CONFIGS = {
    "comic": {
        "name": "Classic Comic",
        "svg_bg": PAPER,
        "card_bg": "#FFFFFF",
        "sub_bg": "#FFE9A8",
        "primary": "#FFD23F",
        "secondary": "#FF5A5F",
        "tertiary": "#3FA7F5",
        "accent": "#2EC4B6",
        "text": INK,
        "visual_guidance": "Bright, friendly comic strip panel: flat bold colours, thick ink outlines, cel shading, a cute expressive character and a speech bubble."
    },
    "blueprint": {
        "name": "Technical Blueprint",
        "svg_bg": "#0B192C",
        "card_bg": "#0F2644",
        "sub_bg": "#071424",
        "primary": "#00D2DF",
        "secondary": "#5483B3",
        "tertiary": "#93C5FD",
        "accent": "#00F0FF",
        "text": "#E0F2FE",
        "visual_guidance": "Technical schematic blueprint aesthetic with crisp coordinate grids, isometric block diagrams, cyan vector lines, and precision engineering annotations."
    },
    "watercolor": {
        "name": "Editorial Watercolor",
        "svg_bg": "#1C1917",
        "card_bg": "#2A221E",
        "sub_bg": "#171412",
        "primary": "#F4A261",
        "secondary": "#E76F51",
        "tertiary": "#2A9D8F",
        "accent": "#E9C46A",
        "text": "#FAF7F2",
        "visual_guidance": "Artistic modern editorial watercolor aesthetic with soft warm gradients, organic rounded badge frames, and elegant minimalist diagrams."
    },
    "cyberpunk": {
        "name": "Retro Cyberpunk",
        "svg_bg": "#0A0A10",
        "card_bg": "#141322",
        "sub_bg": "#08080E",
        "primary": "#00F0FF",
        "secondary": "#FF007F",
        "tertiary": "#FFE600",
        "accent": "#BD00FF",
        "text": "#00FFCC",
        "visual_guidance": "Cyberpunk terminal HUD aesthetic with dark space background, vivid neon wireframe boxes, glowing status pills, and high-tech circuitry cues."
    }
}

def build_fallback_svg(topic: str, panel_num: int, caption: str, style: str = "comic") -> str:
    """
    A guaranteed-valid SVG drawn in Python, used when no model can draw the panel.
    The STEP/title box is added afterwards by finish_panel_svg, as on every panel.
    """
    style_cfg = STYLE_CONFIGS.get(style, STYLE_CONFIGS["comic"])
    bg_color = style_cfg["svg_bg"]
    card_bg = style_cfg.get("card_bg", "#161B26")
    sub_bg = style_cfg.get("sub_bg", "#0F1117")
    prim = style_cfg["primary"]
    sec = style_cfg["secondary"]
    tert = style_cfg["tertiary"]
    accent = style_cfg["accent"]
    text_col = style_cfg["text"]

    def xml_escape(text: str) -> str:
        return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

    # Wrap before escaping so textwrap can't split an entity such as "&amp;" across lines.
    wrapped_lines = [xml_escape(line) for line in textwrap.wrap(caption, width=46)[:4]]
    caption_tspan = "".join(f'<tspan x="80" dy="24">{line}</tspan>' for line in wrapped_lines)

    if style == "blueprint":
        return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="100%" height="100%">
  <defs>
    <pattern id="bpGrid" width="32" height="32" patternUnits="userSpaceOnUse">
      <path d="M 32 0 L 0 0 0 32" fill="none" stroke="#163252" stroke-width="0.75"/>
      <path d="M 160 0 L 0 0 0 160" fill="none" stroke="#224C7A" stroke-width="1.25"/>
    </pattern>
  </defs>
  <rect width="800" height="800" fill="{bg_color}"/>
  <rect width="800" height="800" fill="url(#bpGrid)"/>
  <rect x="24" y="24" width="752" height="752" rx="4" fill="none" stroke="{prim}" stroke-width="1.5" stroke-dasharray="16 8"/>


  <rect x="120" y="180" width="560" height="400" rx="8" fill="{card_bg}" stroke="{prim}" stroke-width="2"/>
  <path d="M 120 180 L 160 140 L 720 140 L 680 180" fill="#0C1F38" stroke="{sec}" stroke-width="1.5"/>
  <path d="M 720 140 L 720 540 L 680 580" fill="#08182D" stroke="{sec}" stroke-width="1.5"/>

  <circle cx="400" cy="380" r="140" fill="none" stroke="{sec}" stroke-width="1.5" stroke-dasharray="6 4"/>
  <circle cx="400" cy="380" r="90" fill="none" stroke="{prim}" stroke-width="2"/>
  <circle cx="400" cy="380" r="40" fill="{sub_bg}" stroke="{prim}" stroke-width="1.5"/>
  <circle cx="400" cy="380" r="8" fill="{prim}"/>

  <path d="M 370 380 L 430 380 M 400 350 L 400 410" stroke="{prim}" stroke-width="2"/>
  <path d="M 230 380 L 250 380 M 550 380 L 570 380 M 400 210 L 400 230 M 400 530 L 400 550" stroke="{sec}" stroke-width="1.5"/>
  <text x="400" y="325" fill="{prim}" font-family="'SF Mono', monospace" font-size="12" font-weight="700" text-anchor="middle">COORD: 400x380 // DATA BUS</text>

  <rect x="50" y="620" width="700" height="120" rx="6" fill="{card_bg}" stroke="{prim}" stroke-width="1.5"/>
  <rect x="70" y="635" width="160" height="22" rx="4" fill="{sub_bg}" stroke="{sec}" stroke-width="1"/>
  <text x="150" y="650" fill="{sec}" font-family="'SF Mono', monospace" font-size="10" font-weight="700" text-anchor="middle">&gt; TECHNICAL SPECIFICATION</text>
  <text x="80" y="685" fill="{text_col}" font-family="'SF Mono', 'Courier New', monospace" font-size="14">
    {caption_tspan}
  </text>
</svg>"""

    elif style == "cyberpunk":
        return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="100%" height="100%">
  <defs>
    <filter id="cyberGlow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="4" result="blur"/>
      <feMerge>
        <feMergeNode in="blur"/>
        <feMergeNode in="SourceGraphic"/>
      </feMerge>
    </filter>
  </defs>
  <rect width="800" height="800" fill="{bg_color}"/>
  <rect x="24" y="24" width="752" height="752" rx="10" fill="none" stroke="{prim}" stroke-width="1.5" opacity="0.6"/>

  <path d="M 40 70 L 40 40 L 70 40 M 760 70 L 760 40 L 730 40 M 40 730 L 40 760 L 70 760 M 760 730 L 760 760 L 730 760" fill="none" stroke="{sec}" stroke-width="3" filter="url(#cyberGlow)"/>


  <rect x="100" y="180" width="600" height="410" rx="14" fill="{card_bg}" stroke="{sec}" stroke-width="2" filter="url(#cyberGlow)"/>
  <circle cx="400" cy="385" r="130" fill="none" stroke="{prim}" stroke-width="2" stroke-dasharray="12 6" filter="url(#cyberGlow)"/>
  <circle cx="400" cy="385" r="80" fill="{sub_bg}" stroke="{tert}" stroke-width="2"/>
  <polygon points="400,320 455,385 400,450 345,385" fill="{sec}" opacity="0.3" stroke="{sec}" stroke-width="2"/>
  <circle cx="400" cy="385" r="14" fill="{prim}" filter="url(#cyberGlow)"/>

  <path d="M 140 385 L 240 385 M 560 385 L 660 385" stroke="{prim}" stroke-width="3" stroke-linecap="round"/>
  <rect x="300" y="210" width="200" height="26" rx="13" fill="{sub_bg}" stroke="{tert}" stroke-width="1.5"/>
  <text x="400" y="227" fill="{tert}" font-family="'Courier New', monospace" font-size="11" font-weight="600" text-anchor="middle">ACTIVE_NEURAL_LINK</text>

  <rect x="50" y="620" width="700" height="120" rx="8" fill="{card_bg}" stroke="{prim}" stroke-width="1.5"/>
  <rect x="70" y="635" width="170" height="22" rx="4" fill="{sub_bg}" stroke="{sec}" stroke-width="1"/>
  <text x="155" y="650" fill="{sec}" font-family="'Courier New', monospace" font-size="10" font-weight="600" text-anchor="middle">// DECRYPTED STREAM</text>
  <text x="80" y="685" fill="{text_col}" font-family="'Courier New', monospace" font-size="14" font-weight="700">
    {caption_tspan}
  </text>
</svg>"""

    elif style == "watercolor":
        return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="100%" height="100%">
  <defs>
    <radialGradient id="waterWash" cx="50%" cy="45%" r="60%">
      <stop offset="0%" stop-color="{prim}" stop-opacity="0.35"/>
      <stop offset="50%" stop-color="{sec}" stop-opacity="0.15"/>
      <stop offset="100%" stop-color="{bg_color}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="800" height="800" fill="{bg_color}"/>
  <circle cx="400" cy="380" r="300" fill="url(#waterWash)"/>
  <rect x="24" y="24" width="752" height="752" rx="24" fill="none" stroke="{prim}" stroke-width="1.5" opacity="0.4"/>


  <rect x="110" y="170" width="580" height="420" rx="32" fill="{card_bg}" stroke="{sec}" stroke-width="1.5" opacity="0.95"/>
  <circle cx="400" cy="380" r="140" fill="none" stroke="{prim}" stroke-width="2.5" opacity="0.7"/>
  <circle cx="400" cy="380" r="95" fill="none" stroke="{tert}" stroke-width="1.5" stroke-dasharray="8 6"/>
  <circle cx="400" cy="380" r="50" fill="{sub_bg}" stroke="{accent}" stroke-width="2"/>
  <circle cx="400" cy="380" r="16" fill="{prim}"/>

  <circle cx="280" cy="300" r="24" fill="{sub_bg}" stroke="{tert}" stroke-width="1.5"/>
  <circle cx="520" cy="460" r="24" fill="{sub_bg}" stroke="{sec}" stroke-width="1.5"/>
  <path d="M 298 315 C 340 350, 360 360, 385 375" fill="none" stroke="{prim}" stroke-width="1.5" stroke-linecap="round"/>
  <path d="M 415 385 C 440 400, 470 420, 502 448" fill="none" stroke="{sec}" stroke-width="1.5" stroke-linecap="round"/>

  <rect x="50" y="620" width="700" height="120" rx="24" fill="{card_bg}" stroke="{sec}" stroke-width="1.2"/>
  <rect x="80" y="635" width="130" height="24" rx="12" fill="{sub_bg}" stroke="{prim}" stroke-width="1"/>
  <text x="145" y="651" fill="{prim}" font-family="Georgia, serif" font-size="11" font-weight="700" text-anchor="middle">EXPLANATION</text>
  <text x="80" y="688" fill="{text_col}" font-family="Georgia, serif" font-size="15" font-style="italic">
    {caption_tspan}
  </text>
</svg>"""

    else:
        # Comic: a friendly lightbulb guide with the step text in a speech bubble.
        # (The title box is added by finish_panel_svg, like on every other panel.)
        bubble_lines = [xml_escape(line) for line in textwrap.wrap(caption, width=34)[:5]]
        bubble_tspans = "".join(
            f'<tspan x="400" dy="{0 if i == 0 else 34}">{line}</tspan>' for i, line in enumerate(bubble_lines)
        )
        bubble_h = 70 + 34 * len(bubble_lines)
        return f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="100%" height="100%">
  <defs>
    <pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2.2" fill="{INK}" opacity="0.12"/></pattern>
  </defs>
  <rect width="800" height="800" fill="#7FD1FF"/>
  <rect y="560" width="800" height="240" fill="#7BD389"/>
  <rect width="800" height="560" fill="url(#dots)"/>
  <g class="a-drift"><path d="M560 470 q20-40 60-20 q30-35 70 0 q35 5 20 35 h-150 q-25-5 0-15z" fill="#FFFFFF" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/></g>
  <g class="a-pop a-d1">
    <rect x="110" y="160" width="580" height="{bubble_h}" rx="40" fill="#FFFFFF" stroke="{INK}" stroke-width="5"/>
    <path d="M360 {158 + bubble_h} L395 {215 + bubble_h} L420 {158 + bubble_h}" fill="#FFFFFF" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/>
    <rect x="363" y="{150 + bubble_h}" width="54" height="12" fill="#FFFFFF"/>
    <text x="400" y="{214}" fill="{INK}" font-family="'Comic Sans MS','Comic Neue','Chalkboard SE',sans-serif" font-size="26" font-weight="700" text-anchor="middle">{bubble_tspans}</text>
  </g>
  <g class="a-bob">
    <circle cx="400" cy="560" r="78" fill="{prim}" stroke="{INK}" stroke-width="6"/>
    <path d="M362 628 h76 v40 q-38 18 -76 0z" fill="#B8C0CC" stroke="{INK}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M352 535 q10-28 38-36" fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round"/>
    <g class="a-blink"><circle cx="375" cy="555" r="12" fill="{INK}"/><circle cx="425" cy="555" r="12" fill="{INK}"/></g>
    <path d="M378 590 q22 20 44 0" fill="none" stroke="{INK}" stroke-width="6" stroke-linecap="round"/>
  </g>
  <g class="a-twinkle"><path d="M520 470 l8 20 20 8 -20 8 -8 20 -8-20 -20-8 20-8z" fill="#FFFFFF" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/></g>
  <g class="a-twinkle a-d2"><path d="M270 500 l6 15 15 6 -15 6 -6 15 -6-15 -15-6 15-6z" fill="#FFFFFF" stroke="{INK}" stroke-width="4" stroke-linejoin="round"/></g>
  <rect x="10" y="10" width="780" height="780" rx="18" fill="none" stroke="{INK}" stroke-width="8"/>
</svg>"""

SVG_NS = "http://www.w3.org/2000/svg"
XLINK_NS = "http://www.w3.org/1999/xlink"
ET.register_namespace("", SVG_NS)
ET.register_namespace("xlink", XLINK_NS)

# Elements that can run script, embed other documents or pull in remote content.
_SVG_BLOCKED_TAGS = {"script", "foreignobject", "iframe", "object", "embed", "audio", "video",
                     "handler", "listener", "set", "animate", "animatemotion", "animatetransform"}
_SVG_UNSAFE_CSS = re.compile(r"(@import|expression\s*\(|javascript:|url\(\s*['\"]?\s*(?!#))", re.IGNORECASE)


def strip_active_svg_content(svg_content: str) -> str:
    """
    Removes anything in LLM-written SVG that could execute or load remote content
    if the file is opened directly from /images: scripts, foreignObject, event
    handlers (on*), and href / CSS url() values that are not local "#id" references.
    Raises ET.ParseError if the markup is not valid XML.
    """
    root = ET.fromstring(svg_content)

    def local(name: str) -> str:
        return name.rsplit("}", 1)[-1].lower()

    def clean(elem):
        for child in list(elem):
            if not isinstance(child.tag, str) or local(child.tag) in _SVG_BLOCKED_TAGS:
                elem.remove(child)
                continue
            clean(child)
        for attr in list(elem.attrib):
            name = local(attr)
            value = elem.attrib[attr]
            if name.startswith("on"):
                del elem.attrib[attr]
            elif name == "href" and not value.strip().startswith("#"):
                del elem.attrib[attr]
            elif _SVG_UNSAFE_CSS.search(value):
                del elem.attrib[attr]
        if isinstance(elem.tag, str) and local(elem.tag) == "style" and elem.text:
            css = re.sub(r"@import[^;]*;?", "", elem.text, flags=re.IGNORECASE)
            css = re.sub(r"url\(\s*['\"]?\s*(?!#)[^)]*\)", "none", css, flags=re.IGNORECASE)
            css = re.sub(r"(expression\s*\(|javascript:)", "", css, flags=re.IGNORECASE)
            elem.text = css

    if local(root.tag) != "svg":
        raise ET.ParseError("Root element is not <svg>")
    clean(root)
    return ET.tostring(root, encoding="unicode")


def sanitize_and_validate_svg(raw: str, topic: str, panel_num: int, caption: str, style: str = "comic") -> str:
    """
    Cleans, normalizes, escapes, and validates SVG XML markup.
    Guarantees that the returned SVG is 100% valid XML and will never fail in a browser.
    """
    cleaned = raw.strip()

    # Extract <svg>...</svg>
    match = re.search(r'(<svg[\s\S]*?</svg>)', cleaned, re.IGNORECASE)
    if match:
        svg_content = match.group(1)
    else:
        svg_content = cleaned.replace('```xml', '').replace('```svg', '').replace('```', '').strip()
        if not svg_content.startswith("<svg"):
            svg_content = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="100%" height="100%">{svg_content}'
        if not svg_content.endswith("</svg>"):
            svg_content = f"{svg_content}</svg>"

    # 1. Strip illegal XML control characters (keep tabs, newlines, carriage returns)
    svg_content = re.sub(r'[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', svg_content)

    # 2. Fix unescaped ampersands in text or attribute values
    # Replace '&' not followed by entity name like 'amp;', 'lt;', 'gt;', 'quot;', 'apos;', or numeric '#123;'
    svg_content = re.sub(r'&(?!(?:[a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);)', '&amp;', svg_content)

    # 3. Clean any corrupted Unicode replacement symbols
    svg_content = svg_content.replace('\ufffd', '')

    # 4. Remove ghost shadow text with low opacity
    svg_content = re.sub(r"""<text\b[^>]*\bopacity=['"](?:0\.[0-3]\d*|\.[0-3]\d*)['"][^>]*>[\s\S]*?<\/text>""", "", svg_content)

    # 5-7. The dark infographic styles look best with balanced type, so heavy display
    # fonts and weights are toned down there. Comic lettering is meant to be bold.
    if style != "comic":
        # 5. Normalize SVG Typography: Replace heavy/compressed display fonts (Impact, Arial Black) with clean modern sans-serif
        svg_content = re.sub(
            r"""font-family\s*=\s*['"][^'"]*?(?:Impact|Arial\s+Black)[^'"]*?['"]""",
            'font-family="system-ui, -apple-system, \'Segoe UI\', Roboto, sans-serif"',
            svg_content,
            flags=re.IGNORECASE
        )

        # 6. Clamp heavy font weights (900, 800, bold, bolder, black, heavy) to balanced 600
        svg_content = re.sub(
            r"""font-weight\s*=\s*['"](?:900|800|bold|bolder|black|heavy)['"]""",
            'font-weight="600"',
            svg_content,
            flags=re.IGNORECASE
        )

        # 7. Clamp inline styles if any
        svg_content = re.sub(
            r"""font-weight\s*:\s*(?:900|800|bold|bolder|black|heavy)""",
            'font-weight: 600',
            svg_content,
            flags=re.IGNORECASE
        )
        svg_content = re.sub(
            r"""font-family\s*:\s*[^;"]*?(?:Impact|Arial\s+Black)[^;"]*?""",
            'font-family: system-ui, -apple-system, sans-serif;',
            svg_content,
            flags=re.IGNORECASE
        )

    # 8. XML validation + removal of active content (scripts, handlers, external refs)
    try:
        return strip_active_svg_content(svg_content)
    except Exception as err:
        print(f"[SVG Sanitizer] XML parse error in Panel {panel_num}: {err}. Attempting automated repair...", flush=True)

        # Attempt recovery if unclosed tag
        try:
            if not svg_content.strip().endswith("</svg>"):
                return strip_active_svg_content(svg_content + "</svg>")
        except Exception:
            pass

        print(f"[SVG Sanitizer] Building guaranteed emergency valid SVG for Panel {panel_num}...", flush=True)
        return build_fallback_svg(topic, panel_num, caption, style=style)

def finish_svg_safely(svg_content: str, panel: dict, style: str) -> str:
    """Fits text, adds the title box and the animation; returns the input unchanged if that fails."""
    try:
        return finish_panel_svg(svg_content, panel.get("panel_number", 1), panel.get("title", ""),
                                style, STYLE_CONFIGS.get(style, STYLE_CONFIGS["comic"]))
    except Exception as e:
        print(f"[SVG] Could not finish panel {panel.get('panel_number', 1)}: {e}", flush=True)
        return svg_content


def generate_topic_svg(topic: str, panel: dict, output_path: str, style: str = "comic", hero: str = "") -> bool:
    """
    Draws one panel as an animated comic-style SVG and writes it to output_path.
    `panel` carries the script for this step: caption, title, scene and speech.
    Falls back to a guaranteed-valid drawing if every model fails.
    """
    panel_num = panel.get("panel_number", 1)
    caption = panel.get("caption", "")
    try:
        print(f"[SVG] Drawing panel {panel_num} for '{topic}' in style '{style}'...", flush=True)
        style_cfg = STYLE_CONFIGS.get(style, STYLE_CONFIGS["comic"])
        hero = hero or "a friendly, curious cartoon guide character with big round eyes"
        prompt = build_panel_prompt(topic, panel, hero, style, style_cfg)
        raw = llm_text(invoke_illustration_model(prompt))
        svg_content = sanitize_and_validate_svg(raw, topic, panel_num, caption, style=style)
    except Exception as e:
        print(f"[SVG] Failed to draw panel {panel_num}: {e}. Using the fallback drawing.", flush=True)
        svg_content = build_fallback_svg(topic, panel_num, caption, style=style)

    svg_content = finish_svg_safely(svg_content, panel, style)
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(svg_content)
    print(f"[SVG] Panel {panel_num} saved ({len(svg_content)} bytes).", flush=True)
    return True

GROUNDING_THRESHOLD = 1.0  # max FAISS L2 distance for a chunk to count as relevant
FAISS_INDEX_DIR = "data/faiss_index"
VERIFIED_SOURCE_TYPES = {"local_document", "wikipedia"}

# Progress reporting for /generate-stream. The streaming endpoint sets a callback on
# the thread that does the work; everywhere else it is unset and this does nothing.
_PROGRESS = threading.local()


def report_progress(stage: str, **data) -> None:
    fn = getattr(_PROGRESS, "fn", None)
    if fn is None:
        return
    try:
        fn({"stage": stage, **data})
    except Exception as e:
        print(f"[Progress] Could not report '{stage}': {e}", flush=True)

_vector_store = None
_vector_store_loaded = False
_vector_store_lock = threading.Lock()
_upload_lock = asyncio.Lock()


def get_vector_store():
    """Returns the active FAISS store, loading it from disk once. Uploads swap it in memory."""
    global _vector_store, _vector_store_loaded
    with _vector_store_lock:
        if not _vector_store_loaded:
            _vector_store_loaded = True
            if os.path.exists(FAISS_INDEX_DIR):
                try:
                    # The index is only ever written by this server (ingest.build_vector_store).
                    _vector_store = FAISS.load_local(FAISS_INDEX_DIR, get_embeddings(), allow_dangerous_deserialization=True)
                except Exception as e:
                    print(f"[FAISS] Could not load {FAISS_INDEX_DIR}: {e}", flush=True)
        return _vector_store


def set_vector_store(store):
    global _vector_store, _vector_store_loaded
    with _vector_store_lock:
        _vector_store = store
        _vector_store_loaded = True


def parse_llm_json(raw) -> Any:
    """Parses a JSON object from an LLM reply, tolerating ```json fences and text blocks."""
    if isinstance(raw, list):
        raw = "".join(b["text"] for b in raw if isinstance(b, dict) and b.get("type") == "text")
    text = str(raw).strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if fence:
        text = fence.group(1).strip()
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        start, end = text.find("{"), text.rfind("}")
        if start != -1 and end > start:
            return json.loads(text[start:end + 1])
        raise


def wikipedia_user_agent() -> str:
    # Wikimedia asks API clients to identify themselves with a way to contact them.
    contact = os.environ.get("WIKIPEDIA_CONTACT", "").strip()
    return f"ExplainIT/1.0 ({contact})" if contact else "ExplainIT/1.0 (self-hosted educational app)"

LINKEDIN_CLIENT_ID = os.environ.get("LINKEDIN_CLIENT_ID", "")
LINKEDIN_CLIENT_SECRET = os.environ.get("LINKEDIN_CLIENT_SECRET", "")
LINKEDIN_REDIRECT_URI = os.environ.get("LINKEDIN_REDIRECT_URI", "http://localhost:8000/auth/linkedin/callback")

# Temporary in-memory storage for the demo — good enough for a single-user project,
# not meant to scale to multiple real users.
LINKEDIN_SESSION_FILE = "data/linkedin_session.json"
linkedin_session_lock = threading.Lock()

def load_linkedin_session():
    with linkedin_session_lock:
        if os.path.exists(LINKEDIN_SESSION_FILE):
            try:
                with open(LINKEDIN_SESSION_FILE, "r", encoding="utf-8") as f:
                    return json.load(f)
            except Exception:
                pass
    return {"access_token": None, "person_urn": None, "name": None}

def save_linkedin_session(data):
    """Thread-safe atomic write to prevent corrupted JSON on concurrent writes"""
    with linkedin_session_lock:
        try:
            os.makedirs("data", exist_ok=True)
            tmp_file = f"{LINKEDIN_SESSION_FILE}.tmp"
            with open(tmp_file, "w", encoding="utf-8") as f:
                json.dump(data, f, indent=2)
            os.replace(tmp_file, LINKEDIN_SESSION_FILE)
        except Exception as e:
            print(f"Error persisting linkedin session: {e}", flush=True)

linkedin_session = load_linkedin_session()


class TopicRequest(BaseModel):
    topic: str
    style: Optional[str] = "comic" 


@app.get("/")
def read_root():
    return {"status": "ExplainIT backend is alive"}


# ── LinkedIn OAuth ───────────────────────────────────────────────────────────
# ExplainIT runs locally for one person, so a single LinkedIn connection is stored
# in data/linkedin_session.json. It is not a multi-user login system.

OAUTH_STATE_TTL_SEC = 600
_oauth_states: Dict[str, float] = {}
_oauth_states_lock = threading.Lock()

CLIENT_HEADER_NAME = "X-ExplainIT-Client"
CLIENT_HEADER_VALUE = "web"
SESSION_IMAGE_NAME = re.compile(r"^\d+_[0-9a-f]{6}_panel_[1-3]$")
MAX_CAROUSEL_BYTES = 20 * 1024 * 1024


def require_app_client(request: Request):
    """
    CSRF guard for endpoints that publish to LinkedIn. A cross-site form or <img>
    cannot attach a custom header, and a cross-origin fetch() that does must first
    pass the CORS preflight, which only the allowed frontend origins pass.
    """
    if request.headers.get(CLIENT_HEADER_NAME) != CLIENT_HEADER_VALUE:
        raise HTTPException(status_code=403, detail="Missing or invalid client header.")


def linkedin_popup_page(title: str, message: str, ok: bool) -> HTMLResponse:
    color = "#E8A33D" if ok else "#F87171"
    close_script = "<script>setTimeout(function(){window.close();}, 800);</script>" if ok else ""
    return HTMLResponse(f"""
        <html><body style="font-family: system-ui, sans-serif; text-align: center; padding-top: 50px; background: #0F1117; color: #F2F1ED;">
        <div style="max-width: 420px; margin: auto; padding: 24px; border: 1px solid #262930; border-radius: 12px; background: #15171A;">
            <h3 style="color: {color}; margin-top: 0;">{html.escape(title)}</h3>
            <p style="color: #8B8D93; font-size: 14px; line-height: 1.5;">{html.escape(message)}</p>
            <button onclick="window.close()" style="background: #262930; color: #F2F1ED; border: 1px solid #3E434D; padding: 10px 20px; border-radius: 8px; font-weight: 600; cursor: pointer; margin-top: 12px;">Close Window</button>
        </div>
        {close_script}
        </body></html>
    """, status_code=200 if ok else 400)


def linkedin_connection():
    """Returns (access_token, person_urn) if a usable, unexpired connection exists."""
    token = linkedin_session.get("access_token")
    urn = linkedin_session.get("person_urn")
    expires_at = linkedin_session.get("expires_at")
    if not token or not urn:
        return None
    if expires_at and time.time() >= expires_at:
        return None
    return token, urn


@app.get("/auth/linkedin/login")
def linkedin_login():
    if not LINKEDIN_CLIENT_ID or not LINKEDIN_CLIENT_SECRET:
        return linkedin_popup_page(
            "LinkedIn Integration Not Configured",
            "LINKEDIN_CLIENT_ID or LINKEDIN_CLIENT_SECRET is missing from your .env file. "
            "Configure your LinkedIn developer app keys to enable direct publishing.",
            ok=False,
        )

    state = secrets.token_urlsafe(24)
    now = time.time()
    with _oauth_states_lock:
        for key in [k for k, exp in _oauth_states.items() if exp < now]:
            del _oauth_states[key]
        _oauth_states[state] = now + OAUTH_STATE_TTL_SEC

    params = {
        "response_type": "code",
        "client_id": LINKEDIN_CLIENT_ID,
        "redirect_uri": LINKEDIN_REDIRECT_URI,
        "scope": "openid profile w_member_social",
        "state": state,
    }
    auth_url = "https://www.linkedin.com/oauth/v2/authorization?" + urllib.parse.urlencode(params)
    return RedirectResponse(auth_url)


@app.get("/auth/linkedin/callback")
async def linkedin_callback(
    code: Optional[str] = None,
    state: Optional[str] = None,
    error: Optional[str] = None,
    error_description: Optional[str] = None,
):
    # The state must be one this server issued in /auth/linkedin/login (login-CSRF protection).
    with _oauth_states_lock:
        expiry = _oauth_states.pop(state, None) if state else None
    if expiry is None or expiry < time.time():
        return linkedin_popup_page("LinkedIn Login Failed", "This login link is invalid or has expired. Please try connecting again.", ok=False)

    if error or not code:
        reason = error_description or error or "No authorization code was returned."
        return linkedin_popup_page("LinkedIn Login Cancelled", reason, ok=False)

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            token_response = await client.post(
                "https://www.linkedin.com/oauth/v2/accessToken",
                data={
                    "grant_type": "authorization_code",
                    "code": code,
                    "redirect_uri": LINKEDIN_REDIRECT_URI,
                    "client_id": LINKEDIN_CLIENT_ID,
                    "client_secret": LINKEDIN_CLIENT_SECRET,
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
            token_data = token_response.json()
            access_token = token_data.get("access_token")
            if token_response.status_code != 200 or not access_token:
                reason = token_data.get("error_description") or token_data.get("error") or f"HTTP {token_response.status_code}"
                print(f"[LinkedIn OAuth] Token exchange failed: {reason}", flush=True)
                return linkedin_popup_page("LinkedIn Login Failed", f"Token exchange failed: {reason}", ok=False)

            userinfo_response = await client.get(
                "https://api.linkedin.com/v2/userinfo",
                headers={"Authorization": f"Bearer {access_token}"},
            )
            userinfo = userinfo_response.json()
            if userinfo_response.status_code != 200 or not userinfo.get("sub"):
                print(f"[LinkedIn OAuth] userinfo failed: HTTP {userinfo_response.status_code}", flush=True)
                return linkedin_popup_page("LinkedIn Login Failed", "Could not read your LinkedIn profile.", ok=False)
    except (httpx.HTTPError, ValueError) as e:
        print(f"[LinkedIn OAuth] Network/parse error: {e}", flush=True)
        return linkedin_popup_page("LinkedIn Login Failed", "Could not reach LinkedIn. Please try again.", ok=False)

    # Only store the connection once every step has succeeded.
    expires_in = token_data.get("expires_in")
    linkedin_session.clear()
    linkedin_session.update({
        "access_token": access_token,
        "person_urn": f"urn:li:person:{userinfo['sub']}",
        "name": userinfo.get("name"),
        "expires_at": time.time() + int(expires_in) if expires_in else None,
    })
    save_linkedin_session(linkedin_session)

    # This page runs in the popup the frontend opened; it closes itself.
    return linkedin_popup_page("LinkedIn Connected", "This window will close automatically.", ok=True)


@app.get("/auth/linkedin/status")
def linkedin_status():
    if not LINKEDIN_CLIENT_ID or not LINKEDIN_CLIENT_SECRET:
        return {"connected": False, "configured": False}
    if linkedin_connection():
        return {"connected": True, "configured": True, "name": linkedin_session.get("name")}
    return {"connected": False, "configured": True}


class PostPanelRequest(BaseModel):
    panel_number: int
    caption: str
    image_filename: Optional[str] = None


@app.post("/linkedin/post-panel")
async def post_panel_to_linkedin(body: PostPanelRequest, request: Request):
    require_app_client(request)
    panel_number, caption = body.panel_number, body.caption
    print(f"[LinkedIn Post] Initiating post for panel {panel_number}...", flush=True)
    connection = linkedin_connection()
    if not connection:
        return JSONResponse(status_code=401, content={"success": False, "message": "Not connected to LinkedIn. Please connect your LinkedIn account first."})
    access_token, person_urn = connection

    # Only ever post the image that belongs to this comic: no shared/"latest" files, no placeholder card.
    base_name = os.path.splitext(os.path.basename(body.image_filename or "").split("?")[0])[0]
    if not SESSION_IMAGE_NAME.match(base_name):
        return JSONResponse(status_code=400, content={"success": False, "message": "Missing or invalid panel image reference."})
    image_path = f"data/images/{base_name}.png"
    svg_path = f"data/images/{base_name}.svg"

    if not os.path.exists(image_path):
        if not os.path.exists(svg_path):
            return JSONResponse(status_code=404, content={"success": False, "message": "This panel's image has expired. Please generate the explainer again."})
        print(f"[LinkedIn Post] Rasterizing {svg_path} -> {image_path}...", flush=True)
        if not await asyncio.to_thread(convert_svg_to_png, svg_path, image_path):
            return JSONResponse(status_code=500, content={"success": False, "message": "Could not convert the panel to PNG. Check that resvg-py is installed."})

    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0",
    }

    async with httpx.AsyncClient(timeout=60.0) as client:
        # Step 1: Register Upload
        register_response = await client.post(
            "https://api.linkedin.com/v2/assets?action=registerUpload",
            headers=headers,
            json={
                "registerUploadRequest": {
                    "recipes": ["urn:li:digitalmediaRecipe:feedshare-image"],
                    "owner": person_urn,
                    "serviceRelationships": [
                        {"relationshipType": "OWNER", "identifier": "urn:li:userGeneratedContent"}
                    ],
                }
            },
        )
        register_data = register_response.json()

        if "value" not in register_data:
            print(f"[LinkedIn Post] Failed to register upload: {register_data}", flush=True)
            return JSONResponse(status_code=502, content={"success": False, "message": "Failed to register upload with LinkedIn", "details": register_data})

        upload_url = register_data["value"]["uploadMechanism"]["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"]["uploadUrl"]
        asset_urn = register_data["value"]["asset"]

        # Step 2: Upload Binary Image
        with open(image_path, "rb") as img_file:
            image_bytes = img_file.read()

        upload_response = await client.put(
            upload_url,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "image/png"
            },
            content=image_bytes,
        )

        if upload_response.status_code not in (200, 201):
            print(f"[LinkedIn Post] Media upload failed: HTTP {upload_response.status_code} {upload_response.text}", flush=True)
            return JSONResponse(status_code=502, content={"success": False, "message": "Image upload to LinkedIn failed", "status": upload_response.status_code})

        # Step 3: Create UGC Post
        post_response = await client.post(
            "https://api.linkedin.com/v2/ugcPosts",
            headers=headers,
            json={
                "author": person_urn,
                "lifecycleState": "PUBLISHED",
                "specificContent": {
                    "com.linkedin.ugc.ShareContent": {
                        "shareCommentary": {"text": caption},
                        "shareMediaCategory": "IMAGE",
                        "media": [
                            {
                                "status": "READY",
                                "media": asset_urn,
                            }
                        ],
                    }
                },
                "visibility": {
                    "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC"
                },
            },
        )

        if post_response.status_code not in (200, 201):
            print(f"[LinkedIn Post] UGC Post creation failed: HTTP {post_response.status_code} {post_response.text}", flush=True)
            return JSONResponse(status_code=502, content={"success": False, "message": "Post creation failed", "status": post_response.status_code, "details": post_response.text})

    print(f"[LinkedIn Post] Panel {panel_number} posted to LinkedIn successfully!", flush=True)
    return {"success": True, "message": "Posted to LinkedIn successfully."}


async def read_upload_limited(file: UploadFile, max_bytes: int) -> bytes:
    """Reads an upload in chunks and stops as soon as it exceeds max_bytes."""
    chunks, total = [], 0
    while True:
        chunk = await file.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(status_code=413, detail=f"File is too large. Maximum size is {max_bytes // (1024 * 1024)} MB.")
        chunks.append(chunk)
    return b"".join(chunks)


@app.post("/linkedin/post-carousel")
async def post_carousel_to_linkedin(
    request: Request,
    file: UploadFile = File(...),
    commentary: str = Form(""),
    title: str = Form("ExplainIT Visual Carousel")
):
    require_app_client(request)
    print(f"[LinkedIn Carousel] Initiating carousel post: '{title}'...", flush=True)
    connection = linkedin_connection()
    if not connection:
        return JSONResponse(status_code=401, content={"success": False, "message": "Not connected to LinkedIn. Please connect your LinkedIn account first."})
    access_token, person_urn = connection

    pdf_bytes = await read_upload_limited(file, MAX_CAROUSEL_BYTES)
    if len(pdf_bytes) < 100 or not pdf_bytes.startswith(b"%PDF"):
        return JSONResponse(status_code=400, content={"success": False, "message": "Invalid or empty PDF document provided."})

    headers = {
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
        "Linkedin-Version": "202610",
        "X-Restli-Protocol-Version": "2.0.0",
    }

    async with httpx.AsyncClient(timeout=60.0) as client:
        # Step 1: Initialize Document Upload
        init_response = await client.post(
            "https://api.linkedin.com/rest/documents?action=initializeUpload",
            headers=headers,
            json={
                "initializeUploadRequest": {
                    "owner": person_urn
                }
            },
        )
        if init_response.status_code not in (200, 201):
            print(f"[LinkedIn Carousel] Init upload failed: {init_response.status_code} {init_response.text}", flush=True)
            return JSONResponse(status_code=502, content={"success": False, "message": "LinkedIn failed to initialize document upload.", "details": init_response.text})

        init_data = init_response.json()
        upload_val = init_data.get("value", {})
        upload_url = upload_val.get("uploadUrl")
        doc_urn = upload_val.get("document")

        if not upload_url or not doc_urn:
            return JSONResponse(status_code=502, content={"success": False, "message": "Malformed upload response from LinkedIn.", "details": init_data})

        # Step 2: Upload Binary PDF
        upload_headers = {
            "Authorization": f"Bearer {access_token}",
            "Content-Type": "application/pdf",
        }
        upload_response = await client.put(upload_url, headers=upload_headers, content=pdf_bytes)
        if upload_response.status_code not in (200, 201):
            print(f"[LinkedIn Carousel] Binary PDF upload failed: {upload_response.status_code} {upload_response.text}", flush=True)
            return JSONResponse(status_code=502, content={"success": False, "message": "Failed to upload document binary to LinkedIn.", "status": upload_response.status_code})

        # Step 3: Create Document Post
        clean_commentary = commentary.strip() if commentary else title
        post_payload = {
            "author": person_urn,
            "commentary": clean_commentary,
            "visibility": "PUBLIC",
            "distribution": {
                "feedDistribution": "MAIN_FEED",
                "targetEntities": [],
                "thirdPartyDistributionChannels": []
            },
            "content": {
                "media": {
                    "id": doc_urn,
                    "title": title[:200]
                }
            },
            "lifecycleState": "PUBLISHED"
        }

        post_response = await client.post(
            "https://api.linkedin.com/rest/posts",
            headers=headers,
            json=post_payload,
        )

        if post_response.status_code not in (200, 201):
            print(f"[LinkedIn Carousel] Create post failed: {post_response.status_code} {post_response.text}", flush=True)
            return JSONResponse(status_code=502, content={"success": False, "message": "Failed to publish carousel post to LinkedIn feed.", "status": post_response.status_code, "details": post_response.text})

        post_urn = post_response.headers.get("x-restli-id", "")
        print(f"[LinkedIn Carousel] Successfully published carousel! Post URN: {post_urn}", flush=True)
        return {"success": True, "message": "Entire carousel published to LinkedIn successfully!", "post_urn": post_urn}



class LinkedInCopyRequest(BaseModel):
    topic: str
    panels: list = []
    target_language: Optional[str] = "English"
    target_code: Optional[str] = "en"

@app.post("/generate-linkedin-copy")
def generate_linkedin_copy(request: LinkedInCopyRequest):
    topic = request.topic
    panel_texts = "\n".join([f"Step {p.get('panel_number', i+1)}: {p.get('caption', '')}" for i, p in enumerate(request.panels)])
    
    prompt = f"""You are a top-tier educational LinkedIn creator.
Write a high-converting, viral LinkedIn post hook, key takeaways, and call-to-action for an illustrated carousel about:
TOPIC: {topic}

PANEL STEPS:
{panel_texts}

REQUIREMENTS:
1. Hook: Engaging 1-2 sentence opening hook that stops the scroll.
2. Bullets: 3 concise, punchy bullet points summarizing the 3 steps with an emoji each.
3. CTA: Friendly call to action telling the reader to swipe through the carousel PDF and save the post.
4. Hashtags: 4-5 relevant industry/topic hashtags (including #ExplainIT).
{f"5. Write the hook, takeaways and CTA in {request.target_language} (language code: {request.target_code}). Hashtags may stay in English." if request.target_language and request.target_language.lower() != "english" else ""}

Return ONLY valid JSON in this exact structure:
{{
  "hook": "Ever wondered how ...? Here is the 3-step visual breakdown: 👇",
  "takeaways": [
    "🔍 Step 1: ...",
    "⚙️ Step 2: ...",
    "✅ Step 3: ..."
  ],
  "cta": "Swipe through the carousel above 👆 for the full visual story! Save this post 📌 so you don't lose it.",
  "hashtags": ["#ExplainIT", "#VisualLearning", "#TechExplainer"]
}}
"""
    try:
        response = invoke_llm_with_retry(prompt)
        data = parse_llm_json(response.content)
        if not isinstance(data, dict) or not data.get("hook"):
            raise ValueError("LLM reply is missing the 'hook' field")
        return data
    except Exception as e:
        print(f"[LinkedIn Copy] Generation failed: {e}", flush=True)
        raise HTTPException(status_code=503, detail="Could not generate the LinkedIn post copy right now. Please try again.")


class PanelQuestionRequest(BaseModel):
    topic: str
    panel_number: int
    panel_caption: str
    question: str
    conversation_history: Optional[List[Dict[str, str]]] = []
    style: Optional[str] = "comic"
    target_language: Optional[str] = "English"
    target_code: Optional[str] = "en"


@app.post("/ask-panel")
def ask_panel(request: PanelQuestionRequest):
    topic = request.topic.strip()
    panel_number = request.panel_number
    panel_caption = request.panel_caption.strip()
    question = request.question.strip()

    # Use the same grounding as /generate (cached per topic), plus any uploaded-document
    # chunks that match this specific question.
    context_parts = []
    grounding = fetch_universal_grounding(topic)
    if grounding.get("source_type") in VERIFIED_SOURCE_TYPES:
        context_parts.append(grounding["context"])
    try:
        vector_store = get_vector_store()
        if vector_store is not None:
            results = vector_store.similarity_search_with_score(f"{topic} {panel_caption} {question}", k=3)
            context_parts += [doc.page_content for doc, score in results
                              if score <= GROUNDING_THRESHOLD and doc.page_content not in grounding["context"]]
    except Exception as e:
        print(f"[AskPanel] Vector lookup skipped: {e}", flush=True)
    grounded_context = "\n---\n".join(context_parts)

    # Format previous conversation turns if provided
    formatted_history = ""
    if request.conversation_history:
        history_lines = []
        for turn in request.conversation_history[-4:]:
            role = "Learner" if turn.get("role") == "user" else "Tutor"
            history_lines.append(f"{role}: {turn.get('content', '')}")
        formatted_history = "PREVIOUS CONVERSATION ON THIS STEP:\n" + "\n".join(history_lines) + "\n\n"

    source_knowledge_text = f"VERIFIED SOURCE KNOWLEDGE:\n{grounded_context}\n\n" if grounded_context else ""

    prompt = f"""You are ExplainIT's interactive AI Tutor — a charismatic, insightful educator who explains concepts with pristine clarity, intuitive metaphors, and intellectual depth.

The learner is inspecting Step {panel_number} of a 3-part visual explainer on "{topic}".
CURRENT STEP {panel_number}: "{panel_caption}"

{formatted_history}{source_knowledge_text}LEARNER QUESTION:
"{question}"

TUTOR GUIDELINES:
1. Specifically anchor your answer in Step {panel_number}: explain what is physically, algorithmically, or historically occurring at this exact stage and why it matters.
2. Tone & Vocabulary: Explain with crystal clarity, intuitive everyday metaphors, and clear mechanics that curious learners and professionals can easily grasp.
3. Formatting:
   - Provide a direct, compelling response in 2-3 concise paragraphs.
   - Use bold highlights for core mechanisms or terms.
   - Include a concrete everyday or industry application ("🔍 In Action:" or "💡 Intuition:").
   - Highlight any common pitfall or misconception if relevant.
4. Suggest 2 to 3 short, curiosity-sparking follow-up questions tailored to this specific step that the user might want to click next.
{f"5. IMPORTANT: Write your entire answer and all follow-up questions in {request.target_language} (language code: {request.target_code})." if request.target_language and request.target_language.lower() != "english" else ""}

Return ONLY a valid JSON object with no markdown code fences and no extra text:
{{
  "answer": "Your structured, engaging explanation formatted with clean markdown.",
  "suggested_followups": [
    "Short relevant follow-up 1?",
    "Short relevant follow-up 2?"
  ]
}}
"""
    try:
        response = invoke_llm_with_retry(prompt)
        data = parse_llm_json(response.content)
        answer = str(data.get("answer", "")).strip()
        if not answer:
            raise ValueError("LLM reply has an empty answer")
        followups = data.get("suggested_followups") or data.get("followups") or [
            "Can you give me an everyday real-world example of this?",
            "What is the most common misconception about this step?",
            "How does this mechanism connect to the final outcome?"
        ]
        return {
            "success": True,
            "answer": answer,
            "suggested_followups": followups
        }
    except Exception as e:
        print(f"[AskPanel] Tutor answer failed: {e}", flush=True)
        return JSONResponse(status_code=503, content={
            "success": False,
            "error": "The tutor couldn't answer right now. Please try again in a moment."
        })


MAX_UPLOAD_SIZE = 15 * 1024 * 1024  # 15MB maximum safety boundary

@app.post("/upload-source")
async def upload_source(file: UploadFile = File(...)):
    filename = file.filename or ""
    if not filename.lower().endswith((".txt", ".pdf")):
        return {"success": False, "message": "Only .txt and .pdf files are supported."}

    try:
        file_bytes = await read_upload_limited(file, MAX_UPLOAD_SIZE)
    except HTTPException:
        return {"success": False, "message": "File exceeds maximum size limit (15MB). Please upload a smaller document."}

    try:
        embeddings = await asyncio.to_thread(get_embeddings)
    except Exception as e:
        print(f"[Upload] Embedding model unavailable: {e}", flush=True)
        return {"success": False, "message": "The embedding model could not be loaded. The first upload needs internet access to download it from Hugging Face."}

    try:
        # One upload at a time: each upload replaces the single active document.
        async with _upload_lock:
            # Text extraction and embedding are CPU-heavy, so run them off the event loop.
            text = await asyncio.to_thread(extract_text_from_file, filename, file_bytes)
            num_chunks, store = await asyncio.to_thread(build_vector_store, text, embeddings, FAISS_INDEX_DIR)
            set_vector_store(store)
            # Topics grounded before this upload must be re-checked against the new document.
            TOPIC_GROUNDING_CACHE.clear()
    except ValueError as e:
        return {"success": False, "message": str(e)}
    except Exception as e:
        print(f"[Upload] Failed to process '{filename}': {e}", flush=True)
        return {"success": False, "message": "Something went wrong processing this file. Please try another document."}

    return {
        "success": True,
        "filename": filename,
        "chunks_created": num_chunks,
        "message": f"'{filename}' is now the active source document."
    }


class GroundingLRUCache:
    """
    Thread-safe Least Recently Used (LRU) Cache with capacity limit and TTL expiration.
    Eliminates unbounded memory leaks while maintaining high-speed cache hits.
    """
    def __init__(self, capacity: int = 250, ttl_seconds: int = 86400):
        self.capacity = capacity
        self.ttl = ttl_seconds
        self._cache = OrderedDict()
        self._lock = threading.Lock()

    def get(self, key: str) -> Optional[Dict[str, Any]]:
        with self._lock:
            if key not in self._cache:
                return None
            data, timestamp = self._cache[key]
            if time.time() - timestamp > self.ttl:
                del self._cache[key]
                return None
            self._cache.move_to_end(key)
            return data

    def set(self, key: str, value: Dict[str, Any]):
        with self._lock:
            if key in self._cache:
                self._cache.move_to_end(key)
            self._cache[key] = (value, time.time())
            while len(self._cache) > self.capacity:
                self._cache.popitem(last=False)

    def clear(self):
        with self._lock:
            self._cache.clear()

    def __contains__(self, key: str) -> bool:
        return self.get(key) is not None

    def size(self) -> int:
        with self._lock:
            return len(self._cache)

TOPIC_GROUNDING_CACHE = GroundingLRUCache(capacity=250, ttl_seconds=86400)


def fetch_universal_grounding(topic: str) -> Dict[str, Any]:
    """
    Finds source material for a topic, in this order:
    1. The uploaded document (in-memory FAISS index), if a chunk is close enough.
    2. Wikipedia (search + intro extract).
    3. An LLM-written summary. This is NOT a verified source: source_type is
       "scientific_synthesis" and the UI must not label it as verified.
    Results from 1-3 are cached per topic so /generate, /generate-quiz and /ask-panel
    share the same context; the cache is cleared whenever a new document is uploaded.
    If everything fails, a minimal stub is returned and NOT cached.
    """
    clean_topic = topic.strip()
    cache_key = clean_topic.lower()
    cached = TOPIC_GROUNDING_CACHE.get(cache_key)
    if cached is not None:
        return cached

    # Step 1: Uploaded document
    try:
        vector_store = get_vector_store()
        if vector_store is not None:
            report_progress("checking", source="notes")
            results_with_scores = vector_store.similarity_search_with_score(clean_topic, k=4)
            if results_with_scores and results_with_scores[0][1] <= GROUNDING_THRESHOLD:
                grounded_context = "\n\n".join([doc.page_content for doc, score in results_with_scores])
                res = {
                    "context": grounded_context,
                    "source_title": "Uploaded Document",
                    "source_url": "",
                    "source_type": "local_document",
                    "citation_label": "Your Uploaded Document"
                }
                TOPIC_GROUNDING_CACHE.set(cache_key, res)
                return res
    except Exception as e:
        print(f"[Universal Grounding] Local FAISS index check skipped: {e}", flush=True)

    # Step 2: Wikipedia
    try:
        report_progress("checking", source="wikipedia")
        print(f"[Universal Grounding] Querying Wikipedia for '{clean_topic}'...", flush=True)
        headers = {"User-Agent": wikipedia_user_agent()}
        search_url = f"https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch={urllib.parse.quote(clean_topic)}&utf8=&format=json&srlimit=1"
        with urllib.request.urlopen(urllib.request.Request(search_url, headers=headers), timeout=6) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            results = data.get("query", {}).get("search", [])

        if results:
            page_title = results[0]["title"]
            extract_url = f"https://en.wikipedia.org/w/api.php?action=query&prop=extracts|info&inprop=url&explaintext=1&exintro=1&titles={urllib.parse.quote(page_title)}&format=json"
            with urllib.request.urlopen(urllib.request.Request(extract_url, headers=headers), timeout=6) as resp2:
                page_data = json.loads(resp2.read().decode("utf-8"))
                pages = page_data.get("query", {}).get("pages", {})
                for pdata in pages.values():
                    extract_text = pdata.get("extract", "").strip()
                    canonical_url = pdata.get("fullurl") or f"https://en.wikipedia.org/wiki/{urllib.parse.quote(page_title.replace(' ', '_'))}"
                    if extract_text and len(extract_text) > 80:
                        res = {
                            "context": extract_text,
                            "source_title": f"Wikipedia: {page_title}",
                            "source_url": canonical_url,
                            "source_type": "wikipedia",
                            "citation_label": f"Wikipedia — {page_title}"
                        }
                        print(f"[Universal Grounding] Grounded '{clean_topic}' via {page_title} ({len(extract_text)} chars).", flush=True)
                        TOPIC_GROUNDING_CACHE.set(cache_key, res)
                        return res
    except Exception as e:
        print(f"[Universal Grounding] Wikipedia query failed: {e}", flush=True)

    # Step 3: LLM-written summary (not a verified source)
    try:
        report_progress("checking", source="summary")
        print(f"[Universal Grounding] No source found; asking the LLM for a summary of '{clean_topic}'...", flush=True)
        summary_prompt = f"""Provide an accurate, objective, encyclopedic factual summary of the core principles, verified mechanism, and foundational facts of:
TOPIC: {clean_topic}

Write 3 concise factual paragraphs explaining what it is, how it operates mechanically, and its key application. No conversational fluff."""
        llm_resp = invoke_llm_with_retry(summary_prompt)
        text_content = llm_resp.content
        if isinstance(text_content, list):
            text_content = "".join([b["text"] for b in text_content if isinstance(b, dict) and b.get("type") == "text"])
        res = {
            "context": str(text_content).strip(),
            "source_title": f"AI-generated summary: {clean_topic}",
            "source_url": "",
            "source_type": "scientific_synthesis",
            "citation_label": "AI-Generated Summary (no external source)"
        }
        TOPIC_GROUNDING_CACHE.set(cache_key, res)
        return res
    except Exception as e:
        print(f"[Universal Grounding] LLM summary failed: {e}", flush=True)
        # Not cached, so the next request retries the real sources.
        return {
            "context": f"No source material could be retrieved for {clean_topic}. Explain it from general knowledge and keep claims conservative.",
            "source_title": clean_topic,
            "source_url": "",
            "source_type": "fallback",
            "citation_label": "No source available"
        }

def _request_style(request: "TopicRequest") -> str:
    style = (request.style or "comic").lower().strip()
    return style if style in STYLE_CONFIGS else "comic"


def _request_base_url(http_req: Optional[Request]) -> str:
    return str(http_req.base_url).rstrip('/') if http_req else "http://localhost:8000"


@app.post("/generate")
def generate_comic(request: TopicRequest, http_req: Request = None):
    return build_comic(request.topic, _request_style(request), _request_base_url(http_req))


GENERATE_STREAM_ERROR = "Something went wrong while making the explainer. Please try again."


@app.post("/generate-stream")
def generate_comic_stream(request: TopicRequest, http_req: Request = None):
    """
    Same work as /generate, streamed as newline-delimited JSON so the UI can show
    real progress. Each line is one event with a "stage":
      grounding | checking {source} | source {source_type, citation_label}
      | script | drawing {total} | panel {done, total}
    and the last line is either {"stage": "done", "result": <the /generate body>}
    or {"stage": "error", "status": <HTTP code>, "detail": <message>}.
    """
    topic = request.topic
    style = _request_style(request)
    base_url = _request_base_url(http_req)
    events: "queue.Queue[Optional[dict]]" = queue.Queue()

    def worker():
        _PROGRESS.fn = events.put
        try:
            events.put({"stage": "done", "result": build_comic(topic, style, base_url)})
        except HTTPException as e:
            events.put({"stage": "error", "status": e.status_code, "detail": e.detail})
        except Exception as e:
            print(f"[Generate] Unexpected error in streamed generation: {e}", flush=True)
            events.put({"stage": "error", "status": 500, "detail": GENERATE_STREAM_ERROR})
        finally:
            _PROGRESS.fn = None
            events.put(None)

    threading.Thread(target=worker, daemon=True).start()

    def stream():
        while True:
            event = events.get()
            if event is None:
                return
            yield json.dumps(event) + "\n"

    return StreamingResponse(
        stream(),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def build_comic(topic: str, style: str, base_url: str) -> Dict[str, Any]:
    """Grounds the topic, writes the 3-panel script and draws the panels."""
    # Find source material: uploaded document, then Wikipedia, then an LLM summary
    report_progress("grounding")
    grounding_data = fetch_universal_grounding(topic)
    grounded_context = grounding_data["context"]
    report_progress(
        "source",
        source_type=grounding_data.get("source_type", "fallback"),
        citation_label=grounding_data.get("citation_label", ""),
    )

    prompt = f"""You write friendly 3-panel comic explainers that anyone can understand.
Write the script for a short comic that explains: \"{topic}\".

CONTEXT (your only source of facts):
{grounded_context}

RULES
1. Facts: use ONLY facts supported by the context above. Do not invent numbers, names or dates.
2. Story in 3 steps:
   - Panel 1: what it is, or the starting point / question.
   - Panel 2: how it works (the key mechanism or action).
   - Panel 3: the result, or why it matters.
3. Plain words: write for a curious 12-year-old. Short sentences, everyday words, a friendly tone. If a technical word is really needed, explain it in the same sentence (e.g. "chromatophores, tiny colour bags in its skin"). No jargon, no harsh, scary or dramatic words.
4. A comic needs pictures: for each panel describe one concrete, easy-to-draw scene that shows the idea happening (things, actions, a simple comparison), and a short line the character says.
5. One main character for all 3 panels: the subject itself drawn as a cute cartoon (for animals, objects, planets...), or a friendly guide character when the subject can't have a face. Describe its look in one line (shape, colours, one accessory) so an artist can draw it the same way every time.

Return ONLY valid JSON, no markdown and no code fences, exactly in this shape:
{{
  "hero": "one-line look of the main character",
  "panels": [
    {{
      "panel_number": 1,
      "title": "2-4 word title",
      "caption": "1-2 short, plain sentences explaining this step.",
      "scene": "one sentence: what the picture shows",
      "speech": "what the character says, max 8 simple words"
    }}
  ]
}}
"""
    report_progress("script")
    try:
        response = invoke_llm_with_retry(prompt)
    except Exception as e:
        print(f"[Generate] Script generation failed after retries: {e}", flush=True)
        raise HTTPException(status_code=503, detail="The AI service is busy right now. Please try again in a few moments.")

    try:
        script = parse_llm_json(response.content)
        panels = script.get("panels") if isinstance(script, dict) else None
        if not isinstance(panels, list) or not panels:
            raise ValueError("no 'panels' list in reply")
        panels = [p for p in panels if isinstance(p, dict) and str(p.get("caption", "")).strip()][:3]
        if len(panels) < 3:
            raise ValueError(f"expected 3 panels with captions, got {len(panels)}")
        for i, panel in enumerate(panels, start=1):
            panel["panel_number"] = i
            panel.pop("image_prompt", None)
            for field in ("title", "scene", "speech"):
                value = panel.get(field)
                panel[field] = str(value).strip()[:300] if isinstance(value, (str, int, float)) else ""
        hero = str(script.get("hero") or "").strip()[:300]
        script = {"panels": panels}
    except (ValueError, json.JSONDecodeError) as e:
        print(f"[Generate] Could not parse the script from the LLM: {e}", flush=True)
        raise HTTPException(status_code=502, detail="The AI returned an unusable explainer. Please try again.")

    os.makedirs("data/images", exist_ok=True)
    threading.Thread(target=cleanup_old_images, args=("data/images",), daemon=True).start()
    gen_id = f"{int(time.time())}_{uuid.uuid4().hex[:6]}"

    def process_panel(panel):
        panel_num = panel.get("panel_number", 1)
        caption = panel.get("caption", "")
        cache_buster = int(time.time() * 1000)
        svg_filename = f"{gen_id}_panel_{panel_num}.svg"
        png_filename = f"{gen_id}_panel_{panel_num}.png"
        svg_path = f"data/images/{svg_filename}"
        png_path = f"data/images/{png_filename}"

        try:
            print(f"[Generate] Drawing panel {panel_num} (session: {gen_id}, style: {style})...", flush=True)
            generate_topic_svg(topic, panel, svg_path, style=style, hero=hero)
        except Exception as e:
            print(f"[Generate] Emergency fallback in process_panel for panel {panel_num}: {e}", flush=True)
            with open(svg_path, "w", encoding="utf-8") as f:
                f.write(finish_svg_safely(build_fallback_svg(topic, panel_num, caption, style=style), panel, style))
        # The browser shows the animated SVG. The PNG is the still version: used when
        # animation is switched off, for canvas exports and for LinkedIn (where it is
        # re-created on demand), so a failure here is logged but not fatal.
        png_ok = convert_svg_to_png(svg_path, png_path)

        panel["image_url"] = f"{base_url}/images/{svg_filename}?t={cache_buster}"
        if png_ok:
            panel["static_image_url"] = f"{base_url}/images/{png_filename}?t={cache_buster}"
        # The drawing plan is only for the illustrator
        panel.pop("scene", None)
        panel.pop("speech", None)
        return panel

    print(f"[Generate] Generating visuals for {len(script['panels'])} panels in parallel...", flush=True)
    failed = 0
    total = len(script["panels"])
    report_progress("drawing", total=total)
    with ThreadPoolExecutor(max_workers=3) as executor:
        futures = [executor.submit(process_panel, panel) for panel in script["panels"]]
        for done, future in enumerate(as_completed(futures), start=1):
            try:
                future.result()
            except Exception as e:
                failed += 1
                print(f"[Generate] Worker error: {e}", flush=True)
            report_progress("panel", done=done, total=total)
    if failed or any("image_url" not in p for p in script["panels"]):
        raise HTTPException(status_code=500, detail="Could not create the panel images. Please try again.")

    print(f"[Generate] All {len(script['panels'])} panels generated.", flush=True)
    source_type = grounding_data.get("source_type", "fallback")
    # Only content backed by the uploaded document or Wikipedia counts as grounded.
    script["grounded"] = source_type in VERIFIED_SOURCE_TYPES
    script["style"] = style
    script["source_citation"] = {
        "title": grounding_data.get("source_title", topic),
        "url": grounding_data.get("source_url", ""),
        "source_type": source_type,
        "citation_label": grounding_data.get("citation_label", "")
    }
    return script


class QuizRequest(BaseModel):
    topic: str
    target_language: Optional[str] = "English"
    target_code: Optional[str] = "en"

@app.post("/generate-quiz")
def generate_quiz(request: QuizRequest):
    topic = request.topic
    target_language = request.target_language or "English"
    target_code = request.target_code or "en"

    # Universal Grounding: Uses cached or live encyclopedic facts
    grounding_data = fetch_universal_grounding(topic)
    grounded_context = grounding_data["context"]

    lang_instruction = ""
    if target_language.lower() != "english":
        lang_instruction = f"\nIMPORTANT: Write all questions, options, and explanations in {target_language} (language code: {target_code}). Ensure natural phrasing and accurate terminology."

    prompt = f"""You are an expert educator. Create a 3-question multiple-choice quiz about \"{topic}\" based ONLY on this context:
{grounded_context}
{lang_instruction}

Create balanced questions testing conceptual comprehension, core mechanics, and key principles.

Return ONLY valid JSON in this exact format:
{{
  "questions": [
    {{
      "question": "What is...?",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "correct_index": 0,
      "explanation": "Short explanation of why the correct option is the answer."
    }}
  ]
}}
"""
    try:
        response = invoke_llm_with_retry(prompt)
    except Exception as e:
        print(f"Failed to generate quiz after retries: {e}")
        raise HTTPException(
            status_code=503,
            detail="The AI service is experiencing high traffic spikes right now. Please try again in a few moments."
        )
    raw_output = response.content

    if isinstance(raw_output, list):
        raw_output = "".join(block["text"] for block in raw_output if isinstance(block, dict) and block.get("type") == "text")

    try:
        quiz_data = json.loads(raw_output)
    except json.JSONDecodeError:
        cleaned = raw_output.strip().strip("```json").strip("```").strip()
        try:
            quiz_data = json.loads(cleaned)
        except json.JSONDecodeError:
            raise HTTPException(status_code=500, detail="Failed to parse quiz JSON from LLM.")

    return quiz_data

class TranslatePanelItem(BaseModel):
    panel_number: int
    caption: str
    title: Optional[str] = None

class TranslateComicRequest(BaseModel):
    panels: List[TranslatePanelItem]
    target_language: str
    target_code: str

@app.post("/translate-comic")
def translate_comic(request: TranslateComicRequest):
    """
    Translates comic captions and titles into any target language in a single,
    lightning-fast LLM invocation while preserving scientific depth and comic tone.
    """
    if not request.panels:
        raise HTTPException(status_code=400, detail="No panels provided for translation.")

    panels_payload = [
        {"panel_number": p.panel_number, "caption": p.caption, "title": p.title or ""}
        for p in request.panels
    ]

    prompt = f"""You are a master polyglot translator and educational science communicator.
Translate the following comic panels into {request.target_language} (language code: {request.target_code}).

Instructions:
1. Preserve technical accuracy, scientific clarity, and lively educational storytelling.
2. Keep sentences punchy, natural, and formatted properly for comic captions.
3. If technical terms have standard expressions in {request.target_language}, use them; otherwise, provide the recognized term.
4. Translate all provided panels.

Panels to translate:
{json.dumps(panels_payload, ensure_ascii=False, indent=2)}

Return ONLY valid JSON in this exact structure:
{{
  "translated_panels": [
    {{
      "panel_number": 1,
      "caption": "Translated caption here...",
      "title": "Translated title here..."
    }}
  ]
}}
"""
    try:
        response = invoke_llm_with_retry(prompt)
    except Exception as e:
        print(f"Failed to translate comic after retries: {e}", flush=True)
        raise HTTPException(
            status_code=503,
            detail=f"Translation service temporarily unavailable: {str(e)}"
        )

    raw_output = response.content
    if isinstance(raw_output, list):
        raw_output = "".join(block["text"] for block in raw_output if isinstance(block, dict) and block.get("type") == "text")

    try:
        data = json.loads(raw_output)
    except json.JSONDecodeError:
        cleaned = raw_output.strip().strip("```json").strip("```").strip()
        try:
            data = json.loads(cleaned)
        except json.JSONDecodeError:
            raise HTTPException(status_code=500, detail="Failed to parse translated comic JSON from LLM.")

    return {
        "target_code": request.target_code,
        "target_language": request.target_language,
        "translated_panels": data.get("translated_panels", [])
    }

class QuizQuestionItem(BaseModel):
    question: str
    options: List[str]
    correct_index: int
    explanation: str

class TranslateQuizRequest(BaseModel):
    questions: List[QuizQuestionItem]
    target_language: str
    target_code: str

@app.post("/translate-quiz")
def translate_quiz(request: TranslateQuizRequest):
    """
    Translates quiz questions, multiple-choice options, and explanations into any target language
    while strictly preserving the options order and correct_index for 100% quiz integrity.
    """
    if not request.questions:
        raise HTTPException(status_code=400, detail="No questions provided for translation.")

    payload = [
        {
            "question": q.question,
            "options": q.options,
            "correct_index": q.correct_index,
            "explanation": q.explanation
        }
        for q in request.questions
    ]

    prompt = f"""You are a master polyglot translator and science educator.
Translate the following multiple-choice quiz questions into {request.target_language} (language code: {request.target_code}).

Instructions:
1. Preserve scientific depth, clarity, and question rigor.
2. Keep the EXACT SAME order of options so correct_index remains accurate!
3. Translate the question, each of the options, and the explanation into {request.target_language}.

Quiz payload:
{json.dumps(payload, ensure_ascii=False, indent=2)}

Return ONLY valid JSON in this exact structure:
{{
  "translated_questions": [
    {{
      "question": "Translated question here...",
      "options": ["Option 1", "Option 2", "Option 3", "Option 4"],
      "correct_index": 0,
      "explanation": "Translated explanation here..."
    }}
  ]
}}
"""
    try:
        response = invoke_llm_with_retry(prompt)
    except Exception as e:
        print(f"Failed to translate quiz after retries: {e}", flush=True)
        raise HTTPException(
            status_code=503,
            detail=f"Quiz translation service temporarily unavailable: {str(e)}"
        )

    raw_output = response.content
    if isinstance(raw_output, list):
        raw_output = "".join(block["text"] for block in raw_output if isinstance(block, dict) and block.get("type") == "text")

    try:
        data = json.loads(raw_output)
    except json.JSONDecodeError:
        cleaned = raw_output.strip().strip("```json").strip("```").strip()
        try:
            data = json.loads(cleaned)
        except json.JSONDecodeError:
            raise HTTPException(status_code=500, detail="Failed to parse translated quiz JSON from LLM.")

    return {
        "target_code": request.target_code,
        "target_language": request.target_language,
        "translated_questions": data.get("translated_questions", [])
    }

