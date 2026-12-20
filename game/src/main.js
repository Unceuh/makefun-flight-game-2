// Nusantara Sky Courier — Archipelago Air Mail.
// Fly mail sorties over a volcanic island chain: thread the rings, drop the
// crate on the clearing, and bring the aeroplane home in one piece.
// Controls: arrows/WASD or mouse-drag to fly, Shift/Ctrl throttle,
// SPACE drop crate, G gear, F flaps, C camera, P pause, M mute, R restart.

import { clamp, rad, bearingTo, headingDelta } from './random.js';
import { buildScenery, terrainHeight, DROP_ZONE } from './world.js';
import { createAircraft, stepFlight, heightAboveGround } from './flight.js';
import { createMission, currentObjective, checkRing, scoreCrateDrop, finishSortie, gradeFor, SORTIES } from './missions.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createParticles } from './particles.js';
import { LIGHTING, makeCamera, drawSky, drawTerrain, drawClouds, drawRunway,
  drawBuildings, drawTreesAndBoats, drawRings, drawDropZone, drawCrate, drawPlaneShadow } from './render.js';
import { drawChasePlane, drawCockpit } from './aircraftArt.js';
import { drawCompassTape, drawTapes, drawPitchLadder, drawObjectiveMarker,
  drawMissionCard, drawMinimap, drawWarnings, drawToast } from './hud.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const scenery = buildScenery();
const input = createInput(canvas);
const audio = createAudio();
const particles = createParticles();

const game = {
  state: 'menu', // menu | flying | paused | debrief | crashed
  sortie: 0,
  plane: createAircraft(),
  mission: createMission(0),
  camera: 'chase',
  crate: null,
  toast: null,
  time: 0,
  debrief: null,
  crashNote: '',
  autopilot: params.has('demo'),
  shot: params.get('shot'),
};

function toast(text, colour) {
  game.toast = { text, colour, life: 2.6 };
}

function startSortie(index) {
  game.sortie = index;
  game.plane = createAircraft();
  game.mission = createMission(index);
  game.crate = null;
  game.debrief = null;
  game.state = 'flying';
  particles.clear();
  toast(`${game.mission.def.name} — full throttle (Shift), pull up at 70 kt`, '#ffd98a');
}

function dropCrate() {
  if (game.mission.phase !== 'cargo' || game.crate || !game.plane.airborne) return;
  const p = game.plane;
  game.crate = {
    x: p.x, y: p.y - 4, z: p.z,
    vx: Math.sin(rad(p.heading)) * p.speedKt * 0.514,
    vz: Math.cos(rad(p.heading)) * p.speedKt * 0.514,
    vy: p.vspeed, landed: false,
  };
  game.mission.crateDropped = true;
  toast('Crate away!', '#ffb37a');
  audio.click();
}

function stepCrate(dt) {
  const crate = game.crate;
  if (!crate || crate.landed) return;
  crate.vy = Math.max(crate.vy - 9.8 * dt, -8.5); // parachute terminal sink
  crate.vx *= 1 - dt * 0.55; crate.vz *= 1 - dt * 0.55;
  crate.x += (crate.vx + game.mission.def.wind.x * 0.7) * dt;
  crate.z += (crate.vz + game.mission.def.wind.z * 0.7) * dt;
  crate.y += crate.vy * dt;
  const ground = Math.max(terrainHeight(crate.x, crate.z), 0);
  if (crate.y <= ground + 2) {
    crate.y = ground + 2;
    crate.landed = true;
    const text = scoreCrateDrop(game.mission, crate);
    toast(text, '#8fe3a8');
    audio.thump();
    particles.burst(crate.x, crate.y + 3, crate.z, 26, 7, '#d8c9a0', 3.4);
  }
}

