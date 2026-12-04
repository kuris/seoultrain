// Modern Seoul Metropolitan Subway Line 1 (Korail 311000-series) stainless-steel EMU cars:
// - buildCoach: intermediate subway cars (corrugated stainless body, navy/red livery, sliding doors, HVAC, pantograph)
// - buildLeadCar: aerodynamic front & rear cab control cars (sloped nose, panoramic windshield, LED sign, cab console)
import {
  slab, box, cyl, torus, rodBetween, surface, polygon, strip, roundedRect, ellipsePts,
  moulding, extrudeSide, Bucket,
} from './geo.js';
import { PAINT, look, paintBucket, lampBucket } from './livery.js';
import { discWheel, axle } from './wheels.js';
import { COACH, COACH_WHEEL_RADIUS } from './consist.js';

const HALF = COACH.halfWidth;            // 1.40
const END = COACH.bodyHalfLength;        // 9.85
const SILL = COACH.sillY, HEAD = COACH.headY;
const WIN_W = COACH.windowWidth;
const WIN_CY = (SILL + HEAD) / 2, WIN_H = HEAD - SILL;
export const WINDOW_RADIUS = 0.08;
export const OVAL = { z: 7.63, y: 2.56, rx: 0.215, ry: 0.31 };
export const DOOR = { z: 8.35, half: 0.62 };
const BOTTOM = 1.16;
export const CANTRAIL = COACH.cantrailY;

/** Slight lower-skirt tuck on modern stainless EMU carbody. */
export const sideX = (y) => HALF - (y < 1.55 ? 0.045 * ((1.55 - y) / 0.39) ** 1.5 : 0);

export const windowOutline = (zk, grow = 0, cs = 6) => roundedRect(zk, WIN_CY, WIN_W + grow * 2, WIN_H + grow * 2, WINDOW_RADIUS + grow, cs);
const doorWinOutline = (zd, grow = 0) => roundedRect(zd, 2.52, 0.38 + grow * 2, 0.72 + grow * 2, 0.06 + grow, 5);

const ROOF_PROFILE = (() => {
  const half = [[1.402, 3.34], [1.395, 3.42], [1.34, 3.54], [1.18, 3.67], [0.92, 3.76], [0.56, 3.82], [0.24, 3.85], [0, 3.86]];
  return half.concat(half.slice(0, -1).reverse().map(([x, y]) => [-x, y]));
})();

const roofPoint = (i, z, lift = 0) => {
  const [x, y] = ROOF_PROFILE[i];
  return [x, y + lift, z];
};

function addCorrugation(B, s, z0, z1, y0, y1, count, recipe) {
  for (let i = 0; i < count; i++) {
    const y = y0 + ((y1 - y0) * (i + 0.5)) / count;
    const x = sideX(y);
    B.add(slab(s * x, s * (x + 0.008), y - 0.009, y + 0.009, z0, z1, 0.002, 1), recipe);
  }
}

function addSlidingDoor(B, s, zd, accentRecipe) {
  const out = [s, 0, 0];
  const xDoor = HALF - 0.018;
  // Recessed sliding double-leaf pocket door with window cutouts
  for (const leaf of [-1, 1]) {
    const lz = zd + leaf * 0.305;
    const z0 = zd + (leaf < 0 ? -0.60 : 0.008);
    const z1 = zd + (leaf < 0 ? -0.008 : 0.60);
    B.add(polygon([[z0, BOTTOM + 0.04], [z1, BOTTOM + 0.04], [z1, 3.10], [z0, 3.10]], [doorWinOutline(lz)],
      (z, y) => [s * xDoor, y, z], out), PAINT.cream);
    // Vertical Korail accent stripe on door leaf
    B.add(slab(s * xDoor, s * (xDoor + 0.006), 1.24, 2.02, lz - 0.22, lz + 0.22, 0.002, 1), accentRecipe);
    B.add(moulding((o) => doorWinOutline(lz, o), [[0.028, 0], [0.018, 0.01], [0, 0.004]],
      (z, y, h) => [s * (xDoor + h), y, z], out), PAINT.steel);
  }
  // Center rubber door seal & stainless door frame surround
  B.add(slab(s * (xDoor - 0.004), s * (xDoor + 0.008), BOTTOM + 0.04, 3.10, zd - 0.012, zd + 0.012), PAINT.black);
  B.add(slab(s * xDoor, s * (HALF + 0.012), 3.09, 3.13, zd - 0.63, zd + 0.63, 0.004, 1), PAINT.steel);
  B.add(slab(s * (HALF - 0.03), s * (HALF + 0.018), BOTTOM, BOTTOM + 0.05, zd - 0.64, zd + 0.64, 0.004, 1), PAINT.steel);
  for (const ez of [-0.615, 0.615]) {
    B.add(slab(s * xDoor, s * (HALF + 0.008), BOTTOM + 0.04, 3.10, zd + ez - 0.018, zd + ez + 0.018, 0.003, 1), PAINT.steel);
  }
}

function addUnderframeEquipment(B, zMin, zMax) {
  B.add(slab(-1.32, 1.32, 1.14, 1.20, zMin, zMax), PAINT.matte);
  for (const s of [1, -1]) {
    B.add(slab(s * 1.22, s * 1.34, 1.02, 1.17, zMin + 0.1, zMax - 0.1, 0.008, 1), PAINT.black);
  }
  // Modern VVVF inverter, SIV auxiliary power & brake resistor boxes
  B.add(box(1.18, 0.48, 2.35, 0.025).at(-0.56, 0.86, -2.4), PAINT.gear);
  B.add(box(1.12, 0.44, 1.95, 0.025).at(0.58, 0.88, -2.1), PAINT.black);
  B.add(box(1.16, 0.46, 2.15, 0.025).at(0.55, 0.87, 2.2), PAINT.gear);
  B.add(box(0.95, 0.42, 1.55, 0.025).at(-0.62, 0.89, 2.5), PAINT.black);
  // Inverter cooling louvres
  for (let k = -4; k <= 4; k++) {
    B.add(slab(-1.17, -1.14, 0.68, 1.04, -2.4 + k * 0.22 - 0.07, -2.4 + k * 0.22 + 0.07, 0.004, 1), PAINT.steel);
    B.add(slab(1.13, 1.16, 0.69, 1.03, 2.2 + k * 0.19 - 0.06, 2.2 + k * 0.19 + 0.06, 0.004, 1), PAINT.steel);
  }
  // Main air reservoirs
  for (const zt of [-0.15, 0.42]) {
    B.add(cyl(0.19, 1.45, 16, 'x').at(0, 0.84, zt), PAINT.black);
  }
}

