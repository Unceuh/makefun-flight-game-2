// Scene renderer: a projected heightfield archipelago under a gradient sky,
// drawn with plain canvas polygons, painter-sorted far to near. Chase and
// cockpit cameras share the same projection; the HUD is drawn separately.

import { clamp, lerp, rad, mulberry32 } from './random.js';
import { terrainHeight, terrainColour, RUNWAY, DROP_ZONE } from './world.js';

export const LIGHTING = {
  morning: { skyTop: '#2e6fd8', skyMid: '#7db8ec', horizon: '#dff0f7', sun: '#fff3c4',
    fog: [214, 236, 246], sea: [26, 110, 168], seaDeep: [14, 72, 128], ambient: 1 },
  golden: { skyTop: '#3a5fa8', skyMid: '#e8975a', horizon: '#ffd9a0', sun: '#ffe9b0',
    fog: [246, 205, 160], sea: [38, 104, 150], seaDeep: [20, 66, 110], ambient: 0.94 },
  dusk: { skyTop: '#1c2a5e', skyMid: '#7a4a8c', horizon: '#f2997a', sun: '#ffb37a',
    fog: [196, 150, 150], sea: [24, 62, 108], seaDeep: [12, 38, 76], ambient: 0.82 },
};

function fogged(rgb, dist, light) {
  const t = clamp(dist / 9500, 0, 0.88);
  const f = light.fog;
  return `rgb(${Math.round(lerp(rgb[0], f[0], t))},${Math.round(lerp(rgb[1], f[1], t))},${Math.round(lerp(rgb[2], f[2], t))})`;
}