// Autopilot: flies the objective so demo mode and screenshots show real play.
function autopilotInput() {
  const plane = game.plane;
  const objective = currentObjective(game.mission);
  let targetY = objective.y;
  if (!plane.airborne) {
    return { pitch: plane.speedKt > 72 ? 0.75 : 0, roll: 0, throttle: 1 };
  }
  if (game.mission.phase === 'cargo' && !game.crate) {
    const dist = Math.hypot(DROP_ZONE.x - plane.x, DROP_ZONE.z - plane.z);
    targetY = Math.max(terrainHeight(DROP_ZONE.x, DROP_ZONE.z), 0) + 210;
    if (dist < 330 && plane.y > targetY - 60) dropCrate();
  }
  let flare = 0;
  if (game.mission.phase === 'landing') {
    plane.gearDown = true;
    const dist = Math.hypot(plane.x, plane.z + 350);
    const along = -350 - plane.z; // metres still to run to the touchdown zone
    targetY = along > 900 ? 16 + clamp(along * 0.075, 6, 420)
      : 8 + Math.max(0, along) * 0.05;
    if (dist < 2600 && plane.speedKt > 96) plane.flaps = 1;
    if (dist < 650 && heightAboveGround(plane) < 24 && plane.vspeed < -2) flare = 0.5; // hold her off
  }
  // Landing gets a proper approach: join final from a fix south of the field.
  let aimX = objective.x, aimZ = objective.z;
  if (game.mission.phase === 'landing') {
    const onFinal = plane.z > -3300 && plane.z < 420 && Math.abs(plane.x) < 520 &&
      Math.abs(headingDelta(plane.heading, 0)) < 55;
    if (!onFinal) { aimX = 0; aimZ = -3300; targetY = Math.max(targetY, 270); }
    else { aimX = 0; aimZ = 320; }
  }
  // Terrain avoidance: never aim below the ground ahead plus a margin.
  const aheadX = plane.x + Math.sin(rad(plane.heading)) * 620;
  const aheadZ = plane.z + Math.cos(rad(plane.heading)) * 620;
  if (game.mission.phase !== 'landing' || Math.hypot(plane.x, plane.z + 350) > 1500) {
    targetY = Math.max(targetY, Math.max(terrainHeight(aheadX, aheadZ), 0) + 135);
  }
  aimX -= game.mission.def.wind.x * 9; // crab into the wind
  aimZ -= game.mission.def.wind.z * 9;
  const wantHeading = bearingTo(plane.x, plane.z, aimX, aimZ);
  const turn = headingDelta(plane.heading, wantHeading);
  const desiredBank = clamp(turn * 1.7, -50, 50);
  const roll = clamp((desiredBank - plane.roll) * 0.045, -0.9, 0.9);
  const climbWant = clamp((targetY - plane.y) * 0.1, -8, 8);
  const pitch = clamp((climbWant - plane.vspeed) * 0.16 + flare, -0.8, 0.9);
  let throttle = 0;
  const wantKt = game.mission.phase === 'landing' ? 82 : 152;
  if (plane.speedKt < wantKt - 4) throttle = 0.8;
  else if (plane.speedKt > wantKt + 10) throttle = -0.8;
  if (plane.throttle < 0.25 && plane.speedKt < 90) throttle = 1;
  return { pitch, roll, throttle };
}

function handleEvents(events) {
  for (const event of events) {
    if (event === 'liftoff') { toast('Airborne — gear up with G for speed', '#8fe3a8'); audio.click(); }
    if (event === 'stall') audio.stallHorn();
    if (event === 'fuel-empty') toast('Tanks dry — glide her home', '#ff6a5c');
    if (event === 'crash') {
      game.state = 'crashed';
      game.crashNote = game.plane.damage >= 100 ? 'The aeroplane is bent beyond flying.' : '';
      audio.crash();
      particles.burst(game.plane.x, game.plane.y + 3, game.plane.z, 60, 12, '#c8b89a', 4);
    }
    if (event === 'greased' || event === 'landing' || event === 'hard-landing') {
      const notes = { greased: 'Greased it on — barely a chirp', landing: 'Firm but fine', 'hard-landing': 'Heavy arrival — the gear took it' };
      if (game.mission.phase === 'landing') {
        game.debrief = finishSortie(game.mission, game.plane, notes[event]);
        game.state = 'debrief';
        audio.fanfare();
      } else {
        toast(`${notes[event]}. Take off again to continue the sortie.`, '#ffb37a');
        audio.thump();
      }
    }
  }
}

