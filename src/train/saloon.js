// Modern Seoul Metropolitan Subway Line 1 (Korail 311000-series) car interior:
// light-grey FRP walls, slate non-slip floor, longitudinal navy-blue & priority moquette benches,
// stainless-steel stanchion poles & tubular overhead racks, hanging triangular handstraps,
// tempered glass windbreak partitions, Line 1 route maps & LCD next-station displays,
// and continuous neutral-white LED ceiling strip lighting.
import * as THREE from 'three/webgpu';
import {
  fromGeometry, box, slab, cyl, torus, rodBetween, surface, strip, polygon, roundedRect, moulding, Bucket,
} from './geo.js';
import { createBaker, bakeGeometry } from './bake.js';
import { windowOutline } from './coach.js';
import { COACH } from './consist.js';

const LAYOUT = {
  color: [3, [1, 1, 1]],
  bake: [4, [1, 0, 0, 0]],
  uv: [2, [0, 0]],
  sr: [2, [0.45, 0.04]],
};

const FLOOR = COACH.floorY;        // 1.28
const WALL = COACH.innerHalf;      // 1.31
const SILL = COACH.sillY;          // 2.04
const HEAD = COACH.headY;          // 2.98
const ENDZ = COACH.saloonHalfLength; // 7.55
const BAYS = COACH.windowCentres;  // [-6.3, -4.2, -2.1, 0, 2.1, 4.2, 6.3]
const PILLARS = [-5.25, -3.15, -1.05, 1.05, 3.15, 5.25];

const CEIL = [[1.31, 3.34], [1.26, 3.50], [1.10, 3.63], [0.82, 3.71], [0.50, 3.76], [0.24, 3.78], [0, 3.785]];

function ceilingY(x) {
  const ax = Math.abs(x);
  for (let i = 0; i < CEIL.length - 1; i++) {
    const [x0, y0] = CEIL[i], [x1, y1] = CEIL[i + 1];
    if (ax <= x0 && ax >= x1) return y0 + ((x0 - ax) / (x0 - x1)) * (y1 - y0);
  }
  return CEIL[0][1];
}

// Bench stretches: two long 7-seat sections + two end 3-seat priority sections, leaving doorway vestibules open
const BENCH_SPANS = [
  [-7.25, -5.55, true],    // rear priority seats (교통약자 배려석)
  [-4.95, -0.72, false],   // rear-mid longitudinal 9-seat bench
  [0.72, 4.95, false],     // front-mid longitudinal 9-seat bench
  [5.55, 7.25, true],      // front priority seats (교통약자 배려석)
];

function shadowProxy() {
  const b = new Bucket({});
  for (const s of [1, -1]) {
    for (const [z0, z1] of BENCH_SPANS) {
      b.add(slab(s * 0.78, s * 1.30, FLOOR + 0.08, FLOOR + 0.44, z0, z1));
      b.add(slab(s * 1.16, s * 1.30, FLOOR + 0.44, FLOOR + 0.96, z0, z1));
      for (const ze of [z0, z1]) {
        b.add(rodBetween([s * 0.80, FLOOR, ze], [s * 0.58, 3.24, ze], 0.018, 5));
      }
    }
    b.add(rodBetween([s * 0.58, 3.24, -7.4], [s * 0.58, 3.24, 7.4], 0.016, 4));
    for (const x of [0.98, 1.24]) b.add(rodBetween([s * x, 3.06, -7.2], [s * x, 3.06, 7.2], 0.01, 4));
  }
  return b.build();
}

