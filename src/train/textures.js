// Every picture on the train is drawn here on a 2D canvas: lettering and plates, the tender crest,
// mahogany grain, marquetry, the saloon carpet, framed prints and the lace antimacassars.
import * as THREE from 'three/webgpu';
import { mulberry32 } from '../core/rng.js';

const rand = mulberry32(4711);
const R = (a = 0, b = 1) => a + (b - a) * rand();

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

function toTexture(c, { repeat = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  return t;
}

/** UV rectangle [u0, v0, u1, v1] of a pixel rectangle in a W x H canvas (v up). */
const uvRect = (W, H) => ([x, y, w, h]) => [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H];

// ------------------------------------------------------------------ lettering, plates, crest
export const NAME_ROW_PX = 104;
export const COACH_NAMES = ['1호차 · 311001', '2호차 · 311101', '3호차 · 311201', '4호차 · 311301', '5호차 · 311401', '6호차 · 311901'];

const DECAL = [2048, 1024];
const DECAL_PX = {
  letterboard: [0, 0, 1280, 96],
  name: [0, 112, 760, 96],
  crest: [1296, 0, 384, 384],
  locoPlate: [1696, 0, 256, 112],
  smokePlate: [1696, 128, 256, 80],
  nameplate: [800, 640, 768, 96],
  bufferNum: [800, 760, 256, 96],
  classOne: [1100, 760, 96, 128],
  gauge0: [800, 894, 128, 128],
  gauge1: [936, 894, 128, 128],
  gauge2: [1072, 894, 128, 128],
};

function goldFill(g, y0, y1) {
  const grad = g.createLinearGradient(0, y0, 0, y1);
  grad.addColorStop(0, '#fff0b8');
  grad.addColorStop(0.34, '#e8b64a');
  grad.addColorStop(0.58, '#a8731f');
  grad.addColorStop(0.8, '#e2ad45');
  grad.addColorStop(1, '#f7d98a');
  return grad;
}

function spaced(g, text, cx, cy, spacing, draw) {
  const widths = [...text].map((ch) => g.measureText(ch).width + spacing);
  let x = cx - (widths.reduce((a, b) => a + b, 0) - spacing) / 2;
  [...text].forEach((ch, k) => { draw(ch, x + (widths[k] - spacing) / 2, cy); x += widths[k]; });
}

/** Gilded signwriting: black blocked shadow, dark keyline, gold face with a bright top edge. */
function gilded(g, text, cx, cy, size, spacing, maxWidth) {
  g.save();
  g.font = `bold ${size}px Georgia, "Times New Roman", serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const total = [...text].reduce((a, ch) => a + g.measureText(ch).width + spacing, -spacing);
  const sx = Math.min(1, maxWidth / total);
  g.translate(cx, cy);
  g.scale(sx, 1);
  spaced(g, text, 0, 0, spacing, (ch, x) => {
    g.fillStyle = 'rgba(12,2,2,0.9)';
    for (let d = 5; d > 0; d--) g.fillText(ch, x + d, d);
    g.lineWidth = 3; g.strokeStyle = '#2a1204'; g.strokeText(ch, x, 0);
    g.fillStyle = goldFill(g, -size * 0.45, size * 0.45);
    g.fillText(ch, x, 0);
    g.lineWidth = 1; g.strokeStyle = 'rgba(255,244,200,0.55)'; g.strokeText(ch, x - 0.6, -0.8);
  });
  g.restore();
}

function arcText(g, text, cx, cy, radius, mid, span, size, flip = false) {
  g.save();
  g.font = `bold ${size}px Georgia, serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const chars = [...text];
  const widths = chars.map((c) => g.measureText(c).width + 2);
  const total = widths.reduce((a, b) => a + b, 0);
  let acc = 0;
  chars.forEach((ch, k) => {
    const f = (acc + widths[k] / 2) / total - 0.5;
    acc += widths[k];
    const a = mid + (flip ? -f : f) * span;
    g.save();
    g.translate(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    g.rotate(a + (flip ? -Math.PI / 2 : Math.PI / 2));
    g.fillStyle = '#f6d680';
    g.fillText(ch, 0, 0);
    g.restore();
  });
  g.restore();
}

function drawCrest(g, x, y, s) {
  const k = s / 384;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  const cx = 192, cy = 192;
  // Modern Seoul Metropolitan Subway Line 1 roundel + KORAIL badge
  g.beginPath(); g.arc(cx, cy, 146, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
  g.beginPath(); g.arc(cx, cy, 134, 0, Math.PI * 2); g.fillStyle = '#0052a4'; g.fill();
  g.beginPath(); g.arc(cx, cy, 94, 0, Math.PI * 2); g.fillStyle = '#ffffff'; g.fill();
  g.fillStyle = '#0052a4';
  g.font = '900 132px system-ui, -apple-system, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('1', cx, cy + 6);
  g.fillStyle = '#ffffff';
  g.font = '700 22px system-ui, -apple-system, sans-serif';
  g.fillText('KORAIL', cx, cy - 112);
  g.fillText('수도권 1호선', cx, cy + 114);
  g.restore();
}

function arcTextDark(g, text, cx, cy, radius) {
  const chars = [...text];
  g.save();
  g.font = 'bold 19px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const total = chars.reduce((a, c) => a + g.measureText(c).width + 1.5, 0);
  const span = total / radius;
  let acc = 0;
  chars.forEach((ch) => {
    const w = g.measureText(ch).width + 1.5;
    const a = Math.PI / 2 - ((acc + w / 2) / total - 0.5) * span;
    acc += w;
    g.save();
    g.translate(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    g.rotate(a - Math.PI / 2);
    g.fillStyle = '#4a0b10';
    g.fillText(ch, 0, 0);
    g.restore();
  });
  g.restore();
}

function plate(g, [x, y, w, h], text, ground, size, spacing = 4) {
  g.save();
  const r = Math.min(18, h * 0.25);
  g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, h - 4, r); g.fillStyle = goldFill(g, y, y + h); g.fill();
  g.beginPath(); g.roundRect(x + 9, y + 9, w - 18, h - 18, r * 0.6); g.fillStyle = ground; g.fill();
  g.font = `bold ${size}px Georgia, serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  spaced(g, text, x + w / 2, y + h / 2 + 2, spacing, (ch, cx, cy) => {
    g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillText(ch, cx + 3, cy + 3);
    g.fillStyle = goldFill(g, y + 14, y + h - 14); g.fillText(ch, cx, cy);
  });
  for (const [bx, by] of [[x + 20, y + h / 2], [x + w - 20, y + h / 2]]) {
    if (w < 300) continue;
    g.beginPath(); g.arc(bx, by, 4, 0, Math.PI * 2); g.fillStyle = '#e8c36a'; g.fill();
  }
  g.restore();
}

function gauge(g, [x, y, w], needle) {
  const r = w / 2;
  g.save();
  g.translate(x + r, y + r);
  g.beginPath(); g.arc(0, 0, r - 2, 0, Math.PI * 2); g.fillStyle = '#d6a748'; g.fill();
  g.beginPath(); g.arc(0, 0, r - 12, 0, Math.PI * 2); g.fillStyle = '#ece3c8'; g.fill();
  g.strokeStyle = '#201810';
  for (let i = 0; i <= 24; i++) {
    const a = 0.75 * Math.PI + (i / 24) * 1.5 * Math.PI;
    g.lineWidth = i % 4 ? 1.5 : 3.5;
    g.beginPath(); g.moveTo(Math.cos(a) * (r - 18), Math.sin(a) * (r - 18)); g.lineTo(Math.cos(a) * (r - (i % 4 ? 25 : 30)), Math.sin(a) * (r - (i % 4 ? 25 : 30))); g.stroke();
  }
  const a = 0.75 * Math.PI + needle * 1.5 * Math.PI;
  g.lineWidth = 4; g.strokeStyle = '#8c1410';
  g.beginPath(); g.moveTo(-Math.cos(a) * 9, -Math.sin(a) * 9); g.lineTo(Math.cos(a) * (r - 24), Math.sin(a) * (r - 24)); g.stroke();
  g.beginPath(); g.arc(0, 0, 6, 0, Math.PI * 2); g.fillStyle = '#2a1c08'; g.fill();
  g.restore();
}

function modernSign(g, text, cx, cy, size, color = '#ffffff', maxWidth = 1000) {
  g.save();
  g.font = `800 ${size}px system-ui, -apple-system, "Apple SD Gothic Neo", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const w = g.measureText(text).width || 1;
  const sx = Math.min(1, maxWidth / w);
  g.translate(cx, cy);
  g.scale(sx, 1);
  g.fillStyle = 'rgba(0, 12, 32, 0.55)';
  g.fillText(text, 2, 2);
  g.fillStyle = color;
  g.fillText(text, 0, 0);
  g.restore();
}

function decalAtlas() {
  const [c, g] = canvas(...DECAL);
  const [lx, ly, lw, lh] = DECAL_PX.letterboard;
  modernSign(g, 'KORAIL · 수도권 전철 1호선', lx + lw / 2, ly + lh / 2, 54, '#f4f7fb', lw - 40);
  COACH_NAMES.forEach((name, k) => {
    const [x, y, w, h] = DECAL_PX.name;
    const cy = y + k * NAME_ROW_PX + h / 2;
    modernSign(g, name, x + w / 2, cy, 52, '#f0f4fa', w - 80);
  });
  drawCrest(g, DECAL_PX.crest[0], DECAL_PX.crest[1], DECAL_PX.crest[2]);
  // Front LED destination display in nameplate slot
  {
    const [x, y, w, h] = DECAL_PX.nameplate;
    g.fillStyle = '#090c10';
    g.fillRect(x, y, w, h);
    g.strokeStyle = '#2a3340';
    g.lineWidth = 4;
    g.strokeRect(x + 2, y + 2, w - 4, h - 4);
    g.fillStyle = '#0052a4';
    g.beginPath(); g.roundRect(x + 20, y + 14, 150, h - 28, 10); g.fill();
    modernSign(g, '1호선', x + 95, y + h / 2 + 2, 42, '#ffffff', 136);
    modernSign(g, '용산 · 인천행  INCHEON', x + 465, y + h / 2 + 2, 44, '#ffb838', 540);
  }
  {
    const [x, y, w, h] = DECAL_PX.locoPlate;
    g.fillStyle = '#0052a4'; g.beginPath(); g.roundRect(x + 6, y + 10, w - 12, h - 20, 12); g.fill();
    modernSign(g, '311001', x + w / 2, y + h / 2 + 2, 52, '#ffffff', w - 30);
    const [bx, by, bw, bh] = DECAL_PX.bufferNum;
    modernSign(g, '311B01', bx + bw / 2, by + bh / 2, 56, '#f2f6fb', bw - 20);
    const [ox, oy, ow, oh] = DECAL_PX.classOne;
    g.fillStyle = '#0052a4'; g.beginPath(); g.arc(ox + ow / 2, oy + oh / 2, 42, 0, Math.PI * 2); g.fill();
    modernSign(g, '1', ox + ow / 2, oy + oh / 2 + 3, 62, '#ffffff', ow - 10);
  }
  gauge(g, DECAL_PX.gauge0, 0.72);
  gauge(g, DECAL_PX.gauge1, 0.43);
  gauge(g, DECAL_PX.gauge2, 0.6);
  const texture = toTexture(c);
  const rects = Object.fromEntries(Object.entries(DECAL_PX).map(([k, v]) => [k, uvRect(...DECAL)(v)]));
  return { texture, rects, nameRowV: NAME_ROW_PX / DECAL[1] };
}

// ------------------------------------------------------------------ mahogany
function grain(g, x0, y0, w, h, { base = '#4d160c', dark = '#1f0603', light = '#7c2c14', along = 'x', lines = 520, figure = 0.55 } = {}) {
  g.save();
  g.beginPath(); g.rect(x0, y0, w, h); g.clip();
  g.fillStyle = base; g.fillRect(x0, y0, w, h);
  const L = along === 'x' ? w : h, S = along === 'x' ? h : w;
  g.translate(x0, y0);
  if (along === 'y') { g.translate(w, 0); g.rotate(Math.PI / 2); }
  // broad ribbon figure: alternating warm and dark bands that waver
  for (let i = 0; i < 46; i++) {
    const y = R(0, S), th = R(S * 0.012, S * 0.075), k = 1 + Math.floor(R(0, 3)), ph = R(0, 6.28), amp = R(2, S * 0.025);
    g.globalAlpha = R(0.08, 0.3) * figure * 1.5;
    g.strokeStyle = rand() < 0.5 ? light : dark;
    g.lineWidth = th;
    for (const off of [-S, 0, S]) {
      g.beginPath();
      for (let x = 0; x <= L; x += 12) {
        const yy = y + off + Math.sin((x / L) * Math.PI * 2 * k + ph) * amp;
        if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
      }
      g.stroke();
    }
  }
  for (let i = 0; i < lines; i++) {
    const y = R(0, S), k = 1 + Math.floor(R(0, 4)), ph = R(0, 6.28), amp = R(0.5, S * 0.012);
    g.globalAlpha = R(0.1, 0.42);
    g.strokeStyle = rand() < 0.62 ? dark : light;
    g.lineWidth = R(0.5, 2.2);
    g.beginPath();
    for (let x = 0; x <= L; x += 10) {
      const yy = y + Math.sin((x / L) * Math.PI * 2 * k + ph) * amp + Math.sin((x / L) * Math.PI * 2 * 9 + ph * 3) * 0.7;
      if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke();
  }
  // pores
  g.fillStyle = dark;
  for (let i = 0; i < (L * S) / 190; i++) {
    g.globalAlpha = R(0.15, 0.55);
    g.fillRect(R(0, L), R(0, S), R(1.5, 5), 1);
  }
  // shimmering cross figure ("fiddleback")
  for (let i = 0; i < 150; i++) {
    const x = (i / 150) * L + R(-3, 3);
    g.globalAlpha = R(0.0, 0.11) * figure;
    g.strokeStyle = i % 2 ? '#c4602c' : '#120302';
    g.lineWidth = R(2, 7);
    g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + R(-9, 9), S * 0.33, x + R(-9, 9), S * 0.66, x, S); g.stroke();
  }
  g.restore();
}

// ------------------------------------------------------------------ marquetry
const INLAY = [1024, 1024];
const INLAY_PX = {
  pillar: [0, 0, 256, 768],
  wide: [256, 0, 768, 256],
  oval: [256, 256, 384, 384],
  arch: [640, 256, 384, 768],
  table: [256, 640, 384, 384],
  band: [0, 768, 256, 256],
};
const SATIN = '#c4904a', BOX = '#dcb271', ROSE = '#6a2412', EBONY = '#160904', OLIVE = '#7d5a28';

function stringing(g, x, y, w, h, inset, r = 0) {
  g.lineWidth = 7; g.strokeStyle = EBONY; g.beginPath(); g.roundRect(x + inset, y + inset, w - 2 * inset, h - 2 * inset, r); g.stroke();
  g.lineWidth = 3.4; g.strokeStyle = BOX; g.beginPath(); g.roundRect(x + inset, y + inset, w - 2 * inset, h - 2 * inset, r); g.stroke();
}

/** Crossbanded border: short staves of veneer laid across the run. */
function crossband(g, x, y, w, h, t) {
  const stave = (sx, sy, sw, sh, vertical) => {
    grain(g, sx, sy, sw, sh, { base: '#6b2510', dark: '#2a0a03', light: '#9a4520', along: vertical ? 'y' : 'x', lines: 5, figure: 0.3 });
  };
  for (let px = x; px < x + w; px += 14) { stave(px, y, Math.min(14, x + w - px), t, true); stave(px, y + h - t, Math.min(14, x + w - px), t, true); }
  for (let py = y + t; py < y + h - t; py += 14) { stave(x, py, t, Math.min(14, y + h - t - py), false); stave(x + w - t, py, t, Math.min(14, y + h - t - py), false); }
}

function leaf(g, x, y, a, len, wid, fill) {
  g.save(); g.translate(x, y); g.rotate(a);
  g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.45, -wid, len, 0); g.quadraticCurveTo(len * 0.45, wid, 0, 0);
  g.fillStyle = fill; g.fill();
  g.strokeStyle = 'rgba(30,12,3,0.75)'; g.lineWidth = 1.2; g.stroke();
  g.beginPath(); g.moveTo(1, 0); g.lineTo(len * 0.85, 0); g.stroke();
  g.restore();
}

function flower(g, x, y, r, petals, fill, heart) {
  for (let i = 0; i < petals; i++) leaf(g, x, y, (i / petals) * Math.PI * 2 + R(-0.1, 0.1), r, r * 0.42, fill);
  g.beginPath(); g.arc(x, y, r * 0.26, 0, Math.PI * 2); g.fillStyle = heart; g.fill();
}

function vine(g, x0, y0, cx, cy, x1, y1, leaves, size) {
  g.strokeStyle = SATIN; g.lineWidth = 3;
  g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(cx, cy, x1, y1); g.stroke();
  for (let i = 1; i <= leaves; i++) {
    const t = i / (leaves + 0.4), u = 1 - t;
    const x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1;
    const dx = 2 * u * (cx - x0) + 2 * t * (x1 - cx), dy = 2 * u * (cy - y0) + 2 * t * (y1 - cy);
    const a = Math.atan2(dy, dx) + (i % 2 ? 0.85 : -0.85);
    leaf(g, x, y, a, size * R(0.8, 1.15), size * 0.34, i % 3 ? SATIN : OLIVE);
  }
}

function shellFan(g, x, y, r, a0, a1, ribs = 9) {
  for (let i = 0; i < ribs; i++) {
    const s = a0 + ((a1 - a0) * i) / ribs, e = a0 + ((a1 - a0) * (i + 1)) / ribs;
    const grad = g.createRadialGradient(x, y, r * 0.1, x, y, r);
    grad.addColorStop(0, EBONY); grad.addColorStop(0.35, i % 2 ? ROSE : OLIVE); grad.addColorStop(1, i % 2 ? BOX : SATIN);
    g.beginPath(); g.moveTo(x, y); g.arc(x, y, r * (1 - 0.0), s, e); g.closePath(); g.fillStyle = grad; g.fill();
    g.lineWidth = 1.4; g.strokeStyle = EBONY; g.stroke();
  }
  g.beginPath(); g.arc(x, y, r * 0.2, a0, a1); g.lineTo(x, y); g.fillStyle = BOX; g.fill();
}

function urn(g, cx, y, s) {
  g.fillStyle = SATIN; g.strokeStyle = EBONY; g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(cx - 14 * s, y); g.lineTo(cx + 14 * s, y); g.lineTo(cx + 7 * s, y - 14 * s);
  g.bezierCurveTo(cx + 40 * s, y - 26 * s, cx + 46 * s, y - 62 * s, cx + 26 * s, y - 74 * s);
  g.lineTo(cx - 26 * s, y - 74 * s);
  g.bezierCurveTo(cx - 46 * s, y - 62 * s, cx - 40 * s, y - 26 * s, cx - 7 * s, y - 14 * s);
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = BOX; g.fillRect(cx - 31 * s, y - 82 * s, 62 * s, 8 * s); g.strokeRect(cx - 31 * s, y - 82 * s, 62 * s, 8 * s);
  g.strokeStyle = ROSE; g.lineWidth = 3 * s;
  for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(cx + i * 7 * s, y - 20 * s); g.quadraticCurveTo(cx + i * 13 * s, y - 45 * s, cx + i * 8 * s, y - 70 * s); g.stroke(); }
  for (const d of [-1, 1]) {
    g.strokeStyle = SATIN; g.lineWidth = 4 * s;
    g.beginPath(); g.moveTo(cx + d * 28 * s, y - 72 * s); g.bezierCurveTo(cx + d * 66 * s, y - 92 * s, cx + d * 64 * s, y - 44 * s, cx + d * 39 * s, y - 48 * s); g.stroke();
  }
}

function inlayAtlas() {
  const [c, g] = canvas(...INLAY);
  grain(g, 0, 0, 1024, 1024, { along: 'y', lines: 900 });

  { // tall pillar panel: urn of flowers with rising scrolls
    const [x, y, w, h] = INLAY_PX.pillar;
    grain(g, x, y, w, h, { along: 'y', base: '#451308', lines: 160 });
    crossband(g, x, y, w, h, 22);
    stringing(g, x, y, w, h, 24);
    stringing(g, x, y, w, h, 44, 26);
    const cx = x + w / 2;
    urn(g, cx, y + 600, 1.25);
    vine(g, cx, y + 497, cx - 8, y + 330, cx, y + 150, 11, 40);
    vine(g, cx - 6, y + 497, cx - 106, y + 440, cx - 50, y + 290, 7, 34);
    vine(g, cx + 6, y + 497, cx + 106, y + 440, cx + 50, y + 290, 7, 34);
    vine(g, cx - 4, y + 420, cx - 96, y + 320, cx - 26, y + 205, 5, 28);
    vine(g, cx + 4, y + 420, cx + 96, y + 320, cx + 26, y + 205, 5, 28);
    flower(g, cx, y + 140, 40, 9, BOX, ROSE);
    flower(g, cx - 52, y + 280, 27, 8, SATIN, EBONY);
    flower(g, cx + 52, y + 280, 27, 8, SATIN, EBONY);
    flower(g, cx - 22, y + 202, 18, 7, BOX, ROSE);
    flower(g, cx + 22, y + 202, 18, 7, BOX, ROSE);
    shellFan(g, cx, y + 704, 44, Math.PI, Math.PI * 2, 11);
    shellFan(g, cx, y + 62, 36, 0, Math.PI, 9);
    vine(g, cx, y + 650, cx - 80, y + 660, cx - 62, y + 590, 4, 20);
    vine(g, cx, y + 650, cx + 80, y + 660, cx + 62, y + 590, 4, 20);
  }
  { // wide panel under the windows: quarter fans and a shell oval
    const [x, y, w, h] = INLAY_PX.wide;
    grain(g, x, y, w, h, { along: 'x', base: '#4a150a', lines: 260 });
    crossband(g, x, y, w, h, 20);
    stringing(g, x, y, w, h, 22);
    stringing(g, x, y, w, h, 40, 6);
    shellFan(g, x + 42, y + 42, 50, 0, Math.PI / 2, 6);
    shellFan(g, x + w - 42, y + 42, 50, Math.PI / 2, Math.PI, 6);
    shellFan(g, x + 42, y + h - 42, 50, -Math.PI / 2, 0, 6);
    shellFan(g, x + w - 42, y + h - 42, 50, Math.PI, Math.PI * 1.5, 6);
    const cx = x + w / 2, cy = y + h / 2;
    g.beginPath(); g.ellipse(cx, cy, 96, 68, 0, 0, Math.PI * 2); g.fillStyle = '#2c0c05'; g.fill(); g.lineWidth = 5; g.strokeStyle = BOX; g.stroke();
    g.save(); g.translate(cx, cy); g.scale(1.4, 1); shellFan(g, 0, 0, 54, 0, Math.PI * 2, 24); g.restore();
    for (const d of [-1, 1]) {
      vine(g, cx + d * 100, cy, cx + d * 190, cy - 76, cx + d * 288, cy - 6, 9, 30);
      vine(g, cx + d * 100, cy + 4, cx + d * 180, cy + 74, cx + d * 262, cy + 22, 7, 24);
      flower(g, cx + d * 296, cy - 4, 20, 8, BOX, ROSE);
    }
  }
  { // oval medallion
    const [x, y, w, h] = INLAY_PX.oval;
    grain(g, x, y, w, h, { along: 'y', base: '#4a150a', lines: 160 });
    const cx = x + w / 2, cy = y + h / 2;
    g.beginPath(); g.ellipse(cx, cy, 150, 178, 0, 0, Math.PI * 2); g.lineWidth = 16; g.strokeStyle = EBONY; g.stroke(); g.lineWidth = 7; g.strokeStyle = SATIN; g.stroke();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      vine(g, cx, cy, cx + Math.cos(a + 0.5) * 70, cy + Math.sin(a + 0.5) * 80, cx + Math.cos(a) * 118, cy + Math.sin(a) * 142, 4, 28);
    }
    flower(g, cx, cy, 52, 12, BOX, ROSE);
  }
  { // end wall: arched panel, a sunburst over wooded hills
    const [x, y, w, h] = INLAY_PX.arch;
    grain(g, x, y, w, h, { along: 'y', base: '#431207', lines: 220 });
    crossband(g, x, y, w, h, 20);
    stringing(g, x, y, w, h, 22);
    const cx = x + w / 2;
    g.save();
    g.beginPath(); g.moveTo(x + 60, y + 520); g.lineTo(x + 60, y + 220); g.arc(cx, y + 220, w / 2 - 60, Math.PI, 0); g.lineTo(x + w - 60, y + 520); g.closePath(); g.clip();
    const sky = g.createLinearGradient(0, y + 80, 0, y + 440);
    sky.addColorStop(0, '#7a3214'); sky.addColorStop(1, '#d29a4e');
    g.fillStyle = sky; g.fillRect(x, y, w, 540);
    for (let i = 0; i < 25; i++) {
      g.beginPath(); g.moveTo(cx, y + 360);
      const a = Math.PI + (i / 25) * Math.PI;
      g.lineTo(cx + Math.cos(a) * 400, y + 360 + Math.sin(a) * 400);
      g.lineTo(cx + Math.cos(a + 0.06) * 400, y + 360 + Math.sin(a + 0.06) * 400);
      g.fillStyle = 'rgba(232,192,120,0.55)'; g.fill();
    }
    g.beginPath(); g.arc(cx, y + 362, 44, 0, Math.PI * 2); g.fillStyle = BOX; g.fill();
    const hill = (base, amp, fill, ph) => {
      g.beginPath(); g.moveTo(x, y + 540);
      for (let px = 0; px <= w; px += 8) g.lineTo(x + px, y + base + Math.sin(px * 0.021 + ph) * amp + Math.sin(px * 0.056 + ph * 2) * amp * 0.35);
      g.lineTo(x + w, y + 540); g.fillStyle = fill; g.fill();
    };
    hill(372, 26, OLIVE, 1.2); hill(416, 22, ROSE, 3.6); hill(458, 18, '#3a1608', 5.2);
    for (let i = 0; i < 36; i++) {
      const px = R(x + 60, x + w - 60), py = R(y + 430, y + 505), s = R(6, 16);
      g.beginPath(); g.moveTo(px, py - s * 2); g.lineTo(px + s * 0.55, py); g.lineTo(px - s * 0.55, py); g.fillStyle = EBONY; g.fill();
    }
    g.restore();
    g.lineWidth = 12; g.strokeStyle = EBONY;
    g.beginPath(); g.moveTo(x + 60, y + 520); g.lineTo(x + 60, y + 220); g.arc(cx, y + 220, w / 2 - 60, Math.PI, 0); g.lineTo(x + w - 60, y + 520); g.closePath(); g.stroke();
    g.lineWidth = 5; g.strokeStyle = BOX; g.stroke();
    vine(g, cx, y + 650, cx - 100, y + 700, cx - 130, y + 590, 8, 30);
    vine(g, cx, y + 650, cx + 100, y + 700, cx + 130, y + 590, 8, 30);
    flower(g, cx, y + 648, 34, 10, BOX, ROSE);
  }
  { // polished table top: quartered veneer, banding and a corner-fanned centre
    const [x, y, w, h] = INLAY_PX.table;
    grain(g, x, y, w, h, { along: 'x', base: '#52180b', light: '#8c3418', lines: 220, figure: 0.9 });
    crossband(g, x, y, w, h, 26);
    stringing(g, x, y, w, h, 28);
    for (const [px, py, a] of [[48, 48, 0], [w - 48, 48, 1], [w - 48, h - 48, 2], [48, h - 48, 3]]) shellFan(g, x + px, y + py, 36, a * Math.PI / 2, (a + 1) * Math.PI / 2, 5);
    g.save(); g.translate(x + w / 2, y + h / 2); g.scale(1.25, 0.85); shellFan(g, 0, 0, 52, 0, Math.PI * 2, 22); g.restore();
  }
  {
    const [x, y, w, h] = INLAY_PX.band;
    grain(g, x, y, w, h, { along: 'x', base: '#45140a', lines: 90 });
    crossband(g, x, y, w, h, 20);
    stringing(g, x, y, w, h, 22);
  }
  const rects = Object.fromEntries(Object.entries(INLAY_PX).map(([k, v]) => [k, uvRect(...INLAY)([v[0] + 1, v[1] + 1, v[2] - 2, v[3] - 2])]));
  return { texture: toTexture(c), rects };
}

