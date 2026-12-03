// Six Korean urban building prefabs seen from the line (after fableflight's East-Asian facade vocabulary:
// balcony-band slab apartments, curtain-wall offices, sign-covered 근린생활 buildings, piloti villas),
// plus the glass landmark tower on the station plaza.
// Local frame: front of the building toward +Z (it faces the line or the street), ground at y = 0,
// foundations run down to -1.15.
//   variant 0  piloti brick villa (필로티 다세대)        3  stone villa with a mansard rim
//   variant 1  mixed-use shop building (근린생활시설)   4  20-storey slab apartment (판상형 고층 아파트)
//   variant 2  curtain-wall office tower (오피스 빌딩)   5  12-storey apartment block
// Instance palette modes used here: 1 white/grey render, 2 brick, 6 and 7 brand / signage accents.
import { KIND } from './materials.js';
import {
  builtWriter, paint, wallFrame, panel, relief, window_, door,
} from './buildkit.js';

export const HOUSE_COUNT = 6;

const faces = (cx, cz, sx, sz) => ({
  front: wallFrame(cx, 0, cz + sz / 2, 0),
  back: wallFrame(cx, 0, cz - sz / 2, Math.PI),
  right: wallFrame(cx + sx / 2, 0, cz, Math.PI / 2),
  left: wallFrame(cx - sx / 2, 0, cz, -Math.PI / 2),
});

function plinth(w, cx, cz, sx, sz, hex = 0x6f757d) {
  paint(w, KIND.ASHLAR, hex);
  w.box(cx - sx / 2 - 0.08, -1.15, cz - sz / 2 - 0.08, cx + sx / 2 + 0.08, 0.25, cz + sz / 2 + 0.08, { bottom: true });
}

/** Parapet, roof slab and coping. Korean roofs are mostly painted with green waterproofing. */
function flatRoof(w, cx, cz, sx, sz, h, { wallKind = KIND.PLASTER, wallHex = 0xe2e0da, wallMode = 0, parapet = 0.9, roofHex = 0x4f7f62, copingHex = 0xb8bcc2 } = {}) {
  const t = 0.24;
  paint(w, wallKind, wallHex, { mode: wallMode });
  w.box(cx - sx / 2, h, cz + sz / 2 - t, cx + sx / 2, h + parapet, cz + sz / 2, { top: true });
  w.box(cx - sx / 2, h, cz - sz / 2, cx + sx / 2, h + parapet, cz - sz / 2 + t, { top: true });
  w.box(cx - sx / 2, h, cz - sz / 2 + t, cx - sx / 2 + t, h + parapet, cz + sz / 2 - t, { top: true });
  w.box(cx + sx / 2 - t, h, cz - sz / 2 + t, cx + sx / 2, h + parapet, cz + sz / 2 - t, { top: true });
  paint(w, KIND.PAINT, roofHex);
  w.box(cx - sx / 2 + t, h - 0.1, cz - sz / 2 + t, cx + sx / 2 - t, h + 0.06, cz + sz / 2 - t, { bottom: true });
  paint(w, KIND.COPING, copingHex);
  w.box(cx - sx / 2 - 0.05, h + parapet, cz - sz / 2 - 0.05, cx + sx / 2 + 0.05, h + parapet + 0.09, cz + sz / 2 + 0.05, { bottom: true });
}

/** A pane of glass on a face; `id` lets each one light up on its own at night. */
function glass(w, F, u0, v0, u1, v1, n, id, hex = 0x33424e) {
  paint(w, KIND.GLASS, hex, { id });
  panel(w, F, u0, v0, u1, v1, n);
}

// Seven-segment numerals: the big block number painted high on every apartment's end wall (101동 ...).
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' };
function numerals(w, F, text, u, v, h, n = 0.06) {
  const dw = h * 0.56, t = h * 0.14, gap = h * 0.28;
  let x = u - (text.length * dw + (text.length - 1) * gap) / 2;
  for (const ch of text) {
    const s = SEG[ch] ?? '';
    const r = (u0, v0, u1, v1) => relief(w, F, x + u0, v + v0, x + u1, v + v1, 0, n);
    if (s.includes('a')) r(0, h - t, dw, h);
    if (s.includes('b')) r(dw - t, h / 2, dw, h);
    if (s.includes('c')) r(dw - t, 0, dw, h / 2);
    if (s.includes('d')) r(0, 0, dw, t);
    if (s.includes('e')) r(0, 0, t, h / 2);
    if (s.includes('f')) r(0, h / 2, t, h);
    if (s.includes('g')) r(0, h / 2 - t / 2, dw, h / 2 + t / 2);
    x += dw + gap;
  }
}

