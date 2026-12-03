// 한강철교 (Hangang Railway Bridge): teal-green steel through-truss + deck plate-girder spans
// on tapered cylindrical concrete piers with circular pile foundations, parallel twin bridge piers,
// overhead catenary portals, and a distant parallel Han River bridge silhouette (한강대교 원경).
import { hashFloat } from '../core/rng.js';
import { KIND } from './materials.js';
import { builtWriter, paint, setHorizon } from './buildkit.js';
import { createBridgeContext, writeDeck, DECK } from './bridgekit.js';
import { buildSeoulSkyline } from './seoul-skyline.js';

const HALF_W = 3.75;
const TRUSS_D = 3.88;
const BAY_TARGET = 42.0;
const SEAT_Y = -2.25;

export function* buildViaduct({ helpers, materials, ctx }, seg, emit) {
  const { track, terrain } = helpers;
  const [a, b] = terrain.bridgeSpan(seg);
  const features = terrain.features(seg);
  const sA = track.sOfZ(a), sB = track.sOfZ(b);
  const zRef = Math.round((a + b) / 2);
  const warmth = 0.15 + hashFloat(seg.seed, 3) * 0.25;
  const kit = createBridgeContext(helpers, zRef, warmth, sA - 4, sB + 4);

  const bays = Math.max(4, Math.round((sB - sA) / BAY_TARGET));
  const bay = (sB - sA) / bays;
  const trussEndBay = Math.max(2, Math.floor(bays * 0.45));
  yield;

  // ---------------------------------------------------------------- masonry abutments & deck approaches
  const writer = kit.makeWriter();
  writeDeck(kit, writer, sA - 3.6, sA, HALF_W, 2);
  writeDeck(kit, writer, sB, sB + 3.6, HALF_W, 2);
  if (writer.size) emit(writer.geometry(), materials.masonry, zRef, { cast: true, name: 'hangang-approach' });
  yield;

  // ---------------------------------------------------------------- steel bridge + concrete cylindrical piers
  const steel = builtWriter();
  const mid = kit.frame((sA + sB) / 2);
  setHorizon(steel, helpers.horizonTan(mid.x, mid.y, mid.z));

  const HANGANG_TEAL = 0x3e7b6c;
  const HANGANG_TEAL_DARK = 0x285248;
  const DECK_STEEL = 0x262c2e;
  const PIER_CONCRETE = 0xa8adb3;
  const PILE_DARK = 0x2b3036;
  const CATENARY_GREY = 0x5c656d;

  const bar = (s0, s1, d0, d1, y0, y1, y0b = y0, y1b = y1) => steel.hexa(
    [kit.P(s0, d0, y0), kit.P(s1, d0, y0b), kit.P(s1, d1, y0b), kit.P(s0, d1, y0)],
    [kit.P(s0, d0, y1), kit.P(s1, d0, y1b), kit.P(s1, d1, y1b), kit.P(s0, d1, y1)],
  );

  // Cylindrical tapered pier with dark circular pile foundation (한강철교 원통형 교각 + 강관 기초)
  const writeCylPier = (p, dOffset, waterRel, lowest) => {
    const pos = kit.P(p, dOffset, 0);
    const bot = Math.min(lowest - 2.0, SEAT_Y - 2.5);
    const capY = SEAT_Y - 0.15;
    const h = capY - bot;
    // Main tapered concrete column
    paint(steel, KIND.ASHLAR, PIER_CONCRETE);
    steel.cylinder(pos[0], pos[1] + bot, pos[2], 2.05, 1.45, h, 14);
    // Pier cap collar
    paint(steel, KIND.COPING, 0x8d939b);
    steel.cylinder(pos[0], pos[1] + capY - 0.55, pos[2], 1.75, 1.85, 0.55, 14);
    // Dark circular pile foundation at water level
    if (waterRel > bot + 1.0 && waterRel < capY - 1.5) {
      paint(steel, KIND.IRON, PILE_DARK);
      const pileTop = waterRel + 1.15;
      steel.cylinder(pos[0], pos[1] + bot, pos[2], 2.55, 2.55, pileTop - bot, 16);
    }
  };

  for (let i = 0; i <= bays; i++) {
    const p = sA + i * bay;
    const f = kit.frame(p);
    const riverZ = terrain.valleyRiverZ(seg, features, f.x);
    const waterRel = features.level - f.y;
    const lowest = Math.min(kit.ground(p, -3), kit.ground(p, 0), kit.ground(p, 3));
    const inRiver = Math.abs(f.z - riverZ) < 120;
    // Main track twin piers (A/B선 느낌)
    writeCylPier(p, -2.2, inRiver ? waterRel : -999, lowest);
    writeCylPier(p, 2.2, inRiver ? waterRel : -999, lowest);
    // Parallel adjacent line piers (한강철교 복선/4선 병렬 교각)
    if (inRiver) {
      writeCylPier(p, 11.5, waterRel, lowest);
    }
    if (i % 4 === 0) yield;
  }

  const chordTop = (t) => 5.6 + 1.4 * Math.sin(Math.PI * t);
  const BOT_Y = -1.75;

  for (let i = 0; i < bays; i++) {
    const s0 = sA + i * bay + 0.5;
    const s1 = sA + (i + 1) * bay - 0.5;
    const span = s1 - s0;
    const isTruss = i < trussEndBay;
    const panels = 8;

    // Steel deck & stringers
    paint(steel, KIND.IRON, DECK_STEEL);
    bar(s0 - 0.5, s1 + 0.5, -HALF_W + 0.25, HALF_W - 0.25, DECK - 0.14, DECK);
    for (const d of [-0.78, 0.78]) bar(s0 - 0.4, s1 + 0.4, d - 0.1, d + 0.1, BOT_Y, DECK - 0.14);

    if (isTruss) {
      // ---- Teal-green Through Warren Truss (청록색 트러스 구간)
      for (let k = 0; k <= panels; k++) {
        const s = s0 + (span * k) / panels;
        paint(steel, KIND.IRON, HANGANG_TEAL_DARK);
        bar(s - 0.12, s + 0.12, -TRUSS_D - 0.15, TRUSS_D + 0.15, BOT_Y - 0.15, DECK - 0.14);
        if (k < panels) {
          const sn = s0 + (span * (k + 1)) / panels;
          steel.beam(kit.P(s, -TRUSS_D + 0.2, BOT_Y + 0.1), kit.P(sn, TRUSS_D - 0.2, BOT_Y + 0.1), 0.11, 0.07);
          steel.beam(kit.P(s, TRUSS_D - 0.2, BOT_Y + 0.1), kit.P(sn, -TRUSS_D + 0.2, BOT_Y + 0.1), 0.11, 0.07);
        }
      }
      for (const sign of [-1, 1]) {
        const d = sign * TRUSS_D;
        paint(steel, KIND.IRON, HANGANG_TEAL);
        bar(s0, s1, d - 0.2, d + 0.2, BOT_Y - 0.15, BOT_Y + 0.22);
        for (let k = 0; k < panels; k++) {
          const t0 = k / panels, t1 = (k + 1) / panels;
          const p = s0 + span * t0, q = s0 + span * t1;
          const yTop0 = chordTop(t0), yTop1 = chordTop(t1);
          paint(steel, KIND.IRON, HANGANG_TEAL);
          if (k === 0) {
            steel.beam(kit.P(p, d, BOT_Y), kit.P(q, d, yTop1), 0.34, 0.34);
          } else if (k === panels - 1) {
            steel.beam(kit.P(p, d, yTop0), kit.P(q, d, BOT_Y), 0.34, 0.34);
          } else {
            steel.beam(kit.P(p, d, yTop0), kit.P(q, d, yTop1), 0.34, 0.34);
            steel.beam(kit.P(p, d, BOT_Y), kit.P(p, d, yTop0), 0.22, 0.22);
            if (k < panels / 2) steel.beam(kit.P(p, d, yTop0), kit.P(q, d, BOT_Y), 0.22, 0.2);
            else steel.beam(kit.P(p, d, BOT_Y), kit.P(q, d, yTop1), 0.22, 0.2);
          }
        }
      }
      // Overhead portal & wind bracing
      paint(steel, KIND.IRON, HANGANG_TEAL);
      for (let k = 1; k < panels; k++) {
        const t = k / panels;
        const s = s0 + span * t;
        const yt = chordTop(t);
        steel.beam(kit.P(s, -TRUSS_D, yt), kit.P(s, TRUSS_D, yt), 0.22, 0.22);
        if (k < panels - 1) {
          const tn = (k + 1) / panels;
          const sn = s0 + span * tn;
          const ytn = chordTop(tn);
          steel.beam(kit.P(s, -TRUSS_D, yt), kit.P(sn, TRUSS_D, ytn), 0.12, 0.12);
          steel.beam(kit.P(s, TRUSS_D, yt), kit.P(sn, -TRUSS_D, ytn), 0.12, 0.12);
        }
      }
    } else {
      // ---- Teal-green Open Deck Plate-Girder Span (개방형 청록색 거더 구간: 전동차와 전차선이 하늘로 드러남)
      for (const sign of [-1, 1]) {
        const d = sign * (HALF_W - 0.15);
        paint(steel, KIND.IRON, HANGANG_TEAL);
        bar(s0 - 0.3, s1 + 0.3, d - 0.22, d + 0.22, BOT_Y - 0.1, DECK + 0.22);
        // Under-deck Warren truss stiffening
        paint(steel, KIND.IRON, HANGANG_TEAL_DARK);
        bar(s0, s1, d - 0.16, d + 0.16, BOT_Y - 1.35, BOT_Y - 1.05);
        for (let k = 0; k < panels; k++) {
          const p = s0 + (span * k) / panels, q = s0 + (span * (k + 1)) / panels;
          steel.beam(kit.P(p, d, BOT_Y - 1.2), kit.P(p, d, BOT_Y), 0.16, 0.16);
          steel.beam(kit.P(p, d, k % 2 ? BOT_Y : BOT_Y - 1.2), kit.P(q, d, k % 2 ? BOT_Y - 1.2 : BOT_Y), 0.16, 0.16);
        }
        // Low handrail along the open deck
        paint(steel, KIND.IRON, HANGANG_TEAL);
        steel.beam(kit.P(s0, d, 0.95), kit.P(s1, d, 0.95), 0.05, 0.05);
        for (let k = 0; k <= panels; k++) {
          const s = s0 + (span * k) / panels;
          steel.beam(kit.P(s, d, 0), kit.P(s, d, 0.98), 0.05, 0.05);
        }
      }
      // Tall steel catenary portal masts at piers (전철 가선주)
      paint(steel, KIND.IRON, CATENARY_GREY);
      for (const sMast of [s0 + 0.3]) {
        steel.beam(kit.P(sMast, -TRUSS_D + 0.2, 0), kit.P(sMast, -TRUSS_D + 0.2, 6.4), 0.16, 0.16);
        steel.beam(kit.P(sMast, TRUSS_D - 0.2, 0), kit.P(sMast, TRUSS_D - 0.2, 6.4), 0.16, 0.16);
        steel.beam(kit.P(sMast, -TRUSS_D + 0.2, 5.75), kit.P(sMast, TRUSS_D - 0.2, 5.75), 0.12, 0.12);
      }
    }

    // Contact wire & messenger wire (전차선 & 조가선)
    paint(steel, KIND.IRON, 0x1b2024);
    steel.beam(kit.P(s0 - 0.5, 0, 5.18), kit.P(s1 + 0.5, 0, 5.18), 0.025, 0.025);
    steel.beam(kit.P(s0 - 0.5, 0, 5.68), kit.P(s1 + 0.5, 0, 5.68), 0.02, 0.02);
    yield;
  }

  // ---- Distant parallel Han River bridge silhouette (한강대교 / 원효대교 원경)
  for (const bgD of [240, -290]) {
    const bgSpan = sB - sA + 240;
    const bgY = SEAT_Y - 1.0;
    paint(steel, KIND.ASHLAR, 0x8b939c);
    bar(sA - 120, sB + 120, bgD - 5.2, bgD + 5.2, bgY - 1.6, bgY + 0.5);
    // Arch truss silhouette on Hangang Bridge (한강대교 아치)
    if (bgD > 0) {
      paint(steel, KIND.IRON, 0x9aa4b0);
      const archCount = 5;
      const archLen = (sB - sA) / archCount;
      for (let k = 0; k < archCount; k++) {
        const a0 = sA + k * archLen + 3;
        const a1 = sA + (k + 1) * archLen - 3;
        for (let m = 0; m < 8; m++) {
          const t0 = m / 8, t1 = (m + 1) / 8;
          const y0 = bgY + 0.5 + 14 * Math.sin(Math.PI * t0);
          const y1 = bgY + 0.5 + 14 * Math.sin(Math.PI * t1);
          for (const sd of [-4.6, 4.6]) {
            steel.beam(kit.P(a0 + (a1 - a0) * t0, bgD + sd, y0), kit.P(a0 + (a1 - a0) * t1, bgD + sd, y1), 0.45, 0.45);
          }
        }
      }
    }
    const bgBays = Math.max(4, Math.round(bgSpan / 58));
    for (let i = 0; i <= bgBays; i++) {
      const s = sA - 120 + (bgSpan * i) / bgBays;
      const pos = kit.P(s, bgD, 0);
      const bot = Math.min(kit.ground(s, bgD), SEAT_Y - 18) - 2;
      paint(steel, KIND.ASHLAR, 0x7e858e);
      steel.cylinder(pos[0], pos[1] + bot, pos[2], 2.5, 1.9, bgY - bot, 10);
    }
  }
  yield;

  // ---- 강변북로 (North Bank) & 올림픽대로 (South Bank) Riverside Expressways
  const addExpressway = (sRoad) => {
    const roadY = SEAT_Y - 7.5;
    paint(steel, KIND.ASHLAR, 0x454a52);
    bar(sRoad - 7.5, sRoad + 7.5, -420, 420, roadY - 1.1, roadY);
    // White concrete barrier walls along both edges
    paint(steel, KIND.COPING, 0xd4d8de);
    bar(sRoad - 7.5, sRoad - 6.9, -420, 420, roadY, roadY + 1.05);
    bar(sRoad + 6.9, sRoad + 7.5, -420, 420, roadY, roadY + 1.05);
    // Highway piers & streetlamp poles
    for (let d = -390; d <= 390; d += 38) {
      if (Math.abs(d) < 18) continue;
      const pos = kit.P(sRoad, d, 0);
      const gY = Math.min(kit.ground(sRoad, d), roadY - 5) - 2;
      paint(steel, KIND.ASHLAR, 0x8f969e);
      steel.cylinder(pos[0], pos[1] + gY, pos[2], 1.15, 0.95, roadY - 1.1 - gY, 8);
      // Curved expressway lamp post
      paint(steel, KIND.IRON, 0x6f7782);
      steel.beam(kit.P(sRoad, d, roadY + 1.0), kit.P(sRoad, d, roadY + 8.5), 0.14, 0.14);
      steel.beam(kit.P(sRoad - 2.2, d, roadY + 8.5), kit.P(sRoad + 2.2, d, roadY + 8.5), 0.12, 0.12);
    }
  };
  addExpressway(sA + 28);
  addExpressway(sB - 28);
  yield;

  emit(steel.geometry(), materials.built, zRef, { cast: true, name: 'hangang-truss' });
  yield;

  // ---- Seoul Han River Landmarks & Riverside Skyline (여의도 63빌딩 · 파크원 · IFC · LG트윈 · 국회 · N서울타워 · 롯데타워 · 한강변 아파트)
  yield* buildSeoulSkyline(kit, helpers, sA, sB, SEAT_Y, emit, zRef, materials, ctx?.world?.route ?? null);
}
