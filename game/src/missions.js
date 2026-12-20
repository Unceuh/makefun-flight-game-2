// Sorties: each is a small story with different goals — thread the rings,
// drop the mail crate on the clearing, then bring her home and land.
// Later sorties add wind, dusk light, tighter rings and less fuel margin.

import { buildRingRoute, DROP_ZONE } from './world.js';

export const SORTIES = [
  {
    name: 'Sortie 1 — Morning Mail Run', rings: 5, seed: 1101,
    wind: { x: 1.5, z: -1 }, light: 'morning', par: 560,
    brief: 'Thread 5 rings, drop the crate on the clearing, land back home.',
  },
  {
    name: 'Sortie 2 — Golden Hour Delivery', rings: 7, seed: 2202,
    wind: { x: 4.5, z: -2.5 }, light: 'golden', par: 640,
    brief: 'Crosswind and fading light: 7 rings, one crate — mind your fuel.',
  },
  {
    name: 'Sortie 3 — Dusk Run Home', rings: 9, seed: 3303,
    wind: { x: -6, z: 3.5 }, light: 'dusk', par: 780,
    brief: 'Last light, gusting wind: 9 rings, then find the lit runway.',
  },
];

export function createMission(sortieIndex) {
  const def = SORTIES[Math.min(sortieIndex, SORTIES.length - 1)];
  return {
    def, index: sortieIndex,
    phase: 'rings',           // rings -> cargo -> landing -> done
    rings: buildRingRoute(def.rings, def.seed),
    ringIndex: 0, crateDropped: false, crateScore: 0,
    score: 0, elapsed: 0, messages: [], finished: false,
  };
}

export function currentObjective(mission) {
  if (mission.phase === 'rings') {
    const ring = mission.rings[mission.ringIndex];
    return { kind: 'ring', x: ring.x, y: ring.y, z: ring.z,
      label: `Ring ${mission.ringIndex + 1} of ${mission.rings.length}` };
  }
  if (mission.phase === 'cargo') {
    return { kind: 'cargo', x: DROP_ZONE.x, y: 120, z: DROP_ZONE.z,
      label: 'Drop the crate on the clearing (SPACE)' };
  }
  if (mission.phase === 'landing') {
    return { kind: 'runway', x: 0, y: 60, z: -350, label: 'Land on the home runway' };
  }
  return { kind: 'done', x: 0, y: 0, z: 0, label: 'Sortie complete' };
}

// Ring threading: crossing the ring plane within its radius counts; a near
// miss still earns a smaller score so a sortie never dead-ends.
export function checkRing(mission, plane, prev) {
  if (mission.phase !== 'rings') return null;
  const ring = mission.rings[mission.ringIndex];
  const nx = Math.sin(ring.heading * Math.PI / 180);
  const nz = Math.cos(ring.heading * Math.PI / 180);
  const before = (prev.x - ring.x) * nx + (prev.z - ring.z) * nz;
  const after = (plane.x - ring.x) * nx + (plane.z - ring.z) * nz;
  if (before === 0 || Math.sign(before) === Math.sign(after)) return null;
  const t = Math.abs(before) / (Math.abs(before) + Math.abs(after));
  const cx = prev.x + (plane.x - prev.x) * t;
  const cy = prev.y + (plane.y - prev.y) * t;
  const cz = prev.z + (plane.z - prev.z) * t;
  const off = Math.hypot(cx - ring.x, cy - ring.y, cz - ring.z);
  ring.passed = true;
  mission.ringIndex += 1;
  let result;
  if (off <= ring.r) {
    const centred = Math.round(300 * (1 - off / ring.r));
    mission.score += 500 + centred;
    result = { kind: 'ring', text: off < ring.r * 0.35 ? 'Dead centre! +800' : `Through the ring +${500 + centred}` };
  } else if (off <= ring.r * 2.1) {
    mission.score += 150;
    result = { kind: 'ring-near', text: 'Near miss +150' };
  } else {
    result = { kind: 'ring-miss', text: 'Ring missed' };
  }
  if (mission.ringIndex >= mission.rings.length) mission.phase = 'cargo';
  return result;
}

export function scoreCrateDrop(mission, crate) {
  const off = Math.hypot(crate.x - DROP_ZONE.x, crate.z - DROP_ZONE.z);
  mission.crateScore = off <= DROP_ZONE.r
    ? Math.round(900 * (1 - off / DROP_ZONE.r)) + 300
    : Math.max(0, Math.round(300 - (off - DROP_ZONE.r) * 0.8));
  mission.score += mission.crateScore;
  mission.phase = 'landing';
  return off <= DROP_ZONE.r
    ? `Crate on the clearing! +${mission.crateScore}`
    : `Crate down ${Math.round(off)} m out +${mission.crateScore}`;
}

export function finishSortie(mission, plane, verdictNote) {
  const timeBonus = Math.max(0, Math.round((mission.def.par - mission.elapsed) * 4));
  const fuelBonus = Math.round(plane.fuel * 6);
  const gentleBonus = plane.damage === 0 ? 400 : 0;
  mission.score += 700 + timeBonus + fuelBonus + gentleBonus;
  mission.finished = true;
  mission.phase = 'done';
  return { timeBonus, fuelBonus, gentleBonus, note: verdictNote };
}

export function gradeFor(score, sortieIndex) {
  const base = [2600, 3400, 4300][Math.min(sortieIndex, 2)];
  if (score >= base * 1.35) return 'S — Sky Courier Ace';
  if (score >= base * 1.1) return 'A — Trusted Mail Pilot';
  if (score >= base * 0.8) return 'B — Steady Hand';
  if (score >= base * 0.5) return 'C — Still Learning the Chain';
  return 'D — The Mail Got Wet';
}
