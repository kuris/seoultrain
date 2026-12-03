// Geographic WGS84 (lat, lon) <-> Seoul Train corridor (x, z) projection.
// Pure JS, deterministic, worker-safe.
//
// In Three.js world space (+Z forward, +Y up):
//   +X = Left of travel direction (South / Southeast when heading WSW from Yongsan to Singil)
//   -X = Right of travel direction (North / Northwest: Yeouido, Namsan, Han River north bank)

const METRES_PER_DEG_LAT = 110987.0;

export function createCorridorProjection({ originLat, originLon, targetLat, targetLon, zOffset = 1000 }) {
  const cosLat = Math.cos((originLat * Math.PI) / 180);
  const mPerLon = 111320.0 * cosLat;

  const dEast = (targetLon - originLon) * mPerLon;
  const dNorth = (targetLat - originLat) * METRES_PER_DEG_LAT;
  const len = Math.hypot(dEast, dNorth) || 1;

  // Unit vector along corridor forward (+Z) in (East, North)
  const uEast = dEast / len;
  const uNorth = dNorth / len;

  // Unit vector along +X (Left of forward in Three.js Y-up, Z-forward right-handed coordinates)
  const lEast = -uNorth;
  const lNorth = uEast;

  function project(lat, lon) {
    const e = (lon - originLon) * mPerLon;
    const n = (lat - originLat) * METRES_PER_DEG_LAT;
    const z = zOffset + e * uEast + n * uNorth;
    const x = e * lEast + n * lNorth;
    return { x, z };
  }

  return { project, originLat, originLon, uEast, uNorth, zOffset };
}
