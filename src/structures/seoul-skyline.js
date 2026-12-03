// Seoul Han River Skyline & Landmarks (한강철교 주변 서울 스카이라인):
// References fableflight's Seoul landmark catalog & East-Asian architectural vocabulary
// (Yeouido 63 Building, Parc1, IFC Seoul, LG Twin Towers, National Assembly, N Seoul Tower,
// Lotte World Tower, Nodeulseom/Sebitseom, and Ichon/Noryangjin/Heukseok apartment complexes).
// Built with `builtWriter` + `KIND` so every glass pane lights up individually at dusk
// and inherits WebGPU PBR, shadows, aerial haze, and horizon culling.
import { KIND } from './materials.js';
import { builtWriter, paint, setHorizon, wallFrame, panel, relief } from './buildkit.js';

let winId = 1;
const nextWin = () => {
  winId = (winId % 4096) + 1;
  return winId;
};

const SEG7 = {
  0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc',
  5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg',
};

function drawNumerals(w, F, text, u, v, h, n = 0.08) {
  const dw = h * 0.56;
  const t = h * 0.14;
  const gap = h * 0.28;
  let x = u - (text.length * dw + (text.length - 1) * gap) / 2;
  for (const ch of text) {
    const s = SEG7[ch] ?? '';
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

function faces(cx, cz, sx, sz) {
  return {
    front: wallFrame(cx, 0, cz + sz / 2, 0),
    back: wallFrame(cx, 0, cz - sz / 2, Math.PI),
    right: wallFrame(cx + sx / 2, 0, cz, Math.PI / 2),
    left: wallFrame(cx - sx / 2, 0, cz, -Math.PI / 2),
  };
}

function glassPane(w, F, u0, v0, u1, v1, n, hex = 0x3b5466) {
  paint(w, KIND.GLASS, hex, { id: nextWin() });
  panel(w, F, u0, v0, u1, v1, n);
}

/** Tapered or straight curtain-wall office skyscraper with floor-by-floor glazing, spandrels & crown. */
export function curtainWallTower(w, {
  wX, wZ, height, taperX = 1.0, taperZ = 1.0,
  glassHex = 0x5c768d, spandrelHex = 0x2c3640, mullionHex = 0x9aa4b0,
  crownHex = 0xd8f0ff, floorStep = 5.4, mullions = 4, foundation = 14,
  beacons = true, slantTop = 0,
}) {
  const bx = wX / 2;
  const bz = wZ / 2;
  const tx = bx * taperX;
  const tz = bz * taperZ;

  // Dark inner core + foundation skirt
  paint(w, KIND.PAINT, 0x1c232b);
  w.hexa(
    [[-bx + 0.3, -foundation, -bz + 0.3], [bx - 0.3, -foundation, -bz + 0.3],
     [bx - 0.3, -foundation, bz - 0.3], [-bx + 0.3, -foundation, bz - 0.3]],
    [[-tx + 0.3, height, -tz + 0.3], [tx - 0.3, height + slantTop, -tz + 0.3],
     [tx - 0.3, height + slantTop, tz - 0.3], [-tx + 0.3, height, tz - 0.3]],
  );

  // Floor-by-floor glass bands & spandrels on all 4 sides
  const bands = Math.max(4, Math.floor(height / floorStep));
  const stepH = height / bands;
  const cols = Math.max(2, mullions);

  const quadSide = (p00, p10, p11, p01, nrm) => {
    w.quad(p00, p10, p11, p01, nrm);
  };

  for (let k = 0; k < bands; k++) {
    const t0 = k / bands;
    const t1 = (k + 1) / bands;
    const y0 = t0 * height;
    const y1 = t1 * height;
    const yGlass0 = y0 + stepH * 0.24;
    const hx0 = bx * (1 - (1 - taperX) * t0);
    const hz0 = bz * (1 - (1 - taperZ) * t0);
    const hx1 = bx * (1 - (1 - taperX) * t1);
    const hz1 = bz * (1 - (1 - taperZ) * t1);
    const hgx0 = bx * (1 - (1 - taperX) * (t0 + 0.24 / bands));
    const hgz0 = bz * (1 - (1 - taperZ) * (t0 + 0.24 / bands));

    // Spandrel band (4 faces)
    paint(w, KIND.IRON, spandrelHex);
    quadSide([-hx0, y0, hz0], [hx0, y0, hz0], [hgx0, yGlass0, hgz0], [-hgx0, yGlass0, hgz0], [0, 0, 1]);
    quadSide([hx0, y0, -hz0], [-hx0, y0, -hz0], [-hgx0, yGlass0, -hgz0], [hgx0, yGlass0, -hgz0], [0, 0, -1]);
    quadSide([hx0, y0, hz0], [hx0, y0, -hz0], [hgx0, yGlass0, -hgz0], [hgx0, yGlass0, hgz0], [1, 0, 0]);
    quadSide([-hx0, y0, -hz0], [-hx0, y0, hz0], [-hgx0, yGlass0, hgz0], [-hgx0, yGlass0, -hgz0], [-1, 0, 0]);

    // Subdivided glass panes per floor so night lighting varies realistically across the facade
    for (let c = 0; c < cols; c++) {
      const f0 = -1 + (2 * c) / cols;
      const f1 = -1 + (2 * (c + 1)) / cols;
      paint(w, KIND.GLASS, glassHex, { id: nextWin() });
      quadSide([hgx0 * f0, yGlass0, hgz0], [hgx0 * f1, yGlass0, hgz0], [hx1 * f1, y1, hz1], [hx1 * f0, y1, hz1], [0, 0, 1]);
      paint(w, KIND.GLASS, glassHex, { id: nextWin() });
      quadSide([hgx0 * f1, yGlass0, -hgz0], [hgx0 * f0, yGlass0, -hgz0], [hx1 * f0, y1, -hz1], [hx1 * f1, y1, -hz1], [0, 0, -1]);
      paint(w, KIND.GLASS, glassHex, { id: nextWin() });
      quadSide([hgx0, yGlass0, hgz0 * f1], [hgx0, yGlass0, hgz0 * f0], [hx1, y1, hz1 * f0], [hx1, y1, hz1 * f1], [1, 0, 0]);
      paint(w, KIND.GLASS, glassHex, { id: nextWin() });
      quadSide([-hgx0, yGlass0, hgz0 * f0], [-hgx0, yGlass0, hgz0 * f1], [-hx1, y1, hz1 * f1], [-hx1, y1, hz1 * f0], [-1, 0, 0]);
    }
  }

  // Vertical corner & center mullions
  paint(w, KIND.IRON, mullionHex);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      w.beam([sx * bx, 0, sz * bz], [sx * tx, height + (sx > 0 ? slantTop : 0), sz * tz], 0.45, 0.45);
    }
  }

  // Rooftop crown & LED accent
  if (crownHex !== null) {
    paint(w, KIND.SIGNAL, crownHex);
    w.hexa(
      [[-tx - 0.15, height - 1.4, -tz - 0.15], [tx + 0.15, height + slantTop - 1.4, -tz - 0.15],
       [tx + 0.15, height + slantTop - 1.4, tz + 0.15], [-tx - 0.15, height - 1.4, tz + 0.15]],
      [[-tx - 0.15, height + 0.3, -tz - 0.15], [tx + 0.15, height + slantTop + 0.3, -tz - 0.15],
       [tx + 0.15, height + slantTop + 0.3, tz + 0.15], [-tx - 0.15, height + 0.3, tz + 0.15]],
    );
  }
  paint(w, KIND.COPING, 0x454c54);
  w.box(-tx * 0.65, height + slantTop * 0.5, -tz * 0.65, tx * 0.65, height + slantTop * 0.5 + 3.8, tz * 0.65, { bottom: true });

  if (beacons) {
    paint(w, KIND.LAMP, 0xff4a3a);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        w.cube(sx * (tx - 0.6), height + (sx > 0 ? slantTop : 0) + 0.9, sz * (tz - 0.6), 0.5, 0.7, 0.5);
      }
    }
  }
}

