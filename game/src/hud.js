// Glass HUD: compass tape, speed and altitude tapes, pitch ladder, objective
// marker, mission card, minimap, fuel/damage bars and warning captions.
// Readable at a glance, in the air and in a shrunk screenshot.

import { clamp, rad, bearingTo, distance2d, headingDelta } from './random.js';
import { altitudeFt, heightAboveGround } from './flight.js';
import { DROP_ZONE, RUNWAY } from './world.js';

const GLASS = 'rgba(10,24,38,0.55)';
const INK = '#eaf6ff';
const AMBER = '#ffd98a';

function panel(ctx, x, y, w, h, radius = 12) {
  ctx.fillStyle = GLASS;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,210,240,0.35)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

export function drawCompassTape(ctx, plane, width) {
  const w = Math.min(560, width * 0.46), x = width / 2 - w / 2, y = 16;
  panel(ctx, x, y, w, 44);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, 44, 12); ctx.clip();
  const pxPerDeg = w / 90;
  ctx.textAlign = 'center';
  for (let d = -60; d <= 60; d += 5) {
    const heading = ((Math.round(plane.heading / 5) * 5 + d) % 360 + 360) % 360;
    const sx = width / 2 + (headingDelta(plane.heading, heading)) * pxPerDeg;
    if (sx < x + 8 || sx > x + w - 8) continue;
    const major = heading % 30 === 0;
    ctx.strokeStyle = INK; ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(sx, y + 30); ctx.lineTo(sx, y + (major ? 16 : 23)); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[heading] || String(heading / 10).padStart(2, '0');
      ctx.fillStyle = heading === 0 ? AMBER : INK;
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText(label, sx, y + 15);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 8, y + 44); ctx.lineTo(width / 2 + 8, y + 44);
  ctx.lineTo(width / 2, y + 32); ctx.closePath(); ctx.fill();
  ctx.font = '800 19px ui-monospace, monospace'; ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(plane.heading)).padStart(3, '0')}°`, width / 2, y + 66);
}

function tape(ctx, x, y, h, value, step, format, label, colour) {
  panel(ctx, x, y, 92, h);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, 92, h, 12); ctx.clip();
  const centreY = y + h / 2;
  const pxPerUnit = h / (step * 6);
  const start = Math.floor((value - step * 3.4) / step) * step;
  ctx.textAlign = 'left';
  for (let v = start; v <= value + step * 3.4; v += step) {
    if (v < 0) continue;
    const sy = centreY - (v - value) * pxPerUnit;
    ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 58, sy); ctx.lineTo(x + 76, sy); ctx.stroke();
    ctx.fillStyle = INK; ctx.font = '600 14px ui-monospace, monospace';
    ctx.fillText(format(v), x + 8, sy + 5);
  }
  ctx.restore();
  // Current value box with a pointer.
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x - 4, centreY - 19, 100, 38, 8);
  ctx.fill();
  ctx.fillStyle = '#10202e';
  ctx.font = '800 21px ui-monospace, monospace'; ctx.textAlign = 'center';
  ctx.fillText(format(Math.round(value)), x + 46, centreY + 7);
  ctx.fillStyle = INK; ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(label, x + 46, y - 8);
}

export function drawTapes(ctx, plane, width, height) {
  const h = Math.min(300, height * 0.4), y = Math.max(height * 0.24, 278);
  tape(ctx, 26, y, h, plane.speedKt, 20, (v) => `${v}`, 'SPEED KT', AMBER);
  tape(ctx, width - 118, y, h, altitudeFt(plane), 200, (v) => `${v}`, 'ALTITUDE FT', '#8fe3a8');
  // Height above ground, the number that matters on final.
  const agl = Math.max(0, Math.round(heightAboveGround(plane) * 3.28084));
  ctx.fillStyle = agl < 300 && plane.airborne ? '#ffb37a' : INK;
  ctx.font = '700 15px ui-monospace, monospace'; ctx.textAlign = 'center';
  ctx.fillText(`AGL ${agl} FT`, width - 72, y + h + 26);
  ctx.fillStyle = INK;
  ctx.fillText(`V/S ${plane.vspeed >= 0 ? '+' : ''}${Math.round(plane.vspeed * 196.85)}`, width - 72, y + h + 48);
}

export function drawPitchLadder(ctx, plane, width, height) {
  const cx = width / 2, cy = height * 0.44;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rad(-plane.roll));
  ctx.strokeStyle = 'rgba(234,246,255,0.85)';
  ctx.fillStyle = 'rgba(234,246,255,0.9)';
  ctx.font = '700 13px ui-monospace, monospace';
  for (const p of [-20, -10, 10, 20]) {
    const y = (plane.pitch - p) * 7.5;
    if (Math.abs(y) > 190) continue;
    const w = Math.abs(p) === 10 ? 86 : 58;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-w, y); ctx.lineTo(-26, y); ctx.lineTo(-26, y + (p > 0 ? 9 : -9));
    ctx.moveTo(w, y); ctx.lineTo(26, y); ctx.lineTo(26, y + (p > 0 ? 9 : -9));
    ctx.stroke();
    ctx.textAlign = 'right'; ctx.fillText(String(Math.abs(p)), -w - 8, y + 4);
    ctx.textAlign = 'left'; ctx.fillText(String(Math.abs(p)), w + 8, y + 4);
  }
  ctx.restore();
  // Flight-path marker and centre dot.
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy); ctx.lineTo(cx - 13, cy);
  ctx.moveTo(cx + 13, cy); ctx.lineTo(cx + 30, cy);
  ctx.moveTo(cx, cy - 24); ctx.lineTo(cx, cy - 13);
  ctx.stroke();
}

export function drawObjectiveMarker(ctx, cam, plane, objective, width, height) {
  const p = cam.project(objective.x, objective.y, objective.z);
  const dist = distance2d(plane.x, plane.z, objective.x, objective.z);
  const bearing = bearingTo(plane.x, plane.z, objective.x, objective.z);
  let mx, my, offscreen = false;
  if (p && p.x > 70 && p.x < width - 70 && p.y > 90 && p.y < height - 120) {
    mx = p.x; my = p.y;
  } else {
    offscreen = true;
    const rel = rad(headingDelta(plane.heading, bearing));
    mx = clamp(width / 2 + Math.sin(rel) * width * 0.4, 84, width - 84);
    my = clamp(height * 0.4 - Math.cos(rel) * 60, 110, height - 170);
  }
  ctx.save();
  ctx.translate(mx, my);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = 'rgba(255,196,64,0.92)';
  ctx.strokeStyle = '#7a4d00'; ctx.lineWidth = 2;
  const s = offscreen ? 13 : 16;
  ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.strokeRect(-s / 2, -s / 2, s, s);
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.font = '700 14px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 5;
  ctx.fillText(`${objective.label} • ${dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m'}`,
    mx, my - 24);
  ctx.shadowBlur = 0;
}