export function buildSaloon(ctx, textures, materials) {
  const names = ['wood', 'inlay', 'carpet', 'velvet', 'drape', 'metal', 'matte', 'art', 'shade', 'crystal'];
  const bk = Object.fromEntries(names.map((n) => [n, new Bucket(LAYOUT)]));

  const panelUV = () => (x, y, z, nx, ny, nz) => {
    if (Math.abs(ny) > 0.7) return [z / 1.5, x / 1.5];
    if (Math.abs(nx) > Math.abs(nz)) return [z / 1.5, y / 1.5];
    return [x / 1.5, y / 1.5];
  };
  const wallPanel = (k = 1.0) => ({ color: [k * 0.94, k * 0.96, k * 0.99], uv: panelUV(), sr: [0.36, 0.04] });
  const trimGrey = (k = 0.72) => ({ color: [k * 0.82, k * 0.85, k * 0.90], uv: panelUV(), sr: [0.42, 0.04] });
  const stainless = { color: [0.80, 0.83, 0.87], sr: [0.18, 1] };
  const brushedAlum = { color: [0.70, 0.73, 0.77], sr: [0.28, 1] };
  const darkMetal = { color: [0.16, 0.18, 0.21], sr: [0.35, 1] };
  const ceilingWhite = { color: [0.86, 0.88, 0.91], sr: [0.45, 0.04] };
  const korailNavySeat = { color: [0.012, 0.046, 0.175] };
  const korailBlueInsert = { color: [0.024, 0.088, 0.26] };
  const prioritySeat = { color: [0.22, 0.042, 0.095] };       // priority seat burgundy/pink moquette
  const paint = (color, rough = 0.45, f0 = 0.04) => ({ color, sr: [rough, f0] });
  const glow = (color, strength, pleat = 0) => ({ color, sr: [strength, pleat], uv: (x, y, z, nx, ny, nz, u, v) => [u, v] });

  const artQuad = (corners, name, k = 1, rough = 0.35, nu = 4, nv = 4) => {
    const [bl, br, , tl] = corners;
    const [u0, v0, u1, v1] = textures.art.rects[name];
    const u = [br[0] - bl[0], br[1] - bl[1], br[2] - bl[2]];
    const w = [tl[0] - bl[0], tl[1] - bl[1], tl[2] - bl[2]];
    const n = new THREE.Vector3(...u).cross(new THREE.Vector3(...w)).normalize();
    const part = surface((a, b) => [
      bl[0] + u[0] * a + w[0] * b,
      bl[1] + u[1] * a + w[1] * b,
      bl[2] + u[2] * a + w[2] * b,
    ], nu, nv, () => [n.x, n.y, n.z]);
    bk.art.add(part, { color: [k, k, k], sr: [rough, 0.04], uv: (x, y, z, nx, ny, nz, a, b) => [u0 + (u1 - u0) * a, v0 + (v1 - v0) * b] });
  };

  const onWall = (s, off, zc, yc, w, h) => {
    const x = s * (WALL - off);
    const z0 = zc - s * (w / 2), z1 = zc + s * (w / 2);
    return [[x, yc - h / 2, z0], [x, yc - h / 2, z1], [x, yc + h / 2, z1], [x, yc + h / 2, z0]];
  };

  function slabLong(x0, x1, y0, y1, z0, z1) {
    const dense = fromGeometry(new THREE.BoxGeometry(Math.abs(x1 - x0), y1 - y0, z1 - z0, 2, 1, Math.max(2, Math.ceil((z1 - z0) / 0.14))));
    return dense.at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  }

  // ---------------------------------------------------------------- 1. Non-slip subway PVC floor & aisle markings
  bk.carpet.add(surface((u, v) => [-WALL + 2 * WALL * u, FLOOR + 0.001, -ENDZ + 2 * ENDZ * v], 28, 120, () => [0, 1, 0]), {});
  // Darker centre aisle walkway & subtle safety border lines
  bk.matte.add(surface((u, v) => [-0.48 + 0.96 * u, FLOOR + 0.0025, -ENDZ + 2 * ENDZ * v], 8, 80, () => [0, 1, 0]), paint([0.14, 0.16, 0.19], 0.65));
  for (const s of [-1, 1]) {
    bk.matte.add(surface((u, v) => [s * (0.49 + 0.025 * u), FLOOR + 0.003, -ENDZ + 2 * ENDZ * v], 1, 60, () => [0, 1, 0]), paint([0.55, 0.58, 0.63], 0.55));
  }
  // Yellow safety strips at central doorway zone & gangway thresholds
  for (const zDoor of [-7.42, 0, 7.42]) {
    const hw = zDoor === 0 ? 0.55 : 0.12;
    for (const s of [-1, 1]) {
      if (zDoor === 0) {
        bk.matte.add(slab(s * 1.18, s * 1.29, FLOOR + 0.002, FLOOR + 0.005, -hw, hw), paint([0.78, 0.58, 0.05], 0.5));
      }
    }
    if (zDoor !== 0) {
      bk.matte.add(slab(-0.42, 0.42, FLOOR + 0.002, FLOOR + 0.005, zDoor - 0.05, zDoor + 0.05), paint([0.78, 0.58, 0.05], 0.5));
    }
  }

  // ---------------------------------------------------------------- 2. Modern FRP interior side walls & wide aluminum windows
  for (const s of [1, -1]) {
    const face = () => [-s, 0, 0];
    const panel = (z0, z1, y0, y1, recipe, off = 0, step = 0.12) => {
      bk.wood.add(surface((u, v) => [s * (WALL - off), y0 + (y1 - y0) * v, z0 + (z1 - z0) * u],
        Math.max(1, Math.ceil((z1 - z0) / step)), Math.max(1, Math.ceil((y1 - y0) / step)), face), recipe);
    };

    panel(-ENDZ, ENDZ, FLOOR, SILL - 0.03, wallPanel(0.92));
    panel(-ENDZ, ENDZ, HEAD + 0.04, 3.345, wallPanel(1.0));
    panel(-ENDZ, -7.1, SILL - 0.03, HEAD + 0.04, wallPanel(0.96));
    panel(7.1, ENDZ, SILL - 0.03, HEAD + 0.04, wallPanel(0.96));
    for (const zp of PILLARS) panel(zp - 0.25, zp + 0.25, SILL - 0.03, HEAD + 0.04, wallPanel(0.98), 0, 0.07);

    // Stainless-steel踢脚线 (baseboard kickplate) & window sill ledge
    bk.metal.add(slab(s * (WALL - 0.018), s * WALL, FLOOR, FLOOR + 0.10, -ENDZ, ENDZ, 0.004, 1), brushedAlum);
    bk.wood.add(slabLong(s * (WALL - 0.045), s * WALL, SILL - 0.035, SILL - 0.008, -ENDZ, ENDZ), trimGrey(0.85));

    for (const zk of BAYS) {
      const r = 0.08, hw = COACH.windowWidth / 2;
      panel(zk - 0.8, zk + 0.8, SILL - 0.03, SILL, wallPanel(0.96));
      panel(zk - 0.8, zk + 0.8, HEAD, HEAD + 0.04, wallPanel(1.0));
      panel(zk - 0.8, zk - hw, SILL, HEAD, wallPanel(0.98), 0, 0.07);
      panel(zk + hw, zk + 0.8, SILL, HEAD, wallPanel(0.98), 0, 0.07);
      for (const [cz, cy, sz, sy] of [[zk - hw, SILL, 1, 1], [zk + hw, SILL, -1, 1], [zk + hw, HEAD, -1, -1], [zk - hw, HEAD, 1, -1]]) {
        const pts = [[cz, cy]];
        for (let k = 0; k <= 6; k++) {
          const a = (k / 6) * (Math.PI / 2);
          pts.push([cz + sz * r * (1 - Math.sin(a)), cy + sy * r * (1 - Math.cos(a))]);
        }
        bk.wood.add(polygon(pts, [], (z, y) => [s * WALL, y, z], [-s, 0, 0]), wallPanel(0.98));
      }
      // Clean aluminum window reveal & bezel
      const loops = [WALL - 0.001, 1.33, 1.356].map((x) => windowOutline(zk, 0, 8).map(([z, y]) => [s * x, y, z]));
      for (let i = 0; i < loops.length - 1; i++) {
        bk.metal.add(strip(loops[i], loops[i + 1], (x, y, z) => [0, 2.51 - y, zk - z]), brushedAlum);
      }
      bk.metal.add(moulding((o) => windowOutline(zk, o, 6), [[0.034, 0], [0.024, 0.012], [0.003, 0.01], [-0.005, 0.002]],
        (z, y, lift) => [s * (WALL - lift), y, z], [-s, 0, 0]), brushedAlum);
      // Upper ventilation hopper transom bar (matches exterior coach.js)
      bk.metal.add(slab(s * 1.312, s * 1.353, 2.75, 2.776, zk - 0.75, zk + 0.75, 0.005, 1), stainless);
      // Center hopper latch handle
      bk.metal.add(box(0.018, 0.026, 0.07, 0.004).at(s * 1.308, 2.763, zk), darkMetal);
    }

    // Cove route maps & LCD passenger information displays above windows
    for (const [zc, kind] of [[-4.2, 'paintingA'], [0, 'paintingB'], [4.2, 'paintingA']]) {
      artQuad(onWall(s, 0.018, zc, 3.17, 0.92, 0.24), kind, 1.0, 0.22);
      bk.metal.add(slab(s * (WALL - 0.022), s * WALL, 3.04, 3.30, zc - 0.475, zc - 0.46), brushedAlum);
      bk.metal.add(slab(s * (WALL - 0.022), s * WALL, 3.04, 3.30, zc + 0.46, zc + 0.475), brushedAlum);
      bk.metal.add(slab(s * (WALL - 0.022), s * WALL, 3.29, 3.305, zc - 0.475, zc + 0.475), brushedAlum);
      bk.metal.add(slab(s * (WALL - 0.022), s * WALL, 3.035, 3.05, zc - 0.475, zc + 0.475), brushedAlum);
    }
    // Emergency door release notices near centre vestibule
    for (const zn of [-1.05, 1.05]) {
      artQuad(onWall(s, 0.012, zn, 2.58, 0.34, 0.09), 'notice', 0.98, 0.35);
      // Red emergency cock cover box
      bk.matte.add(box(0.024, 0.11, 0.08, 0.006).at(s * (WALL - 0.014), 2.74, zn), paint([0.65, 0.04, 0.04], 0.35));
    }

    // ---------------------------------------------------------------- 3. Tubular stainless-steel overhead luggage racks (선반)
    for (const zSpan of [[-7.25, -0.65], [0.65, 7.25]]) {
      const [za, zb] = zSpan;
      const len = zb - za, zMid = (za + zb) / 2;
      // Front thick lip tube + 4 thinner inner stainless rods
      bk.metal.add(cyl(0.014, len, 10, 'z').at(s * 0.96, 3.065, zMid), stainless);
      for (const rx of [1.03, 1.10, 1.17, 1.24]) {
        bk.metal.add(cyl(0.0065, len, 6, 'z').at(s * rx, 3.055, zMid), stainless);
      }
      // Cast aluminum support brackets every ~1.3 m
      for (let zbkt = za + 0.15; zbkt <= zb - 0.1; zbkt += 1.26) {
        bk.metal.add(rodBetween([s * (WALL - 0.005), 2.98, zbkt], [s * 0.96, 3.065, zbkt], 0.011, 6), brushedAlum);
        bk.metal.add(rodBetween([s * (WALL - 0.005), 3.06, zbkt], [s * 0.96, 3.065, zbkt], 0.008, 6), brushedAlum);
      }
    }

    // ---------------------------------------------------------------- 4. Longitudinal subway bench seats (롱시트) & glass windbreaks
    for (const [z0, z1, isPriority] of BENCH_SPANS) {
      const len = z1 - z0;
      const zMid = (z0 + z1) / 2;
      const seatCount = Math.max(3, Math.round(len / 0.47));
      const seatW = len / seatCount;
      const mainFabric = isPriority ? prioritySeat : korailNavySeat;
      const accentFabric = isPriority ? { color: [0.34, 0.075, 0.14] } : korailBlueInsert;

      // Recessed stainless-steel under-seat heater enclosure with louvre slots
      bk.metal.add(slab(s * 0.88, s * (WALL - 0.01), FLOOR, FLOOR + 0.34, z0 + 0.03, z1 - 0.03, 0.006, 1), brushedAlum);
      bk.matte.add(slab(s * 0.875, s * 0.885, FLOOR + 0.07, FLOOR + 0.25, z0 + 0.14, z1 - 0.14), paint([0.12, 0.14, 0.17], 0.6));
      // Stainless front seat-pan apron
      bk.metal.add(slabLong(s * 0.78, s * (WALL - 0.01), FLOOR + 0.34, FLOOR + 0.385, z0, z1), stainless);

      // Individual ergonomic bucketed moquette seat cushions & backrests
      for (let i = 0; i < seatCount; i++) {
        const sz0 = z0 + i * seatW + 0.008;
        const sz1 = z0 + (i + 1) * seatW - 0.008;
        const scz = (sz0 + sz1) / 2;
        const shw = (sz1 - sz0) / 2;

        // Seat bottom cushion (contoured knee roll)
        const seatPart = surface((u, v) => {
          const xMag = 0.785 + 0.495 * u; // from aisle edge 0.785 to wall 1.28
          const z = scz + (v * 2 - 1) * shw;
          const bucketDip = -0.014 * Math.sin(u * Math.PI) * Math.cos((v * 2 - 1) * 1.2);
          const frontRoll = Math.sin(Math.min(1, u * 3.2) * (Math.PI / 2)) * 0.045;
          return [s * xMag, FLOOR + 0.39 + frontRoll + bucketDip, z];
        }, 8, 6, () => [0, 1, 0]);
        bk.velvet.add(seatPart, mainFabric);
        // Front cushion lip
        bk.velvet.add(slab(s * 0.778, s * 0.83, FLOOR + 0.385, FLOOR + 0.435, sz0, sz1, 0.018, 2), accentFabric);

        // Raked backrest cushion (y = FLOOR + 0.44 .. FLOOR + 0.95)
        const backPart = surface((u, v) => {
          const y = FLOOR + 0.435 + 0.515 * u;
          const xMag = 1.215 + 0.065 * u - 0.012 * Math.sin(u * Math.PI) * Math.cos((v * 2 - 1) * 1.2);
          const z = scz + (v * 2 - 1) * shw;
          return [s * xMag, y, z];
        }, 8, 6, () => [-s * 0.98, 0.15, 0]);
        bk.velvet.add(backPart, mainFabric);
        // Upper headrest accent band
        bk.velvet.add(slab(s * 1.255, s * 1.295, FLOOR + 0.84, FLOOR + 0.955, sz0 + 0.01, sz1 - 0.01, 0.015, 1), accentFabric);
      }

      // Continuous stainless top trim along backrest
      bk.metal.add(slabLong(s * 1.26, s * WALL, FLOOR + 0.955, FLOOR + 0.98, z0, z1), brushedAlum);

      // Intermediate armrest / stanchion pole in the middle of the long 9-seat bench
      if (!isPriority) {
        bk.metal.add(rodBetween([s * 0.81, FLOOR, zMid], [s * 0.58, 3.24, zMid], 0.017, 10), stainless);
      }

      // Bench end partitions: curved stainless stanchion pole + tempered glass windbreak (방풍판)
      for (const ze of [z0, z1]) {
        const dir = ze === z0 ? -1 : 1;
        const zPart = ze + dir * 0.018;
        // Curved stainless stanchion pole from floor/seat corner up to overhead grab rail
        bk.metal.add(rodBetween([s * 0.80, FLOOR, zPart], [s * 0.80, FLOOR + 1.05, zPart], 0.018, 10), stainless);
        bk.metal.add(rodBetween([s * 0.80, FLOOR + 1.05, zPart], [s * 0.58, 3.24, zPart], 0.017, 10), stainless);
        bk.metal.add(rodBetween([s * (WALL - 0.01), FLOOR + 0.38, zPart], [s * 0.80, FLOOR + 0.38, zPart], 0.015, 8), stainless);
        bk.metal.add(rodBetween([s * (WALL - 0.01), FLOOR + 1.05, zPart], [s * 0.80, FLOOR + 1.05, zPart], 0.015, 8), stainless);
        // Tempered glass windbreak panel
        bk.crystal.add(slab(s * 0.82, s * (WALL - 0.02), FLOOR + 0.40, FLOOR + 1.48, zPart - 0.008, zPart + 0.008), { color: [0.84, 0.94, 0.92] });
        bk.metal.add(slab(s * 0.81, s * (WALL - 0.015), FLOOR + 1.47, FLOOR + 1.50, zPart - 0.014, zPart + 0.014, 0.004, 1), stainless);
      }
    }

    // ---------------------------------------------------------------- 5. Overhead stainless grab rails & hanging subway handstraps (손잡이)
    const grabX = s * 0.58, grabY = 3.24;
    bk.metal.add(cyl(0.017, ENDZ * 2 - 0.24, 12, 'z').at(grabX, grabY, 0), stainless);
    // Ceiling hanger struts holding the longitudinal grab rail
    for (let zh = -7.0; zh <= 7.01; zh += 1.75) {
      bk.metal.add(rodBetween([grabX, grabY, zh], [grabX, ceilingY(0.58) + 0.01, zh], 0.012, 8), stainless);
    }
    // Rows of hanging triangular commuter straps (손잡이)
    for (let zs = -7.0; zs <= 7.01; zs += 0.56) {
      if (Math.abs(zs) < 0.45) continue; // keep doorway cross-aisle open
      const priorityZone = Math.abs(zs) > 5.4;
      const dropLen = priorityZone ? 0.20 : 0.15;
      const strapBottom = grabY - dropLen;
      const ringColor = priorityZone ? [0.86, 0.58, 0.04] : [0.20, 0.24, 0.30];
      // Clamp collar on rail
      bk.metal.add(cyl(0.022, 0.032, 8, 'z').at(grabX, grabY, zs), brushedAlum);
      // Nylon webbing strap
      bk.matte.add(slab(grabX - 0.005, grabX + 0.005, strapBottom, grabY - 0.015, zs - 0.016, zs + 0.016), paint([0.32, 0.35, 0.40], 0.7));
      // Triangular ABS commuter handgrip
      const gy = strapBottom - 0.095;
      bk.matte.add(rodBetween([grabX, strapBottom, zs], [grabX, gy, zs - 0.062], 0.009, 6), paint(ringColor, 0.38));
      bk.matte.add(rodBetween([grabX, strapBottom, zs], [grabX, gy, zs + 0.062], 0.009, 6), paint(ringColor, 0.38));
      bk.matte.add(rodBetween([grabX, gy, zs - 0.065], [grabX, gy, zs + 0.065], 0.011, 8), paint(ringColor, 0.35));
    }
  }

  // Center doorway vertical stainless-steel stanchion pole at (0, z = 0) with circular grab ring
  bk.metal.add(cyl(0.020, ceilingY(0) - FLOOR, 12, 'y').at(0, (ceilingY(0) + FLOOR) / 2, 0), stainless);
  bk.metal.add(torus(0.045, 0.008, 6, 18).rx(Math.PI / 2).at(0, FLOOR + 0.01, 0), brushedAlum);

  // ---------------------------------------------------------------- 6. Arched white ceiling, HVAC diffuser & continuous LED light strips
  {
    const profile = CEIL.concat(CEIL.slice(0, -1).reverse().map(([x, y]) => [-x, y]));
    const at = (u) => {
      const k = u * (profile.length - 1);
      const i = Math.min(profile.length - 2, Math.floor(k));
      const t = k - i;
      return [
        profile[i][0] + (profile[i + 1][0] - profile[i][0]) * t,
        profile[i][1] + (profile[i + 1][1] - profile[i][1]) * t,
      ];
    };
    bk.matte.add(surface((u, v) => {
      const [x, y] = at(u);
      return [x, y, -ENDZ + 2 * ENDZ * v];
    }, 32, 110, (x) => [-x * 0.35, -1, 0]), ceilingWhite);

    // Clean transverse ceiling panel seams
    for (const z of [-7.46, ...PILLARS, 7.46]) {
      const loop = (dz) => Array.from({ length: 33 }, (_, i) => {
        const [x, y] = at(i / 32);
        return [x * 0.996, y - 0.005, z + dz];
      });
      bk.metal.add(strip(loop(-0.012), loop(0.012), (x) => [-x * 0.35, -1, 0], false, true), brushedAlum);
    }

    // Center slotted line-flow air-conditioning diffuser grille (냉방 디퓨저)
    bk.metal.add(slabLong(-0.22, 0.22, ceilingY(0.22) - 0.018, ceilingY(0) + 0.002, -ENDZ, ENDZ), brushedAlum);
    for (const sx of [-0.11, 0, 0.11]) {
      bk.matte.add(slabLong(sx - 0.018, sx + 0.018, ceilingY(0.22) - 0.020, ceilingY(0.22) - 0.014, -ENDZ + 0.2, ENDZ - 0.2), paint([0.14, 0.16, 0.20], 0.6));
    }

    // Continuous neutral-white LED ceiling light diffusers along both sides (x = ±0.54)
    for (const s of [-1, 1]) {
      const lx0 = s * 0.44, lx1 = s * 0.64;
      const ly = ceilingY(0.54) - 0.016;
      bk.metal.add(slabLong(Math.min(lx0, lx1) - 0.015, Math.max(lx0, lx1) + 0.015, ly - 0.004, ly + 0.022, -ENDZ + 0.12, ENDZ - 0.12), brushedAlum);
      const diffuser = surface((u, v) => {
        const x = lx0 + (lx1 - lx0) * u;
        const arch = -0.014 * Math.sin(u * Math.PI);
        return [x, ly + arch, -ENDZ + 0.16 + (2 * ENDZ - 0.32) * v];
      }, 6, 60, () => [0, -1, 0]);
      bk.shade.add(diffuser, glow([0.94, 0.97, 1.0], 2.15, 0));
    }
  }

  // ---------------------------------------------------------------- 7. End bulkheads, LCD next-station header & automatic glass gangway doors
  for (const e of [1, -1]) {
    const z = e * ENDZ;
    const face = () => [0, 0, -e];
    const sheet = (x0, x1, y0, topFn, recipe, off = 0) => {
      bk.wood.add(surface((u, v) => {
        const x = x0 + (x1 - x0) * u;
        return [x, y0 + (topFn(x) - y0) * v, z - e * off];
      }, Math.max(2, Math.ceil((x1 - x0) / 0.09)), 20, face), recipe);
    };
    const top = (x) => ceilingY(x) + 0.004;
    sheet(-WALL, -0.44, FLOOR, top, wallPanel(0.95));
    sheet(0.44, WALL, FLOOR, top, wallPanel(0.95));
    sheet(-0.44, 0.44, 3.16, top, wallPanel(0.98));
    // Dark recessed gangway vestibule behind the glass door
    bk.matte.add(slab(-0.46, 0.46, FLOOR, 3.18, z + e * 0.04, z + e * 0.12), paint([0.08, 0.09, 0.11], 0.7));

    // Stainless automatic sliding gangway door frame & tempered glass panel
    bk.metal.add(slab(-0.46, -0.41, FLOOR, 3.18, z - e * 0.025, z + e * 0.02), stainless);
    bk.metal.add(slab(0.41, 0.46, FLOOR, 3.18, z - e * 0.025, z + e * 0.02), stainless);
    bk.metal.add(slab(-0.46, 0.46, 3.14, 3.20, z - e * 0.03, z + e * 0.02), stainless);
    bk.crystal.add(slab(-0.41, 0.41, FLOOR + 0.02, 3.14, z - e * 0.006, z + e * 0.006), { color: [0.85, 0.93, 0.95] });
    // Vertical stainless door pull bar
    bk.metal.add(rodBetween([e * -0.30, 1.92, z - e * 0.028], [e * -0.30, 2.38, z - e * 0.028], 0.013, 8), stainless);

    const quad = (xc, yc, w, h, off) => {
      const x0 = xc + e * (w / 2), x1 = xc - e * (w / 2), zz = z - e * off;
      return [[x0, yc - h / 2, zz], [x1, yc - h / 2, zz], [x1, yc + h / 2, zz], [x0, yc + h / 2, zz]];
    };
    // Overhead LCD Next-Station display above gangway door
    artQuad(quad(0, 3.44, 0.76, 0.26, 0.022), 'paintingB', 1.05, 0.18);
    bk.metal.add(box(0.80, 0.30, 0.03, 0.008).at(0, 3.44, z - e * 0.012), darkMetal);
    // Line 1 roundel & route map on end walls
    artQuad(quad(-0.86, 2.58, 0.68, 0.48, 0.014), 'paintingA', 0.98, 0.25);
    artQuad(quad(0.86, 2.66, 0.28, 0.28, 0.014), 'clock', 0.98, 0.25);
    // Fire extinguisher niche on lower end bulkhead
    bk.matte.add(box(0.20, 0.44, 0.03, 0.006).at(0.86, 1.72, z - e * 0.014), paint([0.72, 0.05, 0.05], 0.4));
  }

  // ---------------------------------------------------------------- 8. Bake ambient occlusion & LED / daylight illumination
  const boxes = [];
  for (const s of [1, -1]) {
    const span = (a, b) => (s > 0 ? [a, b] : [-b, -a]);
    for (const [z0, z1] of BENCH_SPANS) {
      const [xa, xb] = span(0.78, 1.30);
      boxes.push([xa, FLOOR + 0.04, z0, xb, FLOOR + 0.43, z1]);
      const [xc, xd] = span(1.18, 1.30);
      boxes.push([xc, FLOOR + 0.43, z0, xd, FLOOR + 0.96, z1]);
    }
  }
  const lamps = [];
  for (let zl = -6.8; zl <= 6.81; zl += 1.36) {
    for (const s of [-1, 1]) {
      lamps.push({ x: s * 0.54, y: 3.66, z: zl, power: 0.72, soft: 0.28, range: 2.8, reach: 0.18, down: true });
    }
  }
  const baker = createBaker({ boxes, lamps });

  const spec = {
    wood: {}, inlay: {}, carpet: {}, velvet: {},
    drape: { material: 'velvet' },
    metal: {}, matte: { two: true }, art: { two: true },
    shade: { raw: true }, crystal: { raw: true, receive: false, order: 3 },
  };
  const out = [];
  for (const name of names) {
    const geometry = bk[name].build();
    if (!geometry.attributes.position || geometry.attributes.position.count === 0) continue;
    const info = spec[name];
    if (!info.raw) bakeGeometry(baker, geometry, !!info.two);
    out.push({
      name: `saloon-${name}`, geometry, material: materials.saloon[info.material ?? name], cast: !!info.cast,
      receive: info.receive ?? true, order: info.order ?? -4,
    });
  }
  out.push({ name: 'saloon-shadow', geometry: shadowProxy(), material: materials.shadowOnly, cast: true, receive: false, order: 5 });
  return out;
}
