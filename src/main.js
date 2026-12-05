// The endless line: wires the world, the renderer, the train, the cameras and the sound together.
import * as THREE from 'three/webgpu';
import { create as createTrain } from '@mod/train';
import { create as createStructures } from '@mod/structures';
import { create as createVegetation } from '@mod/vegetation';
import { create as createWater } from '@mod/water';
import { create as createEffects } from '@mod/effects';
import { create as createAudio, startLoadingBgm } from '@mod/audio';
import { createRenderer, createPipeline, pixelRatioFor } from './render/pipeline.js';
import { createNoiseTextures } from './render/noise-textures.js';
import { createAtmosphere } from './render/atmosphere.js';
import { createLighting } from './render/lighting.js';
import { createTimeOfDay } from './render/timeofday.js';
import { createOrigin } from './render/origin.js';
import { createTerrainMaterial, horizonVisibility } from './render/terrain-material.js';
import { createTerrainChunks } from './render/terrain-chunks.js';
import { LAYER, g } from './render/globals.js';
import { createWorld } from './world/world.js';
import { createStreamer } from './world/streamer.js';
import { SEED, START_Z } from './world/config.js';
import { getRoute } from './routes/registry.js';
import { createConsist } from './train/consist.js';
import { createShots } from './camera/shots.js';
import { createCameraman } from './camera/cameraman.js';
import { createControls } from './ui/controls.js';
import { createHud } from './ui/hud.js';
import { createLoader } from './ui/loader.js';
import { createFilm } from './capture/film.js';
import { createPrecipitation } from './effects/precipitation.js';
import { createQuotes } from './ui/quotes.js';
import { clamp } from './core/math.js';

const params = new URLSearchParams(location.search);
const HUD = params.get('hud') !== '0';
const MAX_SPEED = 36;
const CRUISE = 18;
// Low on the shadow side, just behind the engine, looking up the line into the low sun: the engine holds
// the right third with the glow over its chimney, and behind it a strip of wheat, a broken line of
// poplars, a green crop, the lake and the ridges step away. The lens rides a few metres beyond the reach
// of the train's shadow, so its edge runs across the standing wheat in the foreground. No telegraph pole
// crosses the engine while the take plays.
// Opening shot over the Han River looking across the teal Hangang Railway Bridge (한강철교):
// frames the 6-car Line 1 subway train emerging from the Warren truss onto the open girder spans,
// cylindrical river piers in the water, and the distant Han River bridge silhouette behind it.
const OPENING = {
  seed: 5, side: -1, back: 13, lat0: 46, lat1: 35, up0: 2.2, up1: 4.4, along0: 34, along1: 10,
  fov: 35, place: [0.57, 0.50, 0.54, 0.52], clear: 2.6, sight: 0.4, crop: 0, clearPoles: [3020, 3640],
};

const log = (...args) => console.log('[ride]', ...args);
const loader = createLoader();
let readyResolve, readyReject;
const ready = new Promise((resolve, reject) => { readyResolve = resolve; readyReject = reject; });
window.__ride = { ready };
// Present from the first moment so capture tools know to wait for it; filled in once the ride is ready.
window.__worldTaste = { ready, cameras: [] };

function showFailure(error) {
  console.error(error);
  const box = document.createElement('div');
  box.id = 'failure';
  box.innerHTML = '<h1>This ride needs WebGPU</h1><p></p>';
  box.querySelector('p').textContent = `${error.message} Use a current Chrome or Edge with hardware acceleration switched on.`;
  document.body.appendChild(box);
}