export function drawMissionCard(ctx, mission, plane, height) {
  const x = 22, y = height - 162;
  panel(ctx, x, y, 330, 140);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText(mission.def.name.toUpperCase(), x + 16, y + 28);
  ctx.fillStyle = INK;
  ctx.font = '600 15px system-ui, sans-serif';
  const phaseText = {
    rings: `Thread the rings — ${mission.ringIndex} of ${mission.rings.length} done`,
    cargo: 'Drop the mail crate on the clearing — SPACE',
    landing: 'Bring her home: gear down (G), land on the strip',
    done: 'Sortie complete',
  }[mission.phase];
  ctx.fillText(phaseText, x + 16, y + 54);
  const mins = Math.floor(mission.elapsed / 60), secs = Math.floor(mission.elapsed % 60);
  ctx.font = '700 16px ui-monospace, monospace';
  ctx.fillText(`SCORE ${mission.score}`, x + 16, y + 84);
  ctx.fillText(`TIME ${mins}:${String(secs).padStart(2, '0')} / PAR ${Math.floor(mission.def.par / 60)}:${String(mission.def.par % 60).padStart(2, '0')}`,
    x + 168, y + 84);
  // Fuel and damage bars.
  const bar = (label, frac, colour, yy) => {
    ctx.fillStyle = INK; ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillText(label, x + 16, yy + 4);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath(); ctx.roundRect(x + 74, yy - 7, 150, 13, 6); ctx.fill();
    ctx.fillStyle = colour;
    ctx.beginPath(); ctx.roundRect(x + 74, yy - 7, 150 * clamp(frac, 0, 1), 13, 6); ctx.fill();
  };
  bar('FUEL', plane.fuel / 100, plane.fuel < 18 ? '#ff6a5c' : '#ffd98a', y + 104);
  bar('HULL', 1 - plane.damage / 100, plane.damage > 55 ? '#ff6a5c' : '#8fe3a8', y + 126);
  ctx.fillStyle = INK; ctx.font = '700 12px ui-monospace, monospace';
  ctx.fillText(`${Math.round(plane.fuel)}%`, x + 234, y + 108);
  ctx.fillText(`${100 - Math.round(plane.damage)}%`, x + 234, y + 130);
}

