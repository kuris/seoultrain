// Keyboard, mouse, touch, mobile virtual joystick, and the short on-screen label. Director mode and ?hud=0 show nothing at all.
const HINT = 'C 운전실 · D 감독 모드 · 1–5 카메라 · WASD/방향키 가감속·이동 · T 시간대 · F 날씨 · H 사진 · M 소리 · ? 도움말';
const SHOT_KEYS = { Digit1: 'drone', Digit2: 'trackside', Digit3: 'bridge', Digit4: 'interior', Digit5: 'tunnel' };
const SHOT_NAMES = { drone: '1  드론 뷰', trackside: '2  선로변', bridge: '3  한강철교', interior: '4  객실 창가', tunnel: '5  터널 출구' };
const MOVE_KEYS = new Set(['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
const CLICK_SLOP = 6;   // pixels a press may wander and still count as a click or a tap

export function createControls({ element, hud, onGesture, onSelect, onCab, onDirector, onMute, onCycleTime, onCycleWeather, onLook, isDirector, isInterior, isPhoto, onPhoto, onLeavePhoto }) {
  const held = new Set();
  let dragging = false;
  let dragged = 0;
  let pressedAt = null;
  let hintTimer = 0;

  // Mobile / touch virtual joystick for interior movement
  const isTouchDevice = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  const joy = document.createElement('div');
  joy.id = 'gl-joystick';
  joy.setAttribute('aria-label', '객실 이동 조이스틱');
  joy.innerHTML = '<div class="gl-joy-knob"></div>';
  if (hud) document.body.appendChild(joy);
  const joyKnob = joy.querySelector('.gl-joy-knob');
  const joyMove = { forward: 0, right: 0 };
  let joyPointerId = null;
  const JOY_MAX_R = 38;

  function resetJoystick() {
    joyPointerId = null;
    joyMove.forward = 0;
    joyMove.right = 0;
    joyKnob.style.transform = 'translate(0px, 0px)';
  }

  function updateJoystick(clientX, clientY) {
    const rect = joy.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > JOY_MAX_R) {
      dx = (dx / dist) * JOY_MAX_R;
      dy = (dy / dist) * JOY_MAX_R;
    }
    joyKnob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    const nx = dx / JOY_MAX_R;
    const ny = -dy / JOY_MAX_R;
    joyMove.right = Math.abs(nx) < 0.12 ? 0 : nx;
    joyMove.forward = Math.abs(ny) < 0.12 ? 0 : ny;
  }

  joy.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    onGesture();
    joyPointerId = e.pointerId;
    joy.setPointerCapture?.(e.pointerId);
    updateJoystick(e.clientX, e.clientY);
  });
  joy.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.stopPropagation();
    updateJoystick(e.clientX, e.clientY);
  });
  joy.addEventListener('pointerup', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.stopPropagation();
    resetJoystick();
  });
  joy.addEventListener('pointercancel', (e) => {
    if (e.pointerId !== joyPointerId) return;
    resetJoystick();
  });

  function syncMoveUI() {
    if (!hud) return;
    const showJoy = isTouchDevice && !isDirector() && !isPhoto?.();
    joy.classList.toggle('show', showJoy);
    joy.setAttribute('aria-label', isInterior?.() ? '객실 이동 조이스틱' : '열차 가감속 조이스틱');
    if (!showJoy && joyPointerId !== null) resetJoystick();
  }

  const root = document.createElement('div');
  root.id = 'hud';
  root.innerHTML = '<div class="label"></div><div class="hint"></div>';
  if (hud) document.body.appendChild(root);
  const label = root.querySelector('.label');
  const hint = root.querySelector('.hint');
  hint.textContent = HINT;

  /** A camera's name for a moment; the list of keys only when asked for (and once when the ride starts). */
  function reveal(text, seconds = 3, keys = false) {
    if (!hud || isDirector() || isPhoto?.()) return;
    label.textContent = text;
    root.classList.toggle('keys', keys);
    root.classList.add('show');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => root.classList.remove('show'), seconds * 1000);
  }

  function syncDirector() {
    const on = isDirector();
    document.body.classList.toggle('director', on);
    if (on) {
      root.classList.remove('show');
      if (document.pointerLockElement) document.exitPointerLock();
    }
    syncMoveUI();
  }

  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    onGesture();
    const interior = !!isInterior?.();
    if (interior && MOVE_KEYS.has(e.code)) {
      if (e.code.startsWith('Arrow')) e.preventDefault();
      held.add(e.code);
      return;
    }
    if (e.code === 'KeyW' || e.code === 'KeyS' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      if (e.code.startsWith('Arrow')) e.preventDefault();
      held.add(e.code);
      return;
    }
    if (e.repeat) return;
    // C goes into the driver's cab, and from the cab back out to the drone. `onCab` says where it is headed.
    if (e.code === 'KeyC') { onLeavePhoto?.(); const into = onCab(); syncDirector(); reveal(into ? '운전실' : SHOT_NAMES.drone); }
    else if (e.code === 'KeyD') { onLeavePhoto?.(); onDirector(); syncDirector(); if (!isDirector()) reveal('수동 모드'); }
    else if (e.code === 'KeyH') { if (!isDirector()) { root.classList.remove('show'); onPhoto?.(); } }
    else if (e.code === 'Escape') onLeavePhoto?.();
    else if (e.key === '?') reveal('조작법', 6, true);
    else if (e.code === 'KeyM') { const muted = onMute(); reveal(muted ? '소리 끔' : '소리 켬', 2); }
    else if (e.code === 'KeyT') { const label = onCycleTime?.(); if (label) reveal(`시간대 · ${label}`, 2.2); }
    else if (e.code === 'KeyF') { const label = onCycleWeather?.(); if (label) reveal(`날씨 · ${label}`, 2.2); }
    else if (SHOT_KEYS[e.code]) { onSelect(SHOT_KEYS[e.code]); syncDirector(); reveal(SHOT_NAMES[SHOT_KEYS[e.code]]); }
  });
  addEventListener('keyup', (e) => held.delete(e.code));
  addEventListener('blur', () => { held.clear(); dragging = false; resetJoystick(); });

  element.addEventListener('pointerdown', (e) => {
    onGesture();
    if (e.button !== 0) return;
    dragging = true; dragged = 0;
    pressedAt = { x: e.clientX, y: e.clientY };
  });
  addEventListener('pointerup', (e) => {
    if (dragging && dragged < CLICK_SLOP) {
      if (isDirector()) {
        onDirector();
        syncDirector();
        reveal('수동 모드');
      } else if (isPhoto?.()) {
        onLeavePhoto?.();
      } else if (e.pointerType !== 'touch' && !document.pointerLockElement) {
        element.requestPointerLock?.();
      }
    }
    dragging = false;
  });
  addEventListener('pointercancel', () => { dragging = false; });
  addEventListener('pointermove', (e) => {
    if (e.pointerId === joyPointerId) return;
    const locked = document.pointerLockElement === element;
    if (!dragging && !locked) return;
    if (dragging && pressedAt) dragged = Math.max(dragged, Math.hypot(e.clientX - pressedAt.x, e.clientY - pressedAt.y));
    if (locked) dragged += Math.abs(e.movementX) + Math.abs(e.movementY);
    onLook(e.movementX * 0.0023, e.movementY * 0.0021);
  });
  // The browser keeps the first Esc of a captured mouse to itself, so letting go must also leave photo mode.
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && isPhoto?.()) onLeavePhoto?.(); });

  if (hud) setTimeout(() => reveal('수동 모드', 7, true), 1400);

  return {
    /** -1..1 throttle from W/S, Up/Down arrows, and mobile joystick Y-axis (disabled in interior view). */
    get throttle() {
      if (isInterior?.()) return 0;
      const kt = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
      return Math.max(-1, Math.min(1, kt + joyMove.forward));
    },
    /** Interior walking axes from WASD, arrow keys, and mobile virtual joystick. */
    get move() {
      const kf = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
      const kr = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
      return {
        forward: Math.max(-1, Math.min(1, kf + joyMove.forward)),
        right: Math.max(-1, Math.min(1, kr + joyMove.right)),
      };
    },
    reveal,
    syncDirector,
    syncMoveUI,
  };
}
