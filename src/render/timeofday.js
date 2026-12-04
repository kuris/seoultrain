// Time of day as one continuous 24-hour cycle (00:00 → 24:00):
// midnight → dawn → sunrise → morning → noon → afternoon → golden hour → sunset → dusk → blue hour → midnight.
// Every value that depends on the hour is keyed here so sun, sky, haze and lamps always agree.
import * as THREE from 'three/webgpu';
import { clamp, lerp, smoothstep } from '../core/math.js';

const COLOR_KEYS = [
  'sunColor', 'skyZenith', 'skyMid', 'skyHorizonSun', 'skyHorizonAway', 'skyGlow',
  'fogSun', 'fogAway', 'hemiSky', 'hemiGround', 'cloudLit', 'cloudShade',
];

// t in [0, 1] maps linearly to 00:00 .. 24:00 (minutes = t * 1440).
const KEYS = [
  {
    t: 0.00, sunElevation: -18.0, sunIntensity: 0.20, hemiIntensity: 0.68, groundFill: 1.0, fogDensity: 0.00017, valleyDensity: 0.0013,
    exposure: 1.54, lamps: 1.0, cloudAmount: 0.38, glow: 0.18, stars: 0.94,
    sunColor: 0x6f80c2, skyZenith: 0x070f26, skyMid: 0x121d40, skyHorizonSun: 0x353657, skyHorizonAway: 0x162040, skyGlow: 0x343657,
    fogSun: 0x22263d, fogAway: 0x151e38, hemiSky: 0x2d3f75, hemiGround: 0x10121c, cloudLit: 0x343354, cloudShade: 0x10162d,
  },
  {
    t: 0.22, sunElevation: -3.5, sunIntensity: 0.42, hemiIntensity: 0.86, groundFill: 1.0, fogDensity: 0.00021, valleyDensity: 0.0020,
    exposure: 1.32, lamps: 0.85, cloudAmount: 0.46, glow: 0.72, stars: 0.28,
    sunColor: 0xff8c66, skyZenith: 0x1d2f5e, skyMid: 0x455186, skyHorizonSun: 0xd97362, skyHorizonAway: 0x47527d, skyGlow: 0xeb7858,
    fogSun: 0x8a5f6c, fogAway: 0x434d72, hemiSky: 0x5c6ea8, hemiGround: 0x27232c, cloudLit: 0xd97f72, cloudShade: 0x2c3457,
  },
  {
    t: 0.27, sunElevation: 4.5, sunIntensity: 3.6, hemiIntensity: 1.04, groundFill: 0.76, fogDensity: 0.00022, valleyDensity: 0.0023,
    exposure: 1.06, lamps: 0.18, cloudAmount: 0.46, glow: 1.15, stars: 0,
    sunColor: 0xffb36c, skyZenith: 0x4269a0, skyMid: 0x92a4bf, skyHorizonSun: 0xffc688, skyHorizonAway: 0xbdadc0, skyGlow: 0xffa860,
    fogSun: 0xe6a87c, fogAway: 0x9aa2b8, hemiSky: 0x9ab0db, hemiGround: 0x7a5c44, cloudLit: 0xffcf9e, cloudShade: 0x7d7d96,
  },
  {
    t: 0.38, sunElevation: 26.0, sunIntensity: 5.6, hemiIntensity: 1.18, groundFill: 0.56, fogDensity: 0.00016, valleyDensity: 0.0014,
    exposure: 0.92, lamps: 0.0, cloudAmount: 0.42, glow: 0.55, stars: 0,
    sunColor: 0xfff0d4, skyZenith: 0x356cb8, skyMid: 0x82add9, skyHorizonSun: 0xdae8f5, skyHorizonAway: 0xc2d8ed, skyGlow: 0xffe4bd,
    fogSun: 0xcbd9e8, fogAway: 0xb6cbe0, hemiSky: 0xb8d0ee, hemiGround: 0x8b7e65, cloudLit: 0xffffff, cloudShade: 0x8ea0b8,
  },
  {
    t: 0.50, sunElevation: 42.0, sunIntensity: 6.2, hemiIntensity: 1.24, groundFill: 0.52, fogDensity: 0.00015, valleyDensity: 0.0012,
    exposure: 0.88, lamps: 0.0, cloudAmount: 0.40, glow: 0.40, stars: 0,
    sunColor: 0xfff8eb, skyZenith: 0x2b64b8, skyMid: 0x7aa9dc, skyHorizonSun: 0xd4e6f7, skyHorizonAway: 0xc4dbf0, skyGlow: 0xfff0d6,
    fogSun: 0xcde0f0, fogAway: 0xbed3e8, hemiSky: 0xc4daf5, hemiGround: 0x8e836e, cloudLit: 0xffffff, cloudShade: 0x94a7bf,
  },
  {
    t: 0.66, sunElevation: 24.0, sunIntensity: 5.5, hemiIntensity: 1.14, groundFill: 0.58, fogDensity: 0.00017, valleyDensity: 0.0015,
    exposure: 0.94, lamps: 0.0, cloudAmount: 0.44, glow: 0.68, stars: 0,
    sunColor: 0xffe3b3, skyZenith: 0x3c6eb2, skyMid: 0x8caed0, skyHorizonSun: 0xebd9be, skyHorizonAway: 0xc7d2de, skyGlow: 0xffd194,
    fogSun: 0xd9cdb8, fogAway: 0xbac4d4, hemiSky: 0xb6cae6, hemiGround: 0x8c7858, cloudLit: 0xfff3de, cloudShade: 0x8e96ab,
  },
  {
    t: 0.76, sunElevation: 11.0, sunIntensity: 5.4, hemiIntensity: 1.0, groundFill: 0.64, fogDensity: 0.00019, valleyDensity: 0.0017,
    exposure: 0.98, lamps: 0.0, cloudAmount: 0.46, glow: 1.0, stars: 0,
    sunColor: 0xffc683, skyZenith: 0x537aa9, skyMid: 0xa8b2bb, skyHorizonSun: 0xf6cd98, skyHorizonAway: 0xe3cbac, skyGlow: 0xffbd72,
    fogSun: 0xe9bd8c, fogAway: 0xc3b1a6, hemiSky: 0xb3bbd2, hemiGround: 0x97744a, cloudLit: 0xffe0b6, cloudShade: 0x93929f,
  },
  {
    t: 0.81, sunElevation: 1.8, sunIntensity: 2.9, hemiIntensity: 1.12, groundFill: 0.84, fogDensity: 0.00022, valleyDensity: 0.0022,
    exposure: 1.12, lamps: 0.35, cloudAmount: 0.5, glow: 1.25, stars: 0,
    sunColor: 0xff7a34, skyZenith: 0x3d5880, skyMid: 0x8a8b92, skyHorizonSun: 0xff8c44, skyHorizonAway: 0x93809e, skyGlow: 0xff7a30,
    fogSun: 0xd57a52, fogAway: 0x7a7494, hemiSky: 0x978cb4, hemiGround: 0x77492f, cloudLit: 0xff8d58, cloudShade: 0x584f73,
  },
  {
    t: 0.84, sunElevation: -2.0, sunIntensity: 0.56, hemiIntensity: 0.9, groundFill: 1.0, fogDensity: 0.00022, valleyDensity: 0.002,
    exposure: 1.26, lamps: 0.82, cloudAmount: 0.5, glow: 0.85, stars: 0.12,
    sunColor: 0xff6a46, skyZenith: 0x233763, skyMid: 0x51598a, skyHorizonSun: 0xe8784e, skyHorizonAway: 0x5d628c, skyGlow: 0xf2663a,
    fogSun: 0x9c6366, fogAway: 0x51587c, hemiSky: 0x6674ae, hemiGround: 0x332a33, cloudLit: 0xe97a6a, cloudShade: 0x353a5c,
  },
  {
    t: 0.89, sunElevation: -6.5, sunIntensity: 0.28, hemiIntensity: 0.80, groundFill: 1.0, fogDensity: 0.00019, valleyDensity: 0.0016,
    exposure: 1.44, lamps: 1.0, cloudAmount: 0.44, glow: 0.42, stars: 0.65,
    sunColor: 0x7c8cc8, skyZenith: 0x0e1a3d, skyMid: 0x21305c, skyHorizonSun: 0x6a5374, skyHorizonAway: 0x25345c, skyGlow: 0x725270,
    fogSun: 0x423d59, fogAway: 0x243154, hemiSky: 0x41548e, hemiGround: 0x171824, cloudLit: 0x5c4c70, cloudShade: 0x1a2240,
  },
  {
    t: 0.95, sunElevation: -14.0, sunIntensity: 0.22, hemiIntensity: 0.72, groundFill: 1.0, fogDensity: 0.00017, valleyDensity: 0.0013,
    exposure: 1.52, lamps: 1.0, cloudAmount: 0.38, glow: 0.20, stars: 0.90,
    sunColor: 0x6f80c2, skyZenith: 0x070f26, skyMid: 0x121d40, skyHorizonSun: 0x353657, skyHorizonAway: 0x162040, skyGlow: 0x343657,
    fogSun: 0x22263d, fogAway: 0x151e38, hemiSky: 0x2d3f75, hemiGround: 0x10121c, cloudLit: 0x343354, cloudShade: 0x10162d,
  },
  {
    t: 1.00, sunElevation: -18.0, sunIntensity: 0.20, hemiIntensity: 0.68, groundFill: 1.0, fogDensity: 0.00017, valleyDensity: 0.0013,
    exposure: 1.54, lamps: 1.0, cloudAmount: 0.38, glow: 0.18, stars: 0.94,
    sunColor: 0x6f80c2, skyZenith: 0x070f26, skyMid: 0x121d40, skyHorizonSun: 0x353657, skyHorizonAway: 0x162040, skyGlow: 0x343657,
    fogSun: 0x22263d, fogAway: 0x151e38, hemiSky: 0x2d3f75, hemiGround: 0x10121c, cloudLit: 0x343354, cloudShade: 0x10162d,
  },
];

