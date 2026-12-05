"""
Art direction and animation for the explainer panels.

The LLM draws each panel as an SVG and tags the parts that should move with a
small set of class names (a-bob, a-blink, ...). It never writes CSS itself:
add_panel_animation() injects one fixed stylesheet, so every panel moves in
the same calm, consistent way and the motion can't break the drawing.

The base (un-animated) state of every element is its final, fully visible
pose. That matters because resvg (PNG export for LinkedIn) and canvas
snapshots ignore CSS animation and draw that base state.
"""
import re
import textwrap
import xml.etree.ElementTree as ET

SVG_NS = "http://www.w3.org/2000/svg"

# Motion classes the model may use, with what each one is for (shown in the prompt).
MOTION_CLASSES = {
    "a-bob": "gentle up-and-down float: the main character or a floating object",
    "a-sway": "slow side-to-side lean: plants, flags, a character's body",
    "a-wiggle": "quick small wiggle: arms, tentacles, tails, antennae",
    "a-blink": "eye blink: put on each eye group (white + pupil) of a character",
    "a-pulse": "soft grow-and-shrink: hearts, glowing things, the key object",
    "a-spin": "slow full rotation: gears, wheels, sun rays, planets",
    "a-drift": "slow sideways drift: clouds, fish, small particles",
    "a-rise": "float up and fade: bubbles, steam, sparks",
    "a-twinkle": "twinkle: small stars and sparkles",
    "a-flow": "moving dashes along a line: arrows or paths that show movement or flow (put it on the line path only, not on the arrowhead)",
    "a-pop": "pops in once when the panel opens: the speech bubble, labels, the sound word",
    "a-shake": "short shake every few seconds: the sound word or something surprised",
}
DELAY_CLASSES = ("a-d1", "a-d2", "a-d3")
MAX_ANIMATED_ELEMENTS = 14

# Elements inside these are definitions, not visible scene parts: never animate them.
_NON_RENDERED_CONTAINERS = {"defs", "pattern", "clippath", "mask", "marker", "symbol",
                            "lineargradient", "radialgradient", "filter"}

ANIMATION_CSS = """
.a-bob,.a-sway,.a-wiggle,.a-blink,.a-pulse,.a-spin,.a-drift,.a-rise,.a-twinkle,.a-pop,.a-shake{transform-box:fill-box;transform-origin:center}
.a-flow{stroke-dasharray:14 8}
@media (prefers-reduced-motion:no-preference){
.a-bob{animation:ex-bob 3.2s ease-in-out infinite}
.a-sway{animation:ex-sway 4s ease-in-out infinite}
.a-wiggle{animation:ex-wiggle 1.8s ease-in-out infinite}
.a-blink{animation:ex-blink 4.6s ease-in-out infinite}
.a-pulse{animation:ex-pulse 2.4s ease-in-out infinite}
.a-spin{animation:ex-spin 14s linear infinite}
.a-drift{animation:ex-drift 6s ease-in-out infinite}
.a-rise{animation:ex-rise 3.6s ease-in infinite}
.a-twinkle{animation:ex-twinkle 2.2s ease-in-out infinite}
.a-flow{animation:ex-flow 1.1s linear infinite}
.a-pop{animation:ex-pop .7s cubic-bezier(.34,1.56,.64,1) both}
.a-shake{animation:ex-shake 3s ease-in-out infinite}
.a-d1{animation-delay:.35s}.a-d2{animation-delay:.7s}.a-d3{animation-delay:1.05s}
}
@keyframes ex-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}
@keyframes ex-sway{0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}}
@keyframes ex-wiggle{0%,100%{transform:rotate(-6deg)}50%{transform:rotate(6deg)}}
@keyframes ex-blink{0%,90%,100%{transform:scaleY(1)}94%{transform:scaleY(.1)}}
@keyframes ex-pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.07)}}
@keyframes ex-spin{to{transform:rotate(360deg)}}
@keyframes ex-drift{0%,100%{transform:translateX(0)}50%{transform:translateX(18px)}}
@keyframes ex-rise{0%{transform:translateY(0);opacity:0}15%{opacity:1}100%{transform:translateY(-60px);opacity:0}}
@keyframes ex-twinkle{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.7)}}
@keyframes ex-flow{to{stroke-dashoffset:-44}}
@keyframes ex-pop{0%{transform:scale(0);opacity:0}100%{transform:scale(1);opacity:1}}
@keyframes ex-shake{0%,84%,100%{transform:rotate(0)}88%{transform:rotate(-7deg)}92%{transform:rotate(7deg)}96%{transform:rotate(-4deg)}}
"""

