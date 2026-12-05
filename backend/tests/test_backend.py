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
REAL_INVOKE_ILLUSTRATION = main.invoke_illustration_model  # the autouse fixture stubs it out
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
    # Panel drawings never reach the network in tests
    monkeypatch.setattr(main, "invoke_illustration_model", lambda prompt: SimpleNamespace(content=FAKE_SVG))
    yield
    main.TOPIC_GROUNDING_CACHE.clear()


def fake_llm(script=None, fail=False):
    """Returns a stand-in for invoke_llm_with_retry that answers with `script`."""
    def invoke(prompt, *args, **kwargs):
        if fail:
            raise RuntimeError("LLM unavailable")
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
    monkeypatch.setattr(main, "generate_topic_svg", lambda topic, panel, path, style="comic", hero="": (seen.append(style), open(path, "w").write(FAKE_SVG)))
    assert client.post("/generate", json={"topic": "x", "style": "blueprint"}).status_code == 200
    assert seen == ["blueprint"] * 3


def test_generate_passes_character_and_scene_plan_to_the_illustrator(client, monkeypatch):
    script = json.dumps({"hero": "a cheerful orange octopus", "panels": [
        {"caption": f"Step {i}.", "title": f"T{i}", "scene": f"scene {i}", "speech": f"hi {i}"} for i in (1, 2, 3)
    ]})
    prompts = []
    monkeypatch.setattr(main, "fetch_universal_grounding", lambda topic: {"context": "c", "source_type": "wikipedia"})
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm(script))
    monkeypatch.setattr(main, "invoke_illustration_model", lambda prompt: (prompts.append(prompt), SimpleNamespace(content=FAKE_SVG))[1])
    r = client.post("/generate", json={"topic": "Octopus"})
    assert r.status_code == 200
    assert len(prompts) == 3 and all("a cheerful orange octopus" in p for p in prompts)
    assert any("scene 2" in p and '"hi 2"' in p for p in prompts)
    for panel in r.json()["panels"]:
        assert "scene" not in panel and "speech" not in panel  # drawing plan stays internal
        assert panel["image_url"].split("?")[0].endswith(".svg")
        assert panel["static_image_url"].split("?")[0].endswith(".png")


def read_stream(response):
    return [json.loads(line) for line in response.text.splitlines() if line.strip()]


def test_generate_stream_reports_real_progress_then_the_result(client, monkeypatch):
    monkeypatch.setattr(main, "fetch_universal_grounding", lambda topic: {
        "context": "ctx", "source_title": "Wikipedia: GAN", "source_url": "u",
        "source_type": "wikipedia", "citation_label": "Wikipedia — GAN",
    })
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm(THREE_PANELS))
    r = client.post("/generate-stream", json={"topic": "How GANs work"})
    assert r.status_code == 200
    assert r.headers["content-type"].startswith("application/x-ndjson")
    events = read_stream(r)
    stages = [e["stage"] for e in events]
    assert stages[:4] == ["grounding", "source", "script", "drawing"]
    assert events[1]["source_type"] == "wikipedia"
    assert [e["done"] for e in events if e["stage"] == "panel"] == [1, 2, 3]
    assert stages[-1] == "done"
    result = events[-1]["result"]
    assert result["grounded"] is True
    assert [p["panel_number"] for p in result["panels"]] == [1, 2, 3]


def test_generate_stream_ends_with_an_error_event(client, monkeypatch):
    monkeypatch.setattr(main, "fetch_universal_grounding", lambda topic: {"context": "c", "source_type": "wikipedia"})
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm(fail=True))
    events = read_stream(client.post("/generate-stream", json={"topic": "x"}))
    assert events[-1]["stage"] == "error" and events[-1]["status"] == 503
    assert "busy" in events[-1]["detail"]


def test_grounding_reports_each_source_it_checks(monkeypatch):
    seen = []
    monkeypatch.setattr(main, "get_vector_store", lambda: None)

    def no_network(*args, **kwargs):
        raise OSError("offline")

    monkeypatch.setattr(main.urllib.request, "urlopen", no_network)
    monkeypatch.setattr(main, "invoke_llm_with_retry", fake_llm("A summary."))
    main._PROGRESS.fn = seen.append
    try:
        res = main.fetch_universal_grounding("Something obscure")
    finally:
        main._PROGRESS.fn = None
    assert [e["source"] for e in seen if e["stage"] == "checking"] == ["wikipedia", "summary"]
    assert res["source_type"] == "scientific_synthesis"