/** Little blue rooftop water tank on legs. */
function waterTank(w, x, y, z, r = 0.75) {
  paint(w, KIND.IRON, 0x6f777f);
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) w.cube(x + a * r * 0.6, y + 0.3, z + b * r * 0.6, 0.08, 0.6, 0.08);
  paint(w, KIND.PAINT, 0x2f69ad);
  w.cylinder(x, y + 0.6, z, r, r, 1.5, 10, { cap: true });
}

/** Air-conditioner condenser box hung on a wall face. */
function aircon(w, F, u, v) {
  paint(w, KIND.WHITE, 0xd9dcdf);
  relief(w, F, u - 0.4, v, u + 0.4, v + 0.6, 0, 0.32);
  paint(w, KIND.IRON, 0x40464d);
  relief(w, F, u - 0.24, v + 0.1, u + 0.24, v + 0.5, 0.32, 0.335);
}

// ------------------------------------------------------------------------------------------- apartments
/**
 * Korean slab apartment (판상형): continuous glazed balcony bands on the front, unit party walls standing
 * proud between them, piloti lobby on the ground, stair cores on the back, a brand-coloured end wall
 * with the block number, and the rooftop crown frame every Seoul skyline is made of.
 */
function slabApartment(w, { sx, sz, floors, units, fh = 2.8, piloti = true, number = '101', crown = true, frameHex = 0xc9ced4 }) {
  const g0 = piloti ? 3.8 : 0.9;
  const h = g0 + floors * fh;
  const bd = 1.4;
  const F = faces(0, 0, sx, sz);
  const unitW = sx / units;
  let id = 1;

  plinth(w, 0, 0, sx, sz + bd, 0x5f656d);
  // main mass
  paint(w, KIND.PLASTER, 0xe6e3dc, { mode: 1 });
  w.box(-sx / 2, piloti ? g0 : -0.3, -sz / 2, sx / 2, h, sz / 2, piloti ? { top: true } : { top: true, bottom: true });

  if (piloti) {
    // open ground floor: columns, a glazed lobby, a dark stone core
    paint(w, KIND.ASHLAR, 0x7b8188);
    for (let i = 0; i <= units; i++) {
      const x = Math.min(sx / 2 - 0.4, Math.max(-sx / 2 + 0.4, -sx / 2 + i * unitW));
      for (const z of [sz / 2 - 0.4, -sz / 2 + 0.4]) w.box(x - 0.38, 0.2, z - 0.38, x + 0.38, g0, z + 0.38, { top: true, bottom: true });
    }
    paint(w, KIND.ASHLAR, 0x50565e);
    w.box(-unitW * 0.55, 0.2, -sz / 2 + 1.2, unitW * 0.55, g0, sz / 2 - 2.2, { top: true, bottom: true });
    const lobby = wallFrame(0, 0, sz / 2 - 2.2, 0);
    glass(w, lobby, -unitW * 0.5, 0.3, unitW * 0.5, g0 - 0.4, 0.02, id++, 0x3c4c58);
    paint(w, KIND.IRON, 0xb9bec4);
    for (const u of [-unitW * 0.25, 0, unitW * 0.25]) relief(w, lobby, u - 0.04, 0.3, u + 0.04, g0 - 0.4, 0, 0.08);
    // entrance canopy
    paint(w, KIND.PLASTER, 0xe6e3dc, { mode: 1 });
    w.box(-unitW * 0.6, g0 - 0.6, sz / 2 - 2.2, unitW * 0.6, g0 - 0.35, sz / 2 + 0.6);
  } else {
    // ground floor of a non-piloti block: a strip of stone with small windows
    paint(w, KIND.ASHLAR, 0x8a8f95);
    relief(w, F.front, -sx / 2, -0.3, sx / 2, g0, 0, 0.12);
  }

  // ---- front: balcony bands ----
  for (let k = 0; k <= floors; k++) {
    const v = g0 + k * fh;
    // floor slab edge
    paint(w, KIND.PLASTER, 0xeeece6, { mode: 1 });
    relief(w, F.front, -sx / 2, v - 0.12, sx / 2, v + 0.16, 0, bd + 0.06);
    if (k === floors) break;
    // solid balcony parapet with a thin brand line
    paint(w, KIND.WHITE, 0xdcdfe2);
    relief(w, F.front, -sx / 2 + 0.2, v + 0.16, sx / 2 - 0.2, v + 0.95, bd - 0.14, bd);
    paint(w, KIND.PAINT, 0x2b4c7e, { mode: 6 });
    relief(w, F.front, -sx / 2 + 0.2, v + 0.78, sx / 2 - 0.2, v + 0.86, bd, bd + 0.015);
    // balcony glazing, a frame rail along its foot and a mullion per unit
    for (let i = 0; i < units; i++) {
      const u0 = -sx / 2 + i * unitW + 0.22, u1 = -sx / 2 + (i + 1) * unitW - 0.22;
      glass(w, F.front, u0, v + 0.95, u1, v + fh - 0.12, bd - 0.1, id++, 0x3a4a56);
      paint(w, KIND.IRON, frameHex);
      const um = (u0 + u1) / 2;
      relief(w, F.front, um - 0.04, v + 0.95, um + 0.04, v + fh - 0.12, bd - 0.12, bd - 0.04);
    }
    paint(w, KIND.IRON, frameHex);
    relief(w, F.front, -sx / 2 + 0.2, v + 0.93, sx / 2 - 0.2, v + 1.02, bd - 0.14, bd - 0.03);
  }
  // party walls standing proud between the units
  paint(w, KIND.PLASTER, 0xe6e3dc, { mode: 1 });
  for (let i = 0; i <= units; i++) {
    const u = Math.min(sx / 2 - 0.16, Math.max(-sx / 2 + 0.16, -sx / 2 + i * unitW));
    relief(w, F.front, u - 0.16, g0, u + 0.16, h + 0.2, 0, bd + 0.1);
  }

  // ---- back: windows, condensers, stair cores ----
  for (let k = 0; k < floors; k++) {
    const v = g0 + k * fh;
    for (let i = 0; i < units; i++) {
      const uc = -sx / 2 + (i + 0.5) * unitW;
      for (const du of [-unitW * 0.24, unitW * 0.24]) {
        glass(w, F.back, uc + du - 0.75, v + 0.95, uc + du + 0.75, v + 2.2, 0.03, id++);
        paint(w, KIND.COPING, 0xb9bcc0);
        relief(w, F.back, uc + du - 0.85, v + 0.85, uc + du + 0.85, v + 0.95, 0, 0.12);
      }
      if ((k + i) % 3 === 0) aircon(w, F.back, uc, v + 0.2);
    }
  }
  paint(w, KIND.PLASTER, 0xdedbd3, { mode: 1 });
  const cores = units > 3 ? [-unitW, unitW] : [0];
  for (const u of cores) {
    relief(w, F.back, u - 1.4, piloti ? 0.2 : -0.3, u + 1.4, h + 3.0, 0, 2.2);
    for (let k = 0; k < floors; k++) {
      const v = g0 + k * fh + fh * 0.45;
      paint(w, KIND.GLASS, 0x34404a, { id: id++ });
      panel(w, F.back, u - 0.35, v, u + 0.35, v + 1.0, 2.23);
    }
    paint(w, KIND.PLASTER, 0xdedbd3, { mode: 1 });
  }

  // ---- end walls: brand colour, block number, a column of small windows ----
  for (const S of [F.left, F.right]) {
    paint(w, KIND.PAINT, 0x1f5fa8, { mode: 6 });
    relief(w, S, -sz / 2 + 0.5, g0 + fh, -sz / 2 + 1.6, h - 0.5, 0, 0.08);
    paint(w, KIND.PAINT, 0x7c8ea6, { mode: 7 });
    relief(w, S, -sz / 2 + 1.75, g0 + fh * 2, -sz / 2 + 2.15, h - 0.5, 0, 0.08);
    paint(w, KIND.PAINT, 0x3d434b);
    numerals(w, S, number, sz * 0.12, h - 6.2, 2.8);
    for (let k = 0; k < floors; k++) {
      const v = g0 + k * fh + 1.0;
      glass(w, S, sz / 2 - 2.4, v, sz / 2 - 1.5, v + 1.1, 0.03, id++);
    }
  }

  // ---- roof ----
  flatRoof(w, 0, 0, sx, sz, h, { wallHex: 0xe6e3dc, wallMode: 1, parapet: 1.0 });
  paint(w, KIND.PLASTER, 0xeeece6, { mode: 1 });
  relief(w, F.front, -sx / 2, h, sx / 2, h + 1.0, 0, bd + 0.06);
  // lift machine rooms over the cores
  for (const u of cores) {
    paint(w, KIND.PLASTER, 0xdedbd3, { mode: 1 });
    w.box(u - 1.6, h, -sz / 2 - 2.2, u + 1.6, h + 3.4, -sz / 2 + 2.4, { bottom: true });
  }
  waterTank(w, sx * 0.3, h, -sz * 0.1);
  if (crown) {
    // crown frame: two tall blades at the ends joined by a beam, brand colour on the inside faces
    const ch = 5.2;
    paint(w, KIND.PLASTER, 0xeeece6, { mode: 1 });
    for (const s of [-1, 1]) w.box(s * sx / 2 - (s > 0 ? 0.5 : 0), h, -sz / 2, s * sx / 2 + (s < 0 ? 0.5 : 0), h + ch, sz / 2 + bd, { bottom: true });
    w.box(-sx / 2, h + ch - 0.7, sz / 2 + bd - 0.8, sx / 2, h + ch, sz / 2 + bd, { bottom: false });
    paint(w, KIND.PAINT, 0x1f5fa8, { mode: 6 });
    w.box(-sx / 2 + 0.5, h + ch - 1.05, sz / 2 + bd - 0.75, sx / 2 - 0.5, h + ch - 0.7, sz / 2 + bd - 0.05);
    // the lit brand mark on the crown
    paint(w, KIND.SIGNAL, 0xf2f4f6);
    w.box(-1.6, h + ch - 0.62, sz / 2 + bd + 0.0, 1.6, h + ch - 0.08, sz / 2 + bd + 0.08);
  }
}

