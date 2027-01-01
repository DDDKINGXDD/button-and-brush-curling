// Juice: particles, floating popups, screen shake and hit-stop.
// Pure simulation (update/spawn) is kept separate from draw() so the
// numbers can be unit-tested without a canvas.

const CONFETTI_COLOURS = ['#f2a81d', '#ffd23f', '#57b6a9', '#7c4dff', '#d64541', '#f7fbff'];

// How big a collision burst should be, from the closing speed of the hit.
export function burstSizeForImpact(impact) {
  if (impact <= 0) return 0;
  return Math.max(4, Math.min(42, Math.round(impact * 0.22)));
}

// Screen-shake amplitude (px) for an impact; gentle hits barely register.
export function shakeForImpact(impact) {
  if (impact < 60) return 0;
  return Math.min(7, (impact - 60) * 0.045);
}

// Hit-stop: seconds of near-frozen time after a heavy collision.
export function hitStopForImpact(impact) {
  if (impact < 110) return 0;
  return Math.min(0.09, 0.03 + (impact - 110) * 0.0004);
}

export function createFx(random = Math.random) {
  const particles = [];
  const popups = [];
  let shake = 0;
  let shakeTime = 0;
  let hitStop = 0;

  function addParticle(p) {
    if (particles.length > 700) particles.splice(0, particles.length - 700);
    particles.push(p);
  }

  // Ice chips flying off a granite-on-granite collision.
  function burst(x, y, impact) {
    const count = burstSizeForImpact(impact);
    for (let i = 0; i < count; i++) {
      const angle = random() * Math.PI * 2;
      const speed = 30 + random() * (60 + impact * 0.9);
      addParticle({
        kind: 'chip', x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 26,
        life: 0, maxLife: 0.35 + random() * 0.45,
        size: 1.4 + random() * 2.8,
        colour: random() > 0.35 ? '#ffffff' : '#bcd9f2',
        rotation: random() * Math.PI,
        spin: (random() - 0.5) * 14,
        gravity: 260,
      });
    }
    shake = Math.max(shake, shakeForImpact(impact));
    if (shake > 0) shakeTime = 0.28;
    hitStop = Math.max(hitStop, hitStopForImpact(impact));
  }

  // Fine spray kicked up behind a fast-sliding stone.
  function spray(x, y, vx, vy) {
    for (let i = 0; i < 2; i++) {
      const back = 0.12 + random() * 0.22;
      addParticle({
        kind: 'spray',
        x: x + (random() - 0.5) * 18,
        y: y + (random() - 0.5) * 10,
        vx: -vx * back + (random() - 0.5) * 34,
        vy: -vy * back + (random() - 0.5) * 34,
        life: 0, maxLife: 0.3 + random() * 0.35,
        size: 1 + random() * 2.2,
        colour: '#eaf5ff',
        rotation: 0, spin: 0, gravity: 60,
      });
    }
  }

  // Celebration confetti raining over the house.
  function confetti(x, y, count = 90) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (random() - 0.5) * 1.9;
      const speed = 130 + random() * 230;
      addParticle({
        kind: 'confetti', x: x + (random() - 0.5) * 60, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0, maxLife: 1.4 + random() * 1.3,
        size: 3.5 + random() * 4.5,
        colour: CONFETTI_COLOURS[Math.floor(random() * CONFETTI_COLOURS.length)],
        rotation: random() * Math.PI,
        spin: (random() - 0.5) * 18,
        gravity: 300,
      });
    }
  }

  // Glowing ribbon left behind a sliding stone, in its team colour.
  // Spawned every few frames while it runs; fades like a light trail.
  function trail(x, y, colour) {
    addParticle({
      kind: 'trail', x, y, vx: 0, vy: 0,
      life: 0, maxLife: 0.55, size: 13,
      colour, rotation: 0, spin: 0, gravity: 0,
    });
  }

  // Four-point stars bursting off a stone that stops on the button or
  // completes a take-out — the "that was the shot" sparkle.
  function stars(x, y, count = 16) {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + random() * 0.5;
      const speed = 60 + random() * 130;
      addParticle({
        kind: 'star', x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        life: 0, maxLife: 0.6 + random() * 0.5,
        size: 4 + random() * 5,
        colour: random() > 0.4 ? '#ffd23f' : '#fff7dd',
        rotation: random() * Math.PI,
        spin: (random() - 0.5) * 10,
        gravity: 120,
      });
    }
  }

  // A ring shockwave where a stone stops dead on the button.
  function ring(x, y, colour) {
    addParticle({
      kind: 'ring', x, y, vx: 0, vy: 0,
      life: 0, maxLife: 0.65, size: 18,
      colour, rotation: 0, spin: 0, gravity: 0,
    });
  }

  function popup(text, x, y, colour = '#ffd23f', size = 40, sub = '') {
    popups.push({ text, x, y, colour, size, sub, life: 0, maxLife: 1.9 });
    if (popups.length > 6) popups.shift();
  }

  function update(dt) {
    for (const p of particles) {
      p.life += dt;
      p.vy += p.gravity * dt;
      if (p.kind === 'confetti') {
        p.vx *= 1 - 1.6 * dt;
        p.vy = Math.min(p.vy, 150);
        p.x += Math.sin((p.life + p.rotation) * 9) * 26 * dt;
      } else {
        p.vx *= 1 - 2.2 * dt;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.spin * dt;
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      if (particles[i].life >= particles[i].maxLife) particles.splice(i, 1);
    }
    for (const p of popups) {
      p.life += dt;
      p.y -= 34 * dt;
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      if (popups[i].life >= popups[i].maxLife) popups.splice(i, 1);
    }
    if (shakeTime > 0) {
      shakeTime -= dt;
      if (shakeTime <= 0) shake = 0;
    }
  }

  // Current shake offset; decays with shakeTime. Deterministic per call
  // count is not needed — it is a visual jitter, not simulation.
  function shakeOffset() {
    if (shake <= 0 || shakeTime <= 0) return { x: 0, y: 0 };
    const amp = shake * Math.min(1, shakeTime / 0.28);
    return { x: (random() - 0.5) * 2 * amp, y: (random() - 0.5) * 2 * amp };
  }

  // Consume hit-stop against real elapsed time; returns the time scale
  // the simulation should run at this frame.
  function timeScale(realDt) {
    if (hitStop <= 0) return 1;
    hitStop = Math.max(0, hitStop - realDt);
    return 0.12;
  }

  function draw(ctx) {
    for (const p of particles) {
      const fade = Math.max(0, 1 - p.life / p.maxLife);
      ctx.globalAlpha = Math.min(1, fade * 1.6);
      if (p.kind === 'ring') {
        const r = p.size + (p.life / p.maxLife) * 64;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.strokeStyle = p.colour;
        ctx.lineWidth = 4 * fade + 0.5;
        ctx.stroke();
      } else if (p.kind === 'trail') {
        ctx.globalAlpha = fade * 0.34;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
        ctx.fillStyle = p.colour;
        ctx.fill();
      } else if (p.kind === 'star') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        const r = p.size * (0.4 + fade * 0.6);
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.quadraticCurveTo(0, 0, r, 0);
        ctx.quadraticCurveTo(0, 0, 0, r);
        ctx.quadraticCurveTo(0, 0, -r, 0);
        ctx.quadraticCurveTo(0, 0, 0, -r);
        ctx.fillStyle = p.colour;
        ctx.fill();
        ctx.restore();
      } else if (p.kind === 'confetti') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.colour;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (p.kind === 'spray' ? 1 : fade + 0.3), 0, Math.PI * 2);
        ctx.fillStyle = p.colour;
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (const p of popups) {
      const t = p.life / p.maxLife;
      const pop = p.life < 0.18 ? 0.6 + (p.life / 0.18) * 0.55 : 1.15 - Math.min(0.15, (p.life - 0.18) * 0.4);
      ctx.globalAlpha = t > 0.72 ? Math.max(0, 1 - (t - 0.72) / 0.28) : 1;
      ctx.font = `900 ${Math.round(p.size * pop)}px "Trebuchet MS", "Segoe UI", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 6;
      ctx.strokeStyle = 'rgba(16,35,59,0.85)';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.colour;
      ctx.fillText(p.text, p.x, p.y);
      if (p.sub) {
        ctx.font = `800 ${Math.round(p.size * 0.42)}px "Trebuchet MS", "Segoe UI", sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeText(p.sub, p.x, p.y + p.size * 0.72);
        ctx.fillStyle = '#f4f8ff';
        ctx.fillText(p.sub, p.x, p.y + p.size * 0.72);
      }
    }
    ctx.globalAlpha = 1;
  }

  return {
    burst, spray, confetti, ring, popup, trail, stars, update, draw,
    shakeOffset, timeScale,
    get particleCount() { return particles.length; },
    get popupCount() { return popups.length; },
    clear() { particles.length = 0; popups.length = 0; shake = 0; hitStop = 0; },
  };
}
