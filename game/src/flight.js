// Flight model: throttle, energy, stall, banked turns, wind, fuel, damage
// and the landing verdict. Arcade-honest: speed is life, pitch trades speed
// for height, and a heavy arrival bends the aeroplane.

import { clamp, rad, deg } from './random.js';
import { terrainHeight, onRunway, RUNWAY } from './world.js';

export const KT = 0.514444; // knots to metres per second

export function createAircraft() {
  return {
    x: 0, y: RUNWAY.elevation + 2, z: -RUNWAY.length / 2 + 120,
    heading: 0, pitch: 0, roll: 0,
    speedKt: 0, throttle: 0, vspeed: 0, // m/s
    fuel: 100, damage: 0, gearDown: true, flaps: 0,
    airborne: false, stalled: false, crashed: false, landed: false,
    groundRoll: 0, buffet: 0,
  };
}

export function resetForTakeoff(plane) {
  Object.assign(plane, createAircraft());
  return plane;
}

// One physics step. `input` carries pitch/roll stick (-1..1) and throttle
// change; `wind` is {x, z} m/s. Returns events the game reacts to.
export function stepFlight(plane, input, wind, dt) {
  const events = [];
  if (plane.crashed) return events;

  plane.throttle = clamp(plane.throttle + input.throttle * dt * 0.55, 0, 1);
  const authority = clamp(plane.speedKt / 85, 0.15, 1); // controls bite with speed
  plane.pitch = clamp(plane.pitch + input.pitch * 26 * authority * dt, -38, 34);
  plane.roll = clamp(plane.roll + input.roll * 95 * authority * dt, -72, 72);
  if (Math.abs(input.roll) < 0.05) plane.roll -= plane.roll * Math.min(1, dt * 1.6);
  if (Math.abs(input.pitch) < 0.05 && plane.airborne) {
    plane.pitch -= plane.pitch * Math.min(1, dt * 0.55);
  }

  // Energy: engine pushes toward a throttle speed, pitch bleeds or adds.
  const gearDrag = plane.gearDown ? 9 : 0;
  const flapDrag = plane.flaps * 7;
  const targetKt = plane.throttle * 168 - gearDrag - flapDrag;
  plane.speedKt += (targetKt - plane.speedKt) * Math.min(1, dt * 0.32);
  plane.speedKt -= Math.sin(rad(plane.pitch)) * 46 * dt;      // climb costs speed
  plane.speedKt -= Math.abs(plane.roll) * 0.045 * dt * 10;    // hard turns scrub speed
  plane.speedKt = clamp(plane.speedKt, 0, 215);

  const stallKt = 54 + plane.flaps * -7 + Math.abs(plane.roll) * 0.22;
  plane.stalled = plane.airborne && plane.speedKt < stallKt;
  plane.buffet = plane.stalled ? Math.min(1, plane.buffet + dt * 3) : Math.max(0, plane.buffet - dt * 2);
  if (plane.stalled) {
    plane.pitch = clamp(plane.pitch - 30 * dt, -38, 34);     // nose drops
    if (!plane._stallWarned) { events.push('stall'); plane._stallWarned = true; }
  } else plane._stallWarned = false;

  // Banked turn: rate grows with bank, shrinks with speed.
  if (plane.airborne) {
    const turnRate = deg(9.81 * Math.tan(rad(clamp(plane.roll, -65, 65))) /
      Math.max(28, plane.speedKt * KT));
    plane.heading = (plane.heading + clamp(turnRate, -26, 26) * dt + 360) % 360;
  }

  const v = plane.speedKt * KT;
  const climb = Math.sin(rad(plane.pitch)) * v * (plane.stalled ? 0.35 : 1);
  plane.vspeed = plane.airborne ? climb - (plane.stalled ? 7 : 0) : 0;
  plane.x += (Math.sin(rad(plane.heading)) * v + wind.x) * dt;
  plane.z += (Math.cos(rad(plane.heading)) * v + wind.z) * dt;
  plane.y += plane.vspeed * dt;

  // Fuel burn: full throttle drinks, idle sips. Empty tanks stop the engine.
  if (plane.fuel > 0) plane.fuel = Math.max(0, plane.fuel - dt * (0.025 + plane.throttle * 0.105));
  else if (plane.throttle > 0) { plane.throttle = 0; events.push('fuel-empty'); }

  const ground = terrainHeight(plane.x, plane.z);
  const floorY = Math.max(ground, 0) + 2;
  if (!plane.airborne) {
    plane.y = floorY;
    plane.pitch = clamp(plane.pitch, 0, plane.speedKt > 58 ? 14 : 2);
    if (plane.speedKt > 66 && plane.pitch > 4) {
      plane.airborne = true; plane.landed = false; events.push('liftoff');
    }
    if (plane.speedKt < 2 && plane.throttle < 0.05) plane.groundRoll = 0;
  } else if (plane.y <= floorY) {
    plane.y = floorY;
    const verdict = landingVerdict(plane, ground);
    events.push(verdict.kind);
    plane.damage = clamp(plane.damage + verdict.damage, 0, 100);
    if (verdict.kind === 'crash' || plane.damage >= 100) {
      plane.crashed = true; plane.speedKt = 0;
    } else {
      plane.airborne = false; plane.landed = true;
      plane.pitch = 0; plane.roll *= 0.3;
      if (verdict.kind === 'hard-landing') plane.speedKt *= 0.55;
    }
  }
  return events;
}

// How an arrival reads: greased, firm, hard, or a crash — and what it costs.
export function landingVerdict(plane, groundHeight) {
  const sink = -plane.vspeed;
  const onStrip = onRunway(plane.x, plane.z);
  const aligned = Math.min(
    Math.abs(((plane.heading % 360) + 360) % 360),
    Math.abs((((plane.heading % 360) + 360) % 360) - 360),
    Math.abs((((plane.heading % 360) + 360) % 360) - 180),
  ) < 14;
  if (groundHeight < 0.5) return { kind: 'crash', damage: 100, note: 'Ditched in the sea' };
  if (!plane.gearDown) return { kind: 'crash', damage: 85, note: 'Belly landing — gear was up' };
  if (Math.abs(plane.roll) > 26) return { kind: 'crash', damage: 100, note: 'Wingtip strike' };
  if (sink > 9 || plane.speedKt > 150) return { kind: 'crash', damage: 100, note: 'Arrived far too fast' };
  if (!onStrip || !aligned) {
    return sink > 4.5
      ? { kind: 'hard-landing', damage: 34, note: 'Rough field arrival' }
      : { kind: 'hard-landing', damage: 16, note: 'Off-strip landing' };
  }
  if (sink <= 1.6 && plane.speedKt <= 92) return { kind: 'greased', damage: 0, note: 'Greased it on' };
  if (sink <= 3.4) return { kind: 'landing', damage: 0, note: 'Firm but fine' };
  return { kind: 'hard-landing', damage: 22, note: 'Heavy arrival — check the gear' };
}

export function altitudeFt(plane) { return Math.max(0, plane.y * 3.28084); }
export function heightAboveGround(plane) {
  return plane.y - Math.max(terrainHeight(plane.x, plane.z), 0);
}
