// The soundtrack of the ride, synthesised entirely with Web Audio: no files, no worklets, no module
// workers, so it runs from file://. A classic inline worker renders the samples while the ride loads;
// the AudioContext waits for a first gesture. Optional YuE2-generated BGM MP3s in src/assets/audio/
// are automatically bundled when present.
import BankWorker from './bank-worker.js?worker&inline';
import { buildBank, IMPULSE_RATE } from './bank.js';
import { createEngine } from './engine.js';

const GESTURE_MS = 120;
const BGM_VOLUME = 0.24;

// Automatically bundles any YuE2-generated BGM tracks (src/assets/audio/bgm_*.mp3) into the single-file build.
const bgmModules = import.meta.glob('../assets/audio/bgm_*.mp3', { eager: true, import: 'default' });
const BGM_URLS = Object.fromEntries(
  Object.entries(bgmModules).map(([path, url]) => {
    const match = path.match(/bgm_([^/.]+)\.mp3$/);
    return [match ? match[1] : path, url];
  }),
);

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
  let bgmVol = 0;

  const level = () => (muted || document.hidden ? 0 : 1);

  function pickBgmKey(frame) {
    const w = frame?.weather;
    if ((w === 'rain' || w === 'storm') && BGM_URLS.rain) return 'rain';
    if (w === 'snow' && BGM_URLS.snow) return 'snow';
    if ((frame?.params?.lamps ?? 0) > 0.45 && BGM_URLS.night) return 'night';
    return BGM_URLS.golden ? 'golden' : Object.keys(BGM_URLS)[0] ?? null;
  }

  function updateBgm(frame) {
    if (!audio || audio.state !== 'running') return;
    const desired = pickBgmKey(frame);
    if (!desired || !BGM_URLS[desired]) return;

    if (desired !== bgmKey) {
      if (bgmEl) {
        try { bgmEl.pause(); bgmEl.src = ''; } catch {}
      }
      bgmKey = desired;
      bgmVol = 0;
      const a = new Audio(BGM_URLS[desired]);
      a.loop = true;
      a.volume = 0;
      bgmEl = a;
      a.play().catch(() => {});
    }

    if (bgmEl) {
      const target = level() * BGM_VOLUME;
      const dt = Math.min(frame?.dt || 1 / 60, 0.1);
      bgmVol += (target - bgmVol) * (1 - Math.exp(-dt * 2.2));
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
    debug: () => ({ audio, engine, bank, muted, unavailable, bgmKey, bgmAvailable: Object.keys(BGM_URLS) }),
  };
}
