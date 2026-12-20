// The archipelago: island heightfield, the home runway, scenery placement
// and the ring routes each sortie flies. World units are metres; x is east,
// z is north, y is altitude above the sea.

import { mulberry32, ridgeNoise, clamp, lerp } from './random.js';

export const RUNWAY = {
  x: 0, z: 0, headingDeg: 0, length: 1500, width: 64, elevation: 14,
};

// Island peaks: [x, z, radius, height]. The home island sits at the origin;
// the rest form a recognisable chain the pilot learns sortie by sortie.
const ISLANDS = [
  [0, -400, 2400, 150], [2600, 1800, 1700, 320], [-3200, 2600, 1900, 260],
  [5200, 5200, 2300, 460], [-5600, 6400, 2100, 380], [900, 7600, 2600, 520],
  [-1800, -5200, 2000, 300], [4600, -4600, 1800, 240], [-7200, -1400, 1700, 220],
  [8200, 900, 2000, 300], [2400, 11200, 2400, 420], [-4600, 10800, 1900, 340],
  [9800, 7200, 2200, 380], [-9800, 5200, 2000, 300], [600, -9800, 2300, 360],
];

function islandHeight(x, z) {
  let h = -26; // seabed
  for (const [ix, iz, r, peak] of ISLANDS) {
    const dx = x - ix, dz = z - iz;
    const d2 = (dx * dx + dz * dz) / (r * r);
    if (d2 > 4) continue;
    const fall = Math.exp(-d2 * 1.35);
    const ridge = 1 + ridgeNoise(x, z) * 0.45;
    h = Math.max(h, peak * fall * ridge - 18 * (1 - fall));
  }
  return h;
}

// Flatten a bench for the runway and its apron so landings have somewhere sane.
function runwayBench(x, z, h) {
  const dx = Math.abs(x - RUNWAY.x);
  const dz = Math.abs(z - RUNWAY.z);
  const innerX = 260, outerX = 950, innerZ = 980, outerZ = 1750;
  if (dx > outerX || dz > outerZ) return h;
  const tx = clamp((dx - innerX) / (outerX - innerX), 0, 1);
  const tz = clamp((dz - innerZ) / (outerZ - innerZ), 0, 1);
  const t = Math.max(tx, tz);
  const smooth = t * t * (3 - 2 * t);
  return lerp(RUNWAY.elevation, h, smooth);
}

export function terrainHeight(x, z) {
  return runwayBench(x, z, islandHeight(x, z));
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 + 6 &&
    Math.abs(z - RUNWAY.z) <= RUNWAY.length / 2;
}

// Colour ramp for a terrain quad from its height and steepness.
export function terrainColour(h, slope, jitter) {
  if (h < 1.5) return [232, 214, 160];            // wet sand
  if (h < 7) return [240, 224, 168];              // dry beach
  if (h < 60) return jitter > 0.5 ? [86, 158, 74] : [74, 142, 66];   // grass
  if (h < 170) return jitter > 0.5 ? [52, 118, 58] : [44, 104, 52];  // forest
  if (h < 300) return slope > 0.55 ? [128, 116, 102] : [96, 128, 70]; // rock / scrub
  if (h < 430) return [146, 134, 120];            // bare rock
  return [238, 242, 246];                          // summit snow
}

// Deterministic scenery: palms and pines on the slopes, houses and hangars
// near the field, boats on the water, clouds drifting over the chain.
export function buildScenery() {
  const rng = mulberry32(20261220);
  const trees = [], houses = [], boats = [], clouds = [];
  for (let i = 0; i < 2600 && trees.length < 900; i++) {
    const x = (rng() - 0.5) * 19000, z = (rng() - 0.5) * 19000;
    const h = terrainHeight(x, z);
    if (h < 6 || h > 240) continue;
    if (Math.abs(x) < 340 && Math.abs(z) < 1150) continue; // keep the field clear
    trees.push({ x, z, h, s: 0.7 + rng() * 0.9, palm: h < 45 });
  }
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (180 + rng() * 420), z = -700 + rng() * 1400;
    houses.push({ x, z, h: terrainHeight(x, z), s: 0.8 + rng() * 0.7, hue: rng() });
  }
  for (let i = 0; i < 26; i++) {
    const x = (rng() - 0.5) * 16000, z = (rng() - 0.5) * 16000;
    if (terrainHeight(x, z) > -4) continue;
    boats.push({ x, z, a: rng() * Math.PI * 2, s: 0.8 + rng() * 0.8 });
  }
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: (rng() - 0.5) * 24000, z: (rng() - 0.5) * 24000,
      y: 620 + rng() * 700, s: 260 + rng() * 520, drift: 2 + rng() * 4,
    });
  }
  return { trees, houses, boats, clouds };
}

// A ring route: a climbing, turning slalom out over the islands and back.
// Each ring faces along the route so threading it feels like a gate.
export function buildRingRoute(count, seed) {
  const rng = mulberry32(seed);
  const rings = [];
  let x = 0, z = 1500, heading = 18, y = 320;
  for (let i = 0; i < count; i++) {
    const step = 1500 + rng() * 700;
    heading += (rng() - 0.5) * 64;
    heading = clamp(heading, -75, 75);
    x += Math.sin(heading * Math.PI / 180) * step;
    z += Math.cos(heading * Math.PI / 180) * step;
    y = clamp(y + (rng() - 0.42) * 260, 190, 780);
    rings.push({ x, y: Math.max(y, terrainHeight(x, z) + 150), z, heading, r: 52, passed: false });
  }
  return rings;
}

// The cargo drop zone: a marked clearing on the second island.
export const DROP_ZONE = { x: 2550, z: 2050, r: 95 };
