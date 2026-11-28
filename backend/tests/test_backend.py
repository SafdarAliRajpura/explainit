"""Offline tests for the ExplainIT backend. No network, no Gemini, no model downloads."""
import json
import os
import time
import xml.etree.ElementTree as ET
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from langchain_core.embeddings import DeterministicFakeEmbedding

import ingest
import main

CLIENT_HEADER = {main.CLIENT_HEADER_NAME: main.CLIENT_HEADER_VALUE}
FAKE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"><rect width="800" height="800" fill="#000"/></svg>'


@pytest.fixture
def client():
    return TestClient(main.app)


@pytest.fixture(autouse=True)
def isolate_state(monkeypatch):
    """Each test starts with an empty grounding cache and no LinkedIn connection."""
    main.TOPIC_GROUNDING_CACHE.clear()
    monkeypatch.setattr(main, "linkedin_session", {"access_token": None, "person_urn": None, "name": None})
    monkeypatch.setattr(main, "save_linkedin_session", lambda data: None)
    yield
    main.TOPIC_GROUNDING_CACHE.clear()


def fake_llm(script=None, fail=False):
    """Returns a stand-in for invoke_llm_with_retry that answers script and SVG prompts."""
    def invoke(prompt, *args, **kwargs):
        if fail:
            raise RuntimeError("LLM unavailable")
        if "Return ONLY raw valid XML" in prompt:
            return SimpleNamespace(content=FAKE_SVG)
        return SimpleNamespace(content=script)
    return invoke


THREE_PANELS = json.dumps({"panels": [
    {"panel_number": 1, "caption": "Two networks compete."},
    {"panel_number": 2, "caption": "The generator learns from feedback."},
    {"panel_number": 3, "caption": "Fakes become realistic."},
]})


# ── SVG safety ───────────────────────────────────────────────────────────────

def test_sanitizer_removes_active_content_but_keeps_local_refs():
    raw = (
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" onload="alert(1)">'
        '<defs><linearGradient id="g"/></defs>'
        '<style>@import url(http://evil/x.css); .a{fill:url(#g)} .b{background:url(http://evil/p.png)}</style>'
        '<script>alert(1)</script><foreignObject><p>x</p></foreignObject>'
        '<rect fill="url(#g)" onclick="x()"/><a href="javascript:alert(1)"><text>hi</text></a>'
        '<use xlink:href="#g"/><image href="http://evil/i.png"/></svg>'
    )
    out = main.sanitize_and_validate_svg(raw, "t", 1, "c")
    ET.fromstring(out)
    for bad in ("script", "foreignObject", "onload", "onclick", "javascript:", "http://evil", "@import"):
        assert bad not in out
    assert 'fill="url(#g)"' in out and 'xlink:href="#g"' in out and ".a{fill:url(#g)}" in out


def test_fallback_svg_is_valid_xml_with_special_characters():
    caption = "R&D " * 30 + "<b>tags</b> & more"
    for style in main.STYLE_CONFIGS:
        ET.fromstring(main.build_fallback_svg("A & B <test>", 2, caption, style=style))


def test_images_are_served_with_restrictive_csp(client):
    path = "data/images/test_csp_check.svg"
    with open(path, "w") as f:
        f.write(FAKE_SVG)
    try:
        r = client.get("/images/test_csp_check.svg")
        assert r.status_code == 200
        assert "default-src 'none'" in r.headers["content-security-policy"]
        assert r.headers["x-content-type-options"] == "nosniff"
    finally:
        os.remove(path)


def test_parse_llm_json_handles_fences_and_text():
    assert main.parse_llm_json('```json\n{"a": 1}\n```') == {"a": 1}
    assert main.parse_llm_json('Sure! {"a": 2} hope that helps') == {"a": 2}
    assert main.parse_llm_json([{"type": "text", "text": '{"a": 3}'}]) == {"a": 3}


# ── LinkedIn: CSRF, OAuth state, image handling ──────────────────────────────

def connect(monkeypatch, expires_at=None):
    monkeypatch.setattr(main, "linkedin_session", {
        "access_token": "tok", "person_urn": "urn:li:person:x", "name": "Test", "expires_at": expires_at,
    })


def test_post_panel_requires_client_header(client, monkeypatch):
    connect(monkeypatch)
    r = client.post("/linkedin/post-panel", json={"panel_number": 1, "caption": "x"})
    assert r.status_code == 403
    # A cross-site HTML form can only send query/form data, which is rejected too.
    r = client.post("/linkedin/post-panel?panel_number=1&caption=spam")
    assert r.status_code in (403, 422)


def test_post_carousel_requires_client_header(client, monkeypatch):
    connect(monkeypatch)
    r = client.post("/linkedin/post-carousel", files={"file": ("c.pdf", b"%PDF" + b"0" * 200, "application/pdf")})
    assert r.status_code == 403