function addGangwayEnd(B, e, wallRecipe = PAINT.cream) {
  const outline = [];
  for (let k = 0; k <= 8; k++) { const y = BOTTOM + ((CANTRAIL - BOTTOM) * k) / 8; outline.push([sideX(y), y]); }
  for (let i = 0; i < ROOF_PROFILE.length; i++) { const p = roofPoint(i, END); if (p[1] > CANTRAIL + 0.005) outline.push([p[0], p[1]]); }
  for (let k = 8; k >= 0; k--) { const y = BOTTOM + ((CANTRAIL - BOTTOM) * k) / 8; outline.push([-sideX(y), y]); }
  const doorHole = [[-0.41, BOTTOM + 0.12], [-0.41, 3.14], [0.41, 3.14], [0.41, BOTTOM + 0.12]];
  B.add(polygon(outline, [doorHole], (x, y) => [x, y, e * END], [0, 0, e]), wallRecipe);
  // Modern full-height accordion gangway bellows (연결막)
  const folds = 6;
  const loop = (i) => {
    const big = i % 2 === 0;
    return roundedRect(0, 2.32, big ? 1.32 : 1.22, big ? 2.16 : 2.08, 0.12, 4).map(([x, y]) => [x, y, e * (END + (i / folds) * 0.26)]);
  };
  for (let i = 0; i < folds; i++) B.add(strip(loop(i), loop(i + 1), (x, y) => [x, y - 2.32, 0]), PAINT.matte);
  B.add(slab(-0.45, 0.45, 0.92, 1.08, e * END, e * (END + 0.25), 0.02), PAINT.gear);
}

function addRooftopHvac(B, zCentres, withPantograph = true) {
  for (const hz of zCentres) {
    // Sleek low-profile FRP/stainless rooftop air-conditioning pod (냉방기)
    B.add(box(1.86, 0.30, 3.15, 0.06, 2).at(0, 3.96, hz), PAINT.cream);
    for (const fz of [-0.78, 0.78]) {
      B.add(cyl(0.42, 0.05, 18, 'y').at(0, 4.11, hz + fz), PAINT.roofDark);
      B.add(torus(0.42, 0.018, 5, 20).rx(Math.PI / 2).at(0, 4.12, hz + fz), PAINT.steel);
    }
    for (let k = -3; k <= 3; k++) {
      for (const s of [-1, 1]) {
        B.add(slab(s * 0.91, s * 0.94, 3.88, 4.04, hz + k * 0.36 - 0.1, hz + k * 0.36 + 0.1, 0.004, 1), PAINT.roofDark);
      }
    }
  }
  if (withPantograph) {
    // Single-arm / diamond EMU pantograph reaching overhead catenary wire at y = 5.18
    B.add(slab(-0.68, 0.68, 3.85, 3.94, -0.62, 0.62, 0.02, 1), PAINT.roofDark);
    for (const [ix, iz] of [[-0.52, -0.45], [0.52, -0.45], [-0.52, 0.45], [0.52, 0.45]]) {
      B.add(cyl(0.065, 0.14, 10, 'y').at(ix, 3.98, iz), PAINT.cream);
    }
    B.add(slab(-0.56, 0.56, 4.03, 4.09, -0.5, 0.5, 0.015, 1), PAINT.gear);
    // Single-arm Z-frame in Korail safety red + metallic collector head
    for (const sx of [-0.28, 0.28]) {
      B.add(rodBetween([sx, 4.08, -0.32], [sx, 4.64, 0.62], 0.028, 8), PAINT.korailRed);
      B.add(rodBetween([sx, 4.64, 0.62], [sx, 5.14, -0.05], 0.022, 8), PAINT.steel);
    }
    B.add(rodBetween([-0.28, 4.64, 0.62], [0.28, 4.64, 0.62], 0.024, 6), PAINT.korailRed);
    for (const dz of [-0.14, 0.04]) {
      B.add(rodBetween([-0.82, 5.16, dz], [0.82, 5.16, dz], 0.022, 8), PAINT.steel);
      for (const s of [-1, 1]) {
        B.add(rodBetween([s * 0.82, 5.16, dz], [s * 0.96, 5.06, dz], 0.016, 6), PAINT.korailRed);
      }
    }
  }
}