/** 1) Yeouido 63 Building (63빌딩: iconic golden-amber tapered skyscraper) */
function build63Building(w) {
  curtainWallTower(w, {
    wX: 46, wZ: 24, height: 176, taperX: 0.76, taperZ: 0.74,
    glassHex: 0xd4a440, spandrelHex: 0x6b4c1c, mullionHex: 0xb08432,
    crownHex: 0xffd67a, floorStep: 5.5, mullions: 5,
  });
  // Signature vertical side fins
  paint(w, KIND.IRON, 0x8a6424);
  for (const sz of [-1, 1]) {
    w.beam([-23.2, 0, sz * 4], [-17.6, 176, sz * 3], 1.1, 1.4);
    w.beam([23.2, 0, sz * 4], [17.6, 176, sz * 3], 1.1, 1.4);
  }
  // Observatory & helipad crown
  paint(w, KIND.ASHLAR, 0x4e4232);
  w.frustum(0, 176, 0, 34, 17, 30, 15, 7.5);
  paint(w, KIND.LAMP, 0xff4a3a);
  w.cube(-12, 184, 0, 0.8, 1.2, 0.8);
  w.cube(12, 184, 0, 0.8, 1.2, 0.8);
}

/** 2) Parc1 Tower A & B + The Hyundai Seoul podium (파크원) */
function buildParc1(w) {
  // Low podium connecting Tower A & Tower B
  paint(w, KIND.ASHLAR, 0x5c6470);
  w.box(-46, -14, -26, 46, 18, 26, { bottom: true });
  paint(w, KIND.GLASS, 0x4b6478, { id: nextWin() });
  w.box(-45, 4, -26.2, 45, 16, 26.2);

  const drawExoskeletonTower = (cx, cz, size, h) => {
    w.at(cx, 0, cz, 0);
    curtainWallTower(w, {
      wX: size, wZ: size, height: h, taperX: 0.96, taperZ: 0.96,
      glassHex: 0x6d89a3, spandrelHex: 0x354350, mullionHex: 0x8f9aa6,
      crownHex: 0xff544a, floorStep: 5.6, mullions: 4,
    });
    const hs = size / 2 + 0.6;
    const ths = hs * 0.96;
    const RED = 0xc2272d;
    paint(w, KIND.IRON, RED);
    // 4 signature bold red corner exoskeleton mega-columns
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        w.beam([sx * hs, -10, sz * hs], [sx * ths, h + 6, sz * ths], 1.75, 1.75);
      }
    }
    // Horizontal red belt trusses + diagonal X-bracing
    const tiers = Math.max(3, Math.round(h / 45));
    for (let t = 0; t < tiers; t++) {
      const y0 = (t / tiers) * h;
      const y1 = ((t + 1) / tiers) * h;
      const r0 = hs * (1 - 0.04 * (t / tiers));
      const r1 = hs * (1 - 0.04 * ((t + 1) / tiers));
      for (const s of [-1, 1]) {
        // Horizontal belts
        w.beam([-r1, y1, s * r1], [r1, y1, s * r1], 1.1, 1.1);
        w.beam([s * r1, y1, -r1], [s * r1, y1, r1], 1.1, 1.1);
        // Diagonal bracing
        w.beam([-r0, y0, s * r0], [r1, y1, s * r1], 0.65, 0.65);
        w.beam([r0, y0, s * r0], [-r1, y1, s * r1], 0.65, 0.65);
        w.beam([s * r0, y0, -r0], [s * r1, y1, r1], 0.65, 0.65);
        w.beam([s * r0, y0, r0], [s * r1, y1, -r1], 0.65, 0.65);
      }
    }
    // Red rooftop crown frame
    for (const s of [-1, 1]) {
      w.beam([-ths, h + 6, s * ths], [ths, h + 6, s * ths], 1.3, 1.3);
      w.beam([s * ths, h + 6, -ths], [s * ths, h + 6, ths], 1.3, 1.3);
    }
    w.pop();
  };

  drawExoskeletonTower(-22, 0, 34, 212);
  drawExoskeletonTower(24, 6, 28, 162);
}