export function drawMinimap(ctx, mission, plane, width) {
  const size = 168, x = width - size - 22, y = 84;
  panel(ctx, x, y, size, size, 14);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, size, size, 14); ctx.clip();
  ctx.fillStyle = 'rgba(24,86,140,0.85)';
  ctx.fillRect(x, y, size, size);
  const scale = size / 15000;
  const map = (wx, wz) => [x + size / 2 + (wx - plane.x) * scale, y + size / 2 - (wz - plane.z) * scale];
  // Island blobs.
  ctx.fillStyle = 'rgba(84,150,80,0.95)';
  for (const [ix, iz, r] of [[0, -400, 2400], [2600, 1800, 1700], [-3200, 2600, 1900],
    [5200, 5200, 2300], [-5600, 6400, 2100], [900, 7600, 2600], [-1800, -5200, 2000],
    [4600, -4600, 1800], [-7200, -1400, 1700], [8200, 900, 2000]]) {
    const [mx, my] = map(ix, iz);
    ctx.beginPath(); ctx.arc(mx, my, r * scale * 0.82, 0, Math.PI * 2); ctx.fill();
  }
  // Route line through remaining rings to the drop zone and home.
  ctx.strokeStyle = 'rgba(255,217,138,0.8)';
  ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
  ctx.beginPath();
  let [sx, sy] = map(plane.x, plane.z);
  ctx.moveTo(sx, sy);
  for (let i = mission.ringIndex; i < mission.rings.length; i++) {
    const [mx, my] = map(mission.rings[i].x, mission.rings[i].z);
    ctx.lineTo(mx, my);
  }
  if (mission.phase !== 'landing' && mission.phase !== 'done') {
    const [dx, dy] = map(DROP_ZONE.x, DROP_ZONE.z);
    ctx.lineTo(dx, dy);
  }
  const [hx, hy] = map(RUNWAY.x, RUNWAY.z);
  ctx.lineTo(hx, hy);
  ctx.stroke();
  ctx.setLineDash([]);
  mission.rings.forEach((ring, i) => {
    const [mx, my] = map(ring.x, ring.z);
    ctx.fillStyle = ring.passed ? '#5adc82' : i === mission.ringIndex ? '#ffc440' : '#6ed2ff';
    ctx.beginPath(); ctx.arc(mx, my, i === mission.ringIndex ? 5.5 : 4, 0, Math.PI * 2); ctx.fill();
  });
  const [dx, dy] = map(DROP_ZONE.x, DROP_ZONE.z);
  ctx.fillStyle = '#ff8a5c';
  ctx.fillRect(dx - 5, dy - 5, 10, 10);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(hx, hy + 11); ctx.lineTo(hx, hy - 11); ctx.stroke();
  // Own ship arrow.
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate(rad(plane.heading));
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#10202e'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -11); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = INK; ctx.font = '700 12px system-ui, sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('ARCHIPELAGO', x + 12, y + 20);
  ctx.fillStyle = AMBER; ctx.textAlign = 'right';
  ctx.fillText('N ↑', x + size - 12, y + 20);
}

export function drawWarnings(ctx, plane, mission, width, height, time) {
  const warnings = [];
  if (plane.stalled) warnings.push(['STALL — NOSE DOWN, ADD POWER', '#ff6a5c']);
  if (plane.fuel < 18 && plane.fuel > 0) warnings.push(['LOW FUEL', '#ffb37a']);
  if (plane.fuel <= 0) warnings.push(['ENGINE STARVED — GLIDE HOME', '#ff6a5c']);
  if (mission.phase === 'landing' && !plane.gearDown && heightAboveGround(plane) < 260) {
    warnings.push(['GEAR UP — PRESS G', '#ff6a5c']);
  }
  if (plane.airborne && heightAboveGround(plane) < 55 && plane.vspeed < -6) {
    warnings.push(['SINK RATE', '#ffb37a']);
  }
  warnings.slice(0, 2).forEach(([text, colour], i) => {
    if (Math.floor(time * 2.4) % 2 === 1 && colour === '#ff6a5c') return;
    const w = ctx.measureText(text).width + 190;
    panel(ctx, width / 2 - w / 2, height * 0.185 + i * 46, w, 38, 9);
    ctx.fillStyle = colour;
    ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText(`⚠ ${text}`, width / 2, height * 0.185 + i * 46 + 26);
  });
}

export function drawToast(ctx, toast, width, height) {
  if (!toast) return;
  ctx.font = '800 30px system-ui, sans-serif';
  const w = ctx.measureText(toast.text).width + 64;
  const alpha = clamp(toast.life, 0, 1);
  ctx.globalAlpha = alpha;
  panel(ctx, width / 2 - w / 2, height * 0.30, w, 56, 14);
  ctx.fillStyle = toast.colour || AMBER;
  ctx.textAlign = 'center';
  ctx.fillText(toast.text, width / 2, height * 0.30 + 38);
  ctx.globalAlpha = 1;
}
