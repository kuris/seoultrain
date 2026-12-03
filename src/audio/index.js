// The soundtrack of the ride, synthesised entirely with Web Audio: no files, no worklets, no module
// workers, so it runs from file://. A classic inline worker renders the samples while the ride loads;
// the AudioContext waits for a first gesture. Optional YuE2-generated BGM MP3s in src/assets/audio/
// are automatically bundled when present and matched to weather + time-of-day combinations.
import BankWorker from './bank-worker.js?worker&inline';
import { buildBank, IMPULSE_RATE } from './bank.js';
import { createEngine } from './engine.js';

const GESTURE_MS = 120;
const BGM_VOLUME = 0.25;
const MIN_DIRECTOR_TRACK_SEC = 18;

// Automatically bundles any YuE2-generated BGM tracks (src/assets/audio/bgm_*.mp3) into the single-file build.
const bgmModules = import.meta.glob('../assets/audio/bgm_*.mp3', { eager: true, import: 'default' });
const BGM_URLS = Object.fromEntries(
  Object.entries(bgmModules).map(([path, url]) => {
    const match = path.match(/bgm_([^/.]+)\.mp3$/);
    return [match ? match[1] : path, url];
  }),
);

// Curated track pools for every weather × time-of-day combination (works in both Manual & Director modes)
const COMBO_POOLS = {
  storm_night: ['rainy_jazz', 'rain', 'synthwave_night', 'orchestral_hope'],
  storm_day: ['rain', 'orchestral_hope', 'rainy_jazz', 'classical_piano'],
  rain_night: ['rainy_jazz', 'rain', 'lofi_cafe', 'jazz_lounge'],
  rain_day: ['rain', 'classical_piano', 'lofi_cafe', 'acoustic_folk'],
  snow_night: ['snow', 'ambient_dawn', 'classical_piano', 'jazz_lounge'],
  snow_day: ['snow', 'orchestral_hope', 'ambient_dawn', 'classical_piano'],
  wind_night: ['synthwave_night', 'citypop_drive', 'jazz_lounge', 'night'],
  wind_day: ['citypop_drive', 'bossa_sunset', 'acoustic_folk', 'orchestral_hope'],
  misty_night: ['ambient_dawn', 'night', 'classical_piano', 'lofi_cafe'],
  misty_day: ['ambient_dawn', 'classical_piano', 'bossa_sunset', 'acoustic_folk'],
  cloudy_night: ['lofi_cafe', 'jazz_lounge', 'night', 'rainy_jazz'],
  cloudy_day: ['lofi_cafe', 'acoustic_folk', 'classical_piano', 'bossa_sunset'],
  clear_night: ['night', 'citypop_drive', 'synthwave_night', 'jazz_lounge'],
  clear_day: ['golden', 'bossa_sunset', 'acoustic_folk', 'citypop_drive', 'orchestral_hope'],
};

function requestBank() {
  return new Promise((resolve) => {
    let worker = null;
    let settled = false;
    const settle = (bank) => {
      settled = true;
      worker?.terminate();
      resolve(bank);
    };
    // If workers are blocked, render in small slices here instead.
    const fallback = () => {
      if (settled) return;
      settled = true;
      worker?.terminate();
      buildBank().then(resolve);
    };
    try {
      worker = new BankWorker();
      worker.onmessage = (event) => settle(event.data);
      worker.onerror = (event) => { event.preventDefault(); fallback(); };
      worker.postMessage('render');
    } catch {
      fallback();
    }
  });
}