const NUMBER_KEYS = Object.keys(KEYS[0]).filter((k) => k !== 't' && !COLOR_KEYS.includes(k));
const DAY_SECONDS = 1440; // 1 real second = 1 in-game minute across full 24 hours

export function createTimeOfDay({ start = 0.77, speed = 1 } = {}) {
  const linear = KEYS.map((k) => {
    const out = { ...k };
    for (const name of COLOR_KEYS) out[name] = new THREE.Color(k[name]); // THREE.Color stores linear RGB
    return out;
  });
  const state = { t: start, params: {} };
  for (const name of COLOR_KEYS) state.params[name] = new THREE.Color();

  function evaluate(t) {
    const v = clamp(t, 0, 1);
    let i = 0;
    while (i < linear.length - 2 && v > linear[i + 1].t) i++;
    const a = linear[i], b = linear[i + 1];
    const f = smoothstep(0, 1, (v - a.t) / (b.t - a.t));
    const mixF = lerp((v - a.t) / (b.t - a.t), f, 0.35);
    for (const name of NUMBER_KEYS) state.params[name] = lerp(a[name], b[name], mixF);
    for (const name of COLOR_KEYS) state.params[name].copy(a[name]).lerp(b[name], mixF);
    state.params.t = v;
  }
  evaluate(start);

  return {
    params: state.params,
    get t() { return state.t; },
    set(t) { state.t = clamp(t, 0, 1); evaluate(state.t); },
    speed,
    update(dt) {
      state.t = (state.t + (dt * this.speed) / DAY_SECONDS) % 1;
      if (state.t < 0) state.t += 1;
      evaluate(state.t);
    },
    get wantsNewDay() { return false; },
    newDay() { state.t = 0.76; evaluate(state.t); },
  };
}