function woodTexture() {
  // Modern subway interior brushed satin FRP / anodized aluminum wall panel texture
  const S = 512;
  const [c, g] = canvas(S, S);
  g.fillStyle = '#dde2e8';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 650; i++) {
    g.globalAlpha = R(0.015, 0.05);
    g.fillStyle = rand() < 0.5 ? '#ffffff' : '#aeb6c2';
    g.fillRect(0, R(0, S), S, R(1, 3));
  }
  g.globalAlpha = 0.08;
  g.strokeStyle = '#b6beca';
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(0, S); g.stroke();
  return toTexture(c, { repeat: true });
}

// ------------------------------------------------------------------ subway non-slip PVC floor (tiles seamlessly, 0.64 m square)
function carpetTexture() {
  const S = 512;
  const [c, g] = canvas(S, S);
  g.fillStyle = '#5a626d';
  g.fillRect(0, 0, S, S);
  // Subtle non-slip terrazzo/vinyl flecks (white, light grey, dark slate, subtle blue)
  const tones = ['#7c8592', '#8f98a6', '#3d434c', '#48566b', '#b8c0cc'];
  for (let i = 0; i < 6500; i++) {
    g.fillStyle = tones[Math.floor(R(0, tones.length))];
    g.globalAlpha = R(0.2, 0.55);
    const rx = R(0, S), ry = R(0, S), rw = R(1.5, 4.2), rh = R(1.5, 4.2);
    g.fillRect(rx, ry, rw, rh);
    if (rx > S - 5) g.fillRect(rx - S, ry, rw, rh);
    if (ry > S - 5) g.fillRect(rx, ry - S, rw, rh);
  }
  g.globalAlpha = 1;
  return toTexture(c, { repeat: true });
}