INK = "#1B1B1F"
PAPER = "#FFF4D6"
TITLE_FONT = "'Trebuchet MS','Segoe UI',sans-serif"
BUBBLE_FONT = "'Comic Sans MS','Comic Neue','Chalkboard SE',sans-serif"
CANVAS = 800
EDGE = 28  # keep text at least this far from the panel edge

COMIC_LOOK = f"""COMIC ART STYLE (follow closely)
- Look: a bright, friendly comic strip panel, like a fun science comic book. Flat bold colours, thick dark ink outlines, cel shading. Never a diagram of boxes, a slide, a chart or an infographic.
- Panel frame: a thick ink border around the whole canvas: <rect x="10" y="10" width="780" height="780" rx="18" fill="none" stroke="{INK}" stroke-width="8"/> drawn LAST so it sits on top.
- Background: a simple scene backdrop that fits the story (sea, sky, room, lab, landscape...) in 2-3 flat colours, plus a light halftone dot pattern in one area for comic texture:
  <defs><pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2.2" fill="{INK}" opacity="0.12"/></pattern></defs> used as <rect ... fill="url(#dots)"/>.
- Ink: every object has a dark outline stroke="{INK}" stroke-width="4" to "6" with stroke-linejoin="round" and stroke-linecap="round".
- Colour: flat bright fills, each object with ONE darker flat shadow shape on one side and ONE small white highlight (cel shading). No photo-realism, no blurry gradients.
- Palette: sunny yellow #FFD23F, tomato red #FF5A5F, sky blue #3FA7F5, mint #2EC4B6, orange #FF9F1C, purple #9B5DE5, leaf green #7BD389, paper cream {PAPER}, ink {INK}.
- Energy: motion lines, little sparkles, puffs or "whoosh" lines wherever something moves or changes.
- Lettering: font-family="'Comic Sans MS','Comic Neue','Chalkboard SE',sans-serif" for the speech bubble and labels; font-family="'Trebuchet MS','Segoe UI',sans-serif" font-weight="800" for the sound word. Text colour {INK} on light shapes."""


def _style_look(style_cfg: dict) -> str:
    """Art direction for the non-comic styles (only reachable through the API)."""
    return f"""ART STYLE: {style_cfg['name']}
- {style_cfg['visual_guidance']}
- Background {style_cfg['svg_bg']}, primary {style_cfg['primary']}, secondary {style_cfg['secondary']}, tertiary {style_cfg['tertiary']}, text {style_cfg['text']}.
- Still a friendly picture of a scene (not boxes or a table), with clear outlines and one main character."""


