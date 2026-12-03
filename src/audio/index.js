// The soundtrack of the ride, synthesised entirely with Web Audio: no files, no worklets, no module
// workers, so it runs from file://. A classic inline worker renders the samples while the ride loads;
// the AudioContext waits for a first gesture. Optional YuE2-generated BGM MP3s in src/assets/audio/
// are automatically bundled when present and matched to weather + time-of-day combinations.
import BankWorker from './bank-worker.js?worker&inline';
import { buildBank, IMPULSE_RATE } from './bank.js';
import { createEngine } from './engine.js';

const GESTURE_MS = 120;
const BGM_VOLUME = 0.28;
const MIN_DIRECTOR_TRACK_SEC = 18;

// Automatically bundles any YuE2-generated BGM tracks (src/assets/audio/bgm_*.mp3) into the single-file build.
const bgmModules = import.meta.glob('../assets/audio/bgm_*.mp3', { eager: true, import: 'default' });
const BGM_URLS = Object.fromEntries(
  Object.entries(bgmModules).map(([path, url]) => {
    const match = path.match(/bgm_([^/.]+)\.mp3$/);
    return [match ? match[1] : path, url];
  }),
);

// Automatically bundles Qwen3-TTS station/bridge PA announcements (src/assets/audio/voice/*.mp3).
const voiceModules = import.meta.glob('../assets/audio/voice/*.mp3', { eager: true, import: 'default' });
const VOICE_URLS = Object.fromEntries(
  Object.entries(voiceModules).map(([path, url]) => {
    const match = path.match(/([^/]+)\.mp3$/);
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

// Shared BGM state so a calm piano track can start during the initial loading screen and hand off seamlessly
const bgm = {
  el: null,
  key: null,
  combo: null,
  vol: 0,
  age: 0,
  muted: false,
  unlocked: false,
  gestureSeen: false,
  fadeTimer: 0,
};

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
  if (bgm.el) {
    try { bgm.el.pause(); bgm.el.src = ''; } catch {}
  }
  bgm.key = key;
  bgm.vol = bgm.unlocked ? 0.04 : 0;
  bgm.age = 0;
  const a = new Audio(BGM_URLS[key]);
  a.loop = Object.keys(BGM_URLS).length <= 1;
  a.volume = bgm.vol;
  a.addEventListener('ended', () => {
    if (bgm.el !== a) return;
    const next = pickBgmKey(bgm.combo || 'clear_day', bgm.key);
    if (next) startTrack(next);
  }, { once: true });
  bgm.el = a;
  a.play().then(() => {
    bgm.unlocked = true;
    const btn = document.getElementById('ld-sound-btn');
    if (btn) btn.classList.add('playing');
  }).catch(() => {});
}

/**
 * Starts a calm piano track right on the initial loading screen (attempts autoplay and also unlocks on first gesture).
 * Seamlessly hands off to the main ride's audio loop once loaded.
 */
export function startLoadingBgm() {
  if (bgm.el || !Object.keys(BGM_URLS).length) return;
  const pianoOrder = ['classical_piano', 'rain', 'snow', 'night', 'golden'];
  const key = pianoOrder.find((k) => BGM_URLS[k]) ?? Object.keys(BGM_URLS)[0];
  bgm.combo = 'rain_day';
  startTrack(key);

  clearInterval(bgm.fadeTimer);
  bgm.fadeTimer = setInterval(() => {
    if (!bgm.el || bgm.muted || document.hidden) return;
    if (!bgm.el.paused) {
      bgm.unlocked = true;
      const target = BGM_VOLUME * 0.9;
      bgm.vol += (target - bgm.vol) * 0.12;
      bgm.el.volume = Math.max(0, Math.min(1, bgm.vol));
    }
  }, 50);

  const unlock = () => {
    bgm.gestureSeen = true;
    if (bgm.el && !bgm.muted && !document.hidden) {
      if (bgm.el.paused) {
        bgm.el.play().then(() => {
          bgm.unlocked = true;
          const btn = document.getElementById('ld-sound-btn');
          if (btn) btn.classList.add('playing');
        }).catch(() => {});
      }
    }
  };
  addEventListener('pointerdown', unlock, { capture: true, passive: true });
  addEventListener('keydown', unlock, { capture: true, passive: true });
  addEventListener('touchstart', unlock, { capture: true, passive: true });
}

function requestBank() {
  return new Promise((resolve) => {
    let worker = null;
    let settled = false;
    const settle = (bank) => {
      settled = true;
      worker?.terminate();
      resolve(bank);
    };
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

  function updateBgm(frame) {
    if (!bgm.unlocked && !bgm.gestureSeen) return;
    // Hand off loading fadeTimer once main loop runs
    if (bgm.fadeTimer) {
      clearInterval(bgm.fadeTimer);
      bgm.fadeTimer = 0;
    }
    const dt = Math.min(frame?.dt || 1 / 60, 0.1);
    bgm.age += dt;

    const combo = pickCombo(frame);
    if (!bgm.key) {
      bgm.combo = combo;
      const next = pickBgmKey(combo, null);
      if (next) startTrack(next);
    } else if (combo !== bgm.combo) {
      bgm.combo = combo;
      const pool = (COMBO_POOLS[combo] || []).filter((k) => BGM_URLS[k]);
      const fitsCurrent = pool.includes(bgm.key);
      const shouldSwitch = !frame?.director ? !fitsCurrent : (bgm.age >= MIN_DIRECTOR_TRACK_SEC || !fitsCurrent);
      if (shouldSwitch) {
        const next = pickBgmKey(combo, bgm.key);
        if (next && next !== bgm.key) startTrack(next);
      }
    }

    if (bgm.el) {
      const duck = voice.playing ? 0.36 : 1.0;
      const target = level() * BGM_VOLUME * duck;
      bgm.vol += (target - bgm.vol) * (1 - Math.exp(-dt * 2.6));
      bgm.el.volume = Math.max(0, Math.min(1, bgm.vol));
      if (target > 0.005 && bgm.el.paused && !document.hidden) bgm.el.play().catch(() => {});
    }
  }

  function fail(error) {
    unavailable = true;
    console.warn('[audio] sound is not available:', error.message);
  }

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

  if (!unavailable) requestBank().then((result) => { bank = result; wire(); }).catch(fail);

  function start() {
    bgm.gestureSeen = true;
    if (!unavailable) {
      if (!audio) {
        try {
          audio = new AudioContextClass({ latencyHint: 'interactive', sampleRate: IMPULSE_RATE });
        } catch {
          try {
            audio = new AudioContextClass();
          } catch (error) {
            fail(error);
          }
        }
        if (audio) {
          unlockedAt = performance.now();
          wire();
        }
      }
      if (audio && audio.state !== 'running' && !document.hidden) audio.resume().catch(() => {});
    }
    if (bgm.el && bgm.el.paused && !muted && !document.hidden) {
      bgm.el.play().then(() => { bgm.unlocked = true; }).catch(() => {});
    }
  }

  // If user already clicked/tapped during the loading screen, unlock AudioContext right away
  if (bgm.gestureSeen) start();

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      engine?.setLevel(0, 0.05);
      if (bgm.el) bgm.el.volume = 0;
      if (audio) sleepTimer = setTimeout(() => { audio.suspend().catch(() => {}); bgm.el?.pause(); }, 350);
    } else {
      clearTimeout(sleepTimer);
      audio?.resume().catch(() => {});
      engine?.jump();
      engine?.setLevel(level(), 0.25);
      if (bgm.el && !muted) bgm.el.play().catch(() => {});
    }
  });

  const voice = { el: null, playing: false };
  function playVoice(id) {
    if (muted || document.hidden || !VOICE_URLS[id]) return false;
    if (!bgm.unlocked && !bgm.gestureSeen) return false;
    if (voice.el) { try { voice.el.pause(); voice.el.src = ''; } catch {} }
    const a = new Audio(VOICE_URLS[id]);
    a.volume = 0.88;
    voice.el = a;
    voice.playing = true;
    a.addEventListener('ended', () => { if (voice.el === a) voice.playing = false; }, { once: true });
    a.addEventListener('error', () => { if (voice.el === a) voice.playing = false; }, { once: true });
    a.play().catch(() => { voice.playing = false; });
    return true;
  }

  return {
    start,
    playVoice,
    update(frame) {
      updateBgm(frame);
      if (!engine || !audio || audio.state !== 'running') return;
      try {
        engine.update(frame);
      } catch (error) {
        if (!reported) console.error('[audio]', error);
        reported = true;
      }
    },
    onJump() { engine?.jump(); },
    onCut(id) { engine?.cut(id); },
    toggleMute() {
      if (!muted && performance.now() - unlockedAt < GESTURE_MS) {
        unlockedAt = -Infinity;
        return false;
      }
      muted = !muted;
      bgm.muted = muted;
      engine?.setLevel(level(), muted ? 0.035 : 0.12);
      if (bgm.el) bgm.el.volume = muted ? 0 : BGM_VOLUME;
      return muted;
    },
    debug: () => ({ audio, engine, bank, muted, unavailable, bgmKey: bgm.key, bgmCombo: bgm.combo, bgmAvailable: Object.keys(BGM_URLS) }),
  };
}
