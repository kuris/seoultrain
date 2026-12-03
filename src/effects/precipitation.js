// Screen-space precipitation overlay (비 · 눈):
// - In interior / cab views during rain: dense vibrating micro-droplets + heavy streaming diagonal water rivulets
//   and speed-reactive water-film tails across the glass.
// - In exterior views during rain: diagonal falling rain streaks across the frame.
// - During snow: multi-depth drifting snowflakes (and frost condensation + dense fast-streaming snow streaks in interior/cab).
// Automatically suppresses exterior precipitation inside tunnels and pauses in clear/cloudy/misty/overcast modes.

export function createPrecipitation() {
  const canvas = document.createElement('canvas');
  canvas.id = 'gl-precip';
  canvas.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:1;display:none;';
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');

  let width = 0;
  let height = 0;
  let dpr = 1;
  let mode = 'clear'; // 'clear' | 'cloudy' | 'misty' | 'overcast' | 'rain' | 'snow'
  let time = 0;

  const microDrops = [];
  const movingDrops = [];
  const trailDrops = [];
  const extRain = [];
  const snowFlakes = [];

  function initParticles() {
    microDrops.length = 0;
    movingDrops.length = 0;
    extRain.length = 0;
    snowFlakes.length = 0;

    const areaScale = Math.min(1.6, Math.max(0.75, (window.innerWidth * window.innerHeight) / (1280 * 720)));
    const microCount = Math.round(2100 * areaScale);
    const movingCount = Math.round(190 * areaScale);
    const extRainCount = Math.round(280 * areaScale);
    const snowCount = Math.round(360 * areaScale);

    for (let i = 0; i < microCount; i++) {
      microDrops.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: (Math.random() * 1.65 + 0.55) * dpr,
        phase: Math.random() * Math.PI * 2,
      });
    }

    for (let i = 0; i < movingCount; i++) {
      const big = Math.random() < 0.35;
      movingDrops.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: (big ? Math.random() * 2.4 + 2.2 : Math.random() * 1.6 + 1.3) * dpr,
        speedMul: (big ? 1.15 : 0.75) + Math.random() * 0.65,
        tail: (big ? Math.random() * 75 + 55 : Math.random() * 45 + 24) * dpr,
        wobble: Math.random() * Math.PI * 2,
      });
    }

    for (let i = 0; i < extRainCount; i++) {
      const depth = 0.35 + Math.random() * 0.65;
      extRain.push({
        x: Math.random() * width,
        y: Math.random() * height,
        depth,
        len: (20 + Math.random() * 28) * depth * dpr,
        speed: (16 + Math.random() * 12) * depth * dpr,
        alpha: 0.18 + depth * 0.28,
      });
    }

    for (let i = 0; i < snowCount; i++) {
      const depth = 0.3 + Math.random() * 0.7;
      snowFlakes.push({
        x: Math.random() * width,
        y: Math.random() * height,
        depth,
        r: (1.5 + Math.random() * 2.8) * depth * dpr,
        vy: (1.6 + Math.random() * 2.0) * depth * dpr,
        phase: Math.random() * Math.PI * 2,
        sway: (0.6 + Math.random() * 1.1) * dpr,
        alpha: 0.42 + depth * 0.52,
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

  function drawWindowRain(dt, speed, inTunnel, lamps) {
    // Misty wet glass film
    ctx.fillStyle = lamps > 0.4 ? 'rgba(130, 145, 165, 0.06)' : 'rgba(205, 212, 210, 0.075)';
    ctx.fillRect(0, 0, width, height);

    const vib = Math.min(1.6, 0.25 + speed / 18);
    // 1. Dense vibrating micro-droplets clinging to the window glass
    for (let i = 0; i < microDrops.length; i++) {
      const d = microDrops[i];
      const x = d.x + Math.sin(time * 20 + d.phase) * 0.55 * vib * dpr;
      const y = d.y + Math.cos(time * 24 + d.phase) * 0.45 * vib * dpr;

      // Dark refractive rim
      ctx.beginPath();
      ctx.arc(x, y, d.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(12, 16, 15, 0.48)';
      ctx.fill();

      // Bright specular highlight
      ctx.beginPath();
      ctx.arc(x - d.r * 0.26, y + d.r * 0.26, d.r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(248, 252, 250, 0.78)';
      ctx.fill();
    }

    // 2. Heavy wind-driven diagonal water streams racing across the glass
    const speedRatio = Math.max(0.35, Math.min(2.2, speed / 16));
    const windAngle = speed < 1.2 ? -Math.PI / 2 : -0.17 - 0.14 * (1 - Math.min(1, speedRatio));
    const stepScale = dt * 60;

    for (let i = 0; i < movingDrops.length; i++) {
      const m = movingDrops[i];
      if (!inTunnel) {
        const baseSpd = (3.4 + 10.5 * speedRatio) * m.speedMul * stepScale * dpr;
        if (speed < 1.2) {
          m.y += baseSpd * 0.65;
          m.x += Math.sin(time * 6 + m.wobble) * 0.45 * stepScale * dpr;
        } else {
          m.x -= baseSpd;
          m.y += baseSpd * Math.abs(windAngle) + Math.sin(time * 9 + m.wobble) * 0.75 * stepScale * dpr;
        }
        // Beaded Codrops RainEffect-style trail droplets left behind fast drops
        if (Math.random() < 0.35 && trailDrops.length < 360) {
          trailDrops.push({
            x: m.x + (Math.random() - 0.5) * m.r * 0.8,
            y: m.y + (Math.random() - 0.5) * m.r * 0.8,
            r: Math.max(0.7 * dpr, m.r * (0.28 + Math.random() * 0.28)),
            life: 1.0,
          });
        }
        if (m.x < -140 * dpr || m.y > height + 80 * dpr) {
          m.x = speed < 1.2 ? Math.random() * width : width + Math.random() * 140 * dpr;
          m.y = speed < 1.2 ? -25 * dpr : Math.random() * height;
        }
      }

      const tailLen = m.tail * (0.55 + 0.85 * speedRatio);
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(windAngle);

      // Long wet rivulet trail behind the drop
      const grad = ctx.createLinearGradient(0, 0, tailLen, 0);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      grad.addColorStop(0.25, 'rgba(22, 28, 26, 0.36)');
      grad.addColorStop(0.7, 'rgba(220, 228, 226, 0.18)');
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

      ctx.beginPath();
      ctx.ellipse(tailLen * 0.42, 0, tailLen * 0.58, m.r * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Thin bright water line inside the streak
      ctx.beginPath();
      ctx.moveTo(0, m.r * 0.12);
      ctx.lineTo(tailLen * 0.85, 0);
      ctx.strokeStyle = 'rgba(245, 250, 248, 0.34)';
      ctx.lineWidth = Math.max(1, m.r * 0.32);
      ctx.stroke();

      // Drop head (dark refraction + crisp white reflection)
      ctx.beginPath();
      ctx.arc(0, 0, m.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 20, 18, 0.58)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(-m.r * 0.28, m.r * 0.22, m.r * 0.52, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(252, 255, 254, 0.9)';
      ctx.fill();

      ctx.restore();
    }

    // 3. Beaded trail droplets left behind sliding drops
    for (let i = trailDrops.length - 1; i >= 0; i--) {
      const td = trailDrops[i];
      td.life -= dt * 0.75;
      if (td.life <= 0) {
        trailDrops.splice(i, 1);
        continue;
      }
      ctx.beginPath();
      ctx.arc(td.x, td.y, td.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(14, 18, 17, ${0.42 * td.life})`;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(td.x - td.r * 0.25, td.y + td.r * 0.25, td.r * 0.48, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(248, 252, 250, ${0.72 * td.life})`;
      ctx.fill();
    }
  }

  function drawExteriorRain(dt, speed, inTunnel, lamps) {
    if (inTunnel) return;
    const stepScale = dt * 60;
    const slant = -0.22 - Math.min(0.45, speed / 55);
    const cosA = Math.cos(slant);
    const sinA = Math.sin(slant);
    ctx.lineCap = 'round';

    for (let i = 0; i < extRain.length; i++) {
      const r = extRain[i];
      const v = (r.speed + speed * 0.35 * r.depth * dpr) * stepScale;
      r.x += sinA * v;
      r.y += cosA * v;
      if (r.y > height + 40 * dpr || r.x < -40 * dpr || r.x > width + 40 * dpr) {
        r.x = Math.random() * (width + 160 * dpr) - 40 * dpr;
        r.y = -30 * dpr - Math.random() * 60 * dpr;
      }
      ctx.strokeStyle = lamps > 0.4
        ? `rgba(210, 224, 242, ${r.alpha * 0.85})`
        : `rgba(232, 238, 244, ${r.alpha})`;
      ctx.lineWidth = (0.9 + r.depth * 1.0) * dpr;
      ctx.beginPath();
      ctx.moveTo(r.x, r.y);
      ctx.lineTo(r.x - sinA * r.len, r.y - cosA * r.len);
      ctx.stroke();
    }
  }

  function drawSnow(dt, speed, interior, inTunnel, lamps) {
    if (inTunnel) return;
    const stepScale = dt * 60;
    const windX = interior ? -(4.5 + speed * 0.72) * dpr : -(0.7 + speed * 0.09) * dpr;

    if (interior) {
      // Cold frost tint + subtle melted snow droplets on glass
      ctx.fillStyle = lamps > 0.4 ? 'rgba(180, 200, 225, 0.055)' : 'rgba(230, 238, 246, 0.065)';
      ctx.fillRect(0, 0, width, height);

      for (let i = 0; i < microDrops.length; i += 3) {
        const d = microDrops[i];
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.9, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(236, 244, 252, 0.34)';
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
        // Fast-rushing diagonal snow streaks past the train window
        const streak = Math.min(54 * dpr, (12 + speed * 1.45) * f.depth * dpr);
        ctx.strokeStyle = `rgba(248, 251, 255, ${Math.min(0.95, f.alpha * 1.05)})`;
        ctx.lineWidth = f.r * 1.35;
        ctx.lineCap = 'round';
        ctx.moveTo(f.x, f.y);
        ctx.lineTo(f.x + streak, f.y - streak * 0.16);
        ctx.stroke();
      } else {
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(248, 251, 255, ${f.alpha})`;
        ctx.fill();
      }
    }
  }

  return {
    setMode(nextMode) {
      mode = nextMode;
      const active = mode === 'rain' || mode === 'snow';
      canvas.style.display = active ? 'block' : 'none';
      if (!active) ctx.clearRect(0, 0, width, height);
    },
    update(frame) {
      if (mode !== 'rain' && mode !== 'snow') return;
      const dt = Math.min(frame.dt || 1 / 60, 0.05);
      time += dt;
      ctx.clearRect(0, 0, width, height);

      const interior = !!frame.interior || frame.shotId === 'cab';
      const inTunnel = !!frame.trainInTunnel || frame.tunnelFactor > 0.35;
      const lamps = frame.params?.lamps ?? 0;

      if (mode === 'rain') {
        if (interior) drawWindowRain(dt, frame.speed, inTunnel, lamps);
        else drawExteriorRain(dt, frame.speed, inTunnel, lamps);
      } else if (mode === 'snow') {
        drawSnow(dt, frame.speed, interior, inTunnel, lamps);
      }
    },
  };
}