def build_panel_prompt(topic: str, panel: dict, hero: str, style: str, style_cfg: dict) -> str:
    """Prompt for one panel illustration. `panel` has caption, title, scene and speech."""
    num = panel.get("panel_number", 1)
    caption = panel.get("caption", "")
    scene = (panel.get("scene") or caption).strip()
    speech = (panel.get("speech") or "").strip()
    look = COMIC_LOOK if style == "comic" else _style_look(style_cfg)
    motions = "\n".join(f"  - {name}: {use}" for name, use in MOTION_CLASSES.items())

    speech_rule = (
        f'- ONE speech bubble with exactly this text: "{speech}". White fill, ink outline, a pointed tail that points at whoever is speaking.'
        if speech else
        "- ONE speech bubble with a short, cheerful line (max 8 simple words) that the character says about this step."
    )

    return f"""You are a comic artist drawing ONE panel of a friendly, easy-to-understand comic that explains "{topic}".
Draw it as a hand-made SVG.

THIS IS PANEL {num} OF 3.
Story text printed under the panel (do NOT copy it into the picture): "{caption}"
What to draw: {scene}
Main character (use this exact design so all 3 panels match): {hero}

GOAL: anyone, even a 10-year-old who knows nothing about the topic, understands this step in 3 seconds just by looking, and smiles. Show the idea happening, literally and clearly.

{look}

COMPOSITION
- Canvas: <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="100%" height="100%">.
- One big clear scene filling most of the panel, with the main character large (about a third of the panel), friendly and expressive (big round eyes with white shine dots, a clear mouth showing the feeling).
- Keep it uncluttered: 1 character, 1-3 supporting objects, simple background. Leave breathing room.

WORDS IN THE PICTURE (use plain everyday words, no jargon, no scary or harsh words)
- The title box is added automatically in the top-left corner. Leave the area x 0-540, y 0-140 for it: background only, no characters, bubbles, labels or words there.
{speech_rule} Font-size 26-28. Break the text into 1-2 lines with <tspan x=".." dy="..">, centred with text-anchor="middle".
- Place the speech bubble below y 150, or right of x 560 if it sits higher up.
- Draw each bubble or label as a <g> containing a rounded <rect rx="24"> (the box), then its tail <path>, then its <text>, so the box can be resized to fit. Never draw a bubble as an ellipse or a free-form path. Size every box to fit its text: a line is about (number of characters x font-size x 0.62) wide. Add at least 28px padding left and right, 20px top and bottom. Wider is fine; too narrow is a bug.
- Optional: up to 2 tiny labels (1-2 words, font-size 20-22) with a short arrow pointing at what they name.
- Optional: ONE fun sound word (like "WHOOSH!", "SPLASH!", "POP!", "ZAP!") in big outlined letters (font-size 44-56, slightly tilted), only if it fits the action. Keep it at least 60px away from the panel edges and away from the speech bubble.
- All text must be fully inside the panel (x 30-770, y 30-770), never cut off, never on top of the character's face or another text.

ANIMATION (the panel will gently move)
- Do NOT write any <style>, CSS, <animate> or script. Instead add a class to the <g> group of each part that should move, choosing from:
{motions}
- Optional delay classes for pop-ins so they appear one after another: a-d1, a-d2, a-d3 (e.g. class="a-pop a-d2").
- Use 4 to 8 animated groups. Each animated part must be its own <g> group with the class. Background and panel frame stay still.
- Animate things that help explain the step (what moves, flows, grows or changes), plus the character's idle motion and blinking eyes.
- Draw every part in its final position: the animation only adds motion on top.

STRICT XML
- Return ONLY the raw SVG markup, starting with <svg and ending with </svg>. No markdown fences, no explanations.
- Write every ampersand as &amp;. No <script>, <foreignObject>, external images, links or fonts.
"""


def _local(tag: str) -> str:
    return tag.rsplit("}", 1)[-1].lower() if isinstance(tag, str) else ""