function buildSideShell(B, textures, { frontCab = false } = {}) {
  const C = PAINT.crimson;     // brushed stainless steel
  const rect = textures.decals.rects;
  const zFrontWall = frontCab ? 7.35 : END;
  const doors = frontCab ? [-DOOR.z] : [-DOOR.z, DOOR.z];

  for (const s of [1, -1]) {
    const out = [s, 0, 0];
    const wall = (z0, z1, y0, y1, recipe = C, off = 0, rows = null) => {
      if (z1 <= z0 + 1e-4) return;
      const ny = rows ?? (y0 < 1.6 ? 5 : 1);
      B.add(surface((u, v) => {
        const y = y0 + (y1 - y0) * v;
        return [s * (sideX(y) + off), y, z0 + (z1 - z0) * u];
      }, 1, ny, () => out), recipe);
    };
    const decal = (zc, yc, w, h, key, off = 0.008) => {
      const [u0, v0, u1, v1] = rect[key];
      const uShift = key === 'name' ? 2 : 0;
      const part = surface((u, v) => [s * (sideX(yc + (v - 0.5) * h) + off), yc + (v - 0.5) * h, zc + s * (u - 0.5) * w], 1, 2, () => out);
      B.add(part, look(C, { uv: (x, y, z, nx, ny, nz, u, v) => [u0 + (u1 - u0) * u + uShift, v0 + (v1 - v0) * v] }));
    };

    // Lower stainless panels (avoiding door openings)
    if (frontCab) {
      wall(-END, -DOOR.z - DOOR.half, BOTTOM, 2.02);
      wall(-DOOR.z + DOOR.half, zFrontWall, BOTTOM, 2.02);
      addCorrugation(B, s, -DOOR.z + DOOR.half + 0.1, zFrontWall - 0.1, 1.24, 1.72, 6, PAINT.steel);
    } else {
      wall(-END, -DOOR.z - DOOR.half, BOTTOM, 2.02);
      wall(-DOOR.z + DOOR.half, DOOR.z - DOOR.half, BOTTOM, 2.02);
      wall(DOOR.z + DOOR.half, END, BOTTOM, 2.02);
      addCorrugation(B, s, -DOOR.z + DOOR.half + 0.1, DOOR.z - DOOR.half - 0.1, 1.24, 1.72, 6, PAINT.steel);
    }

    // Window band: 7 wide rounded-rect passenger windows matching COACH.windowCentres
    const flat = (z, y) => [s * HALF, y, z];
    for (const zk of COACH.windowCentres) {
      B.add(polygon([[zk - 0.8, 2.02], [zk + 0.8, 2.02], [zk + 0.8, 3.02], [zk - 0.8, 3.02]], [windowOutline(zk)], flat, out), C);
      B.add(strip(windowOutline(zk).map(([z, y]) => [s * HALF, y, z]), windowOutline(zk).map(([z, y]) => [s * 1.352, y, z]),
        (x, y, z) => [0, WIN_CY - y, zk - z]), PAINT.black);
      // Sleek anodized aluminum window frame
      B.add(moulding((o) => windowOutline(zk, o), [[0.036, 0], [0.028, 0.012], [0.004, 0.01], [-0.006, -0.002]],
        (z, y, h) => [s * (HALF + h), y, z], out), PAINT.steel);
      // Upper hopper transom bar common on Line 1 subway windows
      B.add(slab(s * 1.356, s * 1.392, 2.75, 2.776, zk - 0.75, zk + 0.75, 0.005, 1), PAINT.steel);
    }
    for (let k = 0; k < 6; k++) {
      const a = COACH.windowCentres[k] + 0.8;
      wall(a, a + 0.5, 2.02, 3.02, PAINT.korailBlue);
    }
    // Stretches between end windows and doors
    wall(-(DOOR.z - DOOR.half), -7.1, 2.02, 3.02);
    wall(-END, -(DOOR.z + DOOR.half), 2.02, 3.02);
    if (frontCab) {
      wall(7.1, zFrontWall, 2.02, 3.02);
    } else {
      wall(7.1, DOOR.z - DOOR.half, 2.02, 3.02);
      wall(DOOR.z + DOOR.half, END, 2.02, 3.02);
    }

    // Upper fascia above windows & doors
    wall(-END, -DOOR.z - DOOR.half, 3.02, CANTRAIL);
    if (frontCab) {
      wall(-DOOR.z - DOOR.half, -DOOR.z + DOOR.half, 3.12, CANTRAIL);
      wall(-DOOR.z + DOOR.half, zFrontWall, 3.02, CANTRAIL);
    } else {
      wall(-DOOR.z - DOOR.half, -DOOR.z + DOOR.half, 3.12, CANTRAIL);
      wall(-DOOR.z + DOOR.half, DOOR.z - DOOR.half, 3.02, CANTRAIL);
      wall(DOOR.z - DOOR.half, DOOR.z + DOOR.half, 3.12, CANTRAIL);
      wall(DOOR.z + DOOR.half, END, 3.02, CANTRAIL);
    }

    // Sliding pocket passenger doors
    for (const zd of doors) {
      addSlidingDoor(B, s, zd, zd > 0 ? PAINT.korailRed : PAINT.korailBlue);
    }

    // Korail Line 1 horizontal waist & cantrail stripes (navy blue + red)
    const stripeSegs = frontCab
      ? [[-END, -DOOR.z - DOOR.half], [-DOOR.z + DOOR.half, zFrontWall]]
      : [[-END, -DOOR.z - DOOR.half], [-DOOR.z + DOOR.half, DOOR.z - DOOR.half], [DOOR.z + DOOR.half, END]];
    for (const [z0, z1] of stripeSegs) {
      wall(z0, z1, 1.84, 1.99, PAINT.korailBlue, 0.005, 1);
      wall(z0, z1, 1.75, 1.84, PAINT.korailRed, 0.005, 1);
    }
    wall(-END, zFrontWall, 3.13, 3.28, PAINT.korailBlue, 0.005, 1);

    // KORAIL lettering, Line 1 roundel & car number plate
    decal(0, 3.205, 3.2, 0.14, 'letterboard', 0.009);
    decal(0, 1.56, 1.5, 0.17, 'name', 0.008);
    for (const zc of [-4.2, 4.2]) decal(zc, 1.56, 0.38, 0.38, 'crest', 0.008);
  }
}

