// Urban Seoul corridor builder for real-route 'fields' segments:
// Places apartment complexes, commercial/office buildings, and trackside sound barriers (방음벽)
// while maintaining strict railway clearance.
import { Rng, hash32 } from '../core/rng.js';
import { KIND } from './materials.js';
import { builtWriter, paint, setHorizon } from './buildkit.js';
import { buildRiversideApartment, curtainWallTower } from './seoul-skyline.js';

export function* buildUrbanCorridor({ helpers, materials }, seg, emit) {
  if (!seg.urban) return;
  const { track, terrain } = helpers;
  const z0 = seg.z0;
  const z1 = seg.z1;
  const zRef = Math.round(seg.zc);
  const w = builtWriter();
  const rng = new Rng(hash32(seg.seed, 515));

  setHorizon(w, helpers.horizonTan(track.X(seg.zc), track.Y(seg.zc) + 4, seg.zc));

  // ---- 1. Trackside urban sound barriers (방음벽) along open urban sections ----
  for (let z = z0 + 10; z < z1 - 10; z += 18) {
    const st = terrain.lineStateAt(z);
    if (st.bridge || st.tunnel) continue;
    const zNext = Math.min(z1 - 6, z + 17.6);
    const y0 = track.Y(z), y1 = track.Y(zNext);
    const x0 = track.X(z), x1 = track.X(zNext);
    const cos0 = Math.hypot(1, track.slopeX(z));
    const cos1 = Math.hypot(1, track.slopeX(zNext));
    for (const side of [-1, 1]) {
      const d0 = side * 6.2 * cos0;
      const d1 = side * 6.2 * cos1;
      paint(w, KIND.ASHLAR, 0x9aa2ab);
      w.hexa(
        [[x0 + d0 - 0.1, y0 - 0.6, z - zRef], [x1 + d1 - 0.1, y1 - 0.6, zNext - zRef], [x1 + d1 + 0.1, y1 - 0.6, zNext - zRef], [x0 + d0 + 0.1, y0 - 0.6, z - zRef]],
        [[x0 + d0 - 0.1, y0 + 1.85, z - zRef], [x1 + d1 - 0.1, y1 + 1.85, zNext - zRef], [x1 + d1 + 0.1, y1 + 1.85, zNext - zRef], [x0 + d0 + 0.1, y0 + 1.85, z - zRef]],
      );
      paint(w, KIND.IRON, 0x4b5866);
      w.cube(x0 + d0, y0 + 0.7, z - zRef, 0.28, 2.6, 0.28);
    }
  }
  yield;

  // ---- 2. Seoul apartment complexes & commercial/office blocks ----
  const BRANDS = [0x1f5fa8, 0x2b4c7e, 0x2f6b55, 0x7a3b2e, 0x264873];
  const WALLS = [0xe3dfd6, 0xdcded8, 0xe6e3dc, 0xd8dce2];
  let aptNum = 101;

  for (let z = z0 + 36; z < z1 - 36; z += 74) {
    for (const side of [-1, 1]) {
      // Near-track commercial / apartment row
      const d1 = side * rng.range(36, 58);
      const x1 = track.X(z) + d1;
      const g1 = terrain.height(x1, z, false);
      const wl1 = terrain.waterLevelAt(x1, z);
      if (wl1 === null || g1 > wl1 + 0.6) {
        w.at(x1, g1 - 0.5, z - zRef, rng.range(-0.18, 0.18));
        if (rng.chance(0.62)) {
          buildRiversideApartment(w, {
            sx: rng.range(34, 46),
            sz: 13,
            floors: rng.int(12, 20),
            units: rng.int(3, 4),
            wallHex: rng.pick(WALLS),
            brandHex: rng.pick(BRANDS),
            number: String(aptNum++),
            foundation: 6,
          });
        } else {
          curtainWallTower(w, {
            wX: rng.range(20, 30),
            wZ: rng.range(18, 26),
            height: rng.range(34, 78),
            taperX: 0.98,
            taperZ: 0.98,
            glassHex: rng.pick([0x4d687d, 0x5c768d, 0x3b4d5c]),
            crownHex: 0xd8ecff,
            floorStep: 4.8,
            mullions: 3,
            foundation: 6,
            beacons: false,
          });
        }
        w.pop();
      }

      // Deeper urban apartment backdrop
      const d2 = side * rng.range(105, 165);
      const z2 = z + rng.range(-18, 18);
      const x2 = track.X(z2) + d2;
      const g2 = terrain.height(x2, z2, false);
      const wl2 = terrain.waterLevelAt(x2, z2);
      if (wl2 === null || g2 > wl2 + 0.6) {
        w.at(x2, g2 - 0.5, z2 - zRef, rng.range(-0.15, 0.15));
        buildRiversideApartment(w, {
          sx: rng.range(38, 50),
          sz: 14,
          floors: rng.int(16, 24),
          units: 4,
          wallHex: rng.pick(WALLS),
          brandHex: rng.pick(BRANDS),
          number: String(aptNum++),
          foundation: 6,
        });
        w.pop();
      }
    }
    yield;
  }

  if (w.size) emit(w.geometry(), materials.built, zRef, { cast: true, name: 'urban-corridor' });
}
