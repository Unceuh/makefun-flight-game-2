// Seeded randomness and small math helpers shared by the whole game.
// Everything procedural (islands, trees, clouds) derives from fixed seeds,
// so every pilot flies over the same archipelago on every run.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const deg = (r) => (r * 180) / Math.PI;
export const rad = (d) => (d * Math.PI) / 180;

// Shortest signed turn from one heading to another, in degrees (-180..180).
export function headingDelta(fromDeg, toDeg) {
  let d = (toDeg - fromDeg) % 360;
  if (d > 180) d -= 360;
  if (d < -180) d += 360;
  return d;
}

export function bearingTo(x0, z0, x1, z1) {
  const b = deg(Math.atan2(x1 - x0, z1 - z0));
  return (b + 360) % 360;
}

export function distance2d(x0, z0, x1, z1) {
  return Math.hypot(x1 - x0, z1 - z0);
}

// Smooth value noise from layered sines; cheap and fully deterministic.
export function ridgeNoise(x, z) {
  return (
    Math.sin(x * 0.0011 + Math.sin(z * 0.0007) * 2.1) * 0.55 +
    Math.sin(z * 0.0017 + Math.sin(x * 0.0009) * 1.7) * 0.3 +
    Math.sin((x + z) * 0.0042) * 0.15
  );
}