export function buildCoach(textures) {
  const B = paintBucket();
  buildSideShell(B, textures, { frontCab: false });

  // Roof + HVAC + Pantograph
  const zs = [-END, -8.5, -5.5, -2.5, 0, 2.5, 5.5, 8.5, END];
  B.add(surface((u, v) => {
    const i = Math.round(u * (ROOF_PROFILE.length - 1));
    return roofPoint(i, zs[Math.round(v * (zs.length - 1))]);
  }, ROOF_PROFILE.length - 1, zs.length - 1, (x, y) => [x * 0.4, y - 3.0, 0]), PAINT.roof);
  addRooftopHvac(B, [-4.5, 4.5], true);

  for (const e of [1, -1]) addGangwayEnd(B, e);
  addUnderframeEquipment(B, -END + 0.05, END - 0.05);

  // Glass panes
  const glassLayout = { gl: [4, [0, 0, 0, 0]] };
  const saloonGlass = new Bucket(glassLayout);
  const endGlass = new Bucket(glassLayout);
  let id = 0;
  for (const s of [1, -1]) {
    const pane = (bucket, z0, z1, y0, y1, x, info) => {
      bucket.add(surface((u, v) => [s * x, y0 + (y1 - y0) * v, z0 + (z1 - z0) * u], 1, 1, () => [s, 0, 0]), { gl: info });
    };
    for (const zk of COACH.windowCentres) pane(saloonGlass, zk - 0.768, zk + 0.768, SILL - 0.016, HEAD + 0.016, 1.357, [zk, 0, ++id, 0]);
    for (const e of [1, -1]) {
      for (const leaf of [-1, 1]) {
        const lz = e * DOOR.z + leaf * 0.305;
        pane(endGlass, lz - 0.2, lz + 0.2, 2.15, 2.9, 1.366, [lz, 1, ++id, 0]);
      }
    }
  }

  // Modern bolsterless subway bogie (전동차 대차)
  const bogie = (() => {
    const b = paintBucket();
    for (const s of [1, -1]) {
      const put = (part, recipe) => b.add(s > 0 ? part : part.mirrorX(), recipe);
      put(extrudeSide([[-1.65, 0.56], [-1.45, 0.48], [-0.65, 0.46], [0.65, 0.46], [1.45, 0.48], [1.65, 0.56], [1.65, 0.76], [-1.65, 0.76]],
        0.96, 1.04, { bevel: 0.01 }), PAINT.black);
      // Secondary air-spring suspension bags (공기스프링)
      put(cyl(0.26, 0.20, 18, 'y').at(1.04, 0.86, 0), PAINT.matte);
      put(cyl(0.28, 0.04, 18, 'y').at(1.04, 0.76, 0), PAINT.gear);
      for (const za of [-1.2, 1.2]) {
        put(box(0.20, 0.26, 0.30, 0.02).at(1.08, 0.45, za), PAINT.gear);
        put(cyl(0.085, 0.07, 16, 'x').at(1.14, 0.43, za), PAINT.black);
        for (const dz of [-0.22, 0.22]) {
          for (let k = 0; k < 3; k++) put(torus(0.065, 0.018, 4, 10).rx(Math.PI / 2).at(1.06, 0.52 + k * 0.055, za + dz), PAINT.spring);
        }
      }
    }
    b.add(slab(-0.98, 0.98, 0.56, 0.78, -0.32, 0.32, 0.03), PAINT.gear);
    // Traction motor housings
    for (const zm of [-0.68, 0.68]) b.add(cyl(0.24, 0.78, 14, 'x').at(0, 0.48, zm), PAINT.black);
    return b.build();
  })();

  const wheelset = (() => {
    const b = paintBucket();
    for (const side of [1, -1]) discWheel(b, { R: COACH_WHEEL_RADIUS, side, seg: 32 });
    axle(b);
    return b.build();
  })();

  const tail = (() => {
    const b = paintBucket();
    const l = lampBucket();
    return { body: b.build(), lens: l.build(), position: [0, 1.66, -10.22] };
  })();

  return { body: B.build(), saloonGlass: saloonGlass.build(), endGlass: endGlass.build(), bogie, wheelset, tail };
}

/**
 * Builds the aerodynamic Korail 311000-series Line 1 EMU Control Car (선두/후미 운전실 전동차).
 * Front nose extends to z ≈ +10.28 m with panoramic cab windshield, LED destination sign,
 * driver's console, front skirt (배장기), and Scharfenberg coupler.
 */