// ------------------------------------------------------------------ subway route map, LCD PID, safety notice, door glass
const ART = [1024, 1024];
const ART_PX = {
  paintingA: [0, 0, 448, 320],
  paintingB: [448, 0, 448, 320],
  clock: [0, 320, 256, 256],
  menu: [256, 320, 192, 256],
  notice: [448, 336, 384, 96],
  etched: [640, 448, 256, 512],
  lace: [0, 592, 384, 400],
  white: [940, 20, 40, 40],
};

const DEFAULT_STOPS = ['용산', '노량진', '대방', '신길'];

function drawRouteMap(g, [x, y, w, h], info = {}) {
  const stops = info.stops?.length ? info.stops : DEFAULT_STOPS;
  const pos = Math.max(0, Math.min(stops.length - 1, info.trainPos ?? 0.5));
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#f6f8fb'; g.fillRect(x, y, w, h);
  g.fillStyle = '#0052a4'; g.fillRect(x, y, w, 52);
  g.fillStyle = '#ffffff'; g.font = '800 22px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText('1호선 노선 안내 · LINE 1 ROUTE MAP', x + 18, y + 27);
  const x0 = x + 52, x1 = x + w - 52;
  const riverX = x0 + (0.5 / Math.max(1, stops.length - 1)) * (x1 - x0);
  g.fillStyle = '#cbe3f8';
  g.fillRect(riverX - 24, y + 52, 48, h - 52);
  g.fillStyle = '#4e8bc4'; g.font = '700 13px system-ui, sans-serif'; g.textAlign = 'center';
  g.fillText('한강', riverX, y + h - 22);
  const ly = y + 170;
  g.strokeStyle = '#b9c8dc'; g.lineWidth = 14; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, ly); g.lineTo(x1, ly); g.stroke();
  const tx = x0 + (pos / Math.max(1, stops.length - 1)) * (x1 - x0);
  g.strokeStyle = '#0052a4'; g.lineWidth = 14;
  g.beginPath(); g.moveTo(x0, ly); g.lineTo(tx, ly); g.stroke();
  stops.forEach((st, i) => {
    const sx = x0 + (i / Math.max(1, stops.length - 1)) * (x1 - x0);
    const passed = i <= pos + 0.02;
    const isNext = Math.abs(i - Math.ceil(pos)) < 0.01;
    g.beginPath(); g.arc(sx, ly, isNext ? 11 : 9, 0, Math.PI * 2);
    g.fillStyle = isNext ? '#ffb800' : passed ? '#0052a4' : '#ffffff';
    g.fill();
    g.lineWidth = 3.5; g.strokeStyle = '#0052a4'; g.stroke();
    g.fillStyle = isNext ? '#003a75' : '#182230';
    g.font = `${isNext ? '800' : '700'} 16px system-ui, sans-serif`; g.textAlign = 'center';
    g.fillText(st, sx, ly + (i % 2 === 0 ? -26 : 30));
  });
  g.beginPath(); g.arc(tx, ly, 7, 0, Math.PI * 2); g.fillStyle = '#ff3b30'; g.fill();
  g.lineWidth = 2.5; g.strokeStyle = '#ffffff'; g.stroke();
  g.strokeStyle = '#cfd6e0'; g.lineWidth = 4; g.strokeRect(x + 2, y + 2, w - 4, h - 4);
  g.restore();
}

