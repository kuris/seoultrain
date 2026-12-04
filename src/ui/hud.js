// The manual-mode HUD: the hour and the weather, the next station, the speed, photo mode and sound.
// It only reads the ride (through `read`) and sends intents back; it owns no game state of its own.
// Director mode hides it through body.director, and ?hud=0 never builds it, so recordings stay clean.

/** Clock time in minutes against time of day, following the sun: 11° at 18:23 down to -7.5° at 20:26. */
const CLOCK = [[0, 1103], [0.46, 1164], [0.6, 1184], [0.78, 1204], [1, 1226]];
const NIGHT_PACE = 0.26;   // clock minutes per second once the sky has settled into night, the pace of golden hour
const PLATFORM_HALF = 46;  // metres from a station's middle to either end of its platform
const SHORTEST_LEG = 1000; // the approach line never starts more than part full, even after a jump close to a station

/** `night` is the number of seconds the sky has been holding at its darkest; the clock carries on through them. */
export function clockAt(t, night = 0) {
  let i = 0;
  while (i < CLOCK.length - 2 && t > CLOCK[i + 1][0]) i++;
  const [t0, m0] = CLOCK[i], [t1, m1] = CLOCK[i + 1];
  const minutes = Math.floor(m0 + (m1 - m0) * Math.min(1, Math.max(0, (t - t0) / (t1 - t0))) + night * NIGHT_PACE) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

export function phaseAt(t, night = 0) {
  if (night > 90) return '야간 · Night';
  return t < 0.36 ? '노을 · Golden hour' : t < 0.56 ? '일몰 · Sunset' : t < 0.86 ? '황혼 · Dusk' : '여명 · Blue hour';
}

/**
 * Describes only what the sky and the haze are really showing; there is no weather simulation behind it.
 * The high cloud stays up all evening, and stars are only named once the sun is down and they can be seen.
 */
export function weatherAt(stars, valley, weatherName = null) {
  if (weatherName && weatherName !== '맑음') {
    if (stars >= 0.45) return `${weatherName}, 별빛`;
    if (stars >= 0.12) return `${weatherName}, 첫 별`;
    return weatherName;
  }
  if (stars >= 0.45) return '옅은 구름, 별빛';
  if (stars >= 0.12) return '옅은 구름, 첫 별';
  return valley > 0.35 ? '맑음, 한강변 안개' : '맑음, 옅은 구름';
}

export function distanceText(metres) {
  if (metres <= PLATFORM_HALF + 4) return '이번 역 통과 중';   // from the engine reaching the platform until the board moves on
  if (metres < 995) return `${Math.round(metres / 10) * 10} m`;
  return `${(metres / 1000).toFixed(1)} km`;
}

/**
 * The first station the train has not yet left: it stays on the board until the last coach has cleared the
 * platform. `trainLength` is in metres; distances are measured from the front of the engine.
 */
export function createStationFinder({ layout, terrain, track }, trainLength = 124) {
  const leftBehind = trainLength + PLATFORM_HALF;
  let current = null;
  let before = NaN;
  let reachedEnd = false;
  return function nextStation(sFront) {
    // Look again once the station is behind us, and whenever a camera move has carried the train somewhere else.
    if (!current || (!reachedEnd && current.s - sFront < -leftBehind) || !(Math.abs(sFront - before) < 150)) {
      reachedEnd = false;
      // The search starts behind the engine, so a station stays on the board while the train runs through it.
      let seg = layout.nextOfType('town', track.zOfS(sFront) - leftBehind - 700);
      while (seg) {
        const plan = terrain.features(seg).plan;
        const s = track.sOfZ(plan.station.zc);
        if (s - sFront >= -leftBehind) {
          current = { name: plan.name, s, leg: Math.max(SHORTEST_LEG, s - sFront) };
          break;
        }
        seg = layout.nextOfType('town', seg.zc + 1);
      }
      if (!seg) {
        // Past the terminal station on a finite route: keep showing the last station cleanly.
        const towns = layout.segments.filter((s) => s.type === 'town');
        const last = towns[towns.length - 1];
        if (last) {
          const plan = terrain.features(last).plan;
          const s = track.sOfZ(plan.station.zc);
          current = { name: plan.name, s, leg: SHORTEST_LEG };
          reachedEnd = true;
        }
      }
    }
    before = sFront;
    if (!current) return { name: '', distance: 0, progress: 1 };
    const distance = current.s - sFront;
    return { name: current.name, distance, progress: Math.min(1, Math.max(0, 1 - distance / current.leg)) };
  };
}

const ICONS = {
  photo: '<path d="M3.5 8.5h3.2l1.6-2.4h7.4l1.6 2.4h3.2v10h-17z"/><circle cx="12" cy="13.2" r="3.4"/>',
  on: '<path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z"/><path d="M15.2 9.2a4 4 0 0 1 0 5.6"/><path d="M17.6 6.8a7.4 7.4 0 0 1 0 10.4"/>',
  off: '<path d="M4 9.5h3.2L12 5.6v12.8l-4.8-3.9H4z"/><path d="M15.4 9.6l4.8 4.8"/><path d="M20.2 9.6l-4.8 4.8"/>',
  time: '<circle cx="12" cy="12" r="4.2"/><path d="M12 3.2v2.2M12 18.6v2.2M3.2 12h2.2M18.6 12h2.2M5.8 5.8l1.6 1.6M16.6 16.6l1.6 1.6M18.2 5.8l-1.6 1.6M7.4 16.6l-1.6 1.6"/>',
  weather: '<path d="M6.8 17.5h10.4a3.6 3.6 0 0 0 .4-7.18A5.2 5.2 0 0 0 7.4 8.6a4.1 4.1 0 0 0-.6 8.9z"/>',
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;

const MARKUP = `
  <section class="gl-sky" aria-label="Time and weather">
    <div class="gl-sky-row">
      <div class="gl-time"></div>
      <div class="gl-rule-v"></div>
      <div><div class="gl-caps gl-phase"></div><div class="gl-weather"></div></div>
    </div>
    <div class="gl-sky-slider"><input type="range" class="gl-time-slider" min="0" max="1" step="0.002" value="0.1" aria-label="시간대 슬라이더" /></div>
  </section>
  <section class="gl-station" aria-label="Next station">
    <div class="gl-caps gl-st-label">이번 역 · Next station</div>
    <div class="gl-name"></div>
    <div class="gl-approach"><i></i><b></b></div>
    <div class="gl-distance"></div>
    <div class="gl-routemap" aria-label="Route map"></div>
  </section>
  <section class="gl-speed" aria-label="Train speed">
    <div class="gl-reading"><span class="gl-kmh"></span><span class="gl-caps">km/h</span></div>
    <div class="gl-gauge"><i></i></div>
  </section>
  <nav class="gl-buttons">
    <button type="button" class="gl-photo" aria-label="사진 모드" data-tip="사진 모드 · H">${icon('photo')}</button>
    <button type="button" class="gl-sound"></button>
    <button type="button" class="gl-tod" aria-label="시간대 변경" data-tip="시간대 · T">${icon('time')}</button>
    <button type="button" class="gl-wx" aria-label="날씨 변경" data-tip="날씨 · F">${icon('weather')}</button>
    <button type="button" class="gl-cam gl-wbtn" data-wx="clear" data-tip="맑음">맑음</button>
    <button type="button" class="gl-cam gl-wbtn" data-wx="rain" data-tip="비">비</button>
    <button type="button" class="gl-cam gl-wbtn" data-wx="wind" data-tip="바람">바람</button>
    <button type="button" class="gl-cam gl-wbtn" data-wx="storm" data-tip="폭풍우">폭풍우</button>
    <button type="button" class="gl-cam gl-wbtn" data-wx="thunder" data-tip="뇌우·번개">뇌우·번개</button>
    <button type="button" class="gl-cam gl-wbtn" data-wx="snow" data-tip="눈">눈</button>
    <span class="gl-sep" aria-hidden="true"></span>
    <button type="button" class="gl-cam" data-shot="drone" data-tip="드론 뷰 · 1">1 드론</button>
    <button type="button" class="gl-cam" data-shot="trackside" data-tip="선로변 · 2">2 선로</button>
    <button type="button" class="gl-cam" data-shot="bridge" data-tip="한강철교 · 3">3 철교</button>
    <button type="button" class="gl-cam" data-shot="interior" data-tip="객실 창가 · 4 (WASD/방향키 이동)">4 객실</button>
    <button type="button" class="gl-cam" data-shot="tunnel" data-tip="터널 출구 · 5">5 터널</button>
    <button type="button" class="gl-cam" data-shot="cab" data-tip="운전실 · C">C 운전실</button>
    <button type="button" class="gl-cam gl-dir" data-tip="감독 모드 · D">D 감독</button>
    <span class="gl-sep" aria-hidden="true"></span>
    <button type="button" class="gl-cam gl-train-btn" data-train="steam" data-tip="원래 증기기관차 편성으로 운행 중 전환">증기기관차</button>
    <button type="button" class="gl-cam gl-train-btn" data-train="emu" data-tip="서울 1호선 전동차 편성으로 운행 중 전환">지하철</button>
    <span class="gl-sep" aria-hidden="true"></span>
    <button type="button" class="gl-cam gl-route-btn" data-tip="노선 전환">1호선 용산→신길</button>
    <button type="button" class="gl-cam gl-reverse-btn" disabled data-tip="종착역 도착 후 반대 방향 운행">반대 방향 운행</button>
  </nav>`;

export function createHud({ enabled, world, read, inCab, currentShot, currentWeather, currentTrainType, isDirector, topSpeed, trainLength, sound, onGesture, onCycleTime, onSetTime, onCycleWeather, onSetWeather, onSelectShot, onToggleDirector, onSetTrainType, onSwitchRoute, onReverseRoute }) {
  if (!enabled) return { update() {}, show() {}, setPhoto() {}, togglePhoto() {}, get photo() { return false; } };

  // The way into the cab and out again. It stands apart from the rest of the HUD, which waits a moment
  // before it fades in: this one is there from the first frame.
  const cabKey = document.createElement('div');
  cabKey.id = 'gl-cabkey';
  cabKey.innerHTML = '<kbd>C</kbd><span></span>';
  document.body.appendChild(cabKey);
  const cabWords = cabKey.querySelector('span');
  let cabShown = null;
  function syncCabKey() {
    const inside = inCab();
    if (inside === cabShown) return;
    cabShown = inside;
    cabWords.textContent = inside ? '외부 시점' : '운전실';
  }
  syncCabKey();

  const root = document.createElement('div');
  root.id = 'gl-hud';
  root.innerHTML = MARKUP;
  document.body.appendChild(root);
  const toast = document.createElement('div');
  toast.id = 'gl-toast';
  toast.textContent = matchMedia('(pointer: coarse)').matches
    ? 'Photo mode  ·  tap to bring the controls back' : 'Photo mode  ·  click, H or Esc brings the controls back';
  document.body.appendChild(toast);

  const $ = (selector) => root.querySelector(selector);
  const el = {
    time: $('.gl-time'), phase: $('.gl-phase'), weather: $('.gl-weather'), stLabel: $('.gl-st-label'), name: $('.gl-name'), distance: $('.gl-distance'),
    approach: $('.gl-approach'), routemap: $('.gl-routemap'), kmh: $('.gl-kmh'), gauge: $('.gl-gauge'), photo: $('.gl-photo'), sound: $('.gl-sound'),
    tod: $('.gl-tod'), wx: $('.gl-wx'), sky: $('.gl-sky'), timeSlider: $('.gl-time-slider'), dir: $('.gl-dir'), routeBtn: $('.gl-route-btn'), reverseBtn: $('.gl-reverse-btn'),
  };
  const camButtons = [...root.querySelectorAll('.gl-cam[data-shot]')];
  const wxButtons = [...root.querySelectorAll('.gl-wbtn[data-wx]')];
  const trainButtons = [...root.querySelectorAll('.gl-train-btn[data-train]')];
  const nextStation = createStationFinder(world, trainLength);
  const shown = new Map();
  /** Touch the page only when a value really changes. */
  const put = (key, value, apply) => {
    if (shown.get(key) === value) return;
    shown.set(key, value);
    apply(value);
  };
  const text = (key, value) => put(key, value, (v) => { el[key].textContent = v; });

  let last = -Infinity;
  let photo = false;
  let toastTimer = 0, idleTimer = 0, dawnTimer = 0;
  let nightSince = null, lastT = null;

  function syncSound() {
    const state = sound.state();   // 'on' | 'off' | 'waiting' (no click yet) | 'none'
    put('soundState', state, () => {
      const tip = { on: 'Sound on · M', off: 'Sound off · M', waiting: 'Turn sound on · M', none: 'Sound is not available' }[state];
      el.sound.innerHTML = icon(state === 'on' ? 'on' : 'off');
      el.sound.dataset.tip = tip;
      el.sound.setAttribute('aria-label', tip.split(' · ')[0]);
      el.sound.setAttribute('aria-pressed', String(state === 'on'));
      el.sound.disabled = state === 'none';
    });
  }

  /** The sky stops changing once it is fully dark, but time does not: count the seconds it has held there. */
  function nightSeconds(t, now) {
    if (t < 0.999) { nightSince = null; return 0; }
    nightSince ??= now;
    return (now - nightSince) / 1000;
  }

  function refresh(now = performance.now()) {
    const ride = read();
    // A new day starts in the dark of a tunnel: let the clock fade out and back rather than snap back two hours.
    if (lastT !== null && ride.t < lastT - 0.5) {
      el.sky.classList.add('gl-dawn');
      clearTimeout(dawnTimer);
      dawnTimer = setTimeout(() => el.sky.classList.remove('gl-dawn'), 900);
    }
    lastT = ride.t;
    const night = nightSeconds(ride.t, now);
    const phase = phaseAt(ride.t, night);
    const weather = weatherAt(ride.stars, ride.valley, ride.weatherName);
    text('time', clockAt(ride.t, night));
    text('phase', phase);
    text('weather', weather);
    put('todTip', phase, (v) => { el.tod.dataset.tip = `시간대: ${v} · T`; });
    put('wxTip', ride.weatherName || '맑음', (v) => { el.wx.dataset.tip = `날씨: ${v} · F`; });
    if (!draggingTime) el.timeSlider.value = String(ride.t);
    const isReal = world.route?.mode === 'real-route';
    if (isReal && ride.routeStatus) {
      text('stLabel', world.route.name);
      text('name', ride.routeStatus.stationName);
      text('distance', ride.routeStatus.distanceLabel);
      put('progress', ride.routeStatus.progress.toFixed(3), (v) => el.approach.style.setProperty('--at', v));
      put('routeMapKey', ride.routeStatus.mapKey, () => {
        el.routemap.classList.add('show');
        el.routemap.innerHTML = ride.routeStatus.stops.map((st, idx) =>
          `${idx > 0 ? '<span class="seg"></span>' : ''}<span class="stop ${st.state}"><i></i>${st.name}</span>`
        ).join('');
      });
      const fin = !!ride.routeStatus.finished;
      el.reverseBtn.classList.add('show');
      el.reverseBtn.disabled = !fin;
      el.reverseBtn.classList.toggle('ready', fin);
      const revLabel = ride.routeStatus.dir === -1 ? '용산→신길 운행' : '신길→용산 반대운행';
      if (el.reverseBtn.textContent !== revLabel) el.reverseBtn.textContent = revLabel;
      el.reverseBtn.dataset.tip = fin ? '클릭하여 반대 방향으로 회차 운행' : '종착역 도착 후 활성화됩니다';
    } else {
      const station = nextStation(ride.sFront);
      text('name', station.name);
      text('distance', distanceText(station.distance));
      put('progress', station.progress.toFixed(3), (v) => el.approach.style.setProperty('--at', v));
    }
    const kmh = Math.round(ride.speed * 3.6);
    text('kmh', String(kmh));
    put('gauge', (ride.speed / topSpeed).toFixed(3), (v) => el.gauge.style.setProperty('--at', v));
    syncSound();
  }

  function wake() {
    document.body.classList.remove('gl-idle');
    clearTimeout(idleTimer);
    if (photo) idleTimer = setTimeout(() => document.body.classList.add('gl-idle'), 1600);
  }

  function setPhoto(on) {
    if (photo === on) return;
    photo = on;
    document.body.classList.toggle('photo', on);
    clearTimeout(toastTimer);
    toast.classList.toggle('show', on);
    if (on) toastTimer = setTimeout(() => toast.classList.remove('show'), 2400);
    else last = -Infinity;
    wake();
  }
  addEventListener('pointermove', () => { if (photo) wake(); });

  // A button press is not a drag on the scene, and a focused button must not swallow the ride's keys.
  const press = (button, act) => {
    button.addEventListener('pointerdown', (e) => e.stopPropagation());
    button.addEventListener('click', (e) => {
      act();
      if (e.detail > 0) button.blur();
    });
  };
  let draggingTime = false;
  el.timeSlider.addEventListener('pointerdown', (e) => { e.stopPropagation(); draggingTime = true; onGesture(); });
  addEventListener('pointerup', () => { draggingTime = false; });
  el.timeSlider.addEventListener('input', () => {
    onGesture();
    onSetTime?.(Number(el.timeSlider.value));
    refresh();
  });
  press(el.photo, () => { onGesture(); setPhoto(true); });
  press(el.sound, () => { sound.toggle(); syncSound(); });
  press(el.tod, () => { onGesture(); onCycleTime?.(); refresh(); });
  press(el.wx, () => { onGesture(); onCycleWeather?.(); refresh(); });
  for (const btn of wxButtons) {
    press(btn, () => { onGesture(); onSetWeather?.(btn.dataset.wx); refresh(); syncCams(); });
  }
  for (const btn of camButtons) {
    press(btn, () => { onGesture(); onSelectShot?.(btn.dataset.shot); syncCams(); });
  }
  press(el.dir, () => { onGesture(); onToggleDirector?.(); syncCams(); });
  for (const btn of trainButtons) {
    press(btn, () => { onGesture(); onSetTrainType?.(btn.dataset.train); syncCams(); });
  }
  const isRealRoute = world.route?.mode === 'real-route';
  el.routeBtn.classList.toggle('real', isRealRoute);
  el.routeBtn.textContent = isRealRoute ? '한강선 무한 모드' : '1호선 용산→신길';
  el.routeBtn.dataset.tip = isRealRoute ? '기존 한강선 무한 주행으로 전환' : '실제 1호선(용산→노량진→대방→신길) 주행';
  press(el.routeBtn, () => { onGesture(); onSwitchRoute?.(isRealRoute ? 'scenic' : 'line1-yongsan-singil'); });
  press(el.reverseBtn, () => { onGesture(); onReverseRoute?.(); refresh(); });

  function syncCams() {
    const active = currentShot?.() || '';
    const dir = !!isDirector?.();
    for (const btn of camButtons) {
      const on = !dir && btn.dataset.shot === active;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    el.dir.classList.toggle('active', dir);
    el.dir.setAttribute('aria-pressed', String(dir));
    const wxId = currentWeather?.() || 'clear';
    for (const btn of wxButtons) {
      const on = btn.dataset.wx === wxId;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
    const tType = currentTrainType?.() || 'emu';
    for (const btn of trainButtons) {
      const on = btn.dataset.train === tType;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    }
  }

  return {
    update(now) {
      syncCabKey();   // every frame, so that it answers the key at once
      syncCams();
      // Nothing is on screen in director or photo mode, so nothing is worked out.
      if (photo || now - last < 100 || document.body.classList.contains('director')) return;
      last = now;
      refresh(now);
    },
    /** Fades in after the opening frame has had a moment to itself. */
    show(delay = 2200) {
      refresh();
      setTimeout(() => root.classList.add('show'), delay);
    },
    setPhoto,
    togglePhoto() { setPhoto(!photo); },
    get photo() { return photo; },
  };
}