export function buildLeadCar(textures) {
  const B = paintBucket();
  const frontLamps = lampBucket();
  const rearLamps = lampBucket();
  const rect = textures.decals.rects;

  buildSideShell(B, textures, { frontCab: true });

  // Roof up to z = 8.85, then streamlined aerodynamic brow into nose
  const zs = [-END, -8.0, -5.0, -2.0, 1.0, 4.0, 7.35, 8.85];
  B.add(surface((u, v) => {
    const i = Math.round(u * (ROOF_PROFILE.length - 1));
    return roofPoint(i, zs[Math.round(v * (zs.length - 1))]);
  }, ROOF_PROFILE.length - 1, zs.length - 1, (x, y) => [x * 0.4, y - 3.0, 0]), PAINT.roof);
  addRooftopHvac(B, [-4.2, 3.6], false);
  addGangwayEnd(B, -1);
  addUnderframeEquipment(B, -END + 0.05, 8.6);

  // ---- Cab side walls & cab side windows (z = 7.35 .. 9.05)
  for (const s of [1, -1]) {
    const out = [s, 0, 0];
    const cabDoorZ = 7.82;
    // Crew cab side door & window
    B.add(polygon([[7.35, BOTTOM], [8.95, BOTTOM], [8.95, CANTRAIL], [7.35, CANTRAIL]],
      [roundedRect(cabDoorZ + 0.12, 2.48, 0.62, 0.74, 0.06, 5)],
      (z, y) => [s * sideX(y), y, z], out), PAINT.crimson);
    B.add(moulding((o) => roundedRect(cabDoorZ + 0.12, 2.48, 0.62 + o * 2, 0.74 + o * 2, 0.06 + o, 5),
      [[0.025, 0], [0.015, 0.01], [0, 0.003]], (z, y, h) => [s * (HALF + h), y, z], out), PAINT.steel);
    // Wrap-around navy/red stripes onto cab flanks
    B.add(slab(s * HALF, s * (HALF + 0.006), 1.84, 1.99, 7.35, 9.02, 0.002, 1), PAINT.korailBlue);
    B.add(slab(s * HALF, s * (HALF + 0.006), 1.75, 1.84, 7.35, 9.02, 0.002, 1), PAINT.korailRed);
    B.add(slab(s * HALF, s * (HALF + 0.006), 3.13, 3.28, 7.35, 8.95, 0.002, 1), PAINT.korailBlue);
  }

  // ---- Aerodynamic 311000-series sloped front mask (z = 8.85 .. 10.28)
  const nosePoint = (u, v, inset = 0) => {
    // u in [-1, 1] across width, v in [0, 1] from bottom skirt (1.16) to roof crown (3.86)
    const y = BOTTOM + (3.86 - BOTTOM) * v;
    const crownTaper = v > 0.8 ? 1 - 0.22 * ((v - 0.8) / 0.2) ** 1.6 : 1;
    const halfW = (y < 1.55 ? sideX(y) : HALF) * crownTaper;
    const x = u * (halfW - inset);
    // Forward rake: proud chin at y ≈ 1.88 (z = 10.26), raking smoothly back to z = 8.85 at roof
    const rake = v < 0.26
      ? 9.88 + 0.38 * Math.sin((v / 0.26) * (Math.PI / 2))
      : 10.26 - 1.41 * ((v - 0.26) / 0.74) ** 1.18;
    const curveX = 0.22 * (1 - u * u);
    return [x, y, rake + curveX - inset * 0.9];
  };

  // Lower silver & navy/red front bumper below windshield (v: 0 .. 0.33, y: 1.16 .. 2.05)
  B.add(surface((u, v) => nosePoint(u * 2 - 1, v * 0.33), 24, 8, (x, y) => [x * 0.25, -0.1, 1]), PAINT.cream);
  B.add(surface((u, v) => nosePoint(u * 2 - 1, 0.21 + v * 0.055, -0.005), 24, 2, (x) => [x * 0.2, 0, 1]), PAINT.korailRed);
  B.add(surface((u, v) => nosePoint(u * 2 - 1, 0.265 + v * 0.068, -0.005), 24, 2, (x) => [x * 0.2, 0, 1]), PAINT.korailBlue);

  // Side A-pillars flanking the panoramic windshield (v: 0.33 .. 0.80, |u|: 0.80 .. 1.0)
  for (const s of [-1, 1]) {
    B.add(surface((u, v) => {
      const uu = s * (0.80 + 0.20 * u);
      return nosePoint(uu, 0.33 + v * 0.49);
    }, 5, 10, (x) => [s * 0.55, 0.15, 0.85]), PAINT.korailBlue);
    // Inner black windshield bezel pillar
    B.add(surface((u, v) => {
      const uu = s * (0.76 + 0.045 * u);
      return nosePoint(uu, 0.33 + v * 0.49, 0.006);
    }, 2, 8, () => [0, 0.2, 1]), PAINT.black);
  }

  // Upper destination visor & aerodynamic roof brow (v: 0.80 .. 1.0)
  B.add(surface((u, v) => nosePoint(u * 2 - 1, 0.80 + v * 0.20), 24, 6, (x) => [x * 0.2, 0.55, 0.85]), PAINT.korailBlue);
  B.add(surface((u, v) => nosePoint((u * 2 - 1) * 0.76, 0.73 + v * 0.085, 0.012), 14, 2, () => [0, 0.25, 1]), PAINT.black);

  // Illuminated LED destination board ('1호선 · 용산 · 인천행')
  {
    const [u0, v0, u1, v1] = rect.nameplate;
    const dest = surface((u, v) => nosePoint((u * 2 - 1) * 0.62, 0.742 + v * 0.062, 0.004), 8, 2, () => [0, 0.22, 1]);
    B.add(dest, look(PAINT.cream, { uv: (x, y, z, nx, ny, nz, u, v) => [u0 + (u1 - u0) * u, v0 + (v1 - v0) * v] }));
  }
  // Front number plate ('311001') on lower right bezel
  {
    const [u0, v0, u1, v1] = rect.locoPlate;
    const num = surface((u, v) => nosePoint(0.42 + u * 0.26, 0.272 + v * 0.052, -0.008), 4, 2, () => [0.1, 0, 1]);
    B.add(num, look(PAINT.korailBlue, { uv: (x, y, z, nx, ny, nz, u, v) => [u0 + (u1 - u0) * u, v0 + (v1 - v0) * v] }));
  }

  // Dual windshield wipers parked cleanly along the lower windshield sill
  for (const s of [-1, 1]) {
    const pivot = nosePoint(s * 0.44, 0.342, -0.015);
    const tip = nosePoint(s * 0.10, 0.368, -0.015);
    B.add(rodBetween(pivot, tip, 0.011, 6), PAINT.black);
    const bladeA = nosePoint(s * 0.02, 0.372, -0.018);
    const bladeB = nosePoint(s * 0.36, 0.354, -0.018);
    B.add(rodBetween(bladeA, bladeB, 0.013, 6), PAINT.matte);
  }

  // ---- Twin LED headlamp housings + lenses (white for front car, red for rear car)
  for (const s of [-1, 1]) {
    const hc = nosePoint(s * 0.63, 0.195, -0.01);
    B.add(box(0.42, 0.17, 0.12, 0.03).at(hc[0], hc[1], hc[2] - 0.02), PAINT.black);
    B.add(box(0.38, 0.13, 0.06, 0.02).at(hc[0], hc[1], hc[2] + 0.01), PAINT.steel);
    frontLamps.add(box(0.16, 0.09, 0.04, 0.015).at(hc[0] - s * 0.08, hc[1], hc[2] + 0.035), { color: [11.0, 10.5, 9.2] });
    frontLamps.add(box(0.12, 0.08, 0.04, 0.015).at(hc[0] + s * 0.09, hc[1], hc[2] + 0.035), { color: [5.5, 5.8, 6.5] });
    rearLamps.add(box(0.28, 0.09, 0.04, 0.015).at(hc[0], hc[1], hc[2] + 0.035), { color: [9.5, 0.22, 0.08] });
  }
  // Top center LED marker headlight
  {
    const tc = nosePoint(0, 0.89, -0.01);
    B.add(box(0.28, 0.11, 0.12, 0.02).at(tc[0], tc[1], tc[2] - 0.02), PAINT.black);
    frontLamps.add(box(0.20, 0.07, 0.04, 0.01).at(tc[0], tc[1], tc[2] + 0.03), { color: [9.5, 9.2, 8.2] });
  }

  // ---- Aerodynamic front skirt / obstacle deflector (배장기) & Scharfenberg automatic coupler (자동연결기)
  B.add(extrudeSide([[8.95, 0.44], [9.85, 0.44], [10.12, 1.16], [8.95, 1.16]], -1.24, 1.24, { bevel: 0.02 }), PAINT.roofDark);
  for (const s of [-1, 1]) {
    B.add(slab(s * 0.48, s * 1.24, 0.46, 1.15, 9.55, 10.06, 0.02, 1), PAINT.cream);
  }
  // Scharfenberg coupler head protruding through center slot
  B.add(cyl(0.11, 0.95, 12, 'z').at(0, 0.88, 9.85), PAINT.gear);
  B.add(box(0.42, 0.30, 0.34, 0.04).at(0, 0.88, 10.35), PAINT.gear);
  B.add(cyl(0.075, 0.14, 12, 'z').at(-0.1, 0.88, 10.52), PAINT.black);
  B.add(box(0.28, 0.16, 0.24, 0.02).at(0, 0.67, 10.30), PAINT.black);

  // ---- Driver's cab interior (solid inward-facing framing, console, A-pillars, sun visor & glowing displays)
  B.add(slab(-1.33, 1.33, 1.28, 1.34, 7.40, 10.05), PAINT.matte);
  B.add(slab(-1.33, 1.33, 1.34, 3.65, 7.36, 7.44), PAINT.roof);
  B.add(slab(-0.36, 0.36, 1.34, 3.12, 7.43, 7.46), PAINT.korailBlue);  // cab rear access door
  // Inward-facing side cab walls with real cab side window opening
  for (const s of [1, -1]) {
    const inn = [-s, 0, 0];
    B.add(polygon([[7.42, 1.34], [9.08, 1.34], [9.08, 3.56], [7.42, 3.56]],
      [roundedRect(7.94, 2.48, 0.62, 0.74, 0.06, 5)],
      (z, y) => [s * 1.30, y, z], inn), PAINT.roof);
  }
  // Cab ceiling lining
  B.add(slab(-1.30, 1.30, 3.48, 3.58, 7.42, 9.18), PAINT.cream);
  // Inward-facing A-pillars, upper windshield header & lower nose bulkhead (so cab shell is 100% solid from inside!)
  for (const s of [-1, 1]) {
    B.add(surface((u, v) => nosePoint(s * (0.76 + 0.24 * u), 0.33 + v * 0.49, 0.055), 4, 10, () => [-s * 0.35, -0.1, -0.9]), PAINT.roofDark);
    // Inner A-pillar side reveal connecting glass edge to interior pillar
    B.add(surface((u, v) => nosePoint(s * 0.76, 0.33 + v * 0.42, 0.012 + u * 0.05), 2, 8, () => [-s, 0, 0]), PAINT.black);
  }
  // Upper interior windshield header & overhead sun visor bar
  B.add(surface((u, v) => nosePoint(u * 2 - 1, 0.725 + v * 0.26, 0.055), 16, 4, () => [0, -0.45, -0.88]), PAINT.roofDark);
  B.add(surface((u, v) => nosePoint((u * 2 - 1) * 0.76, 0.725, 0.012 + u * 0.0001 + v * 0.05), 10, 2, () => [0, -1, 0]), PAINT.black);
  B.add(box(1.12, 0.025, 0.22, 0.008).rx(0.18).at(0.36, 3.07, 9.16), PAINT.black); // sun visor above driver
  // Lower interior windshield sill & nose front wall
  B.add(surface((u, v) => nosePoint(u * 2 - 1, 0.04 + v * 0.30, 0.055), 16, 4, () => [0, 0.1, -1]), PAINT.roofDark);
  B.add(surface((u, v) => nosePoint((u * 2 - 1) * 0.80, 0.335, 0.015 + v * 0.06), 12, 2, () => [0, 1, 0]), PAINT.black);

  // Modern wrap-around dark grey driver's console desk (운전대 데스크)
  B.add(slab(-1.28, 1.28, 1.34, 1.98, 9.08, 9.96, 0.03, 1), PAINT.roofDark);
  B.add(slab(-1.26, 1.26, 1.96, 2.08, 8.94, 9.86, 0.025, 1), PAINT.black);
  // Sloped instrument binnacle facing the driver
  B.add(box(1.06, 0.20, 0.44, 0.03).at(0.36, 2.13, 9.36), PAINT.roofDark);
  B.add(box(1.00, 0.03, 0.46, 0.01).at(0.36, 2.23, 9.36), PAINT.black);
  // Master controller T-handle (마스콘) & brake handle on console
  B.add(rodBetween([0.74, 2.08, 9.08], [0.74, 2.24, 9.04], 0.018, 8), PAINT.steel);
  B.add(rodBetween([0.65, 2.24, 9.04], [0.83, 2.24, 9.04], 0.024, 8), PAINT.black);
  B.add(rodBetween([-0.02, 2.08, 9.08], [-0.02, 2.22, 9.02], 0.016, 8), PAINT.steel);
  B.add(cyl(0.032, 0.09, 10, 'x').at(-0.02, 2.22, 9.02), PAINT.korailRed);
  // Driver's seat (운전석)
  B.add(box(0.52, 0.12, 0.50, 0.03).at(0.36, 1.74, 8.32), PAINT.korailBlue);
  B.add(box(0.48, 0.62, 0.11, 0.03).at(0.36, 2.08, 8.08), PAINT.korailBlue);
  B.add(cyl(0.06, 0.40, 10, 'y').at(0.36, 1.52, 8.32), PAINT.black);
  // Glowing ATC Speedometer & TCMS LCD screens mounted cleanly on the front face of the binnacle (z = 9.13)
  frontLamps.add(box(0.30, 0.14, 0.016, 0.004).rx(-0.32).at(0.54, 2.14, 9.12), { color: [0.30, 0.85, 1.40] });
  frontLamps.add(box(0.30, 0.14, 0.016, 0.004).rx(-0.32).at(0.18, 2.14, 9.12), { color: [0.22, 0.95, 0.72] });

  // ---- Glass: side passenger windows + clear panoramic cab windshield
  const glassLayout = { gl: [4, [0, 0, 0, 0]] };
  const sideGlass = new Bucket(glassLayout);
  const windshield = new Bucket(glassLayout);
  let id = 0;
  for (const s of [1, -1]) {
    const pane = (z0, z1, y0, y1, x, info) => {
      sideGlass.add(surface((u, v) => [s * x, y0 + (y1 - y0) * v, z0 + (z1 - z0) * u], 1, 1, () => [s, 0, 0]), { gl: info });
    };
    for (const zk of COACH.windowCentres) pane(zk - 0.768, zk + 0.768, SILL - 0.016, HEAD + 0.016, 1.357, [zk, 0, ++id, 0]);
    for (const leaf of [-1, 1]) {
      const lz = -DOOR.z + leaf * 0.305;
      pane(lz - 0.2, lz + 0.2, 2.15, 2.9, 1.366, [lz, 1, ++id, 0]);
    }
    // Cab side window
    windshield.add(surface((u, v) => [s * 1.365, 2.11 + 0.74 * v, 7.63 + 0.62 * u], 1, 1, () => [s, 0, 0]), { gl: [7.94, 1, ++id, 0] });
  }
  // Panoramic sloped front cab windshield
  windshield.add(surface((u, v) => nosePoint((u * 2 - 1) * 0.765, 0.335 + v * 0.40, 0.015), 16, 6, () => [0, 0.25, 1]), { gl: [9.5, 0, ++id, 0] });

  return {
    body: B.build(),
    sideGlass: sideGlass.build(),
    windshield: windshield.build(),
    frontLamps: frontLamps.build(),
    rearLamps: rearLamps.build(),
  };
}

