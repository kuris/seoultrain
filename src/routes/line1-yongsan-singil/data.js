// Real Seoul Subway Line 1 Han River Corridor:
// 용산역 (Yongsan) → 한강철교 (Hangang Railway Bridge) → 노량진역 (Noryangjin) → 대방역 (Daebang) → 신길역 (Singil)
// Pure JS data module (worker-safe).
import { createCorridorProjection } from '../geo.js';

const proj = createCorridorProjection({
  originLat: 37.529849,   // 용산역
  originLon: 126.964561,
  targetLat: 37.517122,   // 신길역
  targetLon: 126.917169,
  zOffset: 1000,
});

const P = (lat, lon, y, extra = {}) => {
  const { x, z } = proj.project(lat, lon);
  return { lat, lon, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, y, ...extra };
};

// Track centerline waypoints from approach (north of Yongsan) through Singil toward Yeongdeungpo.
// Strictly increasing in z.
const WAYPOINTS = [
  P(37.5355, 126.9690, 14.0),          // Approach north of Yongsan (Namyeong direction)
  P(37.5318, 126.9662, 14.0),          // Yongsan north throat
  P(37.529849, 126.964561, 14.0),      // 용산역 (Yongsan)
  P(37.5276, 126.9624, 14.2),          // Yongsan south throat / Samgak-seon junction
  P(37.5250, 126.9585, 15.2),          // Ichon-dong urban corridor
  P(37.5234, 126.9557, 16.5),          // 한강철교 북단 (Hangang Railway Bridge North Abutment)
  P(37.5198, 126.9510, 16.5),          // 한강철교 중앙 (Hangang Railway Bridge Center)
  P(37.5163, 126.9463, 16.5),          // 한강철교 남단 (Hangang Railway Bridge South Abutment)
  P(37.514219, 126.942454, 11.5),      // 노량진역 (Noryangjin)
  P(37.5133, 126.9380, 11.2),          // Noryangjin west exit
  P(37.5130, 126.9332, 11.0),          // Saetgang / Noryangjin-Daebang curve
  P(37.513342, 126.926382, 10.5),      // 대방역 (Daebang)
  P(37.5148, 126.9212, 10.0),          // Daebang-Singil urban curve
  P(37.517122, 126.917169, 9.5),       // 신길역 (Singil)
  P(37.5162, 126.9110, 9.5),           // Tail toward Yeongdeungpo
  P(37.5150, 126.9050, 9.5),           // End buffer
];

// Station metadata (with projected coordinates)
const STATIONS = [
  {
    id: 'yongsan',
    code: '135',
    name: '용산',
    nameEn: 'Yongsan',
    subtitle: '경부선 · 경인선 급행 시종착',
    ...proj.project(37.529849, 126.964561),
    y: 14.0,
    platformLen: 155,
    side: -1,
    style: 'yongsan',
    dwellSec: 6,
  },
  {
    id: 'noryangjin',
    code: '136',
    name: '노량진',
    nameEn: 'Noryangjin',
    subtitle: '9호선 환승 · 노량진 수산시장/학원가',
    ...proj.project(37.514219, 126.942454),
    y: 11.5,
    platformLen: 135,
    side: 1,
    style: 'noryangjin',
    dwellSec: 6,
  },
  {
    id: 'daebang',
    code: '137',
    name: '대방',
    nameEn: 'Daebang',
    subtitle: '신림선 환승 · 여의도 샛강 인접',
    ...proj.project(37.513342, 126.926382),
    y: 10.5,
    platformLen: 125,
    side: -1,
    style: 'daebang',
    dwellSec: 5,
  },
  {
    id: 'singil',
    code: '138',
    name: '신길',
    nameEn: 'Singil',
    subtitle: '5호선 환승 · 영등포 방면',
    ...proj.project(37.517122, 126.917169),
    y: 9.5,
    platformLen: 130,
    side: 1,
    style: 'singil',
    dwellSec: 8,
    terminal: true,
  },
];

// Hangang Railway Bridge projection
const bridgeNorth = proj.project(37.5234, 126.9557);
const bridgeSouth = proj.project(37.5163, 126.9463);
const bridgeCenterZ = (bridgeNorth.z + bridgeSouth.z) / 2;
const bridgeHalfLen = Math.max(480, Math.abs(bridgeSouth.z - bridgeNorth.z) / 2);