// Camera basis from heading/pitch/roll; project() maps world to screen.
export function makeCamera(plane, mode, width, height, time) {
  const shake = plane.buffet * 3.2 + (plane.damage > 55 ? 1.2 : 0);
  const shX = Math.sin(time * 47) * shake, shY = Math.cos(time * 53) * shake;
  let camX, camY, camZ, heading, pitch, roll;
  if (mode === 'cockpit') {
    camX = plane.x; camY = plane.y + 2.2; camZ = plane.z;
    heading = plane.heading; pitch = plane.pitch; roll = plane.roll;
  } else {
    const back = 30, up = 9.5;
    camX = plane.x - Math.sin(rad(plane.heading)) * back;
    camZ = plane.z - Math.cos(rad(plane.heading)) * back;
    camY = plane.y + up - Math.sin(rad(plane.pitch)) * back * 0.55;
    heading = plane.heading; pitch = plane.pitch * 0.72 - 4; roll = plane.roll * 0.82;
  }
  const ch = Math.cos(rad(heading)), sh = Math.sin(rad(heading));
  const cp = Math.cos(rad(pitch)), sp = Math.sin(rad(pitch));
  const fwd = [sh * cp, sp, ch * cp];
  let right = [ch, 0, -sh];
  let up = [fwd[1] * right[2] - fwd[2] * right[1],
            fwd[2] * right[0] - fwd[0] * right[2],
            fwd[0] * right[1] - fwd[1] * right[0]];
  const cr = Math.cos(rad(roll)), sr = Math.sin(rad(roll));
  const r2 = right.map((v, i) => v * cr + up[i] * sr);
  const u2 = up.map((v, i) => up[i] * cr - right[i] * sr);
  right = r2; up = u2;
  const focal = height * 1.02;
  const cx = width / 2 + shX, cy = height * (mode === 'cockpit' ? 0.46 : 0.44) + shY;
  function project(x, y, z) {
    const dx = x - camX, dy = y - camY, dz = z - camZ;
    const depth = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
    if (depth < 2) return null;
    const sx = dx * right[0] + dy * right[1] + dz * right[2];
    const sy = dx * up[0] + dy * up[1] + dz * up[2];
    return { x: cx + (sx / depth) * focal, y: cy - (sy / depth) * focal, depth };
  }
  return { project, camX, camY, camZ, heading, pitch, roll, focal, cx, cy, fwd, right };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

export function drawSky(ctx, cam, light, width, height, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, light.skyTop);
  grad.addColorStop(0.52, light.skyMid);
  grad.addColorStop(0.78, light.horizon);
  grad.addColorStop(1, light.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
  // Sun disc with a soft halo, placed on a fixed bearing per time of day.
  const sun = cam.project(cam.camX + 5200, cam.camY + 2600, cam.camZ + 8200);
  if (sun) {
    const halo = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 190);
    halo.addColorStop(0, 'rgba(255,244,200,0.95)');
    halo.addColorStop(0.25, 'rgba(255,226,160,0.45)');
    halo.addColorStop(1, 'rgba(255,226,160,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(sun.x - 200, sun.y - 200, 400, 400);
    ctx.fillStyle = light.sun;
    ctx.beginPath(); ctx.arc(sun.x, sun.y, 34, 0, Math.PI * 2); ctx.fill();
  }
  void time;
}

// The terrain mesh: rows of samples fanning ahead of the camera, spacing
// growing with distance so near detail and far islands share one draw.
export function drawTerrain(ctx, cam, light) {
  const rows = [];
  const ROWS = 34, COLS = 44;
  const ch = Math.cos(rad(cam.heading)), sh = Math.sin(rad(cam.heading));
  for (let r = 0; r <= ROWS; r++) {
    const dist = 60 * Math.pow(1.24, r); // 60 m .. ~11 km
    const half = dist * 1.25 + 120;
    const row = [];
    for (let c = 0; c <= COLS; c++) {
      const lat = -half + (2 * half * c) / COLS;
      const x = cam.camX + sh * dist + ch * lat;
      const z = cam.camZ + ch * dist - sh * lat;
      const h = terrainHeight(x, z);
      row.push({ x, z, h, p: cam.project(x, Math.max(h, 0), z) });
    }
    rows.push({ dist, row });
  }
  const rng = mulberry32(777);
  const jitter = [];
  for (let i = 0; i < ROWS * COLS; i++) jitter.push(rng());
  for (let r = ROWS - 1; r >= 0; r--) {
    const near = rows[r].row, far = rows[r + 1].row, dist = rows[r].dist;
    for (let c = 0; c < COLS; c++) {
      const a = near[c], b = near[c + 1], d = far[c + 1], e = far[c];
      if (!a.p || !b.p || !d.p || !e.p) continue;
      const hAvg = (a.h + b.h + d.h + e.h) / 4;
      let fill;
      if (hAvg < 0.4) {
        const sparkle = jitter[r * COLS + c] > 0.86 ? 26 : 0;
        const base = dist < 1400 ? light.sea : light.seaDeep;
        fill = fogged([base[0] + sparkle, base[1] + sparkle, base[2] + sparkle], dist, light);
      } else {
        const slope = Math.abs(e.h - a.h) / Math.max(40, dist * 0.24);
        const rgb = terrainColour(hAvg, slope, jitter[r * COLS + c]);
        const patch = 0.9 + jitter[(r * COLS + c + 137) % jitter.length] * 0.2;
        const shade = clamp(1 - slope * 0.5, 0.55, 1.06) * light.ambient * patch;
        fill = fogged(rgb.map((v) => v * shade), dist, light);
      }
      poly(ctx, [a.p, b.p, d.p, e.p], fill);
      ctx.strokeStyle = fill; ctx.lineWidth = 1.1; ctx.stroke();
    }
  }
}

export function drawClouds(ctx, cam, clouds, light, time) {
  const sorted = clouds
    .map((c) => ({ c, p: cam.project(c.x + Math.sin(time * 0.01 + c.z) * 30, c.y, c.z) }))
    .filter((o) => o.p && o.p.depth < 14000)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const { c, p } of sorted) {
    const w = Math.min(430, (c.s * cam.focal) / p.depth);
    if (w < 6) continue;
    const alpha = clamp(1.15 - p.depth / 12000, 0.25, 0.92);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = light === LIGHTING.dusk ? '#e8b7c8' : '#ffffff';
    for (const [ox, oy, s] of [[0, 0, 1], [-0.42, 0.1, 0.72], [0.44, 0.08, 0.78], [0.05, -0.2, 0.66]]) {
      ctx.beginPath();
      ctx.ellipse(p.x + ox * w, p.y + oy * w * 0.42, w * 0.5 * s, w * 0.21 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = alpha * 0.35;
    ctx.fillStyle = '#9db8cc';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + w * 0.13, w * 0.52, w * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Runway strip with markings, threshold bars, edge lights and PAPI lamps.
export function drawRunway(ctx, cam, time, dusk) {
  const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2, y = RUNWAY.elevation + 0.4;
  const corners = [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]]
    .map(([x, z]) => cam.project(x, y, z));
  if (corners.some((p) => !p)) return;
  poly(ctx, corners, '#3c4148');
  const strip = (x0, z0, x1, z1, colour) => {
    const pts = [[x0, z0], [x1, z1], [x1, z1 + 0.01], [x0, z0 + 0.01]];
    void pts;
    const a = cam.project(x0, y + 0.15, z0), b = cam.project(x1, y + 0.15, z1);
    if (!a || !b) return;
    ctx.strokeStyle = colour;
    ctx.lineWidth = Math.max(1, 900 / a.depth);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  };
  strip(-hw + 2, -hl, -hw + 2, hl, '#e8ecf0');
  strip(hw - 2, -hl, hw - 2, hl, '#e8ecf0');
  for (let z = -hl + 90; z < hl - 60; z += 120) strip(0, z, 0, z + 55, '#f4f6f8');
  for (const endZ of [-hl + 26, hl - 26]) {
    for (let i = -3; i <= 3; i++) {
      if (i === 0) continue;
      strip(i * 7.5, endZ - 22, i * 7.5, endZ + 22, '#f4f6f8');
    }
  }
  // Edge lights and threshold greens/reds, brighter as light fades.
  for (let z = -hl; z <= hl; z += 100) {
    for (const x of [-hw - 4, hw + 4]) {
      const p = cam.project(x, y + 1, z);
      if (!p || p.depth > 6000) continue;
      ctx.fillStyle = dusk ? '#ffd98a' : '#fff2c0';
      ctx.beginPath(); ctx.arc(p.x, p.y, clamp(260 / p.depth, 1, 4), 0, Math.PI * 2); ctx.fill();
    }
  }
  const papi = [[-hw - 16, -hl + 320], [-hw - 24, -hl + 320], [-hw - 32, -hl + 320], [-hw - 40, -hl + 320]];
  papi.forEach(([x, z], i) => {
    const p = cam.project(x, y + 1.5, z);
    if (!p) return;
    ctx.fillStyle = i < 2 ? '#ff5a4e' : '#ffffff';
    ctx.beginPath(); ctx.arc(p.x, p.y, clamp(340 / p.depth, 1.2, 5), 0, Math.PI * 2); ctx.fill();
  });
  void time;
}

// Tower, hangars and houses: simple lit boxes that read as a home field.
export function drawBuildings(ctx, cam, houses, dusk) {
  const items = [];
  const tower = { x: 210, z: -420, h: 14, w: 26, tall: 62, colour: '#d8dde2' };
  items.push(tower);
  items.push({ x: -240, z: -300, h: 14, w: 90, tall: 24, colour: '#8a97a5' });
  items.push({ x: -260, z: 60, h: 14, w: 80, tall: 22, colour: '#7c8b99' });
  items.push({ x: 250, z: 320, h: 14, w: 84, tall: 23, colour: '#93a2b0' });
  for (const house of houses) {
    items.push({ x: house.x, z: house.z, h: house.h, w: 22 * house.s, tall: 13 * house.s,
      colour: ['#e6d7bd', '#d9c6a8', '#cfe0e8', '#e8cdbd'][Math.floor(house.hue * 4)] });
  }
  const drawn = items
    .map((b) => ({ b, base: cam.project(b.x, b.h, b.z) }))
    .filter((o) => o.base && o.base.depth < 7000)
    .sort((a, b2) => b2.base.depth - a.base.depth);
  for (const { b, base } of drawn) {
    const top = cam.project(b.x, b.h + b.tall, b.z);
    if (!top) continue;
    const w = Math.max(2, (b.w * cam.focal) / base.depth);
    const hgt = base.y - top.y;
    ctx.fillStyle = b.colour;
    ctx.fillRect(base.x - w / 2, top.y, w, hgt);
    ctx.fillStyle = 'rgba(70,52,44,0.9)';
    ctx.beginPath();
    ctx.moveTo(base.x - w * 0.58, top.y);
    ctx.lineTo(base.x, top.y - hgt * 0.34);
    ctx.lineTo(base.x + w * 0.58, top.y);
    ctx.closePath(); ctx.fill();
    if (dusk || b.tall > 40) {
      ctx.fillStyle = '#ffd98a';
      const rows = b.tall > 40 ? 5 : 1;
      for (let r = 0; r < rows; r++) {
        ctx.fillRect(base.x - w * 0.28, top.y + hgt * (0.18 + r * 0.16), w * 0.16, Math.max(1.5, hgt * 0.07));
        ctx.fillRect(base.x + w * 0.12, top.y + hgt * (0.18 + r * 0.16), w * 0.16, Math.max(1.5, hgt * 0.07));
      }
    }
    if (b.tall > 40) { // tower cab + beacon
      ctx.fillStyle = '#2c4a66';
      ctx.fillRect(base.x - w * 0.62, top.y - hgt * 0.16, w * 1.24, hgt * 0.16);
      ctx.fillStyle = '#7fd4ff';
      ctx.fillRect(base.x - w * 0.55, top.y - hgt * 0.13, w * 1.1, hgt * 0.08);
    }
  }
}

export function drawTreesAndBoats(ctx, cam, scenery) {
  const trees = scenery.trees
    .map((t) => ({ t, p: cam.project(t.x, t.h, t.z) }))
    .filter((o) => o.p && o.p.depth < 4200)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const { t, p } of trees) {
    const hgt = ((t.palm ? 17 : 24) * t.s * cam.focal) / p.depth;
    if (hgt < 2.5) continue;
    ctx.strokeStyle = '#6b4a2f';
    ctx.lineWidth = Math.max(1, hgt * 0.06);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - hgt * 0.55); ctx.stroke();
    if (t.palm) {
      ctx.strokeStyle = '#3f9e4d';
      ctx.lineWidth = Math.max(1, hgt * 0.05);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI - Math.PI * 0.05;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - hgt * 0.55);
        ctx.quadraticCurveTo(p.x + Math.cos(a) * hgt * 0.4, p.y - hgt * (0.55 + Math.sin(a) * 0.34),
          p.x + Math.cos(a) * hgt * 0.62, p.y - hgt * (0.42 + Math.sin(a) * 0.2));
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#2e6e3e';
      ctx.beginPath();
      ctx.moveTo(p.x - hgt * 0.3, p.y - hgt * 0.35);
      ctx.lineTo(p.x, p.y - hgt);
      ctx.lineTo(p.x + hgt * 0.3, p.y - hgt * 0.35);
      ctx.closePath(); ctx.fill();
    }
  }
  for (const boat of scenery.boats) {
    const p = cam.project(boat.x, 0, boat.z);
    if (!p || p.depth > 6000) continue;
    const w = (34 * boat.s * cam.focal) / p.depth;
    if (w < 3) continue;
    ctx.fillStyle = '#f2f4f6';
    ctx.beginPath();
    ctx.moveTo(p.x - w / 2, p.y); ctx.lineTo(p.x + w / 2, p.y);
    ctx.lineTo(p.x + w * 0.34, p.y - w * 0.16); ctx.lineTo(p.x - w * 0.34, p.y - w * 0.16);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8ecf0';
    ctx.lineWidth = Math.max(1, w * 0.03);
    ctx.beginPath(); ctx.moveTo(p.x, p.y - w * 0.14); ctx.lineTo(p.x, p.y - w * 0.72); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - w * 0.72); ctx.lineTo(p.x, p.y - w * 0.16);
    ctx.lineTo(p.x + w * 0.34, p.y - w * 0.16);
    ctx.closePath(); ctx.fill();
  }
}

