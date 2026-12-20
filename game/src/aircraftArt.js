// The aeroplane herself: a high-wing mail plane drawn from behind in chase
// view (banking, prop blur, nav lights, gear), and a lit instrument panel
// with working gauges for the cockpit view.

import { clamp, rad } from './random.js';
import { altitudeFt } from './flight.js';

const LIVERY = { body: '#f4f1e8', stripe: '#d84a35', accent: '#17557e', dark: '#22303c' };

export function drawChasePlane(ctx, plane, width, height, time) {
  const cx = width / 2;
  const cy = height * 0.60 + Math.sin(rad(plane.pitch)) * -34 + Math.sin(time * 2.1) * 2.5;
  const scale = clamp(width / 1280, 0.6, 1.25);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rad(plane.roll) * 0.92);
  ctx.scale(scale, scale * (1 - Math.abs(Math.sin(rad(plane.pitch))) * 0.16));

  // Main wing with dihedral, ailerons deflecting against the roll.
  const wingGrad = ctx.createLinearGradient(-330, 0, 330, 0);
  wingGrad.addColorStop(0, '#cfd6da'); wingGrad.addColorStop(0.5, LIVERY.body);
  wingGrad.addColorStop(1, '#cfd6da');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-332, -26); ctx.lineTo(-58, -46); ctx.lineTo(58, -46); ctx.lineTo(332, -26);
  ctx.lineTo(318, 2); ctx.lineTo(58, -14); ctx.lineTo(-58, -14); ctx.lineTo(-318, 2);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(34,48,60,0.35)'; ctx.lineWidth = 2; ctx.stroke();
  // Wing stripes and registration-style bands.
  ctx.fillStyle = LIVERY.stripe;
  ctx.fillRect(-332, -27, 66, 27); ctx.fillRect(266, -27, 66, 27);
  ctx.fillStyle = LIVERY.accent;
  ctx.fillRect(-262, -30, 16, 28); ctx.fillRect(246, -30, 16, 28);
  // Ailerons.
  const ail = clamp(plane.roll, -40, 40) * 0.22;
  ctx.fillStyle = '#e3e7ea';
  ctx.save(); ctx.translate(-238, -2); ctx.rotate(rad(ail));
  ctx.fillRect(-72, 0, 140, 13); ctx.restore();
  ctx.save(); ctx.translate(238, -2); ctx.rotate(rad(-ail));
  ctx.fillRect(-68, 0, 140, 13); ctx.restore();
  // Wing struts down to the fuselage.
  ctx.strokeStyle = LIVERY.accent; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-196, -18); ctx.lineTo(-34, 44); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(196, -18); ctx.lineTo(34, 44); ctx.stroke();

  // Fuselage: tapered body, cheatline, windows, tail cone.
  const bodyGrad = ctx.createLinearGradient(0, -58, 0, 74);
  bodyGrad.addColorStop(0, '#ffffff'); bodyGrad.addColorStop(0.55, LIVERY.body);
  bodyGrad.addColorStop(1, '#c9cfd2');
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -62);
  ctx.bezierCurveTo(40, -58, 52, -26, 48, 8);
  ctx.bezierCurveTo(44, 42, 26, 66, 0, 72);
  ctx.bezierCurveTo(-26, 66, -44, 42, -48, 8);
  ctx.bezierCurveTo(-52, -26, -40, -58, 0, -62);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(34,48,60,0.4)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = LIVERY.stripe;
  ctx.beginPath();
  ctx.moveTo(-49, 14); ctx.quadraticCurveTo(0, 26, 49, 14);
  ctx.lineTo(46, 30); ctx.quadraticCurveTo(0, 42, -46, 30);
  ctx.closePath(); ctx.fill();
  // Cabin windows with sky reflection.
  for (const side of [-1, 1]) {
    const winGrad = ctx.createLinearGradient(0, -44, 0, -8);
    winGrad.addColorStop(0, '#bfe6f7'); winGrad.addColorStop(1, '#2c5a78');
    ctx.fillStyle = winGrad;
    ctx.beginPath();
    ctx.moveTo(side * 10, -46); ctx.lineTo(side * 42, -38);
    ctx.lineTo(side * 44, -12); ctx.lineTo(side * 12, -10);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = LIVERY.dark; ctx.lineWidth = 2.5; ctx.stroke();
  }
  // Cargo door outline and mail sack marking.
  ctx.strokeStyle = 'rgba(34,48,60,0.45)'; ctx.lineWidth = 2;
  ctx.strokeRect(-30, 34, 60, 30);
  ctx.fillStyle = LIVERY.accent;
  ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('AIR MAIL', 0, 53);

  // Tail: fin with stripe, rudder hinge, horizontal stabiliser + elevator.
  ctx.fillStyle = LIVERY.body;
  ctx.beginPath();
  ctx.moveTo(-8, 58); ctx.lineTo(-4, 6); ctx.quadraticCurveTo(0, -16, 12, -20);
  ctx.lineTo(20, 52); ctx.quadraticCurveTo(6, 64, -8, 58);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = LIVERY.stripe;
  ctx.beginPath();
  ctx.moveTo(-3, 22); ctx.lineTo(16, 18); ctx.lineTo(18, 34); ctx.lineTo(-2, 38);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e9edee';
  const elev = clamp(plane.pitch, -24, 24) * 0.35;
  ctx.save(); ctx.translate(0, 62); ctx.rotate(rad(elev * 0.4));
  ctx.beginPath();
  ctx.moveTo(-98, -4); ctx.lineTo(98, -4); ctx.lineTo(86, 13); ctx.lineTo(-86, 13);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();

  // Landing gear: legs, spats and wheels when down.
  if (plane.gearDown) {
    ctx.strokeStyle = '#3a4652'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.moveTo(-30, 58); ctx.lineTo(-52, 96); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(30, 58); ctx.lineTo(52, 96); ctx.stroke();
    for (const side of [-1, 1]) {
      ctx.fillStyle = LIVERY.stripe;
      ctx.beginPath(); ctx.ellipse(side * 54, 100, 17, 21, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1c2228';
      ctx.beginPath(); ctx.ellipse(side * 54, 106, 12, 15, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#aeb8be';
      ctx.beginPath(); ctx.arc(side * 54, 106, 5, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Propeller blur disc ahead of the nose, spinner and blade ghosts.
  const propR = 72 + plane.throttle * 20;
  const blur = ctx.createRadialGradient(0, -40, 6, 0, -40, propR);
  blur.addColorStop(0, 'rgba(240,244,246,0.05)');
  blur.addColorStop(0.8, `rgba(230,236,240,${0.10 + plane.throttle * 0.13})`);
  blur.addColorStop(1, 'rgba(230,236,240,0)');
  ctx.fillStyle = blur;
  ctx.beginPath(); ctx.ellipse(0, -40, propR, propR * 0.94, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(60,70,80,${0.25 + plane.throttle * 0.2})`;
  ctx.lineWidth = 5;
  for (let i = 0; i < 3; i++) {
    const a = time * (9 + plane.throttle * 26) + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 12, -40 + Math.sin(a) * 11);
    ctx.lineTo(Math.cos(a) * propR * 0.94, -40 + Math.sin(a) * propR * 0.88);
    ctx.stroke();
  }
  ctx.fillStyle = LIVERY.stripe;
  ctx.beginPath(); ctx.ellipse(0, -40, 13, 11, 0, 0, Math.PI * 2); ctx.fill();

  // Navigation lights: red port, green starboard, white tail strobe.
  const blink = (time % 1.1) < 0.12;
  ctx.fillStyle = '#ff4038';
  ctx.shadowColor = '#ff4038'; ctx.shadowBlur = 14;
  ctx.beginPath(); ctx.arc(-330, -14, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#38e06a'; ctx.shadowColor = '#38e06a';
  ctx.beginPath(); ctx.arc(330, -14, 6, 0, Math.PI * 2); ctx.fill();
  if (blink) {
    ctx.fillStyle = '#ffffff'; ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 22;
    ctx.beginPath(); ctx.arc(0, 70, 6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.shadowBlur = 0;
  ctx.restore();
}

function gauge(ctx, x, y, r, label, valueText, fraction, arcColour = '#7fd4ff') {
  ctx.fillStyle = '#10161d';
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a5a68'; ctx.lineWidth = 3; ctx.stroke();
  ctx.strokeStyle = arcColour; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, r - 7, Math.PI * 0.75, Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5);
  ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    ctx.strokeStyle = '#cfe0ea'; ctx.lineWidth = i % 5 === 0 ? 3 : 1.6;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - 14), y + Math.sin(a) * (r - 14));
    ctx.lineTo(x + Math.cos(a) * (r - 20), y + Math.sin(a) * (r - 20));
    ctx.stroke();
  }
  const needleA = Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(needleA) * (r - 16), y + Math.sin(needleA) * (r - 16)); ctx.stroke();
  ctx.fillStyle = '#e8f2f8';
  ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
  ctx.font = `700 ${Math.max(11, r * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(label, x, y + r * 0.52);
  ctx.fillStyle = '#ffd98a';
  ctx.font = `700 ${Math.max(12, r * 0.3)}px ui-monospace, monospace`;
  ctx.fillText(valueText, x, y + r * 0.82);
}

function attitudeBall(ctx, x, y, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(rad(-plane.roll));
  const pitchPx = plane.pitch * 2.1;
  ctx.fillStyle = '#3f8fd2'; ctx.fillRect(-r * 1.5, -r * 1.5 + pitchPx, r * 3, r * 1.5);
  ctx.fillStyle = '#8a6238'; ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 1.5);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-r * 1.5, pitchPx); ctx.lineTo(r * 1.5, pitchPx); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.6;
  for (const p of [-20, -10, 10, 20]) {
    const w = Math.abs(p) === 10 ? r * 0.42 : r * 0.26;
    ctx.beginPath();
    ctx.moveTo(-w, pitchPx - p * 2.1); ctx.lineTo(w, pitchPx - p * 2.1); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#4a5a68'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.62, y); ctx.lineTo(x - r * 0.2, y); ctx.lineTo(x - r * 0.2, y + r * 0.14);
  ctx.moveTo(x + r * 0.62, y); ctx.lineTo(x + r * 0.2, y); ctx.lineTo(x + r * 0.2, y + r * 0.14);
  ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
}

// Cockpit: glareshield, six lit gauges, yoke and throttle quadrant.
export function drawCockpit(ctx, plane, width, height, time) {
  const panelY = height * 0.665;
  // Windshield pillars and centre post.
  ctx.fillStyle = '#1a232e';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(width * 0.085, 0); ctx.lineTo(width * 0.16, panelY);
  ctx.lineTo(0, panelY); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(width, 0); ctx.lineTo(width * 0.915, 0); ctx.lineTo(width * 0.84, panelY);
  ctx.lineTo(width, panelY); ctx.closePath(); ctx.fill();
  ctx.fillRect(width * 0.494, 0, width * 0.012, panelY * 0.42);
  // Glareshield and panel with a warm instrument glow.
  const panelGrad = ctx.createLinearGradient(0, panelY, 0, height);
  panelGrad.addColorStop(0, '#2b3742'); panelGrad.addColorStop(0.12, '#1d2731');
  panelGrad.addColorStop(1, '#121a22');
  ctx.fillStyle = panelGrad;
  ctx.beginPath();
  ctx.moveTo(0, height); ctx.lineTo(0, panelY + 26);
  ctx.quadraticCurveTo(width / 2, panelY - 34, width, panelY + 26);
  ctx.lineTo(width, height); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, panelY + 26);
  ctx.quadraticCurveTo(width / 2, panelY - 34, width, panelY + 26);
  ctx.stroke();

  const gy = panelY + height * 0.145;
  const r = Math.min(width, height) * 0.082;
  const cx = width / 2;
  gauge(ctx, cx - r * 4.35, gy, r, 'AIRSPEED KT', `${Math.round(plane.speedKt)}`, plane.speedKt / 200);
  attitudeBall(ctx, cx - r * 2.18, gy, r, plane);
  gauge(ctx, cx, gy, r, 'ALTITUDE FT', `${Math.round(altitudeFt(plane))}`, altitudeFt(plane) / 6000, '#8fe3a8');
  gauge(ctx, cx + r * 2.18, gy, r, 'HEADING', `${String(Math.round(plane.heading)).padStart(3, '0')}°`,
    plane.heading / 360, '#ffb37a');
  gauge(ctx, cx + r * 4.35, gy, r, 'FUEL', `${Math.round(plane.fuel)}%`, plane.fuel / 100,
    plane.fuel < 18 ? '#ff6a5c' : '#ffd98a');
  // Vertical speed and throttle as slim bar gauges under the main row.
  const barY = gy + r * 1.45, barW = r * 3.4;
  ctx.fillStyle = '#10161d';
  ctx.fillRect(cx - barW - 14, barY, barW, 20);
  ctx.fillRect(cx + 14, barY, barW, 20);
  ctx.strokeStyle = '#4a5a68'; ctx.lineWidth = 2;
  ctx.strokeRect(cx - barW - 14, barY, barW, 20);
  ctx.strokeRect(cx + 14, barY, barW, 20);
  const vsFrac = clamp(0.5 + plane.vspeed / 24, 0, 1);
  ctx.fillStyle = plane.vspeed >= 0 ? '#8fe3a8' : '#ffb37a';
  ctx.fillRect(cx - barW - 14 + barW * Math.min(0.5, vsFrac), barY + 3,
    barW * Math.abs(vsFrac - 0.5), 14);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(cx + 17, barY + 3, (barW - 6) * plane.throttle, 14);
  ctx.fillStyle = '#cfe0ea';
  ctx.font = '700 13px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`VERT SPEED ${plane.vspeed >= 0 ? '+' : ''}${Math.round(plane.vspeed * 196.85)} FT/MIN`,
    cx - barW / 2 - 14, barY + 38);
  ctx.fillText(`THROTTLE ${Math.round(plane.throttle * 100)}%  •  GEAR ${plane.gearDown ? 'DOWN' : 'UP'}`,
    cx + barW / 2 + 14, barY + 38);

  // Yoke that turns with the roll, and a compass ball on the glareshield.
  ctx.save();
  ctx.translate(cx - width * 0.21, height * 0.94);
  ctx.rotate(rad(plane.roll) * 0.55);
  ctx.strokeStyle = '#0e141b'; ctx.lineWidth = 17; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-74, -26); ctx.quadraticCurveTo(0, 18, 74, -26); ctx.stroke();
  ctx.strokeStyle = '#33424f'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(-74, -26); ctx.quadraticCurveTo(0, 18, 74, -26); ctx.stroke();
  ctx.fillStyle = LIVERY.stripe;
  ctx.beginPath(); ctx.arc(0, 4, 15, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  const compX = cx, compY = panelY - 6;
  ctx.fillStyle = '#10161d';
  ctx.beginPath(); ctx.arc(compX, compY, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#4a5a68'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 15px ui-monospace, monospace'; ctx.textAlign = 'center';
  ctx.fillText(`${String(Math.round(plane.heading)).padStart(3, '0')}°`, compX, compY + 5);
  void time;
}
