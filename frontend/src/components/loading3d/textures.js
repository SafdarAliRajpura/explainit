// Canvas-drawn textures for the 3D loading scene: blank paper, three comic
// "finished panel" faces and three source icons. Drawn once, no downloads.
import * as THREE from 'three';

const INK = '#1B1B1F';
const ACCENT = '#E8A33D';

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return [c, c.getContext('2d')];
}

function toTexture(c) {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function halftone(ctx, size, color, alpha = 0.12, step = 9) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  for (let y = 0; y < size; y += step) {
    for (let x = (y / step) % 2 ? step / 2 : 0; x < size; x += step) {
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function frame(ctx, size) {
  ctx.lineWidth = 10;
  ctx.strokeStyle = INK;
  ctx.strokeRect(5, 5, size - 10, size - 10);
}

function captionBox(ctx) {
  ctx.fillStyle = '#FFD84D';
  ctx.fillRect(20, 20, 112, 34);
  ctx.lineWidth = 4;
  ctx.strokeStyle = INK;
  ctx.strokeRect(20, 20, 112, 34);
  ctx.fillStyle = INK;
  ctx.fillRect(30, 30, 50, 5);
  ctx.fillRect(30, 41, 80, 5);
}

function blob(ctx, x, y, r, fill) {
  ctx.fillStyle = fill;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(x, y, r * 0.8, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // eyes and smile
  ctx.fillStyle = INK;
  ctx.beginPath(); ctx.arc(x - r * 0.25, y - r * 0.15, r * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + r * 0.25, y - r * 0.15, r * 0.09, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y + r * 0.05, r * 0.25, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
}

/** Off-white paper with faint dots: the blank side of a panel being written. */
export function paperTexture() {
  const S = 256;
  const [c, ctx] = canvas(S);
  ctx.fillStyle = '#F4EEDF';
  ctx.fillRect(0, 0, S, S);
  halftone(ctx, S, '#8A7A5A', 0.18);
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#2A2A30';
  ctx.setLineDash([14, 10]);
  ctx.strokeRect(14, 14, S - 28, S - 28);
  return toTexture(c);
}

/** Three finished-panel faces, like day / night / indoors comic panels. */
export function comicFaces() {
  const S = 256;
  const faces = [];

  // 1. Sunny day
  {
    const [c, ctx] = canvas(S);
    ctx.fillStyle = '#4FA8F0'; ctx.fillRect(0, 0, S, S);
    halftone(ctx, S, '#FFFFFF', 0.18);
    ctx.fillStyle = '#7CCB7E';
    ctx.beginPath(); ctx.moveTo(0, 180); ctx.quadraticCurveTo(128, 150, 256, 185); ctx.lineTo(256, 256); ctx.lineTo(0, 256); ctx.fill();
    ctx.fillStyle = '#FFD84D'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(196, 70, 30, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    blob(ctx, 118, 170, 42, '#6FD08C');
    captionBox(ctx); frame(ctx, S);
    faces.push(toTexture(c));
  }
  // 2. Night glow
  {
    const [c, ctx] = canvas(S);
    ctx.fillStyle = '#33255E'; ctx.fillRect(0, 0, S, S);
    ctx.fillStyle = '#FFE9A8';
    [[40, 90], [210, 40], [180, 120], [70, 150], [230, 200]].forEach(([x, y]) => { ctx.fillRect(x, y, 4, 4); });
    ctx.fillStyle = '#FFE9A8'; ctx.beginPath(); ctx.arc(200, 70, 22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#33255E'; ctx.beginPath(); ctx.arc(210, 62, 20, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(120, 160, 10, 120, 160, 90);
    g.addColorStop(0, 'rgba(140,255,190,0.55)'); g.addColorStop(1, 'rgba(140,255,190,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 60, 256, 196);
    ctx.fillStyle = '#E8545C'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(90, 200); ctx.lineTo(150, 200); ctx.lineTo(142, 245); ctx.lineTo(98, 245); ctx.closePath(); ctx.fill(); ctx.stroke();
    blob(ctx, 120, 160, 36, '#6FD08C');
    captionBox(ctx); frame(ctx, S);
    faces.push(toTexture(c));
  }
  // 3. Warm indoors
  {
    const [c, ctx] = canvas(S);
    ctx.fillStyle = '#F6E7C8'; ctx.fillRect(0, 0, S, S);
    halftone(ctx, S, '#C98A3A', 0.16);
    ctx.fillStyle = '#F2A33A'; ctx.fillRect(0, 196, S, 60);
    ctx.fillStyle = '#E8545C'; ctx.strokeStyle = INK; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(92, 180); ctx.lineTo(164, 180); ctx.lineTo(154, 236); ctx.lineTo(102, 236); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(128, 180); ctx.lineTo(128, 140); ctx.stroke();
    blob(ctx, 128, 112, 34, '#6FD08C');
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(196, 80, 38, 22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    captionBox(ctx); frame(ctx, S);
    faces.push(toTexture(c));
  }
  return faces;
}

function iconCard(draw) {
  const S = 128;
  const [c, ctx] = canvas(S);
  ctx.fillStyle = '#1C1F26';
  ctx.strokeStyle = ACCENT;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(6, 6, S - 12, S - 12, 22);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#F2F1ED';
  ctx.fillStyle = '#F2F1ED';
  draw(ctx, S);
  return toTexture(c);
}

/** Source icons: your notes, Wikipedia, AI summary. No words, so no translation. */
export function sourceIcons() {
  const notes = iconCard((ctx) => {
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.roundRect(38, 28, 52, 72, 6); ctx.stroke();
    ctx.lineWidth = 5;
    [48, 62, 76].forEach((y) => { ctx.beginPath(); ctx.moveTo(48, y); ctx.lineTo(80, y); ctx.stroke(); });
  });
  const wiki = iconCard((ctx, S) => {
    ctx.font = 'bold 64px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('W', S / 2, S / 2 + 4);
  });
  const summary = iconCard((ctx) => {
    ctx.fillStyle = ACCENT;
    const star = (cx, cy, r) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.quadraticCurveTo(cx, cy, cx + r, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy + r);
      ctx.quadraticCurveTo(cx, cy, cx - r, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy - r);
      ctx.fill();
    };
    star(60, 68, 30);
    star(92, 40, 13);
  });
  return [notes, wiki, summary];
}