def add_panel_animation(svg_content: str) -> str:
    """
    Turns the model's a-* class tags into working CSS animation.

    Each tagged element is wrapped in its own <g> per motion class. This avoids
    two classic SVG bugs: a CSS transform animation replacing the element's own
    transform="..." attribute (which makes it jump to the corner), and two
    motion classes on one element overriding each other. Then the shared
    stylesheet is inserted as the first child of the root <svg>.
    """
    root = ET.fromstring(svg_content)
    allowed = set(MOTION_CLASSES) | set(DELAY_CLASSES)

    tagged = []  # (parent, child, motions, delay)

    def walk(parent, inside_defs: bool):
        for child in list(parent):
            name = _local(child.tag)
            hidden = inside_defs or name in _NON_RENDERED_CONTAINERS
            classes = (child.get("class") or "").split()
            anim = [c for c in classes if c in allowed]
            if anim:
                rest = [c for c in classes if c not in allowed]
                if rest:
                    child.set("class", " ".join(rest))
                else:
                    child.attrib.pop("class", None)
                motions = [c for c in anim if c in MOTION_CLASSES]
                delay = next((c for c in anim if c in DELAY_CLASSES), None)
                if motions and not hidden and len(tagged) < MAX_ANIMATED_ELEMENTS:
                    tagged.append((parent, child, motions, delay))
            walk(child, hidden)

    walk(root, False)

    for parent, child, motions, delay in tagged:
        index = list(parent).index(child)
        parent.remove(child)
        inner = child
        for motion in reversed(motions):
            wrapper = ET.Element(f"{{{SVG_NS}}}g")
            wrapper.set("class", f"{motion} {delay}" if delay else motion)
            wrapper.append(inner)
            inner = wrapper
        parent.insert(index, inner)

    # Keep the model's own CSS (fonts, fills) but drop any animation it wrote anyway.
    for elem in root.iter():
        if _local(elem.tag) == "style" and elem.text:
            elem.text = _strip_css_animation(elem.text)
    style = ET.Element(f"{{{SVG_NS}}}style")
    style.text = ANIMATION_CSS
    root.insert(0, style)
    return ET.tostring(root, encoding="unicode")


def _strip_css_animation(css: str) -> str:
    """Removes @keyframes blocks and animation declarations from a stylesheet."""
    out, i = [], 0
    for m in re.finditer(r"@(?:-webkit-)?keyframes[^{]*\{", css, re.I):
        if m.start() < i:
            continue
        out.append(css[i:m.start()])
        depth, j = 1, m.end()
        while j < len(css) and depth:
            depth += {"{": 1, "}": -1}.get(css[j], 0)
            j += 1
        i = j
    out.append(css[i:])
    return re.sub(r"(?:-webkit-)?animation[\w-]*\s*:[^;}]*;?", "", "".join(out), flags=re.I)


# ── Text fitting ─────────────────────────────────────────────────────────────
# Models are bad at guessing how wide text will be, so bubbles end up too
# narrow and sound words run off the panel. These helpers estimate text width
# and fix boxes and positions after the drawing is made.

def text_width(text: str, size: float, bold: bool = False) -> float:
    """Rough rendered width of `text` in a comic/sans font (generous on purpose)."""
    units = 0.0
    for ch in text:
        if ch == " ":
            units += 0.32
        elif ch in ".,:;!'|il":
            units += 0.32
        elif ch.isupper() or ch in "MW@%&mw":
            units += 0.72
        else:
            units += 0.57
    return units * size * (1.08 if bold else 1.0)


def _number(value, default=None):
    m = re.match(r"\s*(-?\d+(?:\.\d+)?)", value or "")
    return float(m.group(1)) if m else default


_BUBBLE_PARTS = {"rect", "path", "polygon", "ellipse", "circle", "text", "line", "polyline"}
_TRANSFORM_OP = re.compile(r"(\w+)\s*\(([^)]*)\)")


def _translation(transform: str):
    """(dx, dy) for transforms made of translate() and small rotate(); None for anything else."""
    dx = dy = 0.0
    for op, args in _TRANSFORM_OP.findall(transform or ""):
        nums = [float(n) for n in re.findall(r"-?\d+(?:\.\d+)?", args)]
        if op == "translate" and nums:
            dx += nums[0]
            dy += nums[1] if len(nums) > 1 else 0.0
        elif op == "rotate" and nums and abs(nums[0]) <= 25:
            continue  # a slight tilt barely changes the text's footprint
        else:
            return None
    return dx, dy

_PATH_TOKEN = re.compile(r"[MmLlHhVvCcSsQqTtAaZz]|-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")
_PATH_ARGS = {"m": 2, "l": 2, "h": 1, "v": 1, "c": 6, "s": 4, "q": 4, "t": 2, "a": 7, "z": 0}