/** 3) National Assembly Building (여의도 국회의사당: granite colonnade + copper-green dome) */
function buildNationalAssembly(w) {
  // Wide granite podium & steps
  paint(w, KIND.ASHLAR, 0xb8bec4);
  w.box(-46, -14, -34, 46, 6, 34, { bottom: true });
  paint(w, KIND.COPING, 0xd0d4da);
  w.box(-48, 5.5, -36, 48, 7.0, 36);

  // Main hall (recessed dark glass behind colonnade)
  paint(w, KIND.ASHLAR, 0xc8ccd2);
  w.box(-38, 7, -26, 38, 28, 26);
  paint(w, KIND.GLASS, 0x2c3b48, { id: nextWin() });
  w.box(-38.2, 10, -24, 38.2, 24, 24);
  w.box(-36, 10, -26.2, 36, 24, 26.2);

  // 24 perimeter colonnade pillars
  paint(w, KIND.ASHLAR, 0xd6dae0);
  for (let i = -4; i <= 4; i++) {
    for (const sz of [-29, 29]) {
      w.cylinder(i * 9.5, 7, sz, 1.35, 1.15, 21, 8);
    }
  }
  for (let j = -2; j <= 2; j++) {
    for (const sx of [-41, 41]) {
      w.cylinder(sx, 7, j * 11.5, 1.35, 1.15, 21, 8);
    }
  }
  // Roof entablature
  paint(w, KIND.COPING, 0xd2d6dc);
  w.box(-43, 28, -31, 43, 31.5, 31);

  // Drum & iconic patinated copper-green dome
  paint(w, KIND.ASHLAR, 0xc2c6cc);
  w.cylinder(0, 31.5, 0, 21, 20, 6.5, 16);
  paint(w, KIND.PAINT, 0x4d8c79);
  w.cylinder(0, 38, 0, 20, 15.5, 7.5, 16);
  w.cylinder(0, 45.5, 0, 15.5, 8.5, 6.0, 16);
  w.cylinder(0, 51.5, 0, 8.5, 1.8, 3.5, 16);
  // Dome ribs
  paint(w, KIND.PAINT, 0x356858);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    w.beam([Math.cos(a) * 19.5, 38, Math.sin(a) * 19.5], [Math.cos(a) * 2.2, 54.8, Math.sin(a) * 2.2], 0.55, 0.55);
  }
  paint(w, KIND.SIGNAL, 0xfff0d0);
  w.cylinder(0, 55, 0, 1.8, 0.6, 3.0, 8);
}