async function boot() {
  const started = performance.now();
  startLoadingBgm();
  await loader.stage('boiler');
  const renderer = await createRenderer({ trackTimestamp: params.has('perf') });
  const info = renderer.backend?.device?.adapterInfo;
  log(`backend ${renderer.isWebGPU ? 'WebGPU' : 'WebGL2 (compat)'} · adapter ${info?.vendor ?? 'unknown'} ${info?.architecture ?? ''}`);
  const canvas = renderer.domElement;
  document.body.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.5, 14000);
  camera.layers.enable(LAYER.NO_REFLECT);

  function resize() {
    renderer.setPixelRatio(pixelRatioFor(innerWidth, innerHeight, renderer.isWebGPU));
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  resize();

  await loader.stage('survey');
  const textures = createNoiseTextures();
  const atmosphere = createAtmosphere({ renderer, scene, textures });
  const lighting = createLighting({ scene, camera, renderer, atmosphere });
  const post = createPipeline({ renderer, scene, camera });
  addEventListener('resize', () => { resize(); lighting.cameraChanged(); });

  const TIME_PRESETS = [
    { t: 0.27, label: '일출 · Sunrise' },
    { t: 0.50, label: '정오 · Noon' },
    { t: 0.77, label: '노을 · Golden hour' },
    { t: 0.81, label: '일몰 · Sunset' },
    { t: 0.85, label: '황혼 · Dusk' },
    { t: 0.95, label: '야간 · Night' },
  ];
  const WEATHER_PRESETS = [
    { id: 'clear', label: '맑음', cloudAmount: null, fogMul: 1.0, valleyMul: 1.0, sunMul: 1.0, hemiMul: 1.0, glowMul: 1.0 },
    { id: 'cloudy', label: '구름 많음', cloudAmount: 0.82, fogMul: 1.25, valleyMul: 1.15, sunMul: 0.65, hemiMul: 1.15, glowMul: 0.78 },
    { id: 'misty', label: '한강 물안개', cloudAmount: 0.56, fogMul: 2.2, valleyMul: 2.8, sunMul: 0.84, hemiMul: 1.08, glowMul: 1.32 },
    { id: 'overcast', label: '흐림', cloudAmount: 0.96, fogMul: 1.75, valleyMul: 1.9, sunMul: 0.34, hemiMul: 1.28, glowMul: 0.45 },
    { id: 'wind', label: '바람', cloudAmount: 0.72, fogMul: 1.15, valleyMul: 1.1, sunMul: 0.82, hemiMul: 1.08, glowMul: 0.9 },
    { id: 'rain', label: '비', cloudAmount: 0.94, fogMul: 2.1, valleyMul: 2.3, sunMul: 0.28, hemiMul: 1.3, glowMul: 0.35 },
    { id: 'storm', label: '폭풍우', cloudAmount: 0.99, fogMul: 2.6, valleyMul: 2.9, sunMul: 0.16, hemiMul: 1.15, glowMul: 0.22 },
    { id: 'thunder', label: '뇌우·번개', cloudAmount: 1.0, fogMul: 2.8, valleyMul: 3.1, sunMul: 0.12, hemiMul: 1.05, glowMul: 0.18 },
    { id: 'snow', label: '눈', cloudAmount: 0.90, fogMul: 2.4, valleyMul: 2.5, sunMul: 0.42, hemiMul: 1.45, glowMul: 0.5 },
  ];
  let weatherIdx = 0;
  const envParams = {};
  const buildEnvParams = (base) => {
    const wx = WEATHER_PRESETS[weatherIdx];
    Object.assign(envParams, base);
    if (wx.cloudAmount !== null) envParams.cloudAmount = wx.cloudAmount;
    envParams.fogDensity = base.fogDensity * wx.fogMul;
    envParams.valleyDensity = base.valleyDensity * wx.valleyMul;
    envParams.sunIntensity = base.sunIntensity * wx.sunMul;
    envParams.hemiIntensity = base.hemiIntensity * wx.hemiMul;
    envParams.glow = base.glow * wx.glowMul;
    return envParams;
  };

  const startT = params.has('time') ? Number(params.get('time')) : 0.77;
  const tod = createTimeOfDay({ start: startT, speed: params.has('dayspeed') ? Number(params.get('dayspeed')) : 1 });
  const firstEnv = buildEnvParams(tod.params);
  atmosphere.apply(firstEnv);
  lighting.apply(firstEnv);

  const route = getRoute(params.get('route') || 'scenic');
  const isRealRoute = route.mode === 'real-route';
  const world = createWorld(SEED, route);
  const { track } = world;
  const consist = createConsist(track);
  if (params.get('train') === 'steam') consist.setTrainType('steam');
  const origin = createOrigin();
  const streamer = createStreamer(world);
  const terrainMaterial = createTerrainMaterial({ textures, atmosphere });
  const terrain = createTerrainChunks({ scene, origin, material: terrainMaterial, trackY: track.Y });
  streamer.onChunk(terrain);

  const ctx = {
    THREE, renderer, scene, camera, post, world, consist, origin, streamer, atmosphere, lighting, textures, tod,
    LAYER, g, horizonVisibility,
    params,
  };
  const modules = {};
  for (const [name, factory] of [
    ['structures', createStructures], ['train', createTrain], ['vegetation', createVegetation],
    ['water', createWater], ['effects', createEffects], ['audio', createAudio],
  ]) {
    await loader.stage(name);
    const t0 = performance.now();
    modules[name] = (await factory(ctx)) || {};
    log(`${name} ready in ${(performance.now() - t0).toFixed(0)} ms`);
  }
  const moduleList = Object.values(modules);
  for (const m of moduleList) {
    if (m.addChunk) streamer.onChunk({ add: (data) => m.addChunk(data), remove: (index) => m.removeChunk(index) });
    if (m.addSegment) streamer.onSegment({ add: (seg, water) => m.addSegment(seg, water), remove: (seg) => m.removeSegment(seg) });
  }

  const shots = createShots({ world, consist });
  const cameraman = createCameraman({ camera, shots, streamer, world });
  const precipitation = createPrecipitation({ consist });
  const quotes = HUD ? createQuotes() : null;

  const initialZ = isRealRoute ? route.startZ : START_Z;
  const routeStations = isRealRoute ? route.stations.map((st, idx) => ({
    ...st, idx, s: track.sOfZ(st.z),
  })) : [];
  const routeCtrl = {
    dir: 1,
    targetIdx: 1,
    dwelling: false,
    dwellLeft: 0,
    finished: false,
    cruiseSpeed: CRUISE,
    visited: new Set(),
    announced: new Set(),
  };
  const activeStations = () => (routeCtrl.dir === 1 ? routeStations : [...routeStations].reverse());

  const state = {
    sFront: track.sOfZ(initialZ), speed: isRealRoute ? 10 : CRUISE, time: 0, timeScale: 1, manualDrive: false,
    exposureAdapt: 1, snapExposure: true, jumped: false, valleyBase: null, throttle: 0,
  };

  const camContext = () => ({
    sFront: state.sFront,
    speed: state.speed,
    move: controls?.move,
    apply(s) {
      state.sFront = s;
      consist.update(s, state.time, state.speed);
      origin.update(consist.vehicles[0].position.z);
    },
  });

  // Director (screensaver) mode: cycle through all weathers and all times of day across cuts
  let dirStep = 0;
  let dirTimeIdx = 0;
  const dirWeatherOrder = ['clear', 'misty', 'rain', 'wind', 'cloudy', 'storm', 'thunder', 'overcast', 'snow'];
  let dirWeatherIdx = 0;

  cameraman.on('cut', (id) => {
    state.snapExposure = true;
    for (const m of moduleList) m.onCut?.(id);
    if (cameraman.director) {
      dirStep++;
      // Rotate weather every cut through all 8 presets
      dirWeatherIdx = (dirWeatherIdx + 1) % dirWeatherOrder.length;
      const wxId = dirWeatherOrder[dirWeatherIdx];
      const idx = WEATHER_PRESETS.findIndex((p) => p.id === wxId);
      if (idx >= 0) {
        weatherIdx = idx;
        state.envDirty = true;
        precipitation.setMode(wxId);
      }
      // Rotate time of day every 2 cuts so every weather appears across different times
      if (dirStep % 2 === 0) {
        dirTimeIdx = (dirTimeIdx + 1) % TIME_PRESETS.length;
        tod.set(TIME_PRESETS[dirTimeIdx].t);
        state.envDirty = true;
      }
    }
  });
  cameraman.on('jump', () => { state.jumped = true; });

  const frame = {
    dt: 0, time: 0, sFront: 0, speed: 0, originZ: 0, camera, cameraTrue: cameraman.truePosition,
    shotId: 'drone', interior: false, tunnelFactor: 0, trainInTunnel: false, weather: 'clear', params: tod.params, director: false,
    jumped: false, cut: 0, clearPoles: null,
  };

  let controls = null;

  function step(dt) {
    state.time += dt;
    const throttle = controls?.throttle ?? 0;
    const sts = isRealRoute ? activeStations() : routeStations;
    const dir = routeCtrl.dir;
    if (isRealRoute) {
      while (routeCtrl.targetIdx < sts.length - 1 && (sts[routeCtrl.targetIdx].s - state.sFront) * dir < -2.5) {
        routeCtrl.visited.add(sts[routeCtrl.targetIdx].id);
        routeCtrl.targetIdx++;
      }
    }
    if (throttle) {
      if (isRealRoute && routeCtrl.finished) {
        state.speed = 0;
        if (throttle > 0) controls?.reveal?.('종착역 도착 · 아래 "반대 방향 운행" 버튼을 눌러주세요', 2.5);
      } else {
        routeCtrl.dwelling = false;
        state.speed = clamp(state.speed + throttle * 7.5 * dt, 0, MAX_SPEED);
        routeCtrl.cruiseSpeed = state.speed;
      }
    } else if (isRealRoute && !state.manualDrive) {
      if (routeCtrl.finished) {
        state.speed = 0;
      } else if (routeCtrl.dwelling) {
        state.speed = 0;
        routeCtrl.dwellLeft -= dt;
        if (routeCtrl.dwellLeft <= 0) {
          routeCtrl.dwelling = false;
          routeCtrl.targetIdx = Math.min(sts.length - 1, routeCtrl.targetIdx + 1);
          if (routeCtrl.cruiseSpeed < 4) routeCtrl.cruiseSpeed = CRUISE;
        }
      } else {
        const st = sts[routeCtrl.targetIdx];
        if (st) {
          const isLast = routeCtrl.targetIdx === sts.length - 1;
          const dist = (st.s - state.sFront) * dir;
          if (!routeCtrl.visited.has(st.id) && dist >= -2.5 && dist <= 2.2) {
            routeCtrl.visited.add(st.id);
            state.sFront = st.s;
            state.speed = 0;
            if (isLast) {
              routeCtrl.finished = true;
            } else {
              routeCtrl.dwelling = true;
              routeCtrl.dwellLeft = st.dwellSec || 5;
            }
          } else if (!routeCtrl.visited.has(st.id) && dist > 2.2 && dist < 280 && routeCtrl.cruiseSpeed > 0.1) {
            const targetV = clamp(Math.sqrt(2 * 0.72 * dist), 1.6, routeCtrl.cruiseSpeed);
            state.speed += (targetV - state.speed) * (1 - Math.exp(-dt * 2.5));
          } else if (isLast && dist <= 0) {
            state.speed = 0;
            routeCtrl.finished = true;
          } else {
            state.speed += (routeCtrl.cruiseSpeed - state.speed) * (1 - Math.exp(-dt * 1.1));
          }
        }
      }
    }

    cameraman.update(camContext(), dt);
    state.sFront += dir * state.speed * dt;

    if (isRealRoute && !state.manualDrive && dir === 1) {
      const zNow = track.zOfS(state.sFront);
      const say = (id) => {
        if (!routeCtrl.announced.has(id) && modules.audio?.playVoice?.(id)) {
          routeCtrl.announced.add(id);
        }
      };
      if (zNow > routeStations[0].z + 35 && zNow < route.bridgeSpanZ[0]) say('dep_yongsan');
      if (zNow > route.bridgeSpanZ[0] + 120 && zNow < route.bridgeSpanZ[1] - 120) say('bridge_hangang');
      if (zNow > routeStations[1].z - 260 && zNow < routeStations[1].z - 10) say('arr_noryangjin');
      if (zNow > routeStations[2].z - 260 && zNow < routeStations[2].z - 10) say('arr_daebang');
      if (zNow > routeStations[3].z - 260 && zNow < routeStations[3].z - 10) say('arr_singil');
    }
    consist.update(state.sFront, state.time, state.speed, dir);
    const trainZ = consist.vehicles[0].position.z;
    origin.update(trainZ);

    tod.update(dt);
    const cameraMoved = cameraman.frame(camContext(), dt, origin.z);
    if (cameraMoved) lighting.cameraChanged();
    const cameraTrue = cameraman.truePosition;
    const inside = shots.insideTunnel(cameraTrue);

    // A new day begins in the dark of a tunnel, so the train bursts out into gold again.
    if (tod.wantsNewDay && inside > 0.9) { tod.newDay(); state.envDirty = true; }
    const curEnv = buildEnvParams(tod.params);
    atmosphere.apply(curEnv);
    const base = track.Y(trainZ) - 33;
    state.valleyBase = state.valleyBase === null || state.jumped ? base : state.valleyBase + (base - state.valleyBase) * (1 - Math.exp(-dt * 0.4));
    atmosphere.uniforms.valleyBase.value = state.valleyBase;
    atmosphere.uniforms.hazeScale.value = 1 - inside * 0.9;
    lighting.apply(curEnv);

    // The eye. Out of doors it opens wide in the dark of a bore and stays open until the camera itself is
    // out in the sun, so the daylight ahead burns out to a warm white; then it closes over a second or two.
    // From a carriage seat the lamp-lit saloon is what the eye settles on, so it opens far less.
    // A shot may also work the eye itself (the tunnel exit: dazzled as the engine breaks out into the sun,
    // with more glare off bright things). After dusk there is nothing to be dazzled by.
    const EYE_OPEN = 3.8;                            // exposure multiplier of an eye used to the dark
    const interior = !!cameraman.rig?.interior;
    const daylight = 1 - 0.8 * tod.params.lamps;
    const dazzle = ((cameraman.rig?.exposure ?? 1) - 1) * daylight;
    const target = interior ? (1 + inside * 2.2) * 1.06 : 1 + shots.eye.dark * (EYE_OPEN - 1);
    if (state.snapExposure) { state.exposureAdapt = target; state.snapExposure = false; }
    const tau = target > state.exposureAdapt ? 1.3 : 0.62;
    state.exposureAdapt += (target - state.exposureAdapt) * (1 - Math.exp(-dt / tau));
    renderer.toneMappingExposure = tod.params.exposure * state.exposureAdapt * (1 + dazzle);
    // the shot's extra exposure, so that a tunnel mouth can stay black while the eye is dazzled
    frame.dazzle = dazzle;
    const open = interior ? 0 : clamp((state.exposureAdapt - 1) / (EYE_OPEN - 1), 0, 1);
    post.setGlare(open, (cameraman.rig?.glare ?? 0) * daylight);

    terrain.follow(cameraTrue.z, origin.z);
    streamer.apply(1);

    frame.dt = dt;
    frame.time = state.time;
    frame.sFront = state.sFront;
    frame.speed = state.speed;
    frame.originZ = origin.z;
    frame.shotId = cameraman.shotId;
    frame.interior = interior;
    frame.tunnelFactor = inside;
    frame.trainInTunnel = world.terrain.lineStateAt(consist.vehicles[0].position.z).tunnel;
    frame.director = cameraman.director;
    frame.jumped = state.jumped;
    frame.cut = cameraman.cuts;
    frame.clearPoles = cameraman.rig?.clearPoles ?? null;
    frame.weather = WEATHER_PRESETS[weatherIdx].id;
    frame.trainType = consist.trainType;
    if (state.jumped) {
      for (const m of moduleList) m.onJump?.(frame);
      state.envDirty = true;
      state.jumped = false;
    }
    for (const m of moduleList) m.update?.(frame);
    precipitation.update(frame);
    controls?.syncMoveUI?.();
    atmosphere.follow(cameraTrue, camera, canvas.height);
    atmosphere.update(dt, curEnv, state.envDirty);
    state.envDirty = false;
  }

  function render() {
    lighting.beforeRender();
    post.render();
  }

  // ---------------------------------------------------------------- loading
  const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));

  async function waitForWorld(z, behind = 600, ahead = 1500, timeoutMs = 25000) {
    const until = performance.now() + timeoutMs;
    while (!streamer.isReady(z, behind, ahead)) {
      streamer.apply(6);
      if (performance.now() > until) { console.warn('[ride] world streaming timed out'); break; }
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
  }

  function renderOnce() {
    return new Promise((resolve, reject) => renderer.setAnimationLoop(() => {
      renderer.setAnimationLoop(null);
      try { render(); resolve(); } catch (error) { reject(error); }
    }));
  }

  /** Compile and draw every material variant once behind the black screen, so nothing hitches later. */
  async function warmUp() {
    await post.scenePass.compileAsync(renderer);
    await loader.stage('frames');
    for (const m of moduleList) m.warmup?.(true);
    const saved = [];
    scene.traverse((o) => {
      if (o.isLight) return;
      saved.push([o, o.visible, o.frustumCulled]);
      o.visible = true;
      o.frustumCulled = false;
    });
    await renderOnce();
    for (const [o, visible, culled] of saved) { o.visible = visible; o.frustumCulled = culled; }
    for (const m of moduleList) m.warmup?.(false);
    atmosphere.refreshEnvironment();
    await renderOnce();
    if (renderer.isWebGPU && renderer.backend?.device?.queue?.onSubmittedWorkDone) {
      await renderer.backend.device.queue.onSubmittedWorkDone();
    }
  }

  await loader.stage('world');
  {
    const z = track.zOfS(state.sFront);
    consist.update(state.sFront, 0, state.speed);
    origin.update(z);
    streamer.setFocus(z);
    await waitForWorld(z);
    log(`world streamed in ${(performance.now() - started).toFixed(0)} ms`);
    cameraman.start(camContext(), isRealRoute ? 'cab' : 'drone', isRealRoute ? {} : OPENING);
    state.jumped = true;
    step(0);
    state.envDirty = true;
    step(1 / 60);
    await loader.stage('shaders');
    await warmUp();
    step(1 / 60);
  }
  log(`ready in ${(performance.now() - started).toFixed(0)} ms`);

  // ---------------------------------------------------------------- main loop
  const perf = { on: false, samples: [], cuts: 0, jumps: 0, drawCalls: 0, triangles: 0 };
  let gpuMs = 0;
  let last = performance.now();
  let lastCut = cameraman.cuts;
  const recent = [];

  function loop() {
    const now = performance.now();
    const interval = now - last;
    last = now;
    const dt = Math.min(interval / 1000, 1 / 20);
    const t0 = performance.now();
    step(state.manualDrive ? 0 : dt * state.timeScale);
    render();
    hud.update(now);
    const cpu = performance.now() - t0;
    if (renderer.isWebGPU && renderer.backend?.trackTimestamp) renderer.resolveTimestampsAsync('render').then((ms) => { if (ms) gpuMs = ms; });
    const sample = { interval, cpu, gpu: gpuMs, shot: cameraman.shotId, travelling: cameraman.travelling, at: now };
    recent.push(sample);
    if (recent.length > 120) recent.shift();
    if (perf.on) {
      if (cameraman.cuts !== lastCut) { perf.cuts++; sample.cut = true; }
      perf.samples.push(sample);
      perf.drawCalls = Math.max(perf.drawCalls, renderer.info.render.drawCalls);
      perf.triangles = Math.max(perf.triangles, renderer.info.render.triangles);
    }
    lastCut = cameraman.cuts;
  }

  const startLoop = () => { last = performance.now(); renderer.setAnimationLoop(loop); };

  function cycleTime() {
    const next = TIME_PRESETS.find((p) => p.t > tod.t + 0.06) ?? TIME_PRESETS[0];
    tod.set(next.t);
    state.envDirty = true;
    controls?.reveal(`시간대 · ${next.label}`, 2.2);
    return next.label;
  }
  function cycleWeather() {
    weatherIdx = (weatherIdx + 1) % WEATHER_PRESETS.length;
    state.envDirty = true;
    const wx = WEATHER_PRESETS[weatherIdx];
    precipitation.setMode(wx.id);
    controls?.reveal(`날씨 · ${wx.label}`, 2.2);
    return wx.label;
  }
  function setWeather(id) {
    const idx = WEATHER_PRESETS.findIndex((p) => p.id === id);
    if (idx < 0) return;
    weatherIdx = idx;
    state.envDirty = true;
    const wx = WEATHER_PRESETS[weatherIdx];
    precipitation.setMode(wx.id);
    controls?.reveal(`날씨 · ${wx.label}`, 2.2);
    return wx.label;
  }

  // ---------------------------------------------------------------- controls
  const audio = modules.audio;
  controls = createControls({
    element: canvas,
    hud: HUD,
    onGesture: () => audio.start?.(),
    onSelect: (id) => cameraman.select(camContext(), id),
    onCab: () => {
      const into = cameraman.targetId !== 'cab';
      cameraman.select(camContext(), into ? 'cab' : 'drone');
      return into;
    },
    onDirector: () => {
      const next = !cameraman.director;
      cameraman.setDirector(camContext(), next);
      quotes?.setDirector(cameraman.director);
    },
    onMute: () => audio.toggleMute?.() ?? false,
    onCycleTime: cycleTime,
    onCycleWeather: cycleWeather,
    onLook: (dx, dy) => cameraman.addLook(dx, dy),
    isDirector: () => cameraman.director,
    isInterior: () => cameraman.targetId === 'interior',
    isPhoto: () => hud.photo,
    onPhoto: () => hud.togglePhoto(),
    onLeavePhoto: () => hud.setPhoto(false),
  });
  const hud = createHud({
    enabled: HUD,
    world,
    topSpeed: MAX_SPEED,
    trainLength: consist.length,
    onGesture: () => audio.start?.(),
    onCycleTime: cycleTime,
    onSetTime: (t) => { tod.set(t); state.envDirty = true; },
    onCycleWeather: cycleWeather,
    onSetWeather: setWeather,
    onSelectShot: (id) => { cameraman.select(camContext(), id); quotes?.setDirector(false); controls.syncDirector(); },
    onToggleDirector: () => {
      cameraman.setDirector(camContext(), !cameraman.director);
      quotes?.setDirector(cameraman.director);
      controls.syncDirector();
    },
    onSetTrainType: (nextType) => {
      if (consist.trainType === nextType) return;
      consist.setTrainType(nextType);
      consist.update(state.sFront, state.time, state.speed, routeCtrl.dir);
      state.jumped = true;
      controls?.reveal(nextType === 'steam' ? '증기기관차 편성으로 전환' : '1호선 지하철 편성으로 전환', 2.2);
    },
    onSwitchRoute: (nextId) => {
      const u = new URL(location.href);
      if (nextId === 'scenic') u.searchParams.delete('route');
      else u.searchParams.set('route', nextId);
      location.href = u.toString();
    },
    onReverseRoute: () => {
      if (!isRealRoute || !routeCtrl.finished) return;
      routeCtrl.dir = -routeCtrl.dir;
      const sts = activeStations();
      state.sFront = sts[0].s;
      routeCtrl.targetIdx = 1;
      routeCtrl.dwelling = false;
      routeCtrl.finished = false;
      routeCtrl.visited = new Set([sts[0].id]);
      routeCtrl.announced = new Set();
      routeCtrl.cruiseSpeed = CRUISE;
      state.speed = 8;
      consist.update(state.sFront, state.time, state.speed, routeCtrl.dir);
      state.jumped = true;
      controls?.reveal(routeCtrl.dir === -1 ? '신길 → 용산 반대 방향 출발' : '용산 → 신길 운행 출발', 2.6);
    },
    read: () => {
      let routeStatus = null;
      if (isRealRoute) {
        const sts = activeStations();
        const st = sts[routeCtrl.targetIdx] || sts[sts.length - 1];
        const prev = sts[Math.max(0, routeCtrl.targetIdx - 1)];
        const dist = Math.max(0, (st.s - state.sFront) * routeCtrl.dir);
        const leg = Math.max(1, Math.abs(st.s - prev.s));
        const progress = routeCtrl.finished ? 1 : routeCtrl.dwelling ? 1 : clamp(1 - dist / leg, 0, 1);
        const distanceLabel = routeCtrl.finished
          ? '종착역 도착 완료'
          : routeCtrl.dwelling
            ? `정차 중 · ${Math.ceil(routeCtrl.dwellLeft)}초 후 출발`
            : dist < 40 ? `${st.name}역 진입 중`
              : dist < 995 ? `${Math.round(dist / 10) * 10} m`
                : `${(dist / 1000).toFixed(1)} km`;
        const stops = sts.map((s, idx) => ({
          name: s.name,
          state: idx < routeCtrl.targetIdx || routeCtrl.finished ? 'done' : idx === routeCtrl.targetIdx ? 'next' : '',
        }));
        routeStatus = {
          stationName: `${st.name} (${st.nameEn})`,
          distanceLabel,
          progress,
          stops,
          finished: routeCtrl.finished,
          dir: routeCtrl.dir,
          mapKey: `${routeCtrl.dir}|` + stops.map((s) => `${s.name}:${s.state}`).join('|'),
        };
      }
      return {
        t: tod.t, stars: tod.params.stars, sFront: state.sFront, speed: state.speed,
        valley: world.terrain.biomeAt(track.zOfS(state.sFront)).viaduct,
        weatherName: WEATHER_PRESETS[weatherIdx].label,
        routeStatus,
      };
    },
    inCab: () => cameraman.targetId === 'cab',
    currentShot: () => cameraman.targetId,
    currentWeather: () => WEATHER_PRESETS[weatherIdx].id,
    currentTrainType: () => consist.trainType,
    isDirector: () => cameraman.director,
    sound: {
      state() {
        const d = audio.debug?.();
        if (!d || d.unavailable) return 'none';
        if (d.muted) return 'off';
        return d.audio?.state === 'running' ? 'on' : 'waiting';   // browsers hold sound until a first click or key
      },
      toggle() {
        const d = audio.debug?.();
        if (!d) return;
        if (d.audio?.state === 'running') audio.toggleMute();
        else { audio.start(); if (d.muted) audio.toggleMute(); }
      },
    },
  });

  // ---------------------------------------------------------------- tool and capture API
  const percentile = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] ?? 0;
  const summarise = (samples) => {
    const iv = samples.map((s) => s.interval).sort((a, b) => a - b);
    const cpu = samples.map((s) => s.cpu).sort((a, b) => a - b);
    const gpu = samples.map((s) => s.gpu).sort((a, b) => a - b);
    const r = (v) => Math.round(v * 100) / 100;
    return {
      frames: samples.length, p50: r(percentile(iv, 0.5)), p95: r(percentile(iv, 0.95)), p99: r(percentile(iv, 0.99)),
      max: r(iv[iv.length - 1] ?? 0), over20: iv.filter((v) => v > 20).length, over34: iv.filter((v) => v > 34).length,
      cpu95: r(percentile(cpu, 0.95)), gpu50: r(percentile(gpu, 0.5)), gpu95: r(percentile(gpu, 0.95)),
    };
  };

  let composing = Promise.resolve();
  async function composeNow({ shot = 'drone', time = null, at = 0, speed = CRUISE, base = START_Z, from = null, fromZ = null, keepRunning = false, passOffset = 0, ...rigOptions }) {
    state.manualDrive = true;
    if (cameraman.director) cameraman.setDirector(camContext(), false);
    if (time !== null) tod.set(time);
    state.speed = speed;
    const spec = shots.list[shot];
    let s = track.sOfZ(base);
    const probe = { sFront: s, speed };
    if (fromZ !== null) s = track.sOfZ(fromZ);   // engine front at this world depth
    else if (from !== null) s = from;            // engine front at this arc length
    else if (!spec.fits(probe)) s = spec.place(probe) ?? s;
    let z = track.zOfS(s);
    streamer.setFocus(z);
    state.sFront = s;
    consist.update(s, state.time, speed);
    origin.update(z);
    await waitForWorld(z, 600, 1600);
    // The beside-the-rails camera takes its spot from where the train is when the shot is composed.
    const spot = shot === 'trackside' ? spec.spotFor(state.sFront, speed) : null;
    if (spot !== null && at === 'pass') at = (spot - state.sFront - 13) / speed + passOffset;
    cameraman.compose(camContext(), shot, rigOptions);
    if (at < 0) {
      // A long lead-in starts before the composed position: the camera has its spot, so the train goes back along the line.
      state.sFront += at * speed;
      at = 0;
      consist.update(state.sFront, state.time, speed);
      origin.update(track.zOfS(state.sFront));
      streamer.setFocus(track.zOfS(state.sFront));
      await waitForWorld(track.zOfS(state.sFront), 600, 1600);
    }
    state.jumped = true;
    step(0);
    for (let t = 0; t < at - 1e-6; t += 1 / 60) {
      step(1 / 60);
      if (!streamer.isReady(track.zOfS(state.sFront), 300, 700)) streamer.apply(4);
    }
    if (time !== null) { tod.set(time); step(0); }
    z = track.zOfS(state.sFront);
    await waitForWorld(z, 600, 1500);
    state.snapExposure = shot !== 'tunnel';
    state.envDirty = true;
    step(0);
    await nextFrame(); await nextFrame(); await nextFrame();
    state.manualDrive = false;
    state.timeScale = keepRunning ? 1 : 0;
    const passGap = spot === null ? null : Math.round((spot - state.sFront) * 10) / 10;   // metres the engine still has to run to the camera
    return { s: state.sFront, z, camera: cameraman.truePosition.toArray().map((v) => Math.round(v * 10) / 10), shot, passGap };
  }

  Object.assign(window.__ride, {
    compose(options = {}) {
      composing = composing.then(() => composeNow(options), () => composeNow(options));
      return composing;
    },
    setTime(t) { tod.set(t); state.envDirty = true; },
    setTimeScale(s) { state.timeScale = s; },
    setSpeed(v) { state.speed = clamp(v, 0, MAX_SPEED); },
    setShot(id) { state.timeScale = 1; cameraman.select(camContext(), id); },
    setDirector(on) { state.timeScale = 1; cameraman.setDirector(camContext(), on); controls.syncDirector(); },
    info: () => ({
      shot: cameraman.shotId, director: cameraman.director, travelling: cameraman.travelling, s: state.sFront,
      z: track.zOfS(state.sFront), speed: state.speed, tod: tod.t, camera: cameraman.truePosition.toArray(),
    }),
    stats: () => ({
      drawCalls: renderer.info.render.drawCalls, triangles: renderer.info.render.triangles,
      geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, gpuMs,
      fps: Math.round(1000 / (recent.reduce((a, s) => a + s.interval, 0) / Math.max(1, recent.length))),
    }),
    perfStart({ director = true } = {}) {
      perf.samples.length = 0; perf.cuts = 0; perf.drawCalls = 0; perf.triangles = 0;
      state.timeScale = 1;
      if (director) { cameraman.setDirector(camContext(), true); controls.syncDirector(); }
      perf.on = true;
    },
    perfPeek() {
      const mean = (key) => (recent.reduce((a, s) => a + s[key], 0) / Math.max(1, recent.length)).toFixed(2);
      return { fps: Math.round(1000 / mean('interval')), cpu: mean('cpu'), gpu: mean('gpu'), shot: cameraman.shotId, tod: tod.t.toFixed(2) };
    },
    perfStop() {
      perf.on = false;
      const samples = perf.samples.slice(2);
      const shotsSeen = {};
      for (const s of samples) (shotsSeen[s.shot] ||= []).push(s);
      const worst = samples.map((s, i) => ({ i, ms: Math.round(s.interval * 10) / 10, cpu: Math.round(s.cpu * 10) / 10, shot: s.shot, cut: !!s.cut }))
        .sort((a, b) => b.ms - a.ms).slice(0, 12);
      return {
        all: summarise(samples), shots: Object.fromEntries(Object.entries(shotsSeen).map(([k, v]) => [k, summarise(v)])),
        cuts: perf.cuts, jumps: perf.jumps, drawCalls: perf.drawCalls, triangles: perf.triangles, worst,
      };
    },
    modules, world, consist, scene, camera, renderer, post, atmosphere, lighting, tod, cameraman, streamer,
  });
  cameraman.on('jump', () => { if (perf.on) perf.jumps++; });
  // Frame-by-frame rendering of the film (tools/render-video.mjs); idle unless that tool asks for it.
  window.__ride.film = createFilm({
    renderer, post, world, camera, cameraman, streamer, modules, audio: modules.audio, state, frame, tod, step, render,
    compose: (options) => window.__ride.compose(options), resume: startLoop,
  });

  // The same hook the world-check script drives.
  const PRESETS = {
    hero: { shot: 'drone', time: 0.1, at: 1.2, ...OPENING },
    drone: { shot: 'drone', time: 0.12, at: 3, seed: 21, side: -1, base: 4350 },
    trackside: { shot: 'trackside', time: 0.12, at: 'pass', seed: 4, base: 1500 },
    bridge: { shot: 'bridge', time: 0.17, at: 3.5, seed: 3 },
    interior: { shot: 'interior', time: 0.14, at: 2.5, seed: 3, variant: 0, side: 1, bay: 3 },
    tunnel: { shot: 'tunnel', time: 0.12, at: 3.8, seed: 2 },
    // The opening again at sunset, a little lower, so the engine stands dark against the burning haze.
    sunset: { shot: 'drone', time: 0.36, at: 3, ...OPENING, lat0: 19.5, lat1: 18, up0: 3.5, up1: 3.2, fov: 34, place: [0.665, 0.5, 0.66, 0.51], base: START_Z },
    dusk: { shot: 'trackside', time: 0.7, at: 'pass', seed: 12, base: 4300 },
    'dusk-interior': { shot: 'interior', time: 0.74, at: 2.5, seed: 3, variant: 1, side: 1, bay: 3 },
    cab: { shot: 'cab', time: 0.12, at: 2, seed: 3 },
    'dusk-cab': { shot: 'cab', time: 0.72, at: 2, seed: 3 },
    motion: { shot: 'trackside', time: 0.12, at: 'pass', seed: 4, base: 1500 },
  };
  window.__ride.presets = PRESETS;
  Object.assign(window.__worldTaste, {
    cameras:['hero', 'drone', 'trackside', 'bridge', 'interior', 'tunnel', 'sunset', 'dusk', 'dusk-interior', 'cab', 'dusk-cab', 'motion'],
    setCamera: (name) => window.__ride.compose({ ...PRESETS[name] }),
    setTimeScale: (s) => { state.timeScale = s; },
  });

  window.__ride.loadTimes = loader.times;
  await loader.arrive();
  startLoop();
  await nextFrame();
  canvas.classList.add('shown');
  loader.reveal();
  hud.show();
  if (!renderer.isWebGPU && HUD) {
    const notice = document.createElement('div');
    notice.id = 'gl-compat-notice';
    notice.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:20;padding:8px 14px;border-radius:999px;background:rgba(15,18,24,0.82);border:1px solid rgba(255,214,140,0.35);color:#f3e9d2;font-size:12px;letter-spacing:0.01em;backdrop-filter:blur(8px);display:flex;align-items:center;gap:10px;pointer-events:auto;transition:opacity 0.5s ease;';
    notice.innerHTML = '<span>WebGPU 미지원 브라우저 감지 · <b>저사양 호환 모드(WebGL2)</b>로 자동 실행 중</span><button type="button" style="background:none;border:none;color:#d6b87a;cursor:pointer;font-size:12px;padding:0 2px;">✕</button>';
    const close = () => { notice.style.opacity = '0'; setTimeout(() => notice.remove(), 500); };
    notice.querySelector('button').addEventListener('click', close);
    document.body.appendChild(notice);
    setTimeout(close, 7000);
  }
  readyResolve({ ms: Math.round(performance.now() - started), webgpu: renderer.isWebGPU });

  const startCamera = params.get('cam');
  if (startCamera && PRESETS[startCamera]) window.__ride.compose({ ...PRESETS[startCamera], keepRunning: true });
  if (params.get('director') === '1') window.__ride.setDirector(true);
}

boot().catch((error) => { loader.remove(); readyReject(error); showFailure(error); });