export function buildCoachShadow(openings) {
  const b = new Bucket({});
  for (const s of [1, -1]) {
    const x = s * 1.368;
    const at = (z, y) => [x, y, z];
    const quad = (z0, z1, y0, y1) => b.add(polygon([[z0, y0], [z1, y0], [z1, y1], [z0, y1]], [], at, [s, 0, 0]));
    if (openings === 'seated') {
      quad(-9.8, 9.8, 1.2, 1.26);
      quad(-9.8, 9.8, 3.3, 3.36);
    } else if (openings) {
      quad(-9.8, 9.8, 1.2, 2.02);
      quad(-9.8, 9.8, 3.02, 3.36);
      quad(-9.8, -7.1, 2.02, 3.02);
      quad(7.1, 9.8, 2.02, 3.02);
      for (let k = 0; k < 6; k++) quad(COACH.windowCentres[k] + 0.8, COACH.windowCentres[k] + 1.3, 2.02, 3.02);
      for (const zk of COACH.windowCentres) {
        b.add(polygon([[zk - 0.8, 2.02], [zk + 0.8, 2.02], [zk + 0.8, 3.02], [zk - 0.8, 3.02]], [windowOutline(zk, 0, 4)], at, [s, 0, 0]));
        b.add(slab(s * 1.352, s * 1.384, 2.75, 2.778, zk - 0.75, zk + 0.75));
      }
    } else {
      quad(-9.8, 9.8, 1.2, 3.36);
    }
    b.add(slab(s * 1.20, s * 1.30, 1.04, 1.18, -9.7, 9.7));
    for (const zb of [-6.6, 6.6]) {
      b.add(slab(s * 0.96, s * 1.04, 0.48, 0.78, zb - 1.65, zb + 1.65));
      for (const za of [-1.2, 1.2]) b.add(cyl(COACH_WHEEL_RADIUS - 0.02, 0.09, 14, 'x').at(s * 0.775, COACH_WHEEL_RADIUS, zb + za));
    }
  }
  const roof = [[1.37, 3.34], [1.32, 3.52], [0.92, 3.74], [0.35, 3.84], [-0.35, 3.84], [-0.92, 3.74], [-1.32, 3.52], [-1.37, 3.34]];
  b.add(surface((u, v) => {
    const [x, y] = roof[Math.round(u * (roof.length - 1))];
    return [x, y, -9.78 + 19.56 * v];
  }, roof.length - 1, 1, (x) => [x * 0.4, 1, 0]));
  b.add(slab(-1.3, 1.3, 1.16, 1.2, -9.8, 9.8));
  for (const e of [1, -1]) {
    b.add(polygon([[-1.34, 1.2], [1.34, 1.2], [1.34, 3.4], [0.8, 3.75], [-0.8, 3.75], [-1.34, 3.4]], [[[-0.41, 1.28], [-0.41, 3.14], [0.41, 3.14], [0.41, 1.28]]], (x, y) => [x, y, e * 9.78], [0, 0, e]));
    b.add(slab(-0.62, 0.62, 1.3, 3.28, e * 9.8, e * 10.08));
  }
  return b.build();
}