/** 4) LG Twin Towers (LG트윈타워: twin stepped dark-bronze glass towers) */
function buildLGTwinTowers(w) {
  paint(w, KIND.ASHLAR, 0x4a4e54);
  w.box(-42, -14, -18, 42, 12, 18, { bottom: true });
  for (const sx of [-22, 22]) {
    w.at(sx, 0, 0, 0);
    curtainWallTower(w, {
      wX: 28, wZ: 24, height: 118, taperX: 0.94, taperZ: 0.94,
      glassHex: 0x3a434d, spandrelHex: 0x252a30, mullionHex: 0x7b8087,
      crownHex: 0xdfe6ee, floorStep: 5.5, mullions: 4,
    });
    // Stepped upper crown
    paint(w, KIND.ASHLAR, 0x5c626a);
    w.box(-10, 118, -9, 10, 134, 9);
    paint(w, KIND.SIGNAL, 0xe8f0ff);
    w.box(-10.2, 132.5, -9.2, 10.2, 134.2, 9.2);
    w.pop();
  }
}

/** 5) Namsan Seoul Tower (N서울타워: octagonal plaza base + shaft + lit observation pod + red/white spire) */
function buildNamsanTower(w) {
  // Base pavilion
  paint(w, KIND.ASHLAR, 0x6b7078);
  w.cylinder(0, -14, 0, 18, 16, 22, 8);
  paint(w, KIND.GLASS, 0x324656, { id: nextWin() });
  w.cylinder(0, 8, 0, 15.2, 15.2, 6, 8);
  paint(w, KIND.COPING, 0x444952);
  w.cylinder(0, 14, 0, 17.5, 11, 4, 8);

  // Slender concrete shaft
  paint(w, KIND.PLASTER, 0xe4e6ea);
  w.cylinder(0, 18, 0, 5.2, 4.0, 96, 12);

  // Flared lower observation deck
  paint(w, KIND.ASHLAR, 0xc8ced6);
  w.cylinder(0, 114, 0, 5.5, 13.8, 9, 12);
  // 360° glazed observation pod + glowing ring
  paint(w, KIND.GLASS, 0x2a4054, { id: nextWin() });
  w.cylinder(0, 123, 0, 14.0, 14.0, 8.5, 12);
  paint(w, KIND.SIGNAL, 0x90d8ff);
  w.cylinder(0, 122.2, 0, 14.3, 14.3, 1.2, 12);
  paint(w, KIND.SIGNAL, 0xffd088);
  w.cylinder(0, 131.5, 0, 14.3, 14.3, 1.2, 12);

  // Upper cap
  paint(w, KIND.COPING, 0xd8dce2);
  w.cylinder(0, 132.7, 0, 13.8, 7.2, 6, 12);

  // Red & white segmented broadcast spire
  paint(w, KIND.IRON, 0xb8292f);
  w.cylinder(0, 138.7, 0, 2.5, 1.6, 24, 8);
  paint(w, KIND.WHITE, 0xedf0f4);
  w.cylinder(0, 162.7, 0, 1.6, 0.9, 22, 8);
  paint(w, KIND.IRON, 0xb8292f);
  w.cylinder(0, 184.7, 0, 0.9, 0.35, 18, 8);

  // Aviation warning beacons
  paint(w, KIND.LAMP, 0xff3b2f);
  w.cube(0, 203.2, 0, 0.85, 1.2, 0.85);
  w.cube(13.8, 133, 0, 0.6, 0.8, 0.6);
  w.cube(-13.8, 133, 0, 0.6, 0.8, 0.6);
}

/** 6) Lotte World Tower (롯데월드타워: 555m-proportion tapering glass obelisk + split lantern crown) */
function buildLotteWorldTower(w) {
  curtainWallTower(w, {
    wX: 54, wZ: 54, height: 340, taperX: 0.28, taperZ: 0.28,
    glassHex: 0x7c98b0, spandrelHex: 0x45586a, mullionHex: 0xc2ccd6,
    crownHex: null, floorStep: 9.0, mullions: 3, beacons: false,
  });
  // Signature split twin-prong lantern crown
  paint(w, KIND.SIGNAL, 0xe8f4ff);
  w.frustum(-4.5, 340, 0, 5.2, 13.0, 1.4, 4.2, 46);
  w.frustum(4.5, 340, 0, 5.2, 13.0, 1.4, 4.2, 46);
  paint(w, KIND.LAMP, 0xff4a3a);
  w.cube(-4.5, 386.8, 0, 0.9, 1.3, 0.9);
  w.cube(4.5, 386.8, 0, 0.9, 1.3, 0.9);
}