def test_post_panel_not_connected(client):
    r = client.post("/linkedin/post-panel", json={"panel_number": 1, "caption": "x", "image_filename": "1_abcdef_panel_1.svg"}, headers=CLIENT_HEADER)
    assert r.status_code == 401


def test_post_panel_rejects_bad_or_missing_image(client, monkeypatch):
    connect(monkeypatch)
    for name in (None, "panel_1.svg", "../../main.py", "1_abcdef_panel_9.svg"):
        r = client.post("/linkedin/post-panel", json={"panel_number": 1, "caption": "x", "image_filename": name}, headers=CLIENT_HEADER)
        assert r.status_code == 400, name
    r = client.post("/linkedin/post-panel", json={"panel_number": 1, "caption": "x", "image_filename": "999_abcdef_panel_1.svg"}, headers=CLIENT_HEADER)
    assert r.status_code == 404


def test_expired_linkedin_token_is_not_connected(client, monkeypatch):
    monkeypatch.setattr(main, "LINKEDIN_CLIENT_ID", "id")
    monkeypatch.setattr(main, "LINKEDIN_CLIENT_SECRET", "secret")
    connect(monkeypatch, expires_at=time.time() - 10)
    assert client.get("/auth/linkedin/status").json()["connected"] is False
    connect(monkeypatch, expires_at=time.time() + 3600)
    assert client.get("/auth/linkedin/status").json()["connected"] is True


def test_oauth_login_issues_state_and_callback_checks_it(client, monkeypatch):
    monkeypatch.setattr(main, "LINKEDIN_CLIENT_ID", "id")
    monkeypatch.setattr(main, "LINKEDIN_CLIENT_SECRET", "secret")
    r = client.get("/auth/linkedin/login", follow_redirects=False)
    assert r.status_code in (302, 307)
    state = dict(p.split("=", 1) for p in r.headers["location"].split("?", 1)[1].split("&"))["state"]

    # Unknown state (login CSRF) is refused and nothing is stored.
    r = client.get("/auth/linkedin/callback?code=attacker&state=forged")
    assert r.status_code == 400 and main.linkedin_session["access_token"] is None

    # User pressed "Deny" on LinkedIn: no code, an error instead. No crash.
    r = client.get(f"/auth/linkedin/callback?error=user_cancelled_login&state={state}")
    assert r.status_code == 400 and "Cancelled" in r.text

    # A state can only be used once.
    r = client.get(f"/auth/linkedin/callback?code=abc&state={state}")
    assert r.status_code == 400


# ── /generate honesty and error handling ─────────────────────────────────────

@pytest.mark.parametrize("source_type,expected", [
    ("wikipedia", True), ("local_document", True), ("scientific_synthesis", False), ("fallback", False),
])
def test_generate_only_claims_grounded_for_real_sources(client, monkeypatch, source_type, expected):
    monkeypatch.setattr(main, "fetch_universal_grounding", lambda topic: {
        "context": "ctx", "source_title": "t", "source_url": "", "source_type": source_type, "citation_label": "l",
    })
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm(THREE_PANELS))
    r = client.post("/generate", json={"topic": "How GANs work"})
    assert r.status_code == 200
    data = r.json()
    assert data["grounded"] is expected
    assert data["source_citation"]["source_type"] == source_type
    assert [p["panel_number"] for p in data["panels"]] == [1, 2, 3]
    assert all("_panel_" in p["image_url"] for p in data["panels"])
    assert not os.path.exists("data/images/panel_1.svg")  # no shared "latest" copies


def test_generate_reports_llm_failure_and_bad_json(client, monkeypatch):
    monkeypatch.setattr(main, "fetch_universal_grounding", lambda topic: {"context": "c", "source_type": "wikipedia"})
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm(fail=True))
    assert client.post("/generate", json={"topic": "x"}).status_code == 503
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm("not json at all"))
    assert client.post("/generate", json={"topic": "x"}).status_code == 502
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm('{"panels": [{"caption": "only one"}]}'))
    assert client.post("/generate", json={"topic": "x"}).status_code == 502


def test_generate_uses_requested_style(client, monkeypatch):
    seen = []
    monkeypatch.setattr(main, "fetch_universal_grounding", lambda topic: {"context": "c", "source_type": "wikipedia"})
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm(THREE_PANELS))
    monkeypatch.setattr(main, "generate_topic_svg", lambda topic, n, cap, path, style="comic": (seen.append(style), open(path, "w").write(FAKE_SVG)))
    assert client.post("/generate", json={"topic": "x", "style": "blueprint"}).status_code == 200
    assert seen == ["blueprint"] * 3


# ── Tutor and LinkedIn copy report failures honestly ─────────────────────────

def test_ask_panel_failure_is_not_reported_as_success(client, monkeypatch):
    monkeypatch.setattr(main, "fetch_universal_grounding", lambda topic: {"context": "c", "source_type": "wikipedia"})
    monkeypatch.setattr(main, "get_vector_store", lambda: None)
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm(fail=True))
    r = client.post("/ask-panel", json={"topic": "x", "panel_number": 1, "panel_caption": "c", "question": "why?"})
    assert r.status_code == 503 and r.json()["success"] is False