// --------------------------------------------------------------------------------------- office tower
/** Curtain-wall tower: glass by the floor, silver mullions, dark spandrels, an LED-lined crown. */
function towerBody(w, { px, pz, ph, tx, tz, floors, fh = 3.6, glassHex = 0x3d5869, podiumHex = 0x50565e, sign = true }) {
  let id = 1;
  // podium: dark stone with shopfront glazing and a canopy
  plinth(w, 0, 0, px, pz, 0x3f444b);
  paint(w, KIND.ASHLAR, podiumHex);
  w.box(-px / 2, -0.3, -pz / 2, px / 2, ph, pz / 2, { top: true, bottom: true });
  const P = faces(0, 0, px, pz);
  for (const [S, len] of [[P.front, px], [P.back, px], [P.left, pz], [P.right, pz]]) {
    for (let u = -len / 2 + 0.6; u < len / 2 - 1.2; u += 3.0) {
      glass(w, S, u, 0.35, u + 2.8, ph * 0.5 - 0.5, 0.03, id++, 0x2f3d48);
      glass(w, S, u, ph * 0.5 + 0.3, u + 2.8, ph - 0.6, 0.03, id++, glassHex);
    }
  }
  paint(w, KIND.IRON, 0x2c3138);
  relief(w, P.front, -px / 2 + 1, ph * 0.5 - 0.35, px / 2 - 1, ph * 0.5 - 0.05, 0, 2.2);
  paint(w, KIND.COPING, 0x8d939b);
  w.box(-px / 2 - 0.1, ph, -pz / 2 - 0.1, px / 2 + 0.1, ph + 0.5, pz / 2 + 0.1, { bottom: true });
  paint(w, KIND.PAINT, 0x4f7f62);
  w.box(-px / 2 + 0.3, ph + 0.5, -pz / 2 + 0.3, px / 2 - 0.3, ph + 0.56, pz / 2 - 0.3, { bottom: true });

  // tower core (seen through the glass at grazing angles)
  const th = ph + floors * fh;
  paint(w, KIND.PAINT, 0x1d2329);
  w.box(-tx / 2, ph, -tz / 2, tx / 2, th, tz / 2, { bottom: true, top: true });
  const T = faces(0, 0, tx, tz);
  for (const [S, len] of [[T.front, tx], [T.back, tx], [T.left, tz], [T.right, tz]]) {
    for (let k = 0; k < floors; k++) {
      const v = ph + k * fh;
      glass(w, S, -len / 2, v + 0.95, len / 2, v + fh, 0.04, id++, glassHex);
      // spandrel: opaque back-painted glass over the slab
      paint(w, KIND.IRON, 0x2a333c);
      relief(w, S, -len / 2, v, len / 2, v + 0.95, 0, 0.06);
    }
    // mullions every 1.5 m and heavier corner posts
    paint(w, KIND.IRON, 0xa9b1ba);
    const n = Math.max(2, Math.round(len / 1.5));
    for (let i = 1; i < n; i++) {
      const u = -len / 2 + (i * len) / n;
      relief(w, S, u - 0.045, ph, u + 0.045, th, 0, 0.2);
    }
    relief(w, S, -len / 2, ph, -len / 2 + 0.2, th + 0.3, 0, 0.22);
    relief(w, S, len / 2 - 0.2, ph, len / 2, th + 0.3, 0, 0.22);
  }
  // crown: a glass screen around the plant, edged with an LED line, company sign on the front
  paint(w, KIND.PAINT, 0x1d2329);
  w.box(-tx / 2 + 1.2, th, -tz / 2 + 1.2, tx / 2 - 1.2, th + 3.8, tz / 2 - 1.2, { bottom: true });
  for (const [S, len] of [[T.front, tx], [T.back, tx], [T.left, tz], [T.right, tz]]) {
    glass(w, S, -len / 2, th, len / 2, th + 2.6, 0.04, id++, glassHex);
    paint(w, KIND.SIGNAL, 0xd8f0ff);
    relief(w, S, -len / 2, th + 2.6, len / 2, th + 2.75, 0, 0.12);
  }
  paint(w, KIND.COPING, 0x9aa1a9);
  w.box(-tx / 2 - 0.05, th + 2.75, -tz / 2 - 0.05, tx / 2 + 0.05, th + 2.95, tz / 2 + 0.05, { bottom: true });
  if (sign) {
    paint(w, KIND.SIGNAL, 0x1f5fa8, { mode: 6 });
    relief(w, T.front, -tx * 0.3, th - 2.6, tx * 0.3, th - 0.6, 0.06, 0.3);
    paint(w, KIND.SIGNAL, 0xf2f4f6);
    relief(w, T.front, -tx * 0.26, th - 2.2, -tx * 0.26 + 1.6, th - 1.0, 0.3, 0.36);
  }
  // aircraft warning lights
  paint(w, KIND.LAMP, 0xff5a4a);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) w.cube(sx * (tx / 2 - 0.4), th + 3.2, sz * (tz / 2 - 0.4), 0.22, 0.3, 0.22);
  return th;
}