export async function create(ctx) {
  const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;

  let bank = null;
  let audio = null;
  let engine = null;
  let wiring = false;
  let muted = false;
  let unlockedAt = -Infinity;
  let unavailable = !AudioContextClass;
  let reported = false;
  let sleepTimer = 0;

  // Optional BGM player (for YuE2 tracks generated via tools/generate_bgm.py)
  let bgmEl = null;
  let bgmKey = null;
  let bgmCombo = null;
  let bgmVol = 0;
  let bgmAge = 0;

  const level = () => (muted || document.hidden ? 0 : 1);

  function pickCombo(frame) {
    const w = frame?.weather || 'clear';
    const isNight = (frame?.params?.lamps ?? 0) > 0.45;
    const tod = isNight ? 'night' : 'day';
    if (w === 'storm') return `storm_${tod}`;
    if (w === 'rain') return `rain_${tod}`;
    if (w === 'snow') return `snow_${tod}`;
    if (w === 'wind') return `wind_${tod}`;
    if (w === 'misty') return `misty_${tod}`;
    if (w === 'cloudy' || w === 'overcast') return `cloudy_${tod}`;
    return `clear_${tod}`;
  }

  function pickBgmKey(combo, excludeKey = null) {
    const allKeys = Object.keys(BGM_URLS);
    if (!allKeys.length) return null;
    const pool = (COMBO_POOLS[combo] || allKeys).filter((k) => BGM_URLS[k]);
    const candidates = pool.length ? pool : allKeys;
    const filtered = candidates.length > 1 && excludeKey ? candidates.filter((k) => k !== excludeKey) : candidates;
    return filtered[Math.floor(Math.random() * filtered.length)] ?? candidates[0];
  }

  function startTrack(key) {
    if (!key || !BGM_URLS[key]) return;
    if (bgmEl) {
      try { bgmEl.pause(); bgmEl.src = ''; } catch {}
    }
    bgmKey = key;
    bgmVol = 0;
    bgmAge = 0;
    const a = new Audio(BGM_URLS[key]);
    a.loop = Object.keys(BGM_URLS).length <= 1;
    a.volume = 0;
    a.addEventListener('ended', () => {
      if (bgmEl !== a) return;
      const next = pickBgmKey(bgmCombo || 'clear_day', bgmKey);
      if (next) startTrack(next);
    }, { once: true });
    bgmEl = a;
    a.play().catch(() => {});
  }

  function updateBgm(frame) {
    if (!audio || audio.state !== 'running') return;
    const dt = Math.min(frame?.dt || 1 / 60, 0.1);
    bgmAge += dt;

    const combo = pickCombo(frame);
    if (!bgmKey) {
      bgmCombo = combo;
      const next = pickBgmKey(combo, null);
      if (next) startTrack(next);
    } else if (combo !== bgmCombo) {
      bgmCombo = combo;
      const pool = (COMBO_POOLS[combo] || []).filter((k) => BGM_URLS[k]);
      const fitsCurrent = pool.includes(bgmKey);
      // In Director mode, rotate to a fresh matching track once current track has played a bit;
      // in Manual mode, switch immediately whenever user selects a contrasting weather/time.
      const shouldSwitch = !frame?.director ? !fitsCurrent : (bgmAge >= MIN_DIRECTOR_TRACK_SEC || !fitsCurrent);
      if (shouldSwitch) {
        const next = pickBgmKey(combo, bgmKey);
        if (next && next !== bgmKey) startTrack(next);
      }
    }

    if (bgmEl) {
      const target = level() * BGM_VOLUME;
      bgmVol += (target - bgmVol) * (1 - Math.exp(-dt * 2.0));
      bgmEl.volume = Math.max(0, Math.min(1, bgmVol));
      if (target > 0.005 && bgmEl.paused && !document.hidden) bgmEl.play().catch(() => {});
    }
  }

  function fail(error) {
    unavailable = true;
    console.warn('[audio] sound is not available:', error.message);
  }

  /**
   * The desk is wired once there are both a context (after a gesture) and a bank. It takes a few short
   * tasks rather than one long one, so the key press that unlocks the sound does not stall the picture.
   */
  function wire() {
    if (wiring || !audio || !bank || unavailable) return;
    wiring = true;
    setTimeout(() => {
      try {
        engine = createEngine(audio, { bank, world: ctx.world, consist: ctx.consist, deferImpulses: true });
        engine.setLevel(level(), 0.4);
        engine.graph.impulseJobs.forEach((job, i) => setTimeout(job, 90 * (i + 1)));
      } catch (error) {
        fail(error);
      }
    }, 30);
  }

  // Not awaited: the picture never waits for the sound.
  if (!unavailable) requestBank().then((result) => { bank = result; wire(); }).catch(fail);

  /** Called on every key press and click; only the first does the real work. */
  function start() {
    if (unavailable) return;
    if (!audio) {
      try {
        audio = new AudioContextClass({ latencyHint: 'interactive', sampleRate: IMPULSE_RATE });
      } catch {
        try {
          audio = new AudioContextClass();
        } catch (error) {
          fail(error);
          return;
        }
      }
      unlockedAt = performance.now();
      wire();
    }
    if (audio.state !== 'running' && !document.hidden) audio.resume().catch(() => {});
    if (bgmEl && bgmEl.paused && !muted && !document.hidden) bgmEl.play().catch(() => {});
  }

  // A hidden tab freezes the picture, so the sound fades out and rests with it.
  document.addEventListener('visibilitychange', () => {
    if (!audio) return;
    clearTimeout(sleepTimer);
    if (document.hidden) {
      engine?.setLevel(0, 0.05);
      if (bgmEl) bgmEl.volume = 0;
      sleepTimer = setTimeout(() => {
        audio.suspend().catch(() => {});
        bgmEl?.pause();
      }, 350);
    } else {
      audio.resume().catch(() => {});
      engine?.jump();
      engine?.setLevel(level(), 0.25);
      if (bgmEl && !muted) bgmEl.play().catch(() => {});
    }
  });

  return {
    start,
    update(frame) {
      if (!engine || audio.state !== 'running') return;
      try {
        engine.update(frame);
        updateBgm(frame);
      } catch (error) {
        // The picture must carry on whatever happens to the sound.
        if (!reported) console.error('[audio]', error);
        reported = true;
      }
    },
    onJump() { engine?.jump(); },
    onCut(id) { engine?.cut(id); },
    toggleMute() {
      // If M was the very first key, the player is asking for sound, not for silence.
      if (!muted && performance.now() - unlockedAt < GESTURE_MS) {
        unlockedAt = -Infinity;
        return false;
      }
      muted = !muted;
      engine?.setLevel(level(), muted ? 0.035 : 0.12);
      if (bgmEl) bgmEl.volume = muted ? 0 : BGM_VOLUME;
      return muted;
    },
    /** For capture and test tools. */
    debug: () => ({ audio, engine, bank, muted, unavailable, bgmKey, bgmCombo, bgmAvailable: Object.keys(BGM_URLS) }),
  };
}