// Build contiguous segments from beginZ to endZ
const BEGIN_Z = -400;
const END_Z = Math.ceil(WAYPOINTS[WAYPOINTS.length - 1].z + 400);

function buildSegments() {
  const segs = [];
  let idx = 0;
  let cursor = BEGIN_Z;

  const pushSeg = (type, z0, z1, extra = {}) => {
    if (z1 <= z0) return;
    segs.push({
      index: idx++,
      type,
      z0,
      z1,
      zc: (z0 + z1) / 2,
      seed: 1927 + idx * 97,
      side: idx % 2 ? 1 : -1,
      ...extra,
    });
  };

  // Ordered features along z: Yongsan -> Hangang Bridge -> Noryangjin -> Daebang -> Singil
  const features = [
    { type: 'town', z0: STATIONS[0].z - 160, z1: STATIONS[0].z + 160, station: STATIONS[0] },
    {
      type: 'viaduct',
      z0: bridgeCenterZ - bridgeHalfLen - 60,
      z1: bridgeCenterZ + bridgeHalfLen + 60,
      valley: {
        z: bridgeCenterZ,
        half: bridgeHalfLen + 40,
        depth: 16.5,
        phase: 0.2,
        amp: 24,
        hanHalf: 420,
      },
    },
    { type: 'town', z0: STATIONS[1].z - 150, z1: STATIONS[1].z + 150, station: STATIONS[1] },
    { type: 'town', z0: STATIONS[2].z - 140, z1: STATIONS[2].z + 140, station: STATIONS[2] },
    { type: 'town', z0: STATIONS[3].z - 140, z1: STATIONS[3].z + 140, station: STATIONS[3] },
  ];

  for (const f of features) {
    if (f.z0 > cursor) {
      pushSeg('fields', cursor, f.z0, { urban: true });
    }
    if (f.type === 'town') {
      const st = f.station;
      pushSeg('town', f.z0, f.z1, {
        zc: st.z,
        side: st.side,
        urban: true,
        town: {
          z: st.z,
          name: `${st.name} (${st.nameEn})`,
          stationId: st.id,
          code: st.code,
          style: st.style,
          platformLen: st.platformLen,
          side: st.side,
          urban: true,
        },
      });
    } else if (f.type === 'viaduct') {
      pushSeg('viaduct', f.z0, f.z1, {
        zc: bridgeCenterZ,
        valley: f.valley,
        urban: true,
      });
    }
    cursor = Math.max(cursor, f.z1);
  }

  if (cursor < END_Z) {
    pushSeg('fields', cursor, END_Z, { urban: true });
  }
  return segs;
}

// Major Seoul landmarks projected to true corridor coordinates
const LANDMARKS = {
  building63: proj.project(37.5197, 126.9403),
  parc1: proj.project(37.5259, 126.9284),
  ifc: proj.project(37.5252, 126.9255),
  assembly: proj.project(37.5318, 126.9142),
  namsan: proj.project(37.5511, 126.9879),
  nodeul: proj.project(37.5177, 126.9580),
  lotte: proj.project(37.5125, 127.1028),
};

export const ROUTE_LINE1_YONGSAN_SINGIL = {
  id: 'line1-yongsan-singil',
  mode: 'real-route',
  name: '1호선 한강 구간',
  nameEn: 'Line 1 · Yongsan – Singil',
  lineColor: '#0052A4',
  description: '용산역 → 한강철교 → 노량진역 → 대방역 → 신길역 (실제 노선 약 4.9 km)',
  beginZ: BEGIN_Z,
  endZ: END_Z,
  startZ: STATIONS[0].z - 25,
  endStationZ: STATIONS[STATIONS.length - 1].z,
  bridgeSpanZ: [bridgeNorth.z, bridgeSouth.z],
  waypoints: WAYPOINTS,
  stations: STATIONS,
  segments: buildSegments(),
  landmarks: LANDMARKS,
  attribution: 'Route geometry & station coordinates derived from public Seoul Metro / OpenStreetMap reference data.',
};