/** 7) Nodeulseom / Sebitseom (노들섬 · 세빛섬: floating cultural island pavilions on the Han River) */
function buildRiverIslandPavilion(w) {
  // River deck pier
  paint(w, KIND.ASHLAR, 0x8e959e);
  w.cylinder(0, -14, 0, 38, 36, 16, 12);
  paint(w, KIND.COPING, 0xd4d8de);
  w.cylinder(0, 2, 0, 37, 37, 0.8, 12);

  // 3 faceted glass & white-shell pavilions
  const pods = [
    { x: -12, z: -4, r: 12, h: 11, glow: 0x8ad8ff },
    { x: 10, z: 6, r: 9.5, h: 8.5, glow: 0xffd088 },
    { x: 4, z: -16, r: 7.5, h: 7.0, glow: 0xff9ec4 },
  ];
  for (const pod of pods) {
    paint(w, KIND.GLASS, 0x3b586c, { id: nextWin() });
    w.cylinder(pod.x, 2.8, pod.z, pod.r, pod.r * 0.82, pod.h * 0.72, 10);
    paint(w, KIND.WHITE, 0xedf0f4);
    w.cylinder(pod.x, 2.8 + pod.h * 0.72, pod.z, pod.r * 0.88, pod.r * 0.35, pod.h * 0.28, 10);
    paint(w, KIND.SIGNAL, pod.glow);
    w.cylinder(pod.x, 2.8 + pod.h * 0.68, pod.z, pod.r * 0.9, pod.r * 0.9, 0.55, 10);
  }
}

/**
 * 8) Korean Riverside Slab Apartment Block (한강변 판상형 아파트):
 * Glazed balcony bands (per-bay/floor KIND.GLASS for warm night lights), party wall fins,
 * brand accent stripes, 7-segment block numerals (101동...), rooftop lift house & crown.
 */
export function buildRiversideApartment(w, {
  sx = 44, sz = 14, floors = 16, units = 4, fh = 3.2,
  wallHex = 0xe4e1da, brandHex = 0x1f5fa8, accentHex = 0x7c8ea6,
  number = '101', foundation = 14,
}) {
  const g0 = 3.8;
  const h = g0 + floors * fh;
  const bd = 1.25;
  const unitW = sx / units;
  const F = faces(0, 0, sx, sz);

  // Foundation & ground plinth
  paint(w, KIND.ASHLAR, 0x5c626a);
  w.box(-sx / 2 - 0.2, -foundation, -sz / 2 - 0.2, sx / 2 + 0.2, g0, sz / 2 + bd + 0.2, { bottom: true });

  // Main plaster mass
  paint(w, KIND.PLASTER, wallHex);
  w.box(-sx / 2, g0, -sz / 2, sx / 2, h, sz / 2, { top: true });

  // Front: continuous glazed balcony bands + slab edges + party walls
  for (let k = 0; k < floors; k++) {
    const v = g0 + k * fh;
    paint(w, KIND.PLASTER, 0xeeece6);
    relief(w, F.front, -sx / 2, v - 0.14, sx / 2, v + 0.18, 0, bd + 0.05);
    // Balcony parapet + brand stripe
    paint(w, KIND.WHITE, 0xd8dce0);
    relief(w, F.front, -sx / 2 + 0.2, v + 0.18, sx / 2 - 0.2, v + 0.98, bd - 0.12, bd);
    if (k % 5 === 0) {
      paint(w, KIND.PAINT, brandHex);
      relief(w, F.front, -sx / 2 + 0.2, v + 0.78, sx / 2 - 0.2, v + 0.9, bd, bd + 0.02);
    }
    for (let i = 0; i < units; i++) {
      const u0 = -sx / 2 + i * unitW + 0.25;
      const u1 = -sx / 2 + (i + 1) * unitW - 0.25;
      glassPane(w, F.front, u0, v + 0.98, u1, v + fh - 0.14, bd - 0.08, 0x3b4d5c);
    }
  }
  // Top slab + party wall fins
  paint(w, KIND.PLASTER, wallHex);
  relief(w, F.front, -sx / 2, h - 0.14, sx / 2, h + 0.9, 0, bd + 0.06);
  for (let i = 0; i <= units; i++) {
    const u = Math.min(sx / 2 - 0.18, Math.max(-sx / 2 + 0.18, -sx / 2 + i * unitW));
    relief(w, F.front, u - 0.18, g0, u + 0.18, h + 0.2, 0, bd + 0.1);
  }

  // Back: grouped windows + stair core towers
  const cores = units > 3 ? [-unitW, unitW] : [0];
  for (let k = 0; k < floors; k++) {
    const v = g0 + k * fh;
    for (let i = 0; i < units; i++) {
      const uc = -sx / 2 + (i + 0.5) * unitW;
      glassPane(w, F.back, uc - unitW * 0.34, v + 0.95, uc + unitW * 0.34, v + 2.3, 0.04, 0x344452);
    }
  }
  paint(w, KIND.PLASTER, 0xd8d5cd);
  for (const u of cores) {
    relief(w, F.back, u - 1.5, g0, u + 1.5, h + 3.2, 0, 2.0);
    for (let k = 0; k < floors; k += 2) {
      const v = g0 + k * fh + 1.2;
      glassPane(w, F.back, u - 0.45, v, u + 0.45, v + 1.3, 2.03, 0x3a4854);
    }
    paint(w, KIND.PLASTER, 0xd8d5cd);
  }

  // End walls: brand stripe + 7-segment block numerals (101, 102...)
  for (const S of [F.left, F.right]) {
    paint(w, KIND.PAINT, brandHex);
    relief(w, S, -sz / 2 + 0.5, g0 + fh, -sz / 2 + 1.8, h - 0.5, 0, 0.09);
    paint(w, KIND.PAINT, accentHex);
    relief(w, S, -sz / 2 + 1.95, g0 + fh * 2, -sz / 2 + 2.45, h - 0.5, 0, 0.09);
    paint(w, KIND.PAINT, 0x353b42);
    drawNumerals(w, S, number, sz * 0.12, h - 6.8, 3.0);
    for (let k = 0; k < floors; k += 2) {
      const v = g0 + k * fh + 1.0;
      glassPane(w, S, sz / 2 - 2.6, v, sz / 2 - 1.5, v + 1.3, 0.04, 0x344452);
    }
  }

  // Green waterproof roof + lift machine rooms + lit brand crown
  paint(w, KIND.PAINT, 0x4f7f62);
  w.box(-sx / 2 + 0.25, h - 0.1, -sz / 2 + 0.25, sx / 2 - 0.25, h + 0.08, sz / 2 - 0.25, { bottom: true });
  for (const u of cores) {
    paint(w, KIND.PLASTER, 0xd8d5cd);
    w.box(u - 1.7, h, -sz / 2 - 2.0, u + 1.7, h + 3.6, -sz / 2 + 2.2, { bottom: true });
  }
  const ch = 4.6;
  paint(w, KIND.PLASTER, 0xeeece6);
  for (const s of [-1, 1]) {
    w.box(s * sx / 2 - (s > 0 ? 0.55 : 0), h, -sz / 2, s * sx / 2 + (s < 0 ? 0.55 : 0), h + ch, sz / 2 + bd, { bottom: true });
  }
  w.box(-sx / 2, h + ch - 0.7, sz / 2 + bd - 0.85, sx / 2, h + ch, sz / 2 + bd);
  paint(w, KIND.PAINT, brandHex);
  w.box(-sx / 2 + 0.55, h + ch - 1.1, sz / 2 + bd - 0.8, sx / 2 - 0.55, h + ch - 0.7, sz / 2 + bd - 0.04);
  paint(w, KIND.SIGNAL, 0xf2f4f6);
  w.box(-2.2, h + ch - 0.65, sz / 2 + bd, 2.2, h + ch - 0.08, sz / 2 + bd + 0.1);
}