function officeTower(w) {
  towerBody(w, { px: 15, pz: 12, ph: 8.4, tx: 12, tz: 9.6, floors: 14 });
}

// ------------------------------------------------------------------------------------- shop building
/** 근린생활시설: shopfront, a sign board on every floor (clinic, academy, café ...), a projecting sign. */
function shopBuilding(w) {
  const sx = 11, sz = 9, fh = 3.3, floors = 5, g = 4.2;
  const h = g + (floors - 1) * fh;
  const F = faces(0, 0, sx, sz);
  let id = 1;
  plinth(w, 0, 0, sx, sz, 0x4b5159);
  paint(w, KIND.ASHLAR, 0xb9b3a8, { mode: 1 });
  w.box(-sx / 2, -0.3, -sz / 2, sx / 2, h, sz / 2, { top: true, bottom: true });

  // ground: plate glass on the front and the street side, a lit fascia above
  for (const [S, len] of [[F.front, sx], [F.right, sz]]) {
    glass(w, S, -len / 2 + 0.4, 0.3, len / 2 - 0.4, g - 1.1, 0.03, id++, 0x2b3742);
    paint(w, KIND.IRON, 0x2a2f35);
    for (let u = -len / 2 + 0.4; u <= len / 2 - 0.39; u += (len - 0.8) / 3) relief(w, S, u - 0.05, 0.3, u + 0.05, g - 1.1, 0, 0.1);
    paint(w, KIND.SIGNAL, 0xc8372d, { mode: 6 });
    relief(w, S, -len / 2 + 0.2, g - 1.0, len / 2 - 0.2, g - 0.2, 0, 0.35);
  }
  door(w, F.front, -sx / 2 + 1.5, 0.08, 1.2, 2.3, { fanlight: false, id: 90, colour: 0x2a313a, mode: 0, stone: 0x8d939b });

  // upper floors: ribbon windows over a sign board
  for (let k = 0; k < floors - 1; k++) {
    const v = g + k * fh;
    glass(w, F.front, -sx / 2 + 0.6, v + 1.05, sx / 2 - 0.6, v + fh - 0.25, 0.03, id++);
    glass(w, F.right, -sz / 2 + 0.8, v + 1.05, sz / 2 - 0.8, v + fh - 0.25, 0.03, id++);
    glass(w, F.back, -2.0, v + 1.1, 2.0, v + 2.4, 0.03, id++);
    paint(w, KIND.IRON, 0x30353b);
    for (const u of [-sx / 4, 0, sx / 4]) relief(w, F.front, u - 0.04, v + 1.05, u + 0.04, v + fh - 0.25, 0, 0.08);
    paint(w, KIND.SIGNAL, 0x2f8f5b, { mode: k % 2 ? 7 : 6 });
    relief(w, F.front, -sx / 2 + 0.6, v + 0.25, k % 2 ? sx * 0.15 : sx / 2 - 0.6, v + 0.95, 0.02, 0.18);
    if (k % 2) {
      paint(w, KIND.SIGNAL, 0xe7e2d2);
      relief(w, F.front, sx * 0.18, v + 0.3, sx / 2 - 0.6, v + 0.9, 0.02, 0.16);
    }
    paint(w, KIND.SIGNAL, 0xe08a1e, { mode: 7 });
    relief(w, F.right, -sz / 2 + 0.8, v + 0.3, sz / 2 - 0.8, v + 0.9, 0.02, 0.16);
    if (k % 2 === 0) aircon(w, F.back, 3.2, v + 0.6);
  }
  // projecting vertical sign on the front corner
  paint(w, KIND.SIGNAL, 0x6b3fa0, { mode: 7 });
  w.box(-sx / 2 + 0.3, g + 0.4, sz / 2, -sx / 2 + 0.62, h - 0.6, sz / 2 + 1.3);
  paint(w, KIND.IRON, 0x3a3f45);
  for (const y of [g + 0.6, h - 0.8]) w.box(-sx / 2 + 0.38, y, sz / 2, -sx / 2 + 0.54, y + 0.12, sz / 2 + 0.3);

  flatRoof(w, 0, 0, sx, sz, h, { wallKind: KIND.ASHLAR, wallHex: 0xb9b3a8, wallMode: 1, parapet: 0.9 });
  // rooftop billboard on a steel frame, a stair house and a tank
  paint(w, KIND.IRON, 0x50575f);
  for (const x of [-2.8, 2.8]) w.box(x - 0.1, h, sz / 2 - 1.3, x + 0.1, h + 3.4, sz / 2 - 1.1, { bottom: true });
  paint(w, KIND.SIGNAL, 0xd4b21c, { mode: 6 });
  w.box(-3.4, h + 1.4, sz / 2 - 1.12, 3.4, h + 3.4, sz / 2 - 0.92);
  paint(w, KIND.ASHLAR, 0xb9b3a8, { mode: 1 });
  w.box(-sx / 2 + 0.4, h, -sz / 2 + 0.4, -sx / 2 + 3.4, h + 2.7, -sz / 2 + 3.6, { bottom: true });
  waterTank(w, 2.6, h, -2.2, 0.6);
}

