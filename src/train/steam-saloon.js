// Classic Pullman dining car interior for the steam locomotive consist:
// mahogany & inlaid timber walls, patterned carpet, crimson velvet armchairs with GL antimacassars,
// white-clothed dining tables with glowing pleated lamps, wine glasses & silver teapots,
// crimson velvet curtains & pelmets, and overhead brass luggage racks.
import * as THREE from 'three/webgpu';
import {
  fromGeometry, box, slab, cyl, torus, rodBetween, surface, strip, polygon, moulding, Bucket,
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

const FLOOR = COACH.floorY;          // 1.28
const WALL = COACH.innerHalf;        // 1.31
const SILL = COACH.sillY;            // 2.04
const HEAD = COACH.headY;            // 2.98
const ENDZ = COACH.saloonHalfLength; // 7.55
const BAYS = COACH.windowCentres;    // [-6.3, -4.2, -2.1, 0, 2.1, 4.2, 6.3]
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

export function buildSteamSaloon(ctx, textures, materials) {
  const names = ['wood', 'inlay', 'carpet', 'velvet', 'metal', 'matte', 'art', 'shade', 'crystal'];
  const bk = Object.fromEntries(names.map((n) => [n, new Bucket(LAYOUT)]));

  const panelUV = () => (x, y, z, nx, ny, nz) => {
    if (Math.abs(ny) > 0.7) return [z / 1.4, x / 1.4];
    if (Math.abs(nx) > Math.abs(nz)) return [z / 1.4, y / 1.4];
    return [x / 1.4, y / 1.4];
  };
  const mahogany = (k = 1.0) => ({ color: [k * 0.24, k * 0.085, k * 0.032], uv: panelUV(), sr: [0.24, 0.05] });
  const walnut = (k = 1.0) => ({ color: [k * 0.34, k * 0.16, k * 0.068], uv: panelUV(), sr: [0.22, 0.05] });
  const brass = { color: [0.76, 0.54, 0.20], sr: [0.22, 1] };
  const silver = { color: [0.82, 0.84, 0.86], sr: [0.16, 1] };
  const crimsonVelvet = { color: [0.22, 0.016, 0.024] };
  const crimsonDrape = { color: [0.18, 0.012, 0.020], sr: [0.75, 0.04] };
  const linen = { color: [0.88, 0.84, 0.76], sr: [0.78, 0.04] };
  const ceilingCream = { color: [0.88, 0.83, 0.72], sr: [0.55, 0.04] };
  const glow = (color, strength, pleat = 0) => ({ color, sr: [strength, pleat], uv: (x, y, z, nx, ny, nz, u, v) => [u, v] });

  const artQuad = (corners, name, k = 1, rough = 0.4, nu = 2, nv = 2) => {
    const rect = textures.art?.rects?.[name];
    if (!rect) return;
    const [bl, br, , tl] = corners;
    const [u0, v0, u1, v1] = rect;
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

  function slabLong(x0, x1, y0, y1, z0, z1) {
    const dense = fromGeometry(new THREE.BoxGeometry(Math.abs(x1 - x0), y1 - y0, z1 - z0, 2, 1, Math.max(2, Math.ceil((z1 - z0) / 0.16))));
    return dense.at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  }

  // 1. Patterned Pullman carpet floor
  bk.carpet.add(surface((u, v) => [-WALL + 2 * WALL * u, FLOOR + 0.001, -ENDZ + 2 * ENDZ * v], 24, 100, () => [0, 1, 0]), {});

  // 2. Mahogany panelled side walls, brass window frames, crimson velvet curtains & brass luggage racks
  for (const s of [1, -1]) {
    const face = () => [-s, 0, 0];
    const panel = (z0, z1, y0, y1, recipe, off = 0, step = 0.14) => {
      bk.wood.add(surface((u, v) => [s * (WALL - off), y0 + (y1 - y0) * v, z0 + (z1 - z0) * u],
        Math.max(1, Math.ceil((z1 - z0) / step)), Math.max(1, Math.ceil((y1 - y0) / step)), face), recipe);
    };

    panel(-ENDZ, ENDZ, FLOOR, SILL - 0.03, mahogany(0.92));
    panel(-ENDZ, ENDZ, HEAD + 0.04, 3.345, walnut(1.0));
    panel(-ENDZ, -7.1, SILL - 0.03, HEAD + 0.04, mahogany(0.98));
    panel(7.1, ENDZ, SILL - 0.03, HEAD + 0.04, mahogany(0.98));
    for (const zp of PILLARS) {
      panel(zp - 0.25, zp + 0.25, SILL - 0.03, HEAD + 0.04, walnut(1.05), 0, 0.08);
      // Brass wall sconce on pillar
      bk.metal.add(cyl(0.025, 0.06, 8, 'x').at(s * (WALL - 0.03), 2.55, zp), brass);
      bk.shade.add(cyl(0.06, 0.11, 10, 'y', 0.035).at(s * (WALL - 0.07), 2.66, zp), glow([1.0, 0.82, 0.48], 1.8, 1));
    }

    // Mahogany wainscoting & sill ledge
    bk.wood.add(slabLong(s * (WALL - 0.045), s * WALL, SILL - 0.035, SILL - 0.008, -ENDZ, ENDZ), mahogany(1.1));
    bk.metal.add(slab(s * (WALL - 0.015), s * WALL, FLOOR, FLOOR + 0.09, -ENDZ, ENDZ, 0.004, 1), brass);

    for (const zk of BAYS) {
      const r = 0.08, hw = COACH.windowWidth / 2;
      panel(zk - 0.8, zk + 0.8, SILL - 0.03, SILL, mahogany(0.95));
      panel(zk - 0.8, zk + 0.8, HEAD, HEAD + 0.04, walnut(1.0));
      panel(zk - 0.8, zk - hw, SILL, HEAD, walnut(1.0), 0, 0.08);
      panel(zk + hw, zk + 0.8, SILL, HEAD, walnut(1.0), 0, 0.08);
      for (const [cz, cy, sz, sy] of [[zk - hw, SILL, 1, 1], [zk + hw, SILL, -1, 1], [zk + hw, HEAD, -1, -1], [zk - hw, HEAD, 1, -1]]) {
        const pts = [[cz, cy]];
        for (let k = 0; k <= 6; k++) {
          const a = (k / 6) * (Math.PI / 2);
          pts.push([cz + sz * r * (1 - Math.sin(a)), cy + sy * r * (1 - Math.cos(a))]);
        }
        bk.wood.add(polygon(pts, [], (z, y) => [s * WALL, y, z], [-s, 0, 0]), walnut(1.0));
      }
      // Brass window frame & pelmet
      const loops = [WALL - 0.001, 1.33, 1.356].map((x) => windowOutline(zk, 0, 8).map(([z, y]) => [s * x, y, z]));
      for (let i = 0; i < loops.length - 1; i++) {
        bk.metal.add(strip(loops[i], loops[i + 1], (x, y, z) => [0, 2.51 - y, zk - z]), brass);
      }
      bk.metal.add(moulding((o) => windowOutline(zk, o, 6), [[0.034, 0], [0.024, 0.012], [0.003, 0.01], [-0.005, 0.002]],
        (z, y, lift) => [s * (WALL - lift), y, z], [-s, 0, 0]), brass);

      // Crimson velvet draped curtains flanking each window
      for (const sideCurtain of [-1, 1]) {
        const cz = zk + sideCurtain * 0.68;
        bk.matte.add(surface((u, v) => {
          const y = SILL + 0.02 + (HEAD - SILL - 0.04) * v;
          const pull = Math.sin(v * Math.PI) * 0.05 * sideCurtain;
          const pleat = Math.sin(u * Math.PI * 4) * 0.014;
          return [s * (WALL - 0.045 - Math.abs(pleat)), y, cz - 0.09 + 0.18 * u - pull];
        }, 6, 10, () => [-s, 0, 0]), crimsonDrape);
      }
      // Pelmet valance across window top
      bk.matte.add(slab(s * (WALL - 0.06), s * (WALL - 0.02), HEAD - 0.08, HEAD + 0.02, zk - 0.80, zk + 0.80, 0.006, 1), crimsonDrape);
    }

    // Overhead brass luggage racks
    for (const zSpan of [[-7.2, -0.4], [0.4, 7.2]]) {
      const [za, zb] = zSpan;
      const len = zb - za, zMid = (za + zb) / 2;
      bk.metal.add(cyl(0.013, len, 10, 'z').at(s * 0.96, 3.06, zMid), brass);
      for (const rx of [1.04, 1.12, 1.20]) bk.metal.add(cyl(0.006, len, 6, 'z').at(s * rx, 3.05, zMid), brass);
      for (let zbkt = za + 0.2; zbkt <= zb - 0.1; zbkt += 1.4) {
        bk.metal.add(rodBetween([s * (WALL - 0.01), 2.98, zbkt], [s * 0.96, 3.06, zbkt], 0.010, 6), brass);
      }
    }

    // 3. Dining Tables, White Linen Tablecloths, Table Lamps, Wine Glasses & Silver Teapots + Crimson Velvet Armchairs
    for (const zk of [-6.3, -4.2, -2.1, 0, 2.1, 4.2, 6.3]) {
      const tx = s * 0.96;
      // Pedestal & mahogany table top
      bk.wood.add(cyl(0.045, 0.72, 10, 'y').at(tx, FLOOR + 0.36, zk), mahogany(0.85));
      bk.wood.add(box(0.58, 0.035, 0.66, 0.015).at(tx, FLOOR + 0.74, zk), mahogany(1.0));
      // Crisp white linen tablecloth
      bk.matte.add(box(0.60, 0.045, 0.68, 0.012).at(tx, FLOOR + 0.755, zk), linen);
      // Glowing pleated brass table lamp by the window
      const lx = s * 1.14;
      bk.metal.add(cyl(0.05, 0.02, 12, 'y').at(lx, FLOOR + 0.79, zk), brass);
      bk.metal.add(cyl(0.014, 0.24, 8, 'y').at(lx, FLOOR + 0.91, zk), brass);
      bk.shade.add(cyl(0.11, 0.14, 16, 'y', 0.055).at(lx, FLOOR + 1.07, zk), glow([1.0, 0.86, 0.56], 2.4, 1));
      // Silver teapot & crystal wine glasses
      bk.metal.add(cyl(0.045, 0.09, 12, 'y', 0.035).at(tx - s * 0.06, FLOOR + 0.82, zk + 0.12), silver);
      for (const gz of [-0.14, 0.14]) {
        bk.crystal.add(cyl(0.026, 0.07, 10, 'y', 0.018).at(tx - s * 0.12, FLOOR + 0.84, zk + gz), { color: [0.92, 0.95, 0.98] });
      }

      // Facing pair of crimson velvet armchairs either side of the table
      for (const sideChair of [-1, 1]) {
        const cz = zk + sideChair * 0.68;
        const faceDir = -sideChair;
        const cx = s * 0.86;
        // Seat cushion
        bk.velvet.add(box(0.48, 0.14, 0.44, 0.04).at(cx, FLOOR + 0.42, cz), crimsonVelvet);
        // Tufted crimson velvet backrest
        bk.velvet.add(box(0.48, 0.56, 0.13, 0.04).at(cx, FLOOR + 0.74, cz - faceDir * 0.19), crimsonVelvet);
        // Rolled armrests
        for (const ax of [-0.21, 0.21]) {
          bk.velvet.add(box(0.07, 0.20, 0.42, 0.025).at(cx + ax, FLOOR + 0.56, cz), crimsonVelvet);
        }
        // Cream antimacassar headrest cover
        bk.matte.add(box(0.32, 0.18, 0.02, 0.008).at(cx, FLOOR + 0.90, cz - faceDir * 0.12), linen);
      }
    }
  }

  // 4. Arched cream ceiling & brass dome chandeliers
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
    }, 30, 90, (x) => [-x * 0.35, -1, 0]), ceilingCream);

    for (const z of [-6.3, -2.1, 2.1, 6.3]) {
      const cy = ceilingY(0) - 0.02;
      bk.metal.add(cyl(0.14, 0.03, 16, 'y').at(0, cy, z), brass);
      bk.shade.add(cyl(0.11, 0.07, 16, 'y', 0.06).at(0, cy - 0.05, z), glow([1.0, 0.88, 0.62], 2.2, 0));
    }
  }

  // 5. Mahogany end bulkheads & brass-framed glass gangway doors
  for (const e of [1, -1]) {
    const z = e * ENDZ;
    const face = () => [0, 0, -e];
    const sheet = (x0, x1, y0, topFn, recipe, off = 0) => {
      bk.wood.add(surface((u, v) => {
        const x = x0 + (x1 - x0) * u;
        return [x, y0 + (topFn(x) - y0) * v, z - e * off];
      }, Math.max(2, Math.ceil((x1 - x0) / 0.1)), 16, face), recipe);
    };
    const top = (x) => ceilingY(x) + 0.004;
    sheet(-WALL, -0.44, FLOOR, top, mahogany(0.95));
    sheet(0.44, WALL, FLOOR, top, mahogany(0.95));
    sheet(-0.44, 0.44, 3.16, top, mahogany(0.98));

    bk.metal.add(slab(-0.46, -0.41, FLOOR, 3.18, z - e * 0.025, z + e * 0.02), brass);
    bk.metal.add(slab(0.41, 0.46, FLOOR, 3.18, z - e * 0.025, z + e * 0.02), brass);
    bk.metal.add(slab(-0.46, 0.46, 3.14, 3.20, z - e * 0.03, z + e * 0.02), brass);
    bk.crystal.add(slab(-0.41, 0.41, FLOOR + 0.02, 3.14, z - e * 0.006, z + e * 0.006), { color: [0.90, 0.94, 0.96] });
    artQuad([[0.18, 3.40, z - e * 0.02], [-0.18, 3.40, z - e * 0.02], [-0.18, 3.68, z - e * 0.02], [0.18, 3.68, z - e * 0.02]], 'clock', 1.0, 0.3);
  }

  // 6. Bake lighting
  const boxes = [];
  for (const s of [1, -1]) {
    for (const zk of BAYS) {
      const [xa, xb] = s > 0 ? [0.68, 1.28] : [-1.28, -0.68];
      boxes.push([xa, FLOOR + 0.04, zk - 0.9, xb, FLOOR + 0.95, zk + 0.9]);
    }
  }
  const lamps = [];
  for (const zk of [-6.3, -2.1, 2.1, 6.3]) {
    lamps.push({ x: 0, y: 3.66, z: zk, power: 0.78, soft: 0.3, range: 3.2, reach: 0.2, down: true });
    for (const s of [-1, 1]) {
      lamps.push({ x: s * 1.14, y: FLOOR + 1.05, z: zk, power: 0.55, soft: 0.2, range: 1.8, reach: 0.15, down: true });
    }
  }
  const baker = createBaker({ boxes, lamps });

  const spec = {
    wood: {}, inlay: {}, carpet: {}, velvet: {},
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
      name: `steam-saloon-${name}`, geometry, material: materials.saloon[info.material ?? name], cast: !!info.cast,
      receive: info.receive ?? true, order: info.order ?? -4,
    });
  }
  return out;
}