/** Helper to place a structure at track-relative (sAt, dAt) grounded cleanly to terrain. */
function placeAt(kit, SEAT_Y, sAt, dAt, yaw, draw) {
  const pos = kit.P(sAt, dAt, 0);
  const gY = kit.ground(sAt, dAt);
  const baseLevel = Math.max(gY, SEAT_Y - 11.5);
  return { pos, baseLevel, yaw, draw };
}

export function* buildSeoulSkyline(kit, helpers, sA, sB, SEAT_Y, emit, zRef, materials, route = null) {
  const w = builtWriter();
  const mid = kit.frame((sA + sB) / 2);
  setHorizon(w, helpers.horizonTan(mid.x, mid.y, mid.z));
  const lm = route?.mode === 'real-route' ? route.landmarks : null;

  const placeWorld = (pt, yOffset, yaw, fn) => {
    const gY = helpers.terrain.height(pt.x, pt.z, false) + yOffset;
    w.at(pt.x, gY, pt.z - zRef, yaw);
    fn(w);
    w.pop();
  };

  const place = (sAt, dAt, yaw, fn) => {
    const p = placeAt(kit, SEAT_Y, sAt, dAt, yaw, fn);
    w.at(p.pos[0], p.pos[1] + p.baseLevel, p.pos[2], p.yaw);
    fn(w);
    w.pop();
  };

  // ---- A. Yeouido Skyline (여의도 스카이라인) ----
  if (lm) {
    placeWorld(lm.building63, 0, 0.25, build63Building);
    yield;
    placeWorld(lm.parc1, 0, 0.12, buildParc1);
    yield;
    placeWorld(lm.ifc, 0, 0.18, (wr) => curtainWallTower(wr, {
      wX: 30, wZ: 30, height: 156, taperX: 0.94, taperZ: 0.94,
      glassHex: 0x52728a, spandrelHex: 0x2a3b48, mullionHex: 0xa2aeb8,
      crownHex: 0xc8e8ff, floorStep: 5.5, mullions: 4, slantTop: 8,
    }));
    placeWorld({ x: lm.ifc.x - 45, z: lm.ifc.z + 40 }, 0, -0.15, (wr) => curtainWallTower(wr, {
      wX: 26, wZ: 28, height: 132, taperX: 0.96, taperZ: 0.96,
      glassHex: 0x5d7e96, spandrelHex: 0x304252, mullionHex: 0xa2aeb8,
      crownHex: 0xc8e8ff, floorStep: 5.5, mullions: 3, slantTop: 6,
    }));
    placeWorld(lm.assembly, 0, 0.0, buildNationalAssembly);
    yield;
    placeWorld(lm.namsan, 48, 0.0, buildNamsanTower);
    placeWorld(lm.nodeul, -1.5, 0.35, buildRiverIslandPavilion);
    placeWorld(lm.lotte, 0, 0.35, buildLotteWorldTower);
    yield;
  } else {
    place(sB + 115, 295, 0.25, build63Building);
    yield;
    place(sB + 172, 392, 0.12, buildParc1);
    yield;
    place(sB + 138, 342, 0.18, (wr) => curtainWallTower(wr, {
      wX: 30, wZ: 30, height: 156, taperX: 0.94, taperZ: 0.94,
      glassHex: 0x52728a, spandrelHex: 0x2a3b48, mullionHex: 0xa2aeb8,
      crownHex: 0xc8e8ff, floorStep: 5.5, mullions: 4, slantTop: 8,
    }));
    place(sB + 188, 330, -0.15, (wr) => curtainWallTower(wr, {
      wX: 26, wZ: 28, height: 132, taperX: 0.96, taperZ: 0.96,
      glassHex: 0x5d7e96, spandrelHex: 0x304252, mullionHex: 0xa2aeb8,
      crownHex: 0xc8e8ff, floorStep: 5.5, mullions: 3, slantTop: 6,
    }));
    place(sB + 148, 436, 0.08, (wr) => curtainWallTower(wr, {
      wX: 28, wZ: 28, height: 142, taperX: 0.95, taperZ: 0.95,
      glassHex: 0x628098, spandrelHex: 0x334454, mullionHex: 0x9aa6b2,
      crownHex: 0xd0ecff, floorStep: 5.5, mullions: 3,
    }));
    yield;

    place(sB + 95, 215, 0.1, buildLGTwinTowers);
    place(sB + 125, 495, 0.0, buildNationalAssembly);
    yield;

    const yeouidoTowers = [
      [sB + 125, 245, 24, 24, 114, 0x6b8094, 0x9bd4ff, 0.3],
      [sB + 92, 175, 22, 24, 96, 0x76899b, 0xffe0a8, -0.2],
      [sB + 155, 270, 22, 22, 108, 0x536b80, 0xb8e2ff, 0.15],
      [sB + 210, 368, 26, 24, 122, 0x61768b, 0xd8f0ff, 0.05],
    ];
    for (const [sa, da, wx, wz, h, gh, ch, yw] of yeouidoTowers) {
      place(sa, da, yw, (wr) => curtainWallTower(wr, {
        wX: wx, wZ: wz, height: h, taperX: 0.97, taperZ: 0.97,
        glassHex: gh, crownHex: ch, floorStep: 5.8, mullions: 3,
      }));
    }
    yield;

    {
      const ns = sA - 220;
      const nd = 285;
      const pos = kit.P(ns, nd, 0);
      const bY = Math.max(kit.ground(ns, nd), SEAT_Y + 12);
      w.at(pos[0], pos[1] + bY, pos[2], 0);
      buildNamsanTower(w);
      w.pop();
    }
    place(sA - 135, 195, 0.12, (wr) => curtainWallTower(wr, {
      wX: 36, wZ: 34, height: 102, taperX: 1.0, taperZ: 1.0,
      glassHex: 0x6a7c8c, spandrelHex: 0xc8ccd2, mullionHex: 0xd8dce2,
      crownHex: 0xffe8c2, floorStep: 6.0, mullions: 4,
    }));
    place(sA - 165, 245, -0.18, (wr) => curtainWallTower(wr, {
      wX: 28, wZ: 28, height: 126, taperX: 0.95, taperZ: 0.95,
      glassHex: 0x4e6b82, crownHex: 0xbce6ff, floorStep: 5.6, mullions: 3,
    }));
    yield;

    place(sB + 320, 720, 0.35, buildLotteWorldTower);
    place(sA + 145, 145, 0.4, buildRiverIslandPavilion);
    yield;
  }

  // ---- E. Han Riverfront Apartment Complexes (이촌동 · 노량진 · 흑석동 한강변 아파트 대단지) ----
  const apts = [
    // North bank (이촌동 한가람·래미안·강촌 아파트 단지)
    { s: sA - 65, d: 95, yaw: 0.08, sx: 44, sz: 14, floors: 16, units: 4, wallHex: 0xe3dfd6, brandHex: 0x1f5fa8, accentHex: 0x6f8ca8, number: '101' },
    { s: sA - 95, d: 155, yaw: -0.05, sx: 48, sz: 14, floors: 19, units: 4, wallHex: 0xdcded8, brandHex: 0x2b4c7e, accentHex: 0x8a9eb5, number: '102' },
    { s: sA - 68, d: 225, yaw: 0.14, sx: 42, sz: 14, floors: 17, units: 4, wallHex: 0xe6e3dc, brandHex: 0x2f6b55, accentHex: 0x82a396, number: '103' },
    { s: sA - 125, d: 120, yaw: 0.02, sx: 44, sz: 14, floors: 18, units: 4, wallHex: 0xe0ddd5, brandHex: 0x1f5fa8, accentHex: 0x6f8ca8, number: '105' },
    { s: sA - 65, d: -95, yaw: -0.1, sx: 42, sz: 14, floors: 15, units: 4, wallHex: 0xdedbd3, brandHex: 0x2b4c7e, accentHex: 0x7c8ea6, number: '201' },
    { s: sA - 105, d: -165, yaw: 0.04, sx: 46, sz: 14, floors: 18, units: 4, wallHex: 0xd6d9de, brandHex: 0x1f5fa8, accentHex: 0x7c8ea6, number: '202' },
    { s: sA - 85, d: -245, yaw: -0.08, sx: 44, sz: 14, floors: 16, units: 4, wallHex: 0xe2dfd7, brandHex: 0x7a3b2e, accentHex: 0xb08a7e, number: '204' },
    { s: sA - 135, d: -205, yaw: 0.06, sx: 42, sz: 14, floors: 19, units: 4, wallHex: 0xdad7cf, brandHex: 0x2b4c7e, accentHex: 0x7c8ea6, number: '206' },

    // South bank (노량진 · 흑석 · 여의도 한강뷰 아파트 단지)
    { s: sB + 65, d: 95, yaw: -0.06, sx: 42, sz: 14, floors: 16, units: 4, wallHex: 0xe0ddd5, brandHex: 0x2b4c7e, accentHex: 0x7c8ea6, number: '301' },
    { s: sB + 95, d: -95, yaw: 0.12, sx: 44, sz: 14, floors: 17, units: 4, wallHex: 0xd8dce2, brandHex: 0x1f5fa8, accentHex: 0x6f8ca8, number: '302' },
    { s: sB + 75, d: -165, yaw: -0.04, sx: 48, sz: 14, floors: 19, units: 4, wallHex: 0xe3e0d8, brandHex: 0x2f6b55, accentHex: 0x82a396, number: '303' },
    { s: sB + 115, d: -235, yaw: 0.08, sx: 46, sz: 14, floors: 21, units: 4, wallHex: 0xd4d9e0, brandHex: 0x264873, accentHex: 0x7c8ea6, number: '305' },
    { s: sB + 135, d: -135, yaw: -0.1, sx: 40, sz: 14, floors: 18, units: 3, wallHex: 0xe2dfd6, brandHex: 0x1f5fa8, accentHex: 0x7c8ea6, number: '307' },
    { s: sB + 150, d: -285, yaw: 0.02, sx: 44, sz: 14, floors: 20, units: 4, wallHex: 0xdad8d0, brandHex: 0x7a3b2e, accentHex: 0xb08a7e, number: '309' },
  ];

  for (let i = 0; i < apts.length; i++) {
    const a = apts[i];
    place(a.s, a.d, a.yaw, (wr) => buildRiversideApartment(wr, a));
    if (i % 4 === 3) yield;
  }

  // ---- F. Riverside Expressway Traffic Lights (강변북로 · 올림픽대로 야간 차량 불빛) ----
  const addTrafficLights = (sRoad) => {
    const roadY = SEAT_Y - 7.5;
    for (let d = -360; d <= 360; d += 34) {
      if (Math.abs(d) < 16) continue;
      // Headlights (warm white) on one carriageway, taillights (red) on the other
      paint(w, KIND.LAMP, 0xffe6b0);
      const h0 = kit.P(sRoad - 3.2, d, roadY + 0.65);
      w.cube(h0[0], h0[1], h0[2], 0.45, 0.35, 0.45);
      const h1 = kit.P(sRoad - 4.4, d + 0.4, roadY + 0.65);
      w.cube(h1[0], h1[1], h1[2], 0.45, 0.35, 0.45);

      paint(w, KIND.LAMP, 0xff3b2f);
      const t0 = kit.P(sRoad + 3.2, d + 12, roadY + 0.65);
      w.cube(t0[0], t0[1], t0[2], 0.45, 0.35, 0.45);
      const t1 = kit.P(sRoad + 4.4, d + 12.4, roadY + 0.65);
      w.cube(t1[0], t1[1], t1[2], 0.45, 0.35, 0.45);
    }
  };
  addTrafficLights(sA + 28);
  addTrafficLights(sB - 28);

  emit(w.geometry(), materials.built, zRef, { cast: false, name: 'seoul-skyline' });
}