// --------------------------------------------------------------------------------------------- villas
/** 필로티 다세대: open parking under four floors of flats, small barred windows, green roof and tanks. */
function pilotiVilla(w, { stone = false } = {}) {
  const sx = 11, sz = 9, g0 = 2.9, fh = 2.75, floors = 4;
  const h = g0 + floors * fh;
  const F = faces(0, 0, sx, sz);
  let id = 1;
  plinth(w, 0, 0, sx, sz, 0x5c6066);
  // ground: columns in front, the stair hall and bike store at the back
  paint(w, KIND.ASHLAR, 0x80858b);
  for (const x of [-sx / 2 + 0.3, 0, sx / 2 - 0.3]) w.box(x - 0.3, 0.2, sz / 2 - 0.6, x + 0.3, g0, sz / 2, { top: true, bottom: true });
  paint(w, KIND.ASHLAR, 0x6a6f76);
  w.box(-sx / 2, 0.2, -sz / 2, sx / 2, g0, -sz / 2 + 3.2, { top: true, bottom: true });
  const hall = wallFrame(0, 0, -sz / 2 + 3.2, 0);
  glass(w, hall, -2.4, 0.3, -0.6, 2.5, 0.02, id++, 0x3a4854);
  paint(w, KIND.PAINT, 0xeeeeee);
  w.box(-sx / 2 + 0.2, 0.26, -sz / 2 + 3.4, sx / 2 - 0.2, 0.28, sz / 2 - 0.2);            // parking bays painted on the slab
  paint(w, KIND.PAINT, 0x5b6067);
  w.box(-sx / 2 + 0.3, 0.255, -sz / 2 + 3.4, sx / 2 - 0.3, 0.275, sz / 2 - 0.3);
  paint(w, KIND.PAINT, 0xf0f0f0);
  for (const x of [-sx / 4, sx / 4]) w.box(x - 0.06, 0.276, -sz / 2 + 3.6, x + 0.06, 0.285, sz / 2 - 0.6);

  // flats
  if (stone) paint(w, KIND.ASHLAR, 0xcfc8ba, { mode: 1 });
  else paint(w, KIND.BRICK, 0x8f4938, { mode: 2 });
  w.box(-sx / 2, g0, -sz / 2, sx / 2, h, sz / 2, { top: true });
  // a band of stone under the first floor, cornice at the top
  paint(w, KIND.COPING, stone ? 0x8f8a80 : 0xb8b2a4);
  relief(w, F.front, -sx / 2 - 0.05, g0 - 0.25, sx / 2 + 0.05, g0 + 0.2, 0, 0.14);
  for (let k = 0; k < floors; k++) {
    const v = g0 + k * fh + 0.85;
    window_(w, F.front, -2.9, v, 2.2, 1.45, { id: id++, style: 'small', frame: 0xdfe2e5, surround: false });
    window_(w, F.front, 2.9, v, 2.2, 1.45, { id: id++, style: 'small', frame: 0xdfe2e5, surround: false });
    window_(w, F.front, 0, v + 0.35, 1.0, 0.9, { id: id++, style: 'small', frame: 0xdfe2e5, surround: false });
    // stainless window guards and a shallow flower balcony on the big windows
    paint(w, KIND.IRON, 0xbfc5cb);
    for (const u of [-2.9, 2.9]) {
      relief(w, F.front, u - 1.2, v - 0.2, u + 1.2, v - 0.08, 0, 0.42);
      relief(w, F.front, u - 1.2, v + 0.55, u + 1.2, v + 0.6, 0.38, 0.42);
      for (let s = -1.1; s <= 1.11; s += 0.275) relief(w, F.front, u + s - 0.015, v - 0.08, u + s + 0.015, v + 0.55, 0.39, 0.41);
    }
    for (const S of [F.left, F.right]) window_(w, S, -1.6, v, 1.2, 1.2, { id: id++, style: 'small', frame: 0xdfe2e5, surround: false });
    window_(w, F.back, 2.5, v, 1.6, 1.2, { id: id++, style: 'small', frame: 0xdfe2e5, surround: false });
    window_(w, F.back, -3.2, v + 0.3, 0.8, 0.9, { id: id++, style: 'small', frame: 0xdfe2e5, surround: false });
    if (k % 2 === 0) aircon(w, F.left, 2.0, v - 0.4);
  }
  if (stone) {
    // mansard rim of dark tiles round the roof, as the newer villas wear
    flatRoof(w, 0, 0, sx, sz, h, { wallKind: KIND.ASHLAR, wallHex: 0xcfc8ba, wallMode: 1, parapet: 0.5 });
    paint(w, KIND.SLATE, 0x4b5059);
    const r = 1.1, up = 1.6;
    const c = [[-sx / 2 - 0.3, -sz / 2 - 0.3], [sx / 2 + 0.3, -sz / 2 - 0.3], [sx / 2 + 0.3, sz / 2 + 0.3], [-sx / 2 - 0.3, sz / 2 + 0.3]];
    const ci = [[-sx / 2 + r, -sz / 2 + r], [sx / 2 - r, -sz / 2 + r], [sx / 2 - r, sz / 2 - r], [-sx / 2 + r, sz / 2 - r]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const a = [c[i][0], h, c[i][1]], b = [c[j][0], h, c[j][1]], d = [ci[j][0], h + up, ci[j][1]], e = [ci[i][0], h + up, ci[i][1]];
      const mx = (c[i][0] + c[j][0]) / 2, mz = (c[i][1] + c[j][1]) / 2, ml = Math.hypot(mx, mz) || 1;
      w.quad(a, b, d, e, [(mx / ml) * 0.83, 0.55, (mz / ml) * 0.83], [[0, 0], [sx, 0], [sx, 2], [0, 2]]);
    }
    paint(w, KIND.COPING, 0x8d939b);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      w.beam([ci[i][0], h + up, ci[i][1]], [ci[j][0], h + up, ci[j][1]], 0.18, 0.12);
    }
  } else {
    flatRoof(w, 0, 0, sx, sz, h, { wallKind: KIND.BRICK, wallHex: 0x8f4938, wallMode: 2, parapet: 0.95 });
    // rooftop stair house, tanks and a bit of laundry line
    paint(w, KIND.BRICK, 0x8f4938, { mode: 2 });
    w.box(-sx / 2 + 0.3, h, -sz / 2 + 0.3, -sx / 2 + 3.3, h + 2.6, -sz / 2 + 3.5, { bottom: true });
    paint(w, KIND.PAINT, 0x4f7f62);
    w.box(-sx / 2 + 0.2, h + 2.6, -sz / 2 + 0.2, -sx / 2 + 3.4, h + 2.75, -sz / 2 + 3.6, { bottom: true });
    waterTank(w, 2.4, h, -1.8, 0.6);
    waterTank(w, 3.9, h, -1.8, 0.6);
    paint(w, KIND.IRON, 0x9aa0a6);
    for (const x of [-1.5, 3.5]) w.box(x - 0.04, h, 2.2, x + 0.04, h + 1.8, 2.28, { bottom: true });
    w.beam([-1.5, h + 1.7, 2.24], [3.5, h + 1.7, 2.24], 0.02);
  }
}