function drawLcdPid(g, [x, y, w, h], info = {}) {
  const title = info.header || '이번 역 · THIS STATION';
  const currentName = info.currentName || '노량진 · Noryangjin';
  const tri = info.tri || ['용산', '노량진', '대방'];
  const activeIdx = info.triActive ?? 1;
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = '#0d1522'; g.fillRect(x, y, w, h);
  g.fillStyle = '#0052a4'; g.fillRect(x, y, w, 58);
  g.fillStyle = '#ffffff'; g.font = '800 22px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText(title, x + 20, y + 30);
  g.textAlign = 'right'; g.fillStyle = '#8ec5ff'; g.font = '700 19px system-ui, sans-serif';
  g.fillText(info.dest || '1호선 신길행', x + w - 20, y + 30);
  g.textAlign = 'center';
  g.fillStyle = '#ffffff'; g.font = '800 40px system-ui, sans-serif';
  g.fillText(currentName, x + w / 2, y + 132);
  g.strokeStyle = '#0066cc'; g.lineWidth = 10;
  g.beginPath(); g.moveTo(x + 56, y + 218); g.lineTo(x + w - 56, y + 218); g.stroke();
  const xs = [x + 90, x + w / 2, x + w - 90];
  for (let i = 0; i < 3; i++) {
    const sx = xs[i];
    const active = i === activeIdx;
    g.beginPath(); g.arc(sx, y + 218, active ? 13 : 9, 0, Math.PI * 2);
    g.fillStyle = active ? '#ffbe2e' : i < activeIdx ? '#4ca3ff' : '#ffffff'; g.fill();
    g.fillStyle = active ? '#ffbe2e' : '#a8b8cc'; g.font = '700 18px system-ui, sans-serif';
    g.fillText(tri[i] || '', sx, y + 256);
  }
  g.strokeStyle = '#283446'; g.lineWidth = 6; g.strokeRect(x + 3, y + 3, w - 6, h - 6);
  g.restore();
}