/**
 * Classic deep crimson heritage Pullman passenger coach for the steam locomotive consist
 * (full crimson body, gold waist/cantrail lining, cream/brass window frames, oval vestibule windows,
 * dark weathered roof with torpedo vents, and classic dark underframe).
 */
export function buildSteamCoach() {
  const B = paintBucket();
  const CRIMSON = PAINT.steamCrimson;
  const CREAM = PAINT.steamCream;
  const GOLD = PAINT.steamGold;

  for (const s of [1, -1]) {
    const out = [s, 0, 0];
    const wall = (z0, z1, y0, y1, recipe, off = 0, rows = null) => {
      if (z1 <= z0 + 1e-4) return;
      const ny = rows ?? (y0 < 1.6 ? 5 : 1);
      B.add(surface((u, v) => {
        const y = y0 + (y1 - y0) * v;
        return [s * (sideX(y) + off), y, z0 + (z1 - z0) * u];
      }, 1, ny, () => out), recipe);
    };

    // Lower & upper crimson body panels (full heritage crimson from solebar to cantrail)
    wall(-END, END, BOTTOM, 2.02, CRIMSON);
    wall(-END, END, 3.02, CANTRAIL, CRIMSON);
    // Gold waist & cantrail lining pinstripes
    wall(-END, END, 1.985, 2.02, GOLD, 0.005, 1);
    wall(-END, END, 1.32, 1.345, GOLD, 0.005, 1);
    wall(-END, END, 3.02, 3.05, GOLD, 0.005, 1);
    wall(-END, END, 3.27, 3.295, GOLD, 0.005, 1);

    // Saloon window band: crimson piers between 7 wide windows with cream/brass classic frames
    const flat = (z, y) => [s * HALF, y, z];
    for (const zk of COACH.windowCentres) {
      B.add(polygon([[zk - 0.8, 2.02], [zk + 0.8, 2.02], [zk + 0.8, 3.02], [zk - 0.8, 3.02]], [windowOutline(zk)], flat, out), CRIMSON);
      B.add(strip(windowOutline(zk).map(([z, y]) => [s * HALF, y, z]), windowOutline(zk).map(([z, y]) => [s * 1.352, y, z]),
        (x, y, z) => [0, WIN_CY - y, zk - z]), CREAM);
      B.add(moulding((o) => windowOutline(zk, o), [[0.038, 0], [0.026, 0.012], [0.004, 0.01], [-0.006, -0.002]],
        (z, y, h) => [s * (HALF + h), y, z], out), PAINT.agedBrass);
      // Classic brass ventilator transom bar
      B.add(slab(s * 1.356, s * 1.392, 2.75, 2.774, zk - 0.75, zk + 0.75, 0.004, 1), PAINT.agedBrass);
    }
    for (let k = 0; k < 6; k++) {
      const a = COACH.windowCentres[k] + 0.8;
      wall(a, a + 0.5, 2.02, 3.02, CRIMSON);
      wall(a + 0.12, a + 0.38, 2.10, 2.94, GOLD, 0.004, 1);
    }

    // Classic vestibule end panels with twin oval windows (no modern sliding doors)
    for (const e of [-1, 1]) {
      const zA = e * OVAL.z;
      const zB = e * 8.48;
      const zLo = Math.min(e * 7.1, e * END);
      const zHi = Math.max(e * 7.1, e * END);
      const holeA = ellipsePts(zA, OVAL.y, OVAL.rx, OVAL.ry, 18);
      const holeB = ellipsePts(zB, OVAL.y, OVAL.rx, OVAL.ry, 18);
      B.add(polygon([[zLo, 2.02], [zHi, 2.02], [zHi, 3.02], [zLo, 3.02]], [holeA, holeB], flat, out), CRIMSON);
      for (const [zc, hole] of [[zA, holeA], [zB, holeB]]) {
        B.add(strip(hole.map(([z, y]) => [s * HALF, y, z]), hole.map(([z, y]) => [s * 1.352, y, z]),
          (x, y, z) => [0, OVAL.y - y, zc - z]), CREAM);
        B.add(moulding((o) => ellipsePts(zc, OVAL.y, OVAL.rx + o, OVAL.ry + o, 18),
          [[0.028, 0], [0.018, 0.01], [0, 0.004]], (z, y, h) => [s * (HALF + h), y, z], out), PAINT.agedBrass);
      }
      B.add(rodBetween([s * (HALF + 0.02), 1.65, e * 9.05], [s * (HALF + 0.02), 2.55, e * 9.05], 0.016, 6), PAINT.agedBrass);
    }

    // Solebar & footboard trim
    B.add(slab(s * (HALF - 0.02), s * (HALF + 0.03), BOTTOM - 0.04, BOTTOM + 0.02, -END, END, 0.004, 1), PAINT.black);
    // Rain gutter along cantrail
    B.add(slab(s * HALF, s * (HALF + 0.018), CANTRAIL - 0.01, CANTRAIL + 0.015, -END, END, 0.002, 1), PAINT.strip);
  }

  // Dark weathered arched roof with torpedo ventilators (no pantograph, no HVAC)
  const zs = [-END, -8.5, -5.5, -2.5, 0, 2.5, 5.5, 8.5, END];
  B.add(surface((u, v) => {
    const i = Math.round(u * (ROOF_PROFILE.length - 1));
    return roofPoint(i, zs[Math.round(v * (zs.length - 1))]);
  }, ROOF_PROFILE.length - 1, zs.length - 1, (x, y) => [x * 0.4, y - 3.0, 0]), PAINT.roofDark);
  for (const zv of [-7.0, -4.2, -1.4, 1.4, 4.2, 7.0]) {
    for (const sx of [-0.52, 0.52]) {
      B.add(cyl(0.11, 0.07, 12, 'y').at(sx, 3.84, zv), PAINT.roofDark);
      B.add(cyl(0.14, 0.035, 12, 'y').at(sx, 3.88, zv), PAINT.strip);
    }
  }

  for (const e of [1, -1]) addGangwayEnd(B, e, CRIMSON);

  // Classic dark underframe (matte black solebars, battery boxes & vacuum brake cylinders; no silver EMU louvres)
  B.add(slab(-1.32, 1.32, 1.14, 1.20, -END + 0.05, END - 0.05), PAINT.matte);
  for (const s of [1, -1]) {
    B.add(slab(s * 1.22, s * 1.34, 1.02, 1.17, -END + 0.15, END - 0.15, 0.008, 1), PAINT.black);
  }
  B.add(box(1.12, 0.42, 2.15, 0.025).at(-0.56, 0.88, -2.1), PAINT.matte);
  B.add(box(1.12, 0.42, 2.15, 0.025).at(0.56, 0.88, 2.1), PAINT.matte);
  for (const zt of [-0.2, 0.45]) B.add(cyl(0.19, 1.45, 16, 'x').at(0, 0.84, zt), PAINT.black);

  // Vestibule oval window glass panes matching (7.63, 8.48)
  const endGlass = new Bucket({ gl: [4, [0, 0, 0, 0]] });
  let id = 0;
  for (const s of [1, -1]) {
    for (const e of [1, -1]) {
      for (const zc of [e * OVAL.z, e * 8.48]) {
        endGlass.add(
          surface((u, v) => [s * 1.362, (OVAL.y - OVAL.ry) + 2 * OVAL.ry * v, (zc - OVAL.rx) + 2 * OVAL.rx * u], 1, 1, () => [s, 0, 0]),
          { gl: [zc, 1, ++id, 0] },
        );
      }
    }
  }

  return { body: B.build(), endGlass: endGlass.build() };
}