export function createHousePrefabs() {
  const makers = [
    (w) => pilotiVilla(w),
    shopBuilding,
    officeTower,
    (w) => pilotiVilla(w, { stone: true }),
    (w) => slabApartment(w, { sx: 17, sz: 10, floors: 20, units: 4, number: '103' }),
    (w) => slabApartment(w, { sx: 13.6, sz: 9, floors: 12, units: 3, piloti: false, number: '207', frameHex: 0xb8bec6 }),
  ];
  return makers.map((make) => {
    const w = builtWriter();
    make(w);
    return w.geometry();
  });
}

// ---------------------------------------------------------------------------------------- clock & landmark
function clockFace(w, F, u, v, r) {
  const disc = (radius, n) => {
    const pts = [];
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; pts.push([u + Math.cos(a) * radius, v + Math.sin(a) * radius]); }
    w.poly(pts.map(([x, y]) => F(x, y, n)), F.normal, pts);
  };
  paint(w, KIND.IRON, 0x1c1e22); disc(r * 1.14, 0.05);
  paint(w, KIND.WHITE, 0xeee7d2); disc(r, 0.065);
  paint(w, KIND.IRON, 0x15161a);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    w.beam(F(u + Math.sin(a) * r * 0.74, v + Math.cos(a) * r * 0.74, 0.08), F(u + Math.sin(a) * r * 0.92, v + Math.cos(a) * r * 0.92, 0.08), r * 0.07, 0.02);
  }
  w.beam(F(u, v, 0.09), F(u - r * 0.52, v + r * 0.28, 0.09), r * 0.1, 0.02);
  w.beam(F(u, v, 0.1), F(u + r * 0.12, v - r * 0.76, 0.1), r * 0.065, 0.02);
}
export { clockFace };

/** Glass landmark tower on the station plaza (역세권 주상복합 / 오피스 타워). Yields once. */
export function* writeChurch(w) {
  towerBody(w, { px: 22, pz: 17, ph: 12.6, tx: 15, tz: 12, floors: 18, glassHex: 0x47657a, podiumHex: 0x5a6068 });
  yield;
}