def test_ask_panel_success(client, monkeypatch):
    monkeypatch.setattr(main, "fetch_universal_grounding", lambda topic: {"context": "c", "source_type": "wikipedia"})
    monkeypatch.setattr(main, "get_vector_store", lambda: None)
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm('```json\n{"answer": "Because.", "suggested_followups": ["a?"]}\n```'))
    r = client.post("/ask-panel", json={"topic": "x", "panel_number": 1, "panel_caption": "c", "question": "why?"})
    assert r.status_code == 200 and r.json() == {"success": True, "answer": "Because.", "suggested_followups": ["a?"]}


def test_linkedin_copy_uses_language_and_reports_failure(client, monkeypatch):
    prompts = []
    def llm(prompt, *a, **k):
        prompts.append(prompt)
        return SimpleNamespace(content='{"hook": "Hola", "takeaways": [], "cta": "", "hashtags": []}')
    monkeypatch.setattr(main, "invoke_llm_with_retry", llm)
    r = client.post("/generate-linkedin-copy", json={"topic": "x", "panels": [], "target_language": "Spanish", "target_code": "es"})
    assert r.status_code == 200 and r.json()["hook"] == "Hola"
    assert "Spanish" in prompts[0]
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm(fail=True))
    assert client.post("/generate-linkedin-copy", json={"topic": "x"}).status_code == 503


# ── Grounding cache and uploads ──────────────────────────────────────────────

def test_failed_grounding_stub_is_not_cached(monkeypatch):
    monkeypatch.setattr(main, "get_vector_store", lambda: None)
    monkeypatch.setattr(main.urllib.request, "urlopen", lambda *a, **k: (_ for _ in ()).throw(OSError("offline")))
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm(fail=True))
    res = main.fetch_universal_grounding("Some Topic")
    assert res["source_type"] == "fallback" and res["source_url"] == ""
    assert main.TOPIC_GROUNDING_CACHE.get("some topic") is None


def test_llm_summary_is_labelled_unverified(monkeypatch):
    monkeypatch.setattr(main, "get_vector_store", lambda: None)
    monkeypatch.setattr(main.urllib.request, "urlopen", lambda *a, **k: (_ for _ in ()).throw(OSError("offline")))
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm("A summary."))
    res = main.fetch_universal_grounding("Some Topic")
    assert res["source_type"] == "scientific_synthesis"
    assert res["source_url"] == "" and "verified" not in res["citation_label"].lower()


def test_upload_replaces_index_and_clears_grounding_cache(client, monkeypatch, tmp_path):
    monkeypatch.setattr(main, "get_embeddings", lambda: DeterministicFakeEmbedding(size=16))
    monkeypatch.setattr(main, "FAISS_INDEX_DIR", str(tmp_path / "faiss_index"))
    monkeypatch.setattr(main, "_vector_store", None)
    main.TOPIC_GROUNDING_CACHE.set("gans", {"context": "old", "source_type": "wikipedia"})

    text = ("Generative adversarial networks pit a generator against a discriminator. " * 20).encode()
    r = client.post("/upload-source", files={"file": ("notes.txt", text, "text/plain")})
    assert r.json()["success"] is True
    assert main.TOPIC_GROUNDING_CACHE.get("gans") is None
    assert main._vector_store is not None
    assert os.path.exists(tmp_path / "faiss_index" / "index.faiss")


def test_upload_rejects_wrong_type_and_oversized_files(client, monkeypatch):
    assert client.post("/upload-source", files={"file": ("x.exe", b"MZ", "application/octet-stream")}).json()["success"] is False
    monkeypatch.setattr(main, "MAX_UPLOAD_SIZE", 1000)
    r = client.post("/upload-source", files={"file": ("big.txt", b"a" * 5000, "text/plain")})
    assert r.json()["success"] is False and "15MB" in r.json()["message"]


def test_build_vector_store_swaps_index_without_leftovers(tmp_path):
    emb = DeterministicFakeEmbedding(size=16)
    target = str(tmp_path / "faiss_index")
    n1, _ = ingest.build_vector_store("first document text. " * 30, emb, target)
    n2, store = ingest.build_vector_store("second, different document. " * 60, emb, target)
    assert n1 >= 1 and n2 >= 1 and store is not None
    assert sorted(os.listdir(tmp_path)) == ["faiss_index"]
    assert sorted(os.listdir(target)) == ["index.faiss", "index.pkl"]
    with pytest.raises(ValueError):
        ingest.build_vector_store("short", emb, target)


def test_upload_explains_missing_embedding_model(client, monkeypatch):
    def broken():
        raise OSError("huggingface.co unreachable")
    monkeypatch.setattr(main, "get_embeddings", broken)
    r = client.post("/upload-source", files={"file": ("notes.txt", b"x" * 500, "text/plain")})
    assert r.json()["success"] is False and "embedding model" in r.json()["message"]