// Target rings: glowing gates, the next one pulsing with chevrons.
export function drawRings(ctx, cam, rings, nextIndex, time) {
  const order = rings.map((ring, i) => ({ ring, i, p: cam.project(ring.x, ring.y, ring.z) }))
    .filter((o) => o.p)
    .sort((a, b) => b.p.depth - a.p.depth);
  for (const { ring, i, p } of order) {
    const isNext = i === nextIndex;
    const nx = Math.sin(rad(ring.heading)), nz = Math.cos(rad(ring.heading));
    const rx = nz, rz = -nx; // ring-plane right vector
    const pts = [];
    for (let s = 0; s <= 36; s++) {
      const a = (s / 36) * Math.PI * 2;
      const px = ring.x + rx * Math.cos(a) * ring.r;
      const pz = ring.z + rz * Math.cos(a) * ring.r;
      const py = ring.y + Math.sin(a) * ring.r;
      const q = cam.project(px, py, pz);
      if (!q) { pts.length = 0; break; }
      pts.push(q);
    }
    if (!pts.length) continue;
    const colour = ring.passed ? 'rgba(90,220,130,' : isNext ? 'rgba(255,196,64,' : 'rgba(110,210,255,';
    ctx.beginPath();
    pts.forEach((q, s) => (s === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
    ctx.closePath();
    ctx.fillStyle = colour + (isNext ? 0.13 + Math.sin(time * 4) * 0.05 : 0.06) + ')';
    ctx.fill();
    ctx.strokeStyle = colour + '0.95)';
    ctx.lineWidth = clamp((isNext ? 3400 : 2200) / p.depth, 2, 13);
    ctx.shadowColor = colour + '0.9)';
    ctx.shadowBlur = isNext ? 18 : 8;
    ctx.stroke();
    ctx.shadowBlur = 0;

  }
}

// Cargo clearing: painted circle, corner flags and a light beacon column.
export function drawDropZone(ctx, cam, active, time) {
  const groundY = terrainHeight(DROP_ZONE.x, DROP_ZONE.z);
  const pts = [];
  for (let s = 0; s <= 40; s++) {
    const a = (s / 40) * Math.PI * 2;
    const x = DROP_ZONE.x + Math.cos(a) * DROP_ZONE.r;
    const z = DROP_ZONE.z + Math.sin(a) * DROP_ZONE.r;
    const q = cam.project(x, Math.max(terrainHeight(x, z), 0) + 1.5, z);
    if (!q) return;
    pts.push(q);
  }
  ctx.beginPath();
  pts.forEach((q, s) => (s === 0 ? ctx.moveTo(q.x, q.y) : ctx.lineTo(q.x, q.y)));
  ctx.closePath();
  ctx.fillStyle = active ? 'rgba(255,120,80,0.20)' : 'rgba(255,160,110,0.10)';
  ctx.fill();
  ctx.strokeStyle = '#ff8a5c';
  ctx.lineWidth = 4;
  ctx.stroke();
  const centre = cam.project(DROP_ZONE.x, groundY + 2, DROP_ZONE.z);
  const top = cam.project(DROP_ZONE.x, groundY + 240, DROP_ZONE.z);
  if (centre && top && active) {
    const grad = ctx.createLinearGradient(centre.x, centre.y, top.x, top.y);
    grad.addColorStop(0, 'rgba(255,150,90,0.55)');
    grad.addColorStop(1, 'rgba(255,150,90,0)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = clamp(5200 / centre.depth, 3, 26);
    ctx.beginPath(); ctx.moveTo(centre.x, centre.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`DROP ZONE ${Math.round(centre.depth)} m`, top.x, top.y - 8 + Math.sin(time * 3) * 3);
  }
}

export function drawCrate(ctx, cam, crate) {
  if (!crate) return;
  const p = cam.project(crate.x, crate.y, crate.z);
  if (!p) return;
  const s = clamp((7 * cam.focal) / p.depth, 3, 60);
  if (!crate.landed) { // parachute canopy and lines
    ctx.fillStyle = '#e8543f';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - s * 1.7, s * 1.5, s * 0.62, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#f6f0e6';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y - s * 1.7, s * 0.55, s * 0.62, 0, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,40,40,0.7)';
    ctx.lineWidth = 1.4;
    for (const ox of [-1.35, -0.45, 0.45, 1.35]) {
      ctx.beginPath();
      ctx.moveTo(p.x + ox * s, p.y - s * 1.62);
      ctx.lineTo(p.x, p.y - s * 0.4);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#b07a3f';
  ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
  ctx.strokeStyle = '#7c5226';
  ctx.lineWidth = Math.max(1, s * 0.09);
  ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
  ctx.beginPath();
  ctx.moveTo(p.x - s / 2, p.y - s / 2); ctx.lineTo(p.x + s / 2, p.y + s / 2);
  ctx.moveTo(p.x + s / 2, p.y - s / 2); ctx.lineTo(p.x - s / 2, p.y + s / 2);
  ctx.stroke();
}

// Aircraft shadow on the ground, shrinking and fading with height.
export function drawPlaneShadow(ctx, cam, plane) {
  const ground = Math.max(terrainHeight(plane.x, plane.z), 0);
  const p = cam.project(plane.x, ground + 0.6, plane.z);
  if (!p) return;
  const agl = plane.y - ground;
  const w = clamp((15 * cam.focal) / p.depth, 4, 130) * clamp(1 - agl / 1600, 0.35, 1);
  ctx.globalAlpha = clamp(0.42 - agl / 2600, 0.05, 0.42);
  ctx.fillStyle = '#0a1a26';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y, w, w * 0.24, rad(-plane.roll * 0.4), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}
