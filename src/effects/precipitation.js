// Screen-space precipitation & weather overlay (비 · 바람 · 폭풍우 · 눈):
// - Clips strictly to the 3D window openings in interior (CAMERA_COACH) and cab (Car 0 front + side) views.
// - Rain on front cab windshield fans outward/upward along the sloped glass at speed, and trickles down when slow.
// - Rain on side windows streaks diagonally opposite to the train's screen-space direction, or vertically when slow.
// - Snow in front cab view radiates naturally from the vanishing point; in side windows it drifts as soft tapered streaks.

import * as THREE from 'three/webgpu';
import { CAMERA_COACH, COACH } from '../train/consist.js';

// Exact Korail 311000-series nosePoint from coach.js for millimeter-accurate cab windshield clipping
const BOTTOM = 1.16;
const HALF = COACH.halfWidth;
const sideX = (y) => HALF - (y < 1.55 ? 0.045 * ((1.55 - y) / 0.39) ** 1.5 : 0);
function nosePoint(u, v, inset = 0) {
  const y = BOTTOM + (3.86 - BOTTOM) * v;
  const crownTaper = v > 0.8 ? 1 - 0.22 * ((v - 0.8) / 0.2) ** 1.6 : 1;
  const halfW = (y < 1.55 ? sideX(y) : HALF) * crownTaper;
  const x = u * (halfW - inset);
  const rake = v < 0.26
    ? 9.88 + 0.38 * Math.sin((v / 0.26) * (Math.PI / 2))
    : 10.26 - 1.41 * ((v - 0.26) / 0.74) ** 1.18;
  const curveX = 0.22 * (1 - u * u);
  return [x, y, rake + curveX - inset * 0.9];
}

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
    const snowCount = Math.round(380 * areaScale);
    const windCount = Math.round(140 * areaScale);

    for (let i = 0; i < microCount; i++) {
      microDrops.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: (Math.random() * 1.65 + 0.55) * dpr,
        phase: Math.random() * Math.PI * 2,
      });
    }

    for (let i = 0; i < movingCount; i++) {
      const big = Math.random() < 0.4;
      movingDrops.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: (big ? Math.random() * 2.4 + 2.1 : Math.random() * 1.5 + 1.2) * dpr,
        speedMul: (big ? 1.2 : 0.8) + Math.random() * 0.7,
        tail: (big ? Math.random() * 80 + 55 : Math.random() * 44 + 24) * dpr,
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
        r: (1.3 + Math.random() * 2.2) * depth * dpr,
        vy: (1.4 + Math.random() * 1.8) * depth * dpr,
        phase: Math.random() * Math.PI * 2,
        sway: (0.7 + Math.random() * 1.1) * dpr,
        alpha: 0.32 + depth * 0.42,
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

  function drawWindowRain(dt, speed, inTunnel, lamps, isStorm = false, isCab = false) {
    const filmAlpha = isStorm ? (lamps > 0.4 ? 0.08 : 0.10) : (lamps > 0.4 ? 0.055 : 0.07);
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
      ctx.fillStyle = isStorm ? 'rgba(10, 14, 15, 0.52)' : 'rgba(12, 16, 15, 0.46)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x - d.r * 0.26, y + d.r * 0.26, d.r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(248, 252, 250, 0.82)';
      ctx.fill();
    }

    const speedRatio = Math.min(2.6, speed / 14) * (isStorm ? 1.45 : 1.0);
    const stepScale = dt * 60;
    const activeMoving = isStorm ? movingDrops.length : Math.floor(movingDrops.length * 0.8);

    const windSign = lastWindSign;
    const windMag = (speed < 0.8 ? 0 : speedRatio * 10.5) * (isStorm ? 1.25 : 1.0);
    const gravMag = 3.2 + (isStorm ? 1.6 : 0);
    const cx = width * 0.5;

    for (let i = 0; i < activeMoving; i++) {
      const m = movingDrops[i];
      let vxBase, vyBase;

      if (isCab && Math.abs(lastWindSign) < 0.55) {
        // Front sloped cab windshield: at speed, air hits the sloped glass and scatters drops radially upward/outward;
        // when slow/stopped, gravity pulls them straight down.
        const nx = (m.x - cx) / Math.max(1, cx);
        const ny = (height * 0.85 - m.y) / Math.max(1, height);
        const upPush = speed < 1.2 ? 0 : speedRatio * (4.2 + 2.8 * Math.max(0, ny)) * m.speedMul;
        vxBase = nx * windMag * 0.68 * m.speedMul;
        vyBase = gravMag * (0.7 + 0.4 * m.speedMul) - upPush;
      } else {
        // Side windows (interior or cab side): diagonal opposite to train direction, vertical when slow
        vxBase = windSign * windMag * m.speedMul;
        vyBase = gravMag * (0.75 + 0.5 * m.speedMul);
      }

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
        if (m.x < -150 * dpr || m.x > width + 150 * dpr || m.y < -120 * dpr || m.y > height + 90 * dpr) {
          if (isCab && Math.abs(lastWindSign) < 0.55 && vyBase < 0) {
            m.x = width * (0.15 + Math.random() * 0.7);
            m.y = height * (0.45 + Math.random() * 0.45);
          } else if (Math.abs(vxBase) < 1.2) {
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

      const tailLen = m.tail * (0.45 + 0.8 * Math.hypot(vxBase, vyBase) / 10);
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(dropAngle);

      const grad = ctx.createLinearGradient(0, 0, -tailLen, 0);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.76)');
      grad.addColorStop(0.25, 'rgba(20, 26, 25, 0.38)');
      grad.addColorStop(0.7, 'rgba(220, 228, 226, 0.18)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

      ctx.beginPath();
      ctx.ellipse(-tailLen * 0.42, 0, tailLen * 0.58, m.r * 0.65, 0, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, m.r * 0.12);
      ctx.lineTo(-tailLen * 0.85, 0);
      ctx.strokeStyle = 'rgba(245, 250, 248, 0.36)';
      ctx.lineWidth = Math.max(1, m.r * 0.34);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, m.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 20, 18, 0.58)';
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
      ctx.fillStyle = `rgba(14, 18, 17, ${0.44 * td.life})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(td.x - td.r * 0.25, td.y + td.r * 0.25, td.r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(248, 252, 250, ${0.74 * td.life})`;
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

  function drawSnow(dt, speed, interior, inTunnel, lamps, isCab = false) {
    if (inTunnel) return;
    const stepScale = dt * 60;
    const dirSign = interior && Math.abs(lastWindSign) > 0.15 ? Math.sign(lastWindSign) : -1;
    const radialFront = isCab && Math.abs(lastWindSign) < 0.55;
    const cx = width * 0.5;
    const cy = height * 0.46;

    if (interior) {
      ctx.fillStyle = lamps > 0.4 ? 'rgba(180, 200, 225, 0.05)' : 'rgba(230, 238, 246, 0.06)';
      ctx.fillRect(0, 0, width, height);
    }

    ctx.lineCap = 'round';
    for (let i = 0; i < snowFlakes.length; i++) {
      const f = snowFlakes[i];
      if (radialFront) {
        // Front cab view: snowflakes rush radially outward from the vanishing point
        const dx = f.x - cx;
        const dy = f.y - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const radSpeed = (0.6 + speed * 0.42) * f.depth * (0.25 + dist / (width * 0.55)) * stepScale * dpr;
        f.x += (dx / dist) * radSpeed + Math.sin(time * 1.8 + f.phase) * 0.35 * dpr;
        f.y += (dy / dist) * radSpeed + f.vy * 0.45 * stepScale;

        if (f.x < -30 * dpr || f.x > width + 30 * dpr || f.y < -30 * dpr || f.y > height + 30 * dpr) {
          const ang = Math.random() * Math.PI * 2;
          const r0 = (20 + Math.random() * width * 0.25);
          f.x = cx + Math.cos(ang) * r0;
          f.y = cy + Math.sin(ang) * r0 * 0.65;
        }

        const len = Math.min(26 * dpr, (2 + speed * 0.45) * f.depth * (dist / (width * 0.5)) * dpr);
        const tx = f.x - (dx / dist) * len;
        const ty = f.y - (dy / dist) * len;
        const grad = ctx.createLinearGradient(f.x, f.y, tx, ty);
        grad.addColorStop(0, `rgba(248, 251, 255, ${f.alpha * 0.85})`);
        grad.addColorStop(1, 'rgba(248, 251, 255, 0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = f.r * 0.95;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      } else {
        const windX = interior ? dirSign * (3.2 + speed * 0.55) * dpr : -(0.75 + speed * 0.1) * dpr;
        const swayX = Math.sin(time * 1.6 + f.phase) * f.sway * f.depth;
        f.x += (windX * f.depth + swayX) * stepScale;
        f.y += f.vy * (interior ? 1.25 : 1.0) * stepScale;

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

        if (interior && speed > 3) {
          // Soft tapered snow streaks outside side windows
          const streak = Math.min(34 * dpr, (6 + speed * 0.85) * f.depth * dpr);
          const tx = f.x - dirSign * streak;
          const ty = f.y - streak * 0.22;
          const grad = ctx.createLinearGradient(f.x, f.y, tx, ty);
          grad.addColorStop(0, `rgba(248, 251, 255, ${f.alpha * 0.85})`);
          grad.addColorStop(1, 'rgba(248, 251, 255, 0)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = f.r * 1.05;
          ctx.beginPath();
          ctx.moveTo(f.x, f.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(248, 251, 255, ${f.alpha})`;
          ctx.fill();
        }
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
      // Exact curved perimeter of nosePoint((u*2-1)*0.765, 0.335 + v*0.40, 0.015) from coach.js
      const frontPts = [];
      const steps = 8;
      for (let i = 0; i <= steps; i++) {
        const pt = nosePoint(((i / steps) * 2 - 1) * 0.76, 0.338, 0.015);
        frontPts.push(consist.localToWorld(0, pt[0], pt[1], pt[2], new THREE.Vector3()));
      }
      for (let i = 1; i <= steps; i++) {
        const pt = nosePoint(0.76, 0.338 + (i / steps) * 0.388, 0.015);
        frontPts.push(consist.localToWorld(0, pt[0], pt[1], pt[2], new THREE.Vector3()));
      }
      for (let i = 1; i <= steps; i++) {
        const pt = nosePoint((1 - (i / steps) * 2) * 0.76, 0.726, 0.015);
        frontPts.push(consist.localToWorld(0, pt[0], pt[1], pt[2], new THREE.Vector3()));
      }
      for (let i = 1; i < steps; i++) {
        const pt = nosePoint(-0.76, 0.726 - (i / steps) * 0.388, 0.015);
        frontPts.push(consist.localToWorld(0, pt[0], pt[1], pt[2], new THREE.Vector3()));
      }
      if (clipNearAndTrace(frontPts, cam, frame.originZ || 0)) any = true;

      // Exact left & right cab side window openings on inner cab wall (x = ±1.30, z = 7.63..8.25, y = 2.11..2.85)
      // plus the corner opening between the cab side wall (z = 9.05) and the sloped front windshield (u = ±0.76)
      for (const s of [-1, 1]) {
        const x = s * 1.30;
        addQuad(0, x, 2.11, 7.63, x, 2.11, 8.25, x, 2.85, 8.25, x, 2.85, 7.63);
        const botFront = nosePoint(s * 0.76, 0.338, 0.015);
        const topFront = nosePoint(s * 0.76, 0.726, 0.015);
        addQuad(0, x, 1.98, 9.05, botFront[0], botFront[1], botFront[2], topFront[0], topFront[1], topFront[2], x, 3.50, 9.05);
      }
    } else {
      // Exact interior window openings above blue seat backrests (y0 = 2.255, y1 = 2.975, x = ±1.308)
      const y0 = 2.255;
      const y1 = 2.975;
      for (const s of [-1, 1]) {
        const x = s * 1.308;
        for (let i = 0; i < COACH.windowCentres.length; i++) {
          const zk = COACH.windowCentres[i];
          addQuad(CAMERA_COACH, x, y0, zk - 0.745, x, y0, zk + 0.745, x, y1, zk + 0.745, x, y1, zk - 0.745);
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

    const isCab = frame.shotId === 'cab';
    const isSteamCab = isCab && consist?.trainType === 'steam';
    let interior = (!!frame.interior || isCab) && !isSteamCab;
    if (interior && !isCab && frame.camera && consist) {
      const car = consist.vehicles[CAMERA_COACH];
      _v.copy(frame.cameraTrue || frame.camera.position);
      if (!frame.cameraTrue) _v.z += (frame.originZ || 0);
      _v.sub(car.position).applyQuaternion(car.quaternion.clone().invert());
      interior = Math.abs(_v.x) <= COACH.halfWidth + 0.05 && Math.abs(_v.z) <= COACH.bodyHalfLength + 0.15 && _v.y >= 1.0 && _v.y <= 4.05;
    }
    // In exterior shots (like 'tunnel' exit where camera stands outside), only suppress if the camera itself is inside a bore
    const inTunnel = interior ? (frame.tunnelFactor > 0.35 || !!frame.trainInTunnel) : (frame.tunnelFactor > 0.35);
    const lamps = frame.params?.lamps ?? 0;
    const speed = frame.speed ?? 18;

    if (frame.camera && consist) {
      frame.camera.updateMatrixWorld();
      const e = frame.camera.matrixWorld.elements;
      _camRight.set(e[0], e[1], e[2]);
      const car = consist.vehicles[isCab ? 0 : CAMERA_COACH];
      lastWindSign = -car.forward.dot(_camRight);
    }

    ctx.save();
    if (interior && !applyWindowClip(frame)) {
      ctx.restore();
      return;
    }

    if (mode === 'rain') {
      if (interior) drawWindowRain(dt, speed, inTunnel, lamps, false, isCab);
      else drawExteriorRain(dt, speed, inTunnel, lamps, false);
    } else if (mode === 'storm' || mode === 'thunder') {
      const isThunder = mode === 'thunder';
      if (interior) drawWindowRain(dt, speed, inTunnel, lamps, true, isCab);
      else drawExteriorRain(dt, speed, inTunnel, lamps, true);
      drawWind(dt, speed * (isThunder ? 1.4 : 1.25), interior, inTunnel, lamps);
      if (!inTunnel) {
        nextFlash -= dt;
        if (nextFlash <= 0) {
          lightning = isThunder ? 1.0 : (0.65 + Math.random() * 0.35);
          nextFlash = isThunder ? (1.2 + Math.random() * 2.6) : (2.8 + Math.random() * 5.2);
          if (isThunder) {
            const x0 = width * (0.15 + Math.random() * 0.7);
            const y0 = height * (0.02 + Math.random() * 0.12);
            const yEnd = height * (0.45 + Math.random() * 0.25);
            const segs = 10;
            const pts = [{ x: x0, y: y0 }];
            for (let s = 1; s <= segs; s++) {
              const prev = pts[s - 1];
              pts.push({ x: prev.x + (Math.random() - 0.5) * 44 * dpr, y: y0 + ((yEnd - y0) * s) / segs });
            }
            const branchIdx = 3 + Math.floor(Math.random() * 4);
            const branchStart = pts[branchIdx];
            const branch = [branchStart];
            for (let b = 1; b <= 4; b++) {
              const prev = branch[b - 1];
              branch.push({ x: prev.x + (Math.random() < 0.5 ? -1 : 1) * (18 + Math.random() * 24) * dpr, y: prev.y + (22 + Math.random() * 18) * dpr });
            }
            lastFrame._bolt = { pts, branch, alpha: 1.0 };
          }
        }
        if (isThunder && lastFrame._bolt && lastFrame._bolt.alpha > 0.03) {
          const bolt = lastFrame._bolt;
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          const strokeBolt = (pts, w, a) => {
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
            ctx.strokeStyle = `rgba(210, 230, 255, ${a * 0.45})`;
            ctx.lineWidth = w * 3.5;
            ctx.stroke();
            ctx.strokeStyle = `rgba(255, 255, 255, ${a})`;
            ctx.lineWidth = w;
            ctx.stroke();
          };
          strokeBolt(bolt.pts, 2.6 * dpr, bolt.alpha);
          strokeBolt(bolt.branch, 1.5 * dpr, bolt.alpha * 0.8);
          ctx.restore();
          bolt.alpha *= Math.exp(-dt * 11);
        }
        if (lightning > 0.01) {
          ctx.fillStyle = `rgba(218, 232, 255, ${lightning * (interior ? (isThunder ? 0.42 : 0.28) : (isThunder ? 0.52 : 0.38))})`;
          ctx.fillRect(0, 0, width, height);
          lightning *= Math.exp(-dt * (isThunder ? 7.5 : 9));
        }
      }
    } else if (mode === 'wind') {
      drawWind(dt, speed, interior, inTunnel, lamps);
    } else if (mode === 'snow') {
      drawSnow(dt, speed, interior, inTunnel, lamps, isCab);
    }
    ctx.restore();
  }

  return {
    setMode(nextMode) {
      mode = nextMode;
      const active = mode === 'rain' || mode === 'wind' || mode === 'storm' || mode === 'thunder' || mode === 'snow';
      canvas.style.display = active ? 'block' : 'none';
      canvas.style.opacity = '1';
      if (!active) {
        ctx.clearRect(0, 0, width, height);
      } else {
        if (mode === 'storm' || mode === 'thunder') { lightning = mode === 'thunder' ? 1.0 : 0.75; nextFlash = mode === 'thunder' ? 0.2 : 2.5; }
        renderFrame(lastFrame);
      }
    },
    update(frame) {
      lastFrame = frame;
      if (mode !== 'rain' && mode !== 'wind' && mode !== 'storm' && mode !== 'thunder' && mode !== 'snow') return;
      renderFrame(frame);
    },
  };
}
