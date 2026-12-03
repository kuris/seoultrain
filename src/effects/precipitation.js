// Screen-space precipitation & weather overlay (비 · 바람 · 폭풍우 · 눈):
// - Immediately renders when selected via setMode(mode) + update(frame).
// - In interior / cab views:
//   - rain: dense vibrating micro-droplets + streaming diagonal water rivulets + beaded trails
//   - wind: fast horizontal/diagonal wind streaks & whipping mist/leaves across the glass
//   - storm: torrential downpour on glass + thick water streams + periodic lightning flashes
//   - snow: window frost crystals + dense fast-rushing snow streaks
// - In exterior views: full-scene rain streaks, wind gusts, storm + lightning, and drifting snow.

import * as THREE from 'three/webgpu';
import { CAMERA_COACH, COACH } from '../train/consist.js';

export function createPrecipitation({ consist } = {}) {
  const canvas = document.createElement('canvas');
  canvas.id = 'gl-precip';
  canvas.className = 'shown';
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:1;opacity:1;display:none;';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  let width = 0;
  let height = 0;
  let dpr = 1;
  let mode = 'clear'; // 'clear' | 'cloudy' | 'misty' | 'overcast' | 'wind' | 'rain' | 'storm' | 'snow'
  let time = 0;
  let lightning = 0;
  let nextFlash = 2.5;
  let lastWindSign = -1;
  let lastFrame = { dt: 1 / 60, speed: 18, interior: false, shotId: 'drone', tunnelFactor: 0, trainInTunnel: false, params: { lamps: 0 } };

  const microDrops = [];
  const movingDrops = [];
  const trailDrops = [];
  const extRain = [];
  const snowFlakes = [];
  const windStreaks = [];

  function initParticles() {
    microDrops.length = 0;
    movingDrops.length = 0;
    trailDrops.length = 0;
    extRain.length = 0;
    snowFlakes.length = 0;
    windStreaks.length = 0;

    const areaScale = Math.min(1.6, Math.max(0.75, (window.innerWidth * window.innerHeight) / (1280 * 720)));
    const microCount = Math.round(2400 * areaScale);
    const movingCount = Math.round(240 * areaScale);
    const extRainCount = Math.round(340 * areaScale);
    const snowCount = Math.round(420 * areaScale);
    const windCount = Math.round(140 * areaScale);

    for (let i = 0; i < microCount; i++) {
      microDrops.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: (Math.random() * 1.7 + 0.6) * dpr,
        phase: Math.random() * Math.PI * 2,
      });
    }

    for (let i = 0; i < movingCount; i++) {
      const big = Math.random() < 0.4;
      movingDrops.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: (big ? Math.random() * 2.5 + 2.3 : Math.random() * 1.6 + 1.3) * dpr,
        speedMul: (big ? 1.2 : 0.8) + Math.random() * 0.7,
        tail: (big ? Math.random() * 85 + 60 : Math.random() * 48 + 26) * dpr,
        wobble: Math.random() * Math.PI * 2,
      });
    }

    for (let i = 0; i < extRainCount; i++) {
      const depth = 0.35 + Math.random() * 0.65;
      extRain.push({
        x: Math.random() * width,
        y: Math.random() * height,
        depth,
        len: (22 + Math.random() * 32) * depth * dpr,
        speed: (18 + Math.random() * 14) * depth * dpr,
        alpha: 0.2 + depth * 0.3,
      });
    }

    for (let i = 0; i < snowCount; i++) {
      const depth = 0.3 + Math.random() * 0.7;
      snowFlakes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        depth,
        r: (1.6 + Math.random() * 3.0) * depth * dpr,
        vy: (1.6 + Math.random() * 2.1) * depth * dpr,
        phase: Math.random() * Math.PI * 2,
        sway: (0.7 + Math.random() * 1.2) * dpr,
        alpha: 0.45 + depth * 0.5,
      });
    }

    for (let i = 0; i < windCount; i++) {
      const depth = 0.3 + Math.random() * 0.7;
      windStreaks.push({
        x: Math.random() * width,
        y: Math.random() * height,
        depth,
        len: (60 + Math.random() * 140) * depth * dpr,
        speed: (16 + Math.random() * 18) * depth * dpr,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.14 + depth * 0.24,
      });
    }
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = Math.max(1, Math.floor(window.innerWidth * dpr));
    height = Math.max(1, Math.floor(window.innerHeight * dpr));
    canvas.width = width;
    canvas.height = height;
    initParticles();
  }
  window.addEventListener('resize', resize);
  resize();

  function drawWindowRain(dt, speed, inTunnel, lamps, isStorm = false) {
    // Misty wet glass film
    const filmAlpha = isStorm ? (lamps > 0.4 ? 0.09 : 0.11) : (lamps > 0.4 ? 0.065 : 0.08);
    ctx.fillStyle = lamps > 0.4 ? `rgba(120, 138, 160, ${filmAlpha})` : `rgba(202, 210, 208, ${filmAlpha})`;
    ctx.fillRect(0, 0, width, height);

    const vib = Math.min(2.0, (isStorm ? 0.55 : 0.28) + speed / 16);
    const microLimit = isStorm ? microDrops.length : Math.floor(microDrops.length * 0.85);
    for (let i = 0; i < microLimit; i++) {
      const d = microDrops[i];
      const x = d.x + Math.sin(time * 22 + d.phase) * 0.6 * vib * dpr;
      const y = d.y + Math.cos(time * 25 + d.phase) * 0.5 * vib * dpr;

      ctx.beginPath();
      ctx.arc(x, y, d.r, 0, Math.PI * 2);
      ctx.fillStyle = isStorm ? 'rgba(10, 14, 15, 0.54)' : 'rgba(12, 16, 15, 0.48)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x - d.r * 0.26, y + d.r * 0.26, d.r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(248, 252, 250, 0.82)';
      ctx.fill();
    }

    const speedRatio = Math.min(2.6, speed / 14) * (isStorm ? 1.45 : 1.0);
    const stepScale = dt * 60;
    const activeMoving = isStorm ? movingDrops.length : Math.floor(movingDrops.length * 0.8);

    // Direction & speed-dependent velocity:
    // - Slow/stopped: gravity dominates -> flows top-to-bottom (vx ≈ 0, vy > 0)
    // - Fast: relative wind opposite train's screen-space travel direction -> diagonal streak
    const windSign = lastWindSign; // -1 (wind blows left) .. +1 (wind blows right)
    const windMag = (speed < 0.8 ? 0 : speedRatio * 10.5) * (isStorm ? 1.25 : 1.0);
    const gravMag = 3.2 + (isStorm ? 1.6 : 0);

    for (let i = 0; i < activeMoving; i++) {
      const m = movingDrops[i];
      const vxBase = windSign * windMag * m.speedMul;
      const vyBase = gravMag * (0.75 + 0.5 * m.speedMul);
      const dropAngle = Math.atan2(vyBase, vxBase);

      if (!inTunnel) {
        const wobble = Math.sin(time * 8 + m.wobble) * 0.45 * dpr;
        m.x += (vxBase * stepScale * dpr) + (speed < 1.5 ? wobble * 0.5 : 0);
        m.y += (vyBase * stepScale * dpr) + (speed >= 1.5 ? wobble : 0);

        if (Math.random() < (isStorm ? 0.45 : 0.32) && trailDrops.length < 380) {
          trailDrops.push({
            x: m.x + (Math.random() - 0.5) * m.r * 0.8,
            y: m.y + (Math.random() - 0.5) * m.r * 0.8,
            r: Math.max(0.75 * dpr, m.r * (0.28 + Math.random() * 0.28)),
            life: 1.0,
          });
        }
        if (m.x < -150 * dpr || m.x > width + 150 * dpr || m.y > height + 90 * dpr) {
          if (Math.abs(vxBase) < 1.2) {
            m.x = Math.random() * width;
            m.y = -25 * dpr;
          } else if (Math.random() < 0.55) {
            m.x = vxBase < 0 ? width + Math.random() * 120 * dpr : -Math.random() * 120 * dpr;
            m.y = Math.random() * height;
          } else {
            m.x = Math.random() * width;
            m.y = -25 * dpr;
          }
        }
      }

      const tailLen = m.tail * (0.45 + 0.85 * Math.hypot(vxBase, vyBase) / 10);
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(dropAngle);

      // Trail extends backward (-x) behind the drop's direction of motion
      const grad = ctx.createLinearGradient(0, 0, -tailLen, 0);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.78)');
      grad.addColorStop(0.25, 'rgba(20, 26, 25, 0.4)');
      grad.addColorStop(0.7, 'rgba(220, 228, 226, 0.2)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

      ctx.beginPath();
      ctx.ellipse(-tailLen * 0.42, 0, tailLen * 0.58, m.r * 0.65, 0, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, m.r * 0.12);
      ctx.lineTo(-tailLen * 0.85, 0);
      ctx.strokeStyle = 'rgba(245, 250, 248, 0.38)';
      ctx.lineWidth = Math.max(1, m.r * 0.34);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, m.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 20, 18, 0.6)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(-m.r * 0.28, -m.r * 0.22, m.r * 0.52, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(252, 255, 254, 0.92)';
      ctx.fill();

      ctx.restore();
    }

    for (let i = trailDrops.length - 1; i >= 0; i--) {
      const td = trailDrops[i];
      td.life -= dt * 0.75;
      if (td.life <= 0) {
        trailDrops.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.arc(td.x, td.y, td.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(14, 18, 17, ${0.45 * td.life})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(td.x - td.r * 0.25, td.y + td.r * 0.25, td.r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(248, 252, 250, ${0.76 * td.life})`;
      ctx.fill();
    }
  }

  function drawExteriorRain(dt, speed, inTunnel, lamps, isStorm = false) {
    if (inTunnel) return;
    const stepScale = dt * 60;
    const slant = (isStorm ? -0.36 : -0.22) - Math.min(0.45, speed / 55);
    const cosA = Math.cos(slant);
    const sinA = Math.sin(slant);
    ctx.lineCap = 'round';

    const count = isStorm ? extRain.length : Math.floor(extRain.length * 0.78);
    for (let i = 0; i < count; i++) {
      const r = extRain[i];
      const v = (r.speed * (isStorm ? 1.45 : 1.0) + speed * 0.38 * r.depth * dpr) * stepScale;
      r.x += sinA * v;
      r.y += cosA * v;
      if (r.y > height + 40 * dpr || r.x < -50 * dpr || r.x > width + 50 * dpr) {
        r.x = Math.random() * (width + 180 * dpr) - 50 * dpr;
        r.y = -30 * dpr - Math.random() * 60 * dpr;
      }
      const alpha = Math.min(0.75, r.alpha * (isStorm ? 1.35 : 1.0));
      ctx.strokeStyle = lamps > 0.4
        ? `rgba(210, 224, 242, ${alpha * 0.88})`
        : `rgba(232, 238, 244, ${alpha})`;
      ctx.lineWidth = (isStorm ? 1.2 + r.depth * 1.2 : 0.9 + r.depth * 1.0) * dpr;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - sinA * r.len * (isStorm ? 1.35 : 1.0), r.y - cosA * r.len * (isStorm ? 1.35 : 1.0));
      ctx.stroke();
    }
  }

  function drawWind(dt, speed, interior, inTunnel, lamps) {
    if (inTunnel) return;
    const stepScale = dt * 60;
    const boost = 1 + Math.min(1.6, speed / 18);
    const dirSign = interior && Math.abs(lastWindSign) > 0.15 ? Math.sign(lastWindSign) : -1;
    ctx.lineCap = 'round';

    if (interior) {
      ctx.fillStyle = lamps > 0.4 ? 'rgba(170, 184, 200, 0.035)' : 'rgba(220, 228, 225, 0.04)';
      ctx.fillRect(0, 0, width, height);
    }

    for (let i = 0; i < windStreaks.length; i++) {
      const w = windStreaks[i];
      const vx = dirSign * w.speed * boost * stepScale;
      const vy = (Math.sin(time * 2.8 + w.phase) * 1.8 + 0.9) * w.depth * stepScale * dpr;
      w.x += vx;
      w.y += vy;
      if (w.x < -w.len - 40 * dpr || w.x > width + w.len + 40 * dpr || w.y > height + 40 * dpr) {
        w.x = dirSign < 0 ? width + Math.random() * 140 * dpr : -w.len - Math.random() * 140 * dpr;
        w.y = Math.random() * height;
      }
      const tailX = w.x - dirSign * w.len;
      const grad = ctx.createLinearGradient(w.x, w.y, tailX, w.y - vy * 2);
      grad.addColorStop(0, 'rgba(240, 246, 250, 0)');
      grad.addColorStop(0.5, `rgba(240, 246, 250, ${w.alpha * (interior ? 1.25 : 0.9)})`);
      grad.addColorStop(1, 'rgba(240, 246, 250, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = (1.1 + w.depth * 1.4) * dpr;
      ctx.beginPath();
      ctx.moveTo(w.x, w.y);
      ctx.lineTo(tailX, w.y - vy * 1.6);
      ctx.stroke();
    }
  }

  function drawSnow(dt, speed, interior, inTunnel, lamps) {
    if (inTunnel) return;
    const stepScale = dt * 60;
    const dirSign = interior && Math.abs(lastWindSign) > 0.15 ? Math.sign(lastWindSign) : -1;
    const windX = interior ? dirSign * (4.8 + speed * 0.75) * dpr : -(0.75 + speed * 0.1) * dpr;

    if (interior) {
      ctx.fillStyle = lamps > 0.4 ? 'rgba(180, 200, 225, 0.06)' : 'rgba(230, 238, 246, 0.07)';
      ctx.fillRect(0, 0, width, height);
      for (let i = 0; i < microDrops.length; i += 3) {
        const d = microDrops[i];
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.95, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(238, 246, 255, 0.38)';
        ctx.fill();
      }
    }

    for (let i = 0; i < snowFlakes.length; i++) {
      const f = snowFlakes[i];
      const swayX = Math.sin(time * 1.6 + f.phase) * f.sway * f.depth;
      f.x += (windX * f.depth + swayX) * stepScale;
      f.y += f.vy * (interior ? 1.3 : 1.0) * stepScale;

      if (f.y > height + 25 * dpr) {
        f.y = -15 * dpr;
        f.x = Math.random() * (width + 120 * dpr);
      } else if (f.x < -60 * dpr) {
        f.x = width + 30 * dpr;
        f.y = Math.random() * height;
      } else if (f.x > width + 60 * dpr) {
        f.x = -30 * dpr;
        f.y = Math.random() * height;
      }

      ctx.beginPath();
      if (interior && speed > 3) {
        const streak = Math.min(58 * dpr, (14 + speed * 1.5) * f.depth * dpr);
        ctx.strokeStyle = `rgba(248, 251, 255, ${Math.min(0.95, f.alpha * 1.05)})`;
        ctx.lineWidth = f.r * 1.4;
        ctx.lineCap = 'round';
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x - dirSign * streak, f.y - streak * 0.16);
        ctx.stroke();
      } else {
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(248, 251, 255, ${f.alpha})`;
        ctx.fill();
      }
    }
  }

  const _v = new THREE.Vector3();
  const _camRight = new THREE.Vector3();
  const _inPts = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  function clipNearAndTrace(pts, camera, originZ) {
    const viewPts = [];
    for (let i = 0; i < pts.length; i++) {
      _v.copy(pts[i]);
      _v.z -= originZ;
      _v.applyMatrix4(camera.matrixWorldInverse);
      viewPts.push(_v.clone());
    }
    const NEAR = -0.05;
    const out = [];
    for (let i = 0; i < viewPts.length; i++) {
      const a = viewPts[i];
      const b = viewPts[(i + 1) % viewPts.length];
      const aIn = a.z <= NEAR;
      const bIn = b.z <= NEAR;
      if (aIn) out.push(a);
      if (aIn !== bIn) {
        const t = (NEAR - a.z) / (b.z - a.z);
        out.push(new THREE.Vector3(
          a.x + (b.x - a.x) * t,
          a.y + (b.y - a.y) * t,
          NEAR,
        ));
      }
    }
    if (out.length < 3) return false;
    for (let i = 0; i < out.length; i++) {
      const p = out[i].applyMatrix4(camera.projectionMatrix);
      const sx = (p.x * 0.5 + 0.5) * width;
      const sy = (0.5 - p.y * 0.5) * height;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    return true;
  }

  function applyWindowClip(frame) {
    const cam = frame.camera;
    if (!cam || !consist) return false;
    cam.updateMatrixWorld();
    ctx.beginPath();
    let any = false;

    const addQuad = (carIdx, x0, y0, z0, x1, y1, z1, x2, y2, z2, x3, y3, z3) => {
      consist.localToWorld(carIdx, x0, y0, z0, _inPts[0]);
      consist.localToWorld(carIdx, x1, y1, z1, _inPts[1]);
      consist.localToWorld(carIdx, x2, y2, z2, _inPts[2]);
      consist.localToWorld(carIdx, x3, y3, z3, _inPts[3]);
      if (clipNearAndTrace(_inPts, cam, frame.originZ || 0)) any = true;
    };

    if (frame.shotId === 'cab') {
      addQuad(0, -1.08, 2.16, 9.82, 1.08, 2.16, 9.82, 1.08, 3.10, 9.30, -1.08, 3.10, 9.30);
      for (const s of [-1, 1]) {
        const x = s * 1.365;
        addQuad(0, x, 2.11, 7.63, x, 2.11, 8.25, x, 2.85, 8.25, x, 2.85, 7.63);
      }
    } else {
      const y0 = COACH.sillY - 0.016;
      const y1 = COACH.headY + 0.016;
      for (const s of [-1, 1]) {
        const x = s * 1.357;
        for (let i = 0; i < COACH.windowCentres.length; i++) {
          const zk = COACH.windowCentres[i];
          addQuad(CAMERA_COACH, x, y0, zk - 0.768, x, y0, zk + 0.768, x, y1, zk + 0.768, x, y1, zk - 0.768);
        }
      }
    }
    if (any) ctx.clip();
    return any;
  }

  function renderFrame(frame) {
    const dt = Math.min(frame.dt || 1 / 60, 0.05);
    time += dt;
    ctx.clearRect(0, 0, width, height);

    const interior = !!frame.interior || frame.shotId === 'cab';
    const inTunnel = !!frame.trainInTunnel || frame.tunnelFactor > 0.35;
    const lamps = frame.params?.lamps ?? 0;
    const speed = frame.speed ?? 18;

    // Compute relative wind horizontal direction from train travel vs camera right vector
    if (frame.camera && consist) {
      frame.camera.updateMatrixWorld();
      const e = frame.camera.matrixWorld.elements;
      _camRight.set(e[0], e[1], e[2]);
      const car = consist.vehicles[frame.shotId === 'cab' ? 0 : CAMERA_COACH];
      // If train moves right (+dot), wind blows left (-1)
      lastWindSign = -car.forward.dot(_camRight);
    }

    ctx.save();
    if (interior && !applyWindowClip(frame)) {
      ctx.restore();
      return;
    }

    if (mode === 'rain') {
      if (interior) drawWindowRain(dt, speed, inTunnel, lamps, false);
      else drawExteriorRain(dt, speed, inTunnel, lamps, false);
    } else if (mode === 'storm') {
      if (interior) drawWindowRain(dt, speed, inTunnel, lamps, true);
      else drawExteriorRain(dt, speed, inTunnel, lamps, true);
      drawWind(dt, speed * 1.25, interior, inTunnel, lamps);
      // Periodic lightning flashes in storm mode
      if (!inTunnel) {
        nextFlash -= dt;
        if (nextFlash <= 0) {
          lightning = 0.65 + Math.random() * 0.35;
          nextFlash = 2.8 + Math.random() * 5.2;
        }
        if (lightning > 0.01) {
          ctx.fillStyle = `rgba(218, 232, 255, ${lightning * (interior ? 0.28 : 0.38)})`;
          ctx.fillRect(0, 0, width, height);
          lightning *= Math.exp(-dt * 9);
        }
      }
    } else if (mode === 'wind') {
      drawWind(dt, speed, interior, inTunnel, lamps);
    } else if (mode === 'snow') {
      drawSnow(dt, speed, interior, inTunnel, lamps);
    }
    ctx.restore();
  }

  return {
    setMode(nextMode) {
      mode = nextMode;
      const active = mode === 'rain' || mode === 'wind' || mode === 'storm' || mode === 'snow';
      canvas.style.display = active ? 'block' : 'none';
      canvas.style.opacity = '1';
      if (!active) {
        ctx.clearRect(0, 0, width, height);
      } else {
        if (mode === 'storm') { lightning = 0.75; nextFlash = 2.5; }
        renderFrame(lastFrame);
      }
    },
    update(frame) {
      lastFrame = frame;
      if (mode !== 'rain' && mode !== 'wind' && mode !== 'storm' && mode !== 'snow') return;
      renderFrame(frame);
    },
  };
}