function artAtlas() {
  const [c, g] = canvas(...ART);
  drawRouteMap(g, ART_PX.paintingA);
  drawLcdPid(g, ART_PX.paintingB);
  { // KORAIL circular car emblem
    const [x, y, w] = ART_PX.clock; const r = w / 2;
    g.save(); g.translate(x + r, y + r);
    g.beginPath(); g.arc(0, 0, r - 6, 0, Math.PI * 2); g.fillStyle = '#0052a4'; g.fill();
    g.beginPath(); g.arc(0, 0, r - 20, 0, Math.PI * 2); g.fillStyle = '#f5f8fc'; g.fill();
    g.fillStyle = '#0052a4'; g.font = '900 92px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('1', 0, 6);
    g.restore();
  }
  {
    const [x, y, w, h] = ART_PX.menu;
    g.fillStyle = '#eef2f7'; g.fillRect(x, y, w, h);
    g.fillStyle = '#0052a4'; g.fillRect(x, y, w, 40);
    g.fillStyle = '#ffffff'; g.font = '700 18px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText('교통약자 배려석', x + w / 2, y + 26);
  }
  {
    const [x, y, w, h] = ART_PX.notice;
    g.fillStyle = '#f2f5fa'; g.fillRect(x, y, w, h);
    g.fillStyle = '#d9272e'; g.fillRect(x, y, w, 28);
    g.fillStyle = '#ffffff'; g.font = '800 17px system-ui, sans-serif'; g.textAlign = 'center';
    g.fillText('비상시 출입문 수동개방 · EMERGENCY', x + w / 2, y + 19);
    g.fillStyle = '#1e2630'; g.font = '600 15px system-ui, sans-serif';
    g.fillText('열차가 완전히 정차한 후 비상콕크를 당기십시오', x + w / 2, y + 56);
    g.fillText('노약자 · 임산부 · 장애인을 위해 자리를 양보합시다', x + w / 2, y + 80);
  }
  { // Automatic glass gangway door decal
    const [x, y, w, h] = ART_PX.etched;
    g.fillStyle = '#3c4a5a'; g.fillRect(x, y, w, h);
    g.fillStyle = '#0052a4'; g.fillRect(x + 12, y + h * 0.46, w - 24, 38);
    g.fillStyle = '#d9272e'; g.fillRect(x + 12, y + h * 0.46 + 38, w - 24, 12);
    g.fillStyle = '#ffffff'; g.font = '800 24px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('자동문 · AUTO', x + w / 2, y + h * 0.46 + 19);
    g.strokeStyle = '#9fb0c4'; g.lineWidth = 4;
    g.strokeRect(x + 10, y + 10, w - 20, h - 20);
  }
  {
    const [x, y, w, h] = ART_PX.lace;
    g.fillStyle = '#ffffff'; g.fillRect(x, y, w, h);
  }
  { const [x, y, w, h] = ART_PX.white; g.fillStyle = '#ffffff'; g.fillRect(x - 10, y - 10, w + 20, h + 20); }
  const rects = Object.fromEntries(Object.entries(ART_PX).map(([k, v]) => [k, uvRect(...ART)(v)]));
  const texture = toTexture(c);
  return { texture, rects, canvas: c, ctx: g };
}

export function createTrainTextures() {
  const art = artAtlas();
  return {
    decals: decalAtlas(),
    wood: woodTexture(),
    inlay: inlayAtlas(),
    carpet: carpetTexture(),
    art,
    updateRouteDisplay(info) {
      drawRouteMap(art.ctx, ART_PX.paintingA, info);
      drawLcdPid(art.ctx, ART_PX.paintingB, info);
      art.texture.needsUpdate = true;
    },
  };
}