def path_bbox(d: str):
    """Approximate bounding box (control points included) of SVG path data, or None."""
    tokens = _PATH_TOKEN.findall(d or "")
    xs, ys = [], []
    x = y = sx = sy = 0.0
    cmd, i = None, 0
    while i < len(tokens):
        if tokens[i].isalpha():
            cmd = tokens[i]
            i += 1
            if cmd in "Zz":
                x, y = sx, sy
                continue
        if cmd is None:
            return None
        n = _PATH_ARGS[cmd.lower()]
        args = tokens[i:i + n]
        if len(args) < n or any(a.isalpha() for a in args):
            return None
        vals = [float(a) for a in args]
        i += n
        rel = cmd.islower()
        low = cmd.lower()
        if low == "h":
            x = x + vals[0] if rel else vals[0]
            pts = [(x, y)]
        elif low == "v":
            y = y + vals[0] if rel else vals[0]
            pts = [(x, y)]
        elif low == "a":
            x, y = (x + vals[5], y + vals[6]) if rel else (vals[5], vals[6])
            pts = [(x, y)]
        else:
            pts = [((x + vals[k]) if rel else vals[k], (y + vals[k + 1]) if rel else vals[k + 1]) for k in range(0, n, 2)]
            x, y = pts[-1]
        if low == "m":
            sx, sy = x, y
            cmd = "l" if rel else "L"  # extra pairs after M are line-tos
        for px, py in pts:
            xs.append(px)
            ys.append(py)
    return (min(xs), min(ys), max(xs), max(ys)) if xs else None