function stepGame(dt) {
  const plane = game.plane;
  const prev = { x: plane.x, y: plane.y, z: plane.z };
  const stick = game.autopilot || game.shot ? autopilotInput()
    : { pitch: input.pitch, roll: input.roll, throttle: input.throttle };
  // Gusts: later sorties breathe on the aeroplane.
  const gust = game.sortie * 0.7;
  const wind = {
    x: game.mission.def.wind.x + Math.sin(game.time * 0.9) * gust,
    z: game.mission.def.wind.z + Math.cos(game.time * 0.7) * gust,
  };
  const events = stepFlight(plane, stick, wind, dt);
  handleEvents(events);
  game.mission.elapsed += dt;
  const ringResult = checkRing(game.mission, plane, prev);
  if (ringResult) {
    toast(ringResult.text, ringResult.kind === 'ring' ? '#8fe3a8' : '#ffb37a');
    if (ringResult.kind === 'ring') {
      audio.ring();
      const ring = game.mission.rings[game.mission.ringIndex - 1];
      particles.burst(ring.x, ring.y, ring.z, 34, 11, '#ffd98a', 3.2);
    } else audio.nearMiss();
    if (game.mission.phase === 'cargo') toast('All rings done — drop the crate on the clearing', '#ffd98a');
  }
  stepCrate(dt);
  // Exhaust and wingtip vapour.
  if (plane.throttle > 0.15 && Math.random() < 0.75) {
    particles.spawn(plane.x - Math.sin(rad(plane.heading)) * 9, plane.y - 1,
      plane.z - Math.cos(rad(plane.heading)) * 9,
      -Math.sin(rad(plane.heading)) * 6, -1.2, -Math.cos(rad(plane.heading)) * 6,
      0.9, 2.6, 'rgba(235,240,244,0.8)');
  }
  if (Math.abs(plane.roll) > 44 && plane.airborne) {
    for (const side of [-1, 1]) {
      particles.spawn(plane.x + Math.cos(rad(plane.heading)) * side * 14, plane.y,
        plane.z - Math.sin(rad(plane.heading)) * side * 14,
        0, -0.4, 0, 0.7, 2.2, 'rgba(255,255,255,0.9)');
    }
  }
  particles.update(dt);
  if (game.toast) {
    game.toast.life -= dt;
    if (game.toast.life <= 0) game.toast = null;
  }
  audio.update(plane);
}

function handleKeys(pressed) {
  if (pressed.has('KeyM')) toast(audio.toggleMute() ? 'Sound off' : 'Sound on');
  if (game.state === 'menu') {
    if (pressed.has('Enter') || pressed.has('Space')) { audio.unlock(); startSortie(game.sortie); }
    if (pressed.has('Digit1')) game.sortie = 0;
    if (pressed.has('Digit2')) game.sortie = 1;
    if (pressed.has('Digit3')) game.sortie = 2;
    return;
  }
  if (pressed.has('KeyP') && (game.state === 'flying' || game.state === 'paused')) {
    game.state = game.state === 'flying' ? 'paused' : 'flying';
  }
  if (pressed.has('KeyR') && game.state !== 'menu') startSortie(game.sortie);
  if (game.state === 'debrief' && pressed.has('Enter')) {
    startSortie(Math.min(game.sortie + 1, SORTIES.length - 1));
  }
  if (game.state !== 'flying') return;
  if (pressed.has('Space')) dropCrate();
  if (pressed.has('KeyG') && game.plane.airborne) {
    game.plane.gearDown = !game.plane.gearDown;
    toast(game.plane.gearDown ? 'Gear down' : 'Gear up', '#cfe0ea');
    audio.click();
  }
  if (pressed.has('KeyF')) {
    game.plane.flaps = game.plane.flaps ? 0 : 1;
    toast(game.plane.flaps ? 'Flaps down — slower, steadier' : 'Flaps up', '#cfe0ea');
  }
  if (pressed.has('KeyC')) game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
}

function drawScene() {
  const width = canvas.width, height = canvas.height;
  const light = LIGHTING[game.mission.def.light];
  const cam = makeCamera(game.plane, game.camera, width, height, game.time);
  drawSky(ctx, cam, light, width, height, game.time);
  drawTerrain(ctx, cam, light);
  drawRunway(ctx, cam, game.time, game.mission.def.light !== 'morning');
  drawDropZone(ctx, cam, game.mission.phase === 'cargo', game.time);
  drawBuildings(ctx, cam, scenery.houses, game.mission.def.light === 'dusk');
  drawTreesAndBoats(ctx, cam, scenery);
  drawRings(ctx, cam, game.mission.rings,
    game.mission.phase === 'rings' ? game.mission.ringIndex : -1, game.time);
  drawCrate(ctx, cam, game.crate);
  drawPlaneShadow(ctx, cam, game.plane);
  particles.draw(ctx, cam.project);
  drawClouds(ctx, cam, scenery.clouds, light, game.time);
  if (game.camera === 'chase') drawChasePlane(ctx, game.plane, width, height, game.time);
  else drawCockpit(ctx, game.plane, width, height, game.time);
  return cam;
}

