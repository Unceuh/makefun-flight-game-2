// Lightweight world-space particles: exhaust puffs, wingtip vapour in hard
// turns, spray on a water arrival, dust on a rough landing, confetti rings.

import { clamp } from './random.js';

export function createParticles() {
  const pool = [];
  return {
    spawn(x, y, z, vx, vy, vz, life, size, colour) {
      if (pool.length > 420) pool.shift();
      pool.push({ x, y, z, vx, vy, vz, life, maxLife: life, size, colour });
    },
    burst(x, y, z, count, speed, colour, size = 3) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2, up = Math.random() * speed;
        this.spawn(x, y, z, Math.cos(a) * speed * Math.random(), up,
          Math.sin(a) * speed * Math.random(), 0.7 + Math.random(), size, colour);
      }
    },
    update(dt) {
      for (let i = pool.length - 1; i >= 0; i--) {
        const p = pool[i];
        p.life -= dt;
        if (p.life <= 0) { pool.splice(i, 1); continue; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.vy -= 2.2 * dt; p.vx *= 0.985; p.vz *= 0.985;
      }
    },
    draw(ctx, project) {
      for (const p of pool) {
        const s = project(p.x, p.y, p.z);
        if (!s || s.depth < 4) continue;
        const fade = Math.min(1, p.life / (p.maxLife * 0.6));
        ctx.globalAlpha = fade * 0.38;
        ctx.fillStyle = p.colour;
        const r = clamp((p.size * 150) / s.depth, 1, 13);
        ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
    clear() { pool.length = 0; },
  };
}