def test_illustration_skips_rate_limited_models_for_a_while(monkeypatch):
    calls = []

    class Model:
        def __init__(self, name):
            self.name = name

        def invoke(self, prompt):
            calls.append(self.name)
            if self.name == "first":
                raise RuntimeError("429 RESOURCE_EXHAUSTED")
            return SimpleNamespace(content="ok")

    monkeypatch.setattr(main, "ILLUSTRATION_MODELS", [("first", 10, None), ("second", 10, None)])
    monkeypatch.setattr(main, "_model_cooldown_until", {})
    monkeypatch.setattr(main, "_get_chat_model", lambda name, **kw: Model(name))
    assert REAL_INVOKE_ILLUSTRATION("p").content == "ok"
    assert REAL_INVOKE_ILLUSTRATION("p").content == "ok"
    assert calls == ["first", "second", "second"]  # the 429'd model is skipped on the next panel
    assert 50 < main._model_cooldown_until["first"] - time.monotonic() <= main.RATE_LIMIT_COOLDOWN_SEC


def test_daily_quota_429_uses_googles_retry_delay(monkeypatch):
    class Model:
        def invoke(self, prompt):
            raise RuntimeError("429 RESOURCE_EXHAUSTED {'retryDelay': '80724s'}")
    monkeypatch.setattr(main, "ILLUSTRATION_MODELS", [("flash", 10, None)])
    monkeypatch.setattr(main, "_model_cooldown_until", {})
    monkeypatch.setattr(main, "_get_chat_model", lambda name, **kw: Model())
    with pytest.raises(RuntimeError):
        REAL_INVOKE_ILLUSTRATION("p")
    assert main._model_cooldown_until["flash"] - time.monotonic() > 5 * 3600  # capped at 6 hours


# ── Panel animation ──────────────────────────────────────────────────────────

def test_animation_wraps_tagged_parts_and_injects_one_stylesheet():
    import panel_art
    raw = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800">'
        '<style>@keyframes x{to{opacity:0}} .q{animation:x 1s;fill:red} .t{font-family:Trebuchet MS}</style>'
        '<defs><pattern id="p"><circle class="a-spin" r="2"/></pattern></defs>'
        '<g class="a-bob hero" transform="translate(300 200)"><circle r="50"/></g>'
        '<text class="a-pop a-shake a-d2" x="10" y="10">POP!</text>'
        '<path class="a-flow" d="M0 0 L10 10"/>'
        '</svg>'
    )
    out = panel_art.add_panel_animation(raw)
    root = ET.fromstring(out)
    ns = "{http://www.w3.org/2000/svg}"
    ours, model_css = root.findall(f"{ns}style")
    assert "@keyframes ex-bob" in ours.text and "prefers-reduced-motion" in ours.text
    # The model's own CSS keeps its fonts and fills but loses its animation
    assert "fill:red" in model_css.text and "font-family:Trebuchet MS" in model_css.text
    assert "@keyframes" not in model_css.text and "animation" not in model_css.text
    # The element keeps its own transform; the animation runs on a wrapper group
    bob = root.find(f"{ns}g[@class='a-bob']")
    assert bob is not None and bob[0].get("transform") == "translate(300 200)" and bob[0].get("class") == "hero"
    # Two motions on one element become nested wrappers sharing the delay
    pop = root.find(f"{ns}g[@class='a-pop a-d2']")
    assert pop is not None and pop[0].get("class") == "a-shake a-d2" and pop[0][0].tag == f"{ns}text"
    # Nothing inside <defs> is animated
    assert root.find(f".//{ns}pattern/{ns}g") is None and root.find(f".//{ns}pattern/{ns}circle").get("class") is None


def test_panel_falls_back_to_an_animated_drawing_when_models_fail(monkeypatch, tmp_path):
    def broken(prompt):
        raise RuntimeError("all models down")
    monkeypatch.setattr(main, "invoke_illustration_model", broken)
    path = tmp_path / "p.svg"
    main.generate_topic_svg("Octopus & friends", {"panel_number": 2, "caption": "R&D <b>" * 20}, str(path))
    out = path.read_text()
    ET.fromstring(out)
    assert "@keyframes" in out and 'class="a-bob"' in out


def test_text_fitting_widens_boxes_and_keeps_text_inside_the_panel():
    import panel_art
    raw = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800">'
        '<g><rect x="300" y="200" width="120" height="60"/>'
        '<text x="360" y="240" font-size="28" text-anchor="middle">Now you see me, now you do not!</text></g>'
        '<g transform="translate(700 400) rotate(-10)"><text x="0" y="0" font-size="60" font-weight="800">WHOOSH!</text></g>'
        '</svg>'
    )
    root = ET.fromstring(panel_art.fit_text_boxes(raw))
    ns = "{http://www.w3.org/2000/svg}"
    rect = root.find(f"{ns}g/{ns}rect")
    text = root.find(f"{ns}g/{ns}text")
    width_needed = panel_art.text_width("Now you see me, now you do not!", 28)
    assert float(rect.get("width")) >= width_needed + 30            # bubble grew to fit
    assert float(rect.get("x")) >= panel_art.EDGE                    # and stays inside
    assert float(rect.get("x")) + float(rect.get("width")) <= 800 - panel_art.EDGE + 1
    assert float(rect.get("x")) < float(text.get("x")) < float(rect.get("x")) + float(rect.get("width"))
    whoosh = root.findall(f"{ns}g")[1].find(f"{ns}text")
    right_edge = 700 + float(whoosh.get("x")) + panel_art.text_width("WHOOSH!", float(whoosh.get("font-size")), bold=True)
    assert right_edge <= 800 - panel_art.EDGE + 1                    # sound word pulled back in