function drawHud(cam) {
  const width = canvas.width, height = canvas.height;
  drawCompassTape(ctx, game.plane, width);
  drawTapes(ctx, game.plane, width, height);
  drawPitchLadder(ctx, game.plane, width, height);
  if (game.state === 'flying') {
    drawObjectiveMarker(ctx, cam, game.plane, currentObjective(game.mission), width, height);
  }
  if (game.camera === 'chase') {
    drawMissionCard(ctx, game.mission, game.plane, height);
    ctx.fillStyle = 'rgba(234,246,255,0.82)';
    ctx.font = '600 13.5px system-ui, sans-serif'; ctx.textAlign = 'right';
    ctx.fillText('Arrows/WASD fly • Shift/Ctrl throttle • SPACE drop • G gear • F flaps • C camera • P pause',
      width - 22, height - 18);
  } else {
    ctx.fillStyle = 'rgba(234,246,255,0.92)';
    ctx.font = '700 15px ui-monospace, monospace'; ctx.textAlign = 'left';
    ctx.fillText(`SCORE ${game.mission.score}`, 30, 44);
  }
  drawMinimap(ctx, game.mission, game.plane, width);
  drawWarnings(ctx, game.plane, game.mission, width, height, game.time);
  drawToast(ctx, game.toast, width, height);
}

function centrePanel(w, h) {
  const x = canvas.width / 2 - w / 2, y = canvas.height / 2 - h / 2;
  ctx.fillStyle = 'rgba(8,20,34,0.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  return { x, y };
}