def fit_text_boxes(svg_content: str, avoid=None) -> str:
    """
    For every <text>: widens the <rect> box it sits in (a speech bubble or label)
    when the text is wider than the box, then moves text and box back inside the
    panel, shrinking the font if the text can't fit at all.
    `avoid` is an (x0, y0, x1, y1) area, the title box, that text and bubbles are
    moved down out of. A small group holding just a bubble (box, text, tail) moves
    as a whole so the tail stays attached.
    """
    root = ET.fromstring(svg_content)
    parent_of = {child: parent for parent in root.iter() for child in parent}

    def inherited(elem, name, default=None):
        while elem is not None:
            value = elem.get(name)
            if value is None:
                m = re.search(rf"(?:^|;)\s*{name}\s*:\s*([^;]+)", elem.get("style") or "")
                value = m.group(1).strip() if m else None
            if value is not None:
                return value
            elem = parent_of.get(elem)
        return default

    def offset(elem):
        dx = dy = 0.0
        while elem is not None and elem is not root:
            t = _translation(elem.get("transform"))
            if t is None:
                return None
            dx, dy = dx + t[0], dy + t[1]
            elem = parent_of.get(elem)
        return dx, dy

    def hidden(elem):
        while elem is not None:
            if _local(elem.tag) in _NON_RENDERED_CONTAINERS:
                return True
            elem = parent_of.get(elem)
        return False

    moved_groups = set()
    for text in [e for e in root.iter() if _local(e.tag) == "text"]:
        x, y = _number(text.get("x")), _number(text.get("y"))
        if x is None or y is None or hidden(text):
            continue
        size = _number(inherited(text, "font-size"), 16.0)
        weight = (inherited(text, "font-weight") or "").lower()
        bold = weight in ("bold", "bolder", "black", "heavy") or (_number(weight, 400) >= 700)
        anchor = {"middle": 0.5, "end": 1.0}.get((inherited(text, "text-anchor") or "start").strip(), 0.0)

        # Lines: each tspan with its own x starts a new line
        lines, line_y, bottom = [], y, y
        tspans = [t for t in text if _local(t.tag) == "tspan"]
        if tspans:
            for t in tspans:
                dy = t.get("dy") or "0"
                line_y += _number(dy, 0.0) * (size if dy.strip().endswith("em") else 1.0)
                if t.get("y") is not None:
                    line_y = _number(t.get("y"), line_y)
                bottom = max(bottom, line_y)
                lines.append(("".join(t.itertext()), _number(t.get("x"), x)))
        if text.text and text.text.strip():
            lines.append((text.text, x))
        lines = [(s.strip(), lx) for s, lx in lines if s.strip()]
        if not lines:
            continue
        widths = [text_width(s, size, bold) for s, _ in lines]
        left = min(lx - w * anchor for (_, lx), w in zip(lines, widths))
        right = max(lx - w * anchor + w for (_, lx), w in zip(lines, widths))
        top, bottom = y - size * 0.82, bottom + size * 0.28

        # The box this text sits in: the smallest earlier sibling <rect> that contains its anchor
        parent = parent_of.get(text)
        box = None
        if parent is not None:
            for sib in parent:
                if sib is text:
                    break
                if _local(sib.tag) != "rect":
                    continue
                bx, by = _number(sib.get("x"), 0.0), _number(sib.get("y"), 0.0)
                bw, bh = _number(sib.get("width")), _number(sib.get("height"))
                if bw and bh and bx <= x <= bx + bw and by <= y <= by + bh and bw < CANVAS * 0.9:
                    if box is None or bw * bh < _number(box.get("width")) * _number(box.get("height")):
                        box = sib
        if box is None and parent is not None:
            # Bubbles drawn as free-form paths can't be widened. When the text overflows one,
            # swap the path (and its shadow copy) for a rounded box with a tail, same colours.
            pad_x, pad_y = max(16.0, size * 0.7), max(10.0, size * 0.35)
            bubble_paths = []
            for sib in parent:
                if sib is text:
                    break
                if _local(sib.tag) != "path":
                    continue
                bb = path_bbox(sib.get("d"))
                shift_xy = _translation(sib.get("transform")) if sib.get("transform") else (0.0, 0.0)
                if bb is None or shift_xy is None:
                    continue
                bx0, by0, bx1, by1 = bb[0] + shift_xy[0], bb[1] + shift_xy[1], bb[2] + shift_xy[0], bb[3] + shift_xy[1]
                if bx0 <= x <= bx1 and by0 - size <= y <= by1 and bx1 - bx0 < CANVAS * 0.9:
                    bubble_paths.append((sib, bb, shift_xy))
            overflow = any(
                (right - left) + 2 * pad_x > (bb[2] - bb[0]) or (bottom - top) + 2 * pad_y > (bb[3] - bb[1]) * 0.8
                for _, bb, _ in bubble_paths
            )
            if bubble_paths and overflow:
                bx, by = left - pad_x, top - pad_y
                bw, bh = (right - left) + 2 * pad_x, (bottom - top) + 2 * pad_y
                main_rect = None
                for sib, bb, shift_xy in bubble_paths:
                    index = list(parent).index(sib)
                    attrs = {k: v for k, v in sib.attrib.items() if k in ("fill", "stroke", "stroke-width", "opacity", "transform", "style", "stroke-linejoin")}
                    is_shadow = shift_xy != (0.0, 0.0)
                    parent.remove(sib)
                    rect = ET.Element(f"{{{SVG_NS}}}rect", {**attrs, "x": f"{bx:.1f}", "y": f"{by:.1f}",
                                                            "width": f"{bw:.1f}", "height": f"{bh:.1f}", "rx": "24"})
                    tail_x = min(max((bb[0] + bb[2]) / 2, bx + 40), bx + bw - 60)
                    tail = ET.Element(f"{{{SVG_NS}}}path", {**attrs, "stroke-linejoin": "round",
                                      "d": f"M{tail_x:.1f} {by + bh - 3:.1f} L{tail_x + 8:.1f} {by + bh + 28:.1f} L{tail_x + 30:.1f} {by + bh - 3:.1f} Z"})
                    parent.insert(index, tail)
                    parent.insert(index, rect)
                    if not is_shadow:
                        main_rect = rect
                        # Cover the tail's top edge so tail and box read as one shape
                        cover = ET.Element(f"{{{SVG_NS}}}rect", {"x": f"{tail_x + 3:.1f}", "y": f"{by + bh - 9:.1f}",
                                                                 "width": "24", "height": "8", "fill": attrs.get("fill", "#FFFFFF")})
                        parent.insert(index + 2, cover)
                box = main_rect
        if box is None and parent is not None:
            # Bubbles drawn as ellipses: grow the ellipse until the text block fits inside it
            for sib in parent:
                if sib is text:
                    break
                if _local(sib.tag) != "ellipse":
                    continue
                cx, cy = _number(sib.get("cx"), 0.0), _number(sib.get("cy"), 0.0)
                rx, ry = _number(sib.get("rx"), 0.0), _number(sib.get("ry"), 0.0)
                if rx and ry and abs(x - cx) <= rx and abs(y - cy) <= ry:
                    # A w x h block fits in an ellipse with semi-axes w/sqrt(2), h/sqrt(2)
                    half_w = (right - left) / 2 + max(12.0, size * 0.5)
                    half_h = (bottom - top) / 2 + max(8.0, size * 0.3)
                    cx, cy = (left + right) / 2, (top + bottom) / 2
                    rx, ry = max(rx, half_w * 1.42), max(ry, half_h * 1.42)
                    sib.set("cx", f"{cx:.1f}")
                    sib.set("cy", f"{cy:.1f}")
                    sib.set("rx", f"{rx:.1f}")
                    sib.set("ry", f"{ry:.1f}")
                    left, right, top, bottom = cx - rx, cx + rx, cy - ry, cy + ry
                    break
        if box is not None:
            bx, by = _number(box.get("x"), 0.0), _number(box.get("y"), 0.0)
            bw, bh = _number(box.get("width")), _number(box.get("height"))
            pad_x, pad_y = max(16.0, size * 0.7), max(10.0, size * 0.35)
            new_left, new_right = min(bx, left - pad_x), max(bx + bw, right + pad_x)
            new_top, new_bottom = min(by, top - pad_y), max(by + bh, bottom + pad_y)
            if (new_left, new_right, new_top, new_bottom) != (bx, bx + bw, by, by + bh):
                box.set("x", f"{new_left:.1f}")
                box.set("width", f"{new_right - new_left:.1f}")
                box.set("y", f"{new_top:.1f}")
                box.set("height", f"{new_bottom - new_top:.1f}")
            left, right, top, bottom = new_left, new_right, new_top, new_bottom

        # Keep text (and its box) inside the panel
        shift = offset(text)
        if shift is None:
            continue
        abs_left, abs_right = left + shift[0], right + shift[0]
        abs_top, abs_bottom = top + shift[1], bottom + shift[1]
        room = CANVAS - 2 * EDGE
        if abs_right - abs_left > room:
            factor = room / (abs_right - abs_left)
            text.set("font-size", f"{size * factor:.1f}")
            for t in tspans:
                if t.get("font-size"):
                    t.set("font-size", f"{_number(t.get('font-size'), size) * factor:.1f}")
            centre = (abs_left + abs_right) / 2
            abs_left, abs_right = centre - room / 2, centre + room / 2
            if box is not None:
                box.set("x", f"{_number(box.get('x')) + (abs_left - (left + shift[0])):.1f}")
                box.set("width", f"{room:.1f}")
        move_x = max(0.0, EDGE - abs_left) - max(0.0, abs_right - (CANVAS - EDGE))
        move_y = max(0.0, EDGE - abs_top) - max(0.0, abs_bottom - (CANVAS - EDGE))
        if avoid and abs_left + move_x < avoid[2] and abs_right + move_x > avoid[0] \
                and abs_top + move_y < avoid[3] and abs_bottom + move_y > avoid[1]:
            drop = avoid[3] + 14 - (abs_top + move_y)
            group = parent_of.get(text)
            small_bubble_group = (
                group is not None and group is not root and _local(group.tag) == "g"
                and len(group) <= 6 and all(_local(c.tag) in _BUBBLE_PARTS for c in group)
                and (box is None or box in list(group))
            )
            if small_bubble_group and id(group) not in moved_groups:
                moved_groups.add(id(group))
                group.set("transform", f"translate(0 {drop:.1f}) {group.get('transform') or ''}".strip())
            elif not small_bubble_group:
                move_y += drop
        if move_x or move_y:
            for elem in [text, *tspans]:
                if elem.get("x") is not None:
                    elem.set("x", f"{_number(elem.get('x')) + move_x:.1f}")
            text.set("y", f"{y + move_y:.1f}")
            for t in tspans:
                if t.get("y") is not None:
                    t.set("y", f"{_number(t.get('y')) + move_y:.1f}")
            if box is not None:
                box.set("x", f"{_number(box.get('x')) + move_x:.1f}")
                box.set("y", f"{_number(box.get('y')) + move_y:.1f}")

    return ET.tostring(root, encoding="unicode")