def test_ellipse_bubbles_grow_to_fit_their_text():
    import panel_art
    raw = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"><g>'
        '<ellipse cx="400" cy="400" rx="90" ry="40"/>'
        '<text x="400" y="395" font-size="26" text-anchor="middle"><tspan x="400" dy="0">Let us fan away</tspan>'
        '<tspan x="400" dy="32">the extra water!</tspan></text></g></svg>'
    )
    root = ET.fromstring(panel_art.fit_text_boxes(raw))
    e = root.find(".//{http://www.w3.org/2000/svg}ellipse")
    half_w = panel_art.text_width("the extra water!", 26) / 2
    rx, ry = float(e.get("rx")), float(e.get("ry"))
    assert (half_w / rx) ** 2 + (30 / ry) ** 2 <= 1  # the text block's corners are inside


def test_overflowing_path_bubbles_are_redrawn_as_boxes_that_fit():
    import panel_art
    d = "M-150,-50 C-150,-70 -130,-70 0,-70 C130,-70 150,-70 150,-50 C150,-30 40,-30 40,-30 L20,0 L10,-30 C-130,-30 -150,-30 -150,-50 Z"
    raw = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800"><g transform="translate(400 300)">'
        f'<path d="{d}" transform="translate(4, 4)" fill="#000"/><path d="{d}" fill="#FFF" stroke="#111" stroke-width="4"/>'
        '<text x="0" y="-44" font-size="26" text-anchor="middle"><tspan x="0" dy="0">Let us fan away the</tspan>'
        '<tspan x="0" dy="30">extra water!</tspan></text></g></svg>'
    )
    root = ET.fromstring(panel_art.fit_text_boxes(raw))
    ns = "{http://www.w3.org/2000/svg}"
    rects = [r for r in root.iter(f"{ns}rect") if r.get("rx") == "24"]
    assert len(rects) == 2                                        # bubble and its shadow
    main_box = [r for r in rects if r.get("fill") == "#FFF"][0]
    assert float(main_box.get("width")) >= panel_art.text_width("Let us fan away the", 26) + 30
    assert float(main_box.get("height")) >= 26 + 30
    assert main_box.get("stroke") == "#111"                       # keeps the original look
    assert panel_art.path_bbox(d) == (-150.0, -70.0, 150.0, 0.0)


def test_bubbles_in_the_title_area_move_below_it_with_their_tail():
    import panel_art
    raw = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800">'
        '<g id="bubble"><rect x="200" y="60" width="400" height="80"/><path d="M380 140 L400 180 L420 140"/>'
        '<text x="400" y="110" font-size="26" text-anchor="middle">Hello there</text></g>'
        '<text id="loose" x="60" y="90" font-size="40">ZAP!</text>'
        '</svg>'
    )
    out = panel_art.fit_text_boxes(raw, avoid=(0, 0, 300, 130))
    root = ET.fromstring(out)
    bubble = root.find(".//*[@id='bubble']")
    assert bubble.get("transform", "").startswith("translate(0 ")          # whole bubble, tail included
    assert 60 + float(bubble.get("transform").split()[1].rstrip(")")) >= 130
    assert float(root.find(".//*[@id='loose']").get("y")) - 40 * 0.82 >= 130  # loose text moved down


def test_every_panel_gets_a_title_box_that_fits():
    import panel_art
    out = panel_art.finish_panel_svg(FAKE_SVG, 3, "A really quite long title for a tiny box", "comic", main.STYLE_CONFIGS["comic"])
    root = ET.fromstring(out)
    ns = "{http://www.w3.org/2000/svg}"
    texts = ["".join(t.itertext()) for t in root.iter(f"{ns}text")]
    assert "STEP 3" in texts and any(t.startswith("A really") for t in texts)
    heading = [t for t in root.iter(f"{ns}text") if "".join(t.itertext()).startswith("A really")][0]
    box_width = max(float(r.get("width")) for r in root.iter(f"{ns}rect") if r.get("x") == "24")
    assert panel_art.text_width(heading.text, float(heading.get("font-size")), bold=True) + 40 <= box_width <= 560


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