function drawMenu() {
  const { x, y } = centrePanel(720, 520);
  const cx = canvas.width / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 46px system-ui, sans-serif';
  ctx.fillText('NUSANTARA SKY COURIER', cx, y + 72);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText('Archipelago Air Mail — rings, a crate, and one honest landing', cx, y + 108);
  SORTIES.forEach((sortie, i) => {
    const yy = y + 152 + i * 74;
    const chosen = game.sortie === i;
    ctx.fillStyle = chosen ? 'rgba(255,196,64,0.20)' : 'rgba(255,255,255,0.06)';
    ctx.beginPath(); ctx.roundRect(x + 46, yy - 30, 628, 64, 12); ctx.fill();
    if (chosen) { ctx.strokeStyle = '#ffc440'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = chosen ? '#ffd98a' : '#eaf6ff';
    ctx.font = '800 19px system-ui, sans-serif'; ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}. ${sortie.name}`, x + 68, yy - 2);
    ctx.font = '500 15px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(234,246,255,0.85)';
    ctx.fillText(sortie.brief, x + 68, yy + 22);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fe3a8';
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText('Press ENTER to roll — full throttle with Shift, pull up at 70 kt', cx, y + 412);
  ctx.fillStyle = 'rgba(234,246,255,0.9)';
  ctx.font = '500 16px system-ui, sans-serif';
  ctx.fillText('Arrows/WASD or mouse-drag fly • Shift/Ctrl throttle • SPACE drop crate', cx, y + 448);
  ctx.fillText('G gear • F flaps • C cockpit/chase • P pause • M mute • R restart', cx, y + 474);
}

function drawDebrief() {
  const { y } = centrePanel(620, 440);
  const cx = canvas.width / 2;
  const d = game.debrief;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fe3a8';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText('SORTIE COMPLETE', cx, y + 66);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '600 20px system-ui, sans-serif';
  ctx.fillText(d.note, cx, y + 102);
  ctx.font = '600 19px ui-monospace, monospace';
  const lines = [
    `Rings + crate ......... ${game.mission.score - 700 - d.timeBonus - d.fuelBonus - d.gentleBonus}`,
    `Landing ............... 700`,
    `Time bonus ............ ${d.timeBonus}`,
    `Fuel remaining ........ ${d.fuelBonus}`,
    `Undamaged aeroplane ... ${d.gentleBonus}`,
  ];
  lines.forEach((line, i) => ctx.fillText(line, cx, y + 148 + i * 32));
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 34px ui-monospace, monospace';
  ctx.fillText(`SCORE ${game.mission.score}`, cx, y + 148 + lines.length * 32 + 26);
  ctx.font = '800 22px system-ui, sans-serif';
  ctx.fillText(gradeFor(game.mission.score, game.sortie), cx, y + 148 + lines.length * 32 + 62);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillText(game.sortie < SORTIES.length - 1
    ? 'ENTER — next sortie   •   R — fly this one again'
    : 'R — fly the dusk run again', cx, y + 416);
}

function drawCrashed() {
  const { y } = centrePanel(600, 300);
  const cx = canvas.width / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff8a7a';
  ctx.font = '800 42px system-ui, sans-serif';
  ctx.fillText('DOWN IN THE ARCHIPELAGO', cx, y + 76);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText(game.crashNote || 'The mail will be late today.', cx, y + 120);
  ctx.fillText(`Score so far ${game.mission.score} — the islands forgive, eventually.`, cx, y + 156);
  ctx.fillStyle = '#ffd98a';
  ctx.font = '800 21px system-ui, sans-serif';
  ctx.fillText('Press R to try the sortie again', cx, y + 222);
}

function drawPaused() {
  ctx.fillStyle = 'rgba(6,14,24,0.45)';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#eaf6ff';
  ctx.font = '800 44px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('PAUSED', canvas.width / 2, canvas.height / 2);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillText('P to resume • R to restart the sortie', canvas.width / 2, canvas.height / 2 + 42);
}

function resize() {
  if (game.shot) { canvas.width = 1280; canvas.height = 800; return; }
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// Screenshot presets: honest mid-sortie moments, flown by the autopilot.
function setupShot(n) {
  let plane = game.plane;
  if (n === '1') { // chase view threading the second ring over the bay
    startSortie(0);
    plane = game.plane;
    const ring = game.mission.rings[1];
    game.mission.rings[0].passed = true;
    game.mission.ringIndex = 1;
    game.mission.score = 760;
    game.mission.elapsed = 96;
    Object.assign(plane, { x: ring.x - Math.sin(rad(ring.heading)) * 620,
      z: ring.z - Math.cos(rad(ring.heading)) * 620, y: ring.y + 26,
      heading: ring.heading, pitch: 2, roll: -17, speedKt: 126, throttle: 0.78,
      fuel: 88, gearDown: false, airborne: true });
  } else if (n === '2') { // banking over the coast toward the drop clearing
    startSortie(1);
    plane = game.plane;
    game.mission.phase = 'cargo';
    game.mission.rings.forEach((r) => { r.passed = true; });
    game.mission.ringIndex = game.mission.rings.length;
    game.mission.score = 3420;
    game.mission.elapsed = 238;
    Object.assign(plane, { x: 980, z: 420, y: 430, heading: 52, pitch: -3, roll: 34,
      speedKt: 118, throttle: 0.66, fuel: 61, gearDown: false, airborne: true });
  } else if (n === '3') { // cockpit on final approach, instruments lit
    startSortie(2);
    plane = game.plane;
    game.mission.phase = 'landing';
    game.mission.rings.forEach((r) => { r.passed = true; });
    game.mission.ringIndex = game.mission.rings.length;
    game.mission.score = 5210;
    game.mission.elapsed = 352;
    game.camera = 'cockpit';
    Object.assign(plane, { x: 22, z: -1720, y: 138, heading: 359, pitch: -4, roll: 3,
      speedKt: 84, throttle: 0.3, fuel: 34, gearDown: true, flaps: 1, airborne: true });
  } else if (n === '4') { // dusk flare over the lit runway, chase view
    startSortie(2);
    plane = game.plane;
    game.mission.phase = 'landing';
    game.mission.rings.forEach((r) => { r.passed = true; });
    game.mission.ringIndex = game.mission.rings.length;
    game.mission.score = 5480;
    game.mission.elapsed = 388;
    Object.assign(plane, { x: -14, z: -1180, y: 74, heading: 1, pitch: 5, roll: -6,
      speedKt: 79, throttle: 0.22, fuel: 29, gearDown: true, flaps: 1, airborne: true });
  }
  game.state = 'flying';
  game.toast = null;
  for (let i = 0; i < 42; i++) { game.time += 1 / 30; stepGame(1 / 30); }
  game.toast = null;
}
if (game.shot) setupShot(game.shot);
else if (game.autopilot) startSortie(0);

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  if (!game.shot) {
    const pressed = input.poll();
    handleKeys(pressed);
    if (game.state === 'flying') {
      game.time += dt;
      stepGame(dt);
    } else if (game.state === 'menu') {
      // Attract mode: the aeroplane circles the home island behind the menu.
      game.time += dt;
      const t = game.time * 0.045;
      Object.assign(game.plane, {
        x: Math.sin(t) * 2100, z: Math.cos(t) * 2100 - 200,
        y: 520 + Math.sin(game.time * 0.24) * 60,
        heading: (t * 180 / Math.PI + 90) % 360, pitch: 1,
        roll: -24, speedKt: 122, throttle: 0.72, gearDown: false, airborne: true,
      });
      particles.update(dt);
    }
  }
  const cam = drawScene();
  if (game.state !== 'menu') drawHud(cam);
  if (game.state === 'menu') drawMenu();
  if (game.state === 'debrief') drawDebrief();
  if (game.state === 'crashed') drawCrashed();
  if (game.state === 'paused') drawPaused();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for automated play-testing.
window.skyCourier = { game, startSortie, heightAboveGround, stepGame };