def title_layout(panel_num: int, title: str):
    """(title text, font size, box width) for the STEP/title box."""
    title = textwrap.shorten(" ".join((title or "").split()) or f"Step {panel_num}", width=34, placeholder="...")
    size = 32.0
    while size > 20 and text_width(title, size, bold=True) > 480:
        size -= 1
    return title, size, max(170.0, text_width(title, size, bold=True) + 48)


TITLE_BOX_BOTTOM = 130  # including its drop shadow


def add_title_box(svg_content: str, panel_num: int, title: str, style_cfg: dict, comic: bool = True) -> str:
    """Draws the 'STEP n + title' box in the top-left corner, sized to its text."""
    root = ET.fromstring(svg_content)
    title, size, width = title_layout(panel_num, title)
    fill = "#FFD23F" if comic else style_cfg.get("card_bg", "#161B26")
    ink = INK if comic else style_cfg.get("text", "#F2F1ED")
    stroke = INK if comic else style_cfg.get("primary", "#FFB800")

    g = ET.SubElement(root, f"{{{SVG_NS}}}g")
    if comic:
        ET.SubElement(g, f"{{{SVG_NS}}}rect", {"x": "30", "y": "30", "width": f"{width:.0f}", "height": "100",
                                               "rx": "12", "fill": INK})
    ET.SubElement(g, f"{{{SVG_NS}}}rect", {"x": "24", "y": "24", "width": f"{width:.0f}", "height": "100", "rx": "12",
                                           "fill": fill, "stroke": stroke, "stroke-width": "5"})
    step = ET.SubElement(g, f"{{{SVG_NS}}}text", {"x": "48", "y": "60", "fill": ink, "font-family": TITLE_FONT,
                                                  "font-size": "19", "font-weight": "800", "letter-spacing": "2"})
    step.text = f"STEP {panel_num}"
    heading = ET.SubElement(g, f"{{{SVG_NS}}}text", {"x": "48", "y": "104", "fill": ink, "font-family": TITLE_FONT,
                                                     "font-size": f"{size:.0f}", "font-weight": "800"})
    heading.text = title
    return ET.tostring(root, encoding="unicode")


def finish_panel_svg(svg_content: str, panel_num: int, title: str, style: str, style_cfg: dict) -> str:
    """Post-processing for every panel: fit text, add the title box, add animation."""
    root = ET.fromstring(svg_content)
    if root.get("font-family") is None:
        # Inherited default for text the model left without a font (CSS rules would override its own choices)
        root.set("font-family", BUBBLE_FONT if style == "comic" else "system-ui, -apple-system, 'Segoe UI', sans-serif")
    svg_content = ET.tostring(root, encoding="unicode")
    _, _, title_width = title_layout(panel_num, title)
    svg_content = fit_text_boxes(svg_content, avoid=(0, 0, 24 + title_width + 6, TITLE_BOX_BOTTOM))
    svg_content = add_title_box(svg_content, panel_num, title, style_cfg, comic=(style == "comic"))
    return add_panel_animation(svg_content)
