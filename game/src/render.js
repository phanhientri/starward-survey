import { GAME_CONFIG, PALETTE, TAU, MONO, SANS, tealA, brassA, darkA, doneCount, fillCircle, strokeCircle, line, rrect, drawPill, drawChevron, label, poly, radGrad, linGrad, seededRand, onIdle } from './config.js';
import { estimateRouteFuel, predictFlightArc } from './flight.js';
import { renderHazardField } from './hazards.js';
import { renderStarMapCanvas } from './starmap.js';
import { getNearestUncollectedDist } from './surface.js';
import { getPlanetById } from './system.js';
import { bakeBiomeTerrainCanvas, bakeNebulaCanvas, fbm2D, hexRgb, sampleElevation } from './terrain.js';
const { brass, brassBright: gold, teal, amber, coral, ivory, muted } = PALETTE, { cos, sin, hypot, min, max, abs, PI } = Math, C = GAME_CONFIG;

function createStarfield(count = 300) {
  const stars = [], tints = ['#f4ecdc', '#cfe6ff', '#ffd99e', '#b9f3ea', '#dcd0ff'], rnd = seededRand(918273);
  for (let i = 0; i < count; i++) stars.push({ x: rnd() * 2800 - 1400, y: rnd() * 2800 - 1400, depth: 0.1 + rnd() * 0.48, size: 0.7 + rnd() * 2.0, phase: rnd() * TAU, color: tints[i % tints.length] });
  return stars;
}

function drawRingHalf(g, cx, cy, r, ringColors, backHalf) {
  g.save(); g.translate(cx, cy); g.rotate(-0.32);
  const start = backHalf ? PI : 0, end = backHalf ? TAU : PI;
  for (const [rxM, ryM, lw, col] of [[1.62, 0.42, 7, ringColors[0] ?? brassA(0.56)], [1.82, 0.48, 3.5, 'rgba(255,224,160,0.36)'], [1.98, 0.52, 4.5, ringColors[1] ?? 'rgba(224,122,71,0.34)']]) {
    g.beginPath(); g.ellipse(0, 0, r * rxM, r * ryM, 0, start, end); g.strokeStyle = col; g.lineWidth = lw; g.stroke();
  }
  g.restore();
}

function bakeOnePlanetSprite(p, pi) {
  const lx = -0.58, ly = -0.52, lz = 0.63, r = p.radius, pad = p.hasRings ? r * 1.48 : r * 0.68, size = Math.ceil((r + pad) * 2);
  const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
  const g = canvas.getContext('2d'), cx = size * 0.5, cy = size * 0.5;
  fillCircle(g, cx, cy, r * 1.6, radGrad(g, cx, cy, r * 0.72, r * 1.6, [[0, p.atmosphere], [1, 'rgba(0,0,0,0)']]));
  if (p.hasRings) drawRingHalf(g, cx, cy, r, p.ringColors, true);
  const d = Math.ceil(r * 2 + 4), off = document.createElement('canvas'); off.width = d; off.height = d;
  const og = off.getContext('2d'), img = og.createImageData(d, d), buf = img.data;
  const c0 = hexRgb(p.colors[0]), c1 = hexRgb(p.colors[1]), c2 = hexRgb(p.colors[2]), c3 = hexRgb(p.colors[3]), seed = 700 + pi * 137, half = d * 0.5;
  let r0 = 0, g0 = 0, b0 = 0;
  const setMix = (a, b, k) => { const t = k < 0 ? 0 : k > 1 ? 1 : k; r0 = a[0] + (b[0] - a[0]) * t; g0 = a[1] + (b[1] - a[1]) * t; b0 = a[2] + (b[2] - a[2]) * t; };
  const blend = (tr, tg, tb, k) => { r0 += (tr - r0) * k; g0 += (tg - g0) * k; b0 += (tb - b0) * k; };
  for (let py = 0; py < d; py++) {
    for (let px = 0; px < d; px++) {
      const nx = (px - half) / r, ny = (py - half) / r, r2 = nx * nx + ny * ny;
      if (r2 > 1) continue;
      const nz = Math.sqrt(1 - r2), u = Math.atan2(nx, nz) * 1.1 + 3.2, v = ny * 2.1 + 2.5, n = fbm2D(u * 1.9, v * 1.9, seed, 4);
      let emissive = 0;
      if (p.biome === 'basalt') { if (abs(fbm2D(u * 3.4, v * 3.4, seed + 41, 3) - 0.5) < 0.048) { r0 = 255; g0 = 178; b0 = 78; emissive = 0.85; } else setMix(c0, c2, n * 0.9); }
      else if (p.biome === 'marsh') { const cl = fbm2D(u * 2.5 + 0.7, v * 4.2, seed + 83, 3); if (n > 0.52) setMix(c2, c3, (n - 0.52) * 2); else setMix(c0, c1, n * 1.9); if (cl > 0.58) blend(228, 252, 246, min(1, (cl - 0.58) * 1.8)); }
      else if (p.biome === 'canyon') { const st = sin((ny * 6.5 + n * 1.4) * PI) * 0.5 + 0.5; setMix(c1, c3, st * 0.75 + n * 0.25); const db = abs(ny * 0.9492 - nx * 0.3146 - nz * 0.08 - 0.14); if (db < 0.13 && nz > 0.1) { const k = 1 - db / 0.13; blend(20, 14, 18, k * k * (3 - 2 * k) * 0.56); } }
      else if (p.biome === 'glacier') { const cr = abs(fbm2D(u * 4.0, v * 4.0, seed + 19, 3) - 0.5); if (abs(ny) > 0.72) setMix(c2, c3, 0.85); else setMix(c0, c2, n); if (cr < 0.036) blend(232, 248, 255, 0.85); }
      else if (p.biome === 'obsidian') { setMix(c0, c2, n * 0.85); if (abs(fbm2D(u * 3.8, v * 3.8, seed + 61, 3) - 0.5) < 0.042) { r0 = 214; g0 = 178; b0 = 255; emissive = 0.55; } }
      else { if (abs(((u * 3) % 1) - 0.5) < 0.06 || abs(((v * 3) % 1) - 0.5) < 0.06) { r0 = 240; g0 = 190; b0 = 102; } else setMix(c0, c1, n); if (r2 < 0.22) { blend(110, 232, 214, 0.65); emissive = 0.45; } }
      const ndl = max(0, nx * lx + ny * ly + nz * lz), diff = ndl > 0 ? Math.sqrt(ndl) * (0.45 + 0.55 * ndl) : 0;
      const lit = min(1.18, 0.14 + diff * 0.98 + emissive * 0.75), omz = 1 - nz, fr = omz * omz * omz * 0.52, idx = (py * d + px) * 4;
      buf[idx] = min(255, (r0 * lit + c3[0] * fr) | 0); buf[idx + 1] = min(255, (g0 * lit + c3[1] * fr) | 0); buf[idx + 2] = min(255, (b0 * lit + c3[2] * fr) | 0); buf[idx + 3] = 255;
    }
  }
  og.putImageData(img, 0, 0); g.drawImage(off, cx - half, cy - half);
  if (p.biome === 'glacier') {
    g.strokeStyle = linGrad(g, cx - r, cy - r, cx + r, cy - r * 0.3, [[0, tealA(0)], [0.5, tealA(0.75)], [1, 'rgba(167,139,250,0)']]);
    g.lineWidth = 6; g.beginPath(); g.arc(cx, cy - r * 0.18, r * 0.78, -PI * 0.82, -PI * 0.18); g.stroke();
  }
  if (p.hasRings) drawRingHalf(g, cx, cy, r, p.ringColors, false);
  return canvas;
}

export function drawAstrolabeShip(ctx, x, y, angle, thrusting, braking, clock, scale = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);
  if (thrusting) {
    const fl = 0.88 + sin(clock * 48) * 0.18;
    for (const py of [-7.8, 7.8]) {
      ctx.fillStyle = linGrad(ctx, -15, py, -15 - 52 * fl, py, [[0, tealA(0.94)], [0.45, brassA(0.56)], [1, tealA(0)]]);
      poly(ctx, [[-14, py - 5.2], [-14 - 52 * fl, py], [-14, py + 5.2]]); ctx.fill();
      ctx.fillStyle = linGrad(ctx, -15, py, -15 - 30 * fl, py, [[0, '#fff9de'], [0.55, '#a6fff4'], [1, 'rgba(255,255,255,0)']]);
      poly(ctx, [[-14, py - 2.4], [-14 - 30 * fl, py], [-14, py + 2.4]]); ctx.fill();
    }
  } else if (braking) {
    ctx.fillStyle = brassA(0.78);
    for (const s of [-1, 1]) { poly(ctx, [[15, 4 * s], [26, 8 * s], [21, 2 * s]]); ctx.fill(); }
  }
  ctx.fillStyle = '#dce7f7'; ctx.strokeStyle = '#1b2b48'; ctx.lineWidth = 1.4;
  for (const py of [-8, 8]) {
    poly(ctx, [[14, py - 2.3], [18, py], [14, py + 2.3], [-14, py + 3.2], [-16, py], [-14, py - 3.2]]); ctx.fill(); ctx.stroke();
    ctx.fillStyle = brass; ctx.fillRect(-17, py - 2.6, 3.6, 5.2); ctx.fillStyle = '#dce7f7';
  }
  ctx.fillStyle = '#8aa1c4'; ctx.fillRect(-6, -9.5, 8, 19); ctx.fillStyle = brass; ctx.fillRect(-3, -10.5, 2.6, 21);
  ctx.strokeStyle = gold; ctx.lineWidth = 1.7; ctx.beginPath(); ctx.arc(4, -12.5, 4.5, PI * 0.15, PI * 0.95); ctx.stroke(); fillCircle(ctx, 4, -13.5, 1.6, teal);
  ctx.fillStyle = ivory; poly(ctx, [[21, 0], [4, 5.6], [-11, 4.5], [-11, -4.5], [4, -5.6]]); ctx.fill();
  ctx.strokeStyle = '#19263e'; ctx.stroke();
  ctx.fillStyle = linGrad(ctx, 0, -3, 12, 3, [[0, teal], [1, gold]]); ctx.beginPath(); ctx.ellipse(6, 0, 5.6, 2.9, 0, 0, TAU); ctx.fill();
  ctx.globalAlpha = 0.55 + 0.45 * sin(clock * 6); fillCircle(ctx, -2, -10.2, 1.4, coral); fillCircle(ctx, -2, 10.2, 1.4, teal);
  ctx.globalAlpha = 1; ctx.restore();
}

export function drawCompassRover(ctx, rover, clock) {
  ctx.save(); ctx.translate(rover.x, rover.y);
  ctx.fillStyle = 'rgba(4,8,18,0.45)'; ctx.beginPath(); ctx.ellipse(4, 6, 15, 11, rover.angle, 0, TAU); ctx.fill();
  ctx.rotate(rover.angle);
  const cone = ctx.createRadialGradient(14, 0, 4, 62, 0, 76); cone.addColorStop(0, 'rgba(255,238,184,0.38)'); cone.addColorStop(1, 'rgba(255,238,184,0)');
  ctx.fillStyle = cone; poly(ctx, [[12, -5], [118, -38], [118, 38], [12, 5]]); ctx.fill();
  ctx.fillStyle = '#182132'; ctx.strokeStyle = brass; ctx.lineWidth = 1;
  for (const wx of [-9, 0, 9]) for (const wy of [-11, 8]) { ctx.fillRect(wx - 3.2, wy, 6.4, 3.4); ctx.strokeRect(wx - 3.2, wy, 6.4, 3.4); }
  ctx.fillStyle = ivory; ctx.strokeStyle = '#1b2944'; ctx.lineWidth = 1.4;
  rrect(ctx, -13, -8, 26, 16, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = brass; ctx.fillRect(-10, -5.5, 11, 11); fillCircle(ctx, 6, 0, 3.8, teal);
  ctx.save(); ctx.translate(-4, 0); ctx.rotate(clock * 3.5); ctx.strokeStyle = gold; ctx.lineWidth = 1.4; line(ctx, -4, 0, 4, 0); ctx.restore();
  if (rover.extractingSiteId) {
    ctx.restore(); ctx.save(); ctx.translate(rover.x, rover.y);
    ctx.beginPath(); ctx.arc(0, 0, 27, -PI * 0.5, -PI * 0.5 + TAU * rover.extractProgress);
    ctx.strokeStyle = teal; ctx.lineWidth = 3.5; ctx.stroke();
    strokeCircle(ctx, 0, 0, 21 + sin(clock * 12) * 2, brassA(0.55), 1.2);
    label(ctx, `${Math.round(rover.extractProgress * 100)}%`, 0, 38, teal, `700 10px ${MONO}`);
  }
  ctx.restore();
}

function drawSiteLandmark(ctx, site, sx, sy, planet, clock) {
  const pulse = 1 + 0.18 * sin(clock * 4.5);
  if (site.collected) {
    ctx.save(); ctx.translate(sx, sy); strokeCircle(ctx, 0, 0, 16, tealA(0.65), 2);
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-1, 5); ctx.lineTo(7, -5); ctx.strokeStyle = teal; ctx.lineWidth = 2.4; ctx.stroke(); ctx.restore();
    drawPill(ctx, `LOGGED · ${site.title}`, sx, sy - 23, teal, darkA(0.78), `700 11px ${MONO}`);
    return;
  }
  fillCircle(ctx, sx, sy, 46 * pulse, radGrad(ctx, sx, sy, 2, 46 * pulse, [[0, tealA(0.88)], [0.5, brassA(0.34)], [1, tealA(0)]]));
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(clock * 0.8); ctx.setLineDash([6, 5]); strokeCircle(ctx, 0, 0, 20, 'rgba(255,217,142,0.72)', 1.4); ctx.restore();
  ctx.save(); ctx.translate(sx, sy);
  ctx.fillStyle = 'rgba(4,8,18,0.45)'; ctx.beginPath(); ctx.ellipse(4, 6, 11, 8, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = gold; ctx.strokeStyle = '#091122'; ctx.lineWidth = 1.6;
  if (site.reward?.type === 'fuel' || site.reward?.type === 'fuelAndMax') {
    fillCircle(ctx, 0, 0, 10.5, gold); ctx.stroke(); fillCircle(ctx, 0, 0, 5, amber);
  } else if (site.reward?.type === 'upgrade') {
    ctx.beginPath(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; i === 0 ? ctx.moveTo(cos(a) * 11, sin(a) * 11) : ctx.lineTo(cos(a) * 11, sin(a) * 11); }
    ctx.closePath(); ctx.fill(); ctx.stroke(); fillCircle(ctx, 0, 0, 4, teal);
  } else { poly(ctx, [[0, -13], [10, 0], [0, 13], [-10, 0]]); ctx.fill(); ctx.stroke(); }
  ctx.restore();
  drawPill(ctx, site.title, sx, sy - 24, ivory, darkA(0.72), `700 12px ${SANS}`, 12, 18);
  drawPill(ctx, site.reward ? site.reward.badge : `+${site.points} PTS`, sx, sy + 29, teal, darkA(0.76), `700 10px ${MONO}`, 10, 15);
}

function drawSectorMiniRadar(ctx, height, ship, system, scanState, hazardField, clock) {
  const cx = 86, cy = height - 134, r = 58, scale = r / 2250, sw = clock * 0.85;
  ctx.save(); fillCircle(ctx, cx, cy, r, 'rgba(8,14,28,0.86)'); strokeCircle(ctx, cx, cy, r, brassA(0.52), 1.5);
  for (const frac of [0.35, 0.7]) strokeCircle(ctx, cx, cy, r * frac, brassA(0.16), 1);
  ctx.strokeStyle = brassA(0.26); ctx.lineWidth = 1; line(ctx, cx, cy, cx + cos(sw) * r, cy + sin(sw) * r);
  fillCircle(ctx, cx, cy, 4, '#f5b041');
  if (system.dock && !system.dock.resupplyUsed) { ctx.strokeStyle = brass; ctx.lineWidth = 1; ctx.strokeRect(cx + system.dock.x * scale - 2, cy + system.dock.y * scale - 2, 4, 4); }
  if (hazardField?.comet && !hazardField.comet.sampled) fillCircle(ctx, cx + hazardField.comet.x * scale, cy + hazardField.comet.y * scale, 2.2, '#a6fff4');
  for (const buoy of hazardField?.salvages ?? []) if (!buoy.collected) { ctx.fillStyle = teal; ctx.fillRect(cx + buoy.x * scale - 1.5, cy + buoy.y * scale - 1.5, 3, 3); }
  for (const p of system.planets) if (p.signalVisible) fillCircle(ctx, cx + p.x * scale, cy + p.y * scale, p.id === ship.targetPlanetId ? 3.5 : 2.3, p.id === ship.targetPlanetId ? gold : p.colors[2]);
  for (const wave of scanState.waves) strokeCircle(ctx, cx + wave.x * scale, cy + wave.y * scale, wave.radius * scale, tealA(0.75), 1.2);
  fillCircle(ctx, cx + ship.x * scale, cy + ship.y * scale, 3.2, teal);
  label(ctx, 'SECTOR RADAR', cx, cy + r + 13, muted, `700 9px ${MONO}`); ctx.restore();
}

export function createGameRenderer(canvas, system) {
  const ctx = canvas.getContext('2d'), stars = createStarfield(300), planetSprites = new Map(), nebulaCanvas = bakeNebulaCanvas(240, 150);
  const titleIds = new Set(['cinderwake', 'ochre-crown', 'glacis-nine']);
  system.planets.forEach((p, i) => { if (titleIds.has(p.id)) planetSprites.set(p.id, bakeOnePlanetSprite(p, i)); });
  const ensureAllSprites = () => { system.planets.forEach((p, i) => { if (!planetSprites.has(p.id)) planetSprites.set(p.id, bakeOnePlanetSprite(p, i)); }); };
  onIdle(ensureAllSprites);
  const neb1Grad = radGrad(ctx, 0, 0, 20, 420, [[0, tealA(0.11)], [1, tealA(0)]]);
  const neb2Grad = radGrad(ctx, 0, 0, 20, 440, [[0, 'rgba(224,122,71,0.1)'], [1, 'rgba(224,122,71,0)']]);
  const starGlow = radGrad(ctx, 0, 0, system.star.radius * 0.2, system.star.radius * 2.5, [[0, '#fff7d6'], [0.36, system.star.midColor], [0.62, system.star.glowColor], [1, 'rgba(240,152,56,0)']]);
  let cachedBg = null, cachedBgW = 0, cachedBgH = 0;
  function drawBackdrop(width, height, camX, camY, clock) {
    if (!cachedBg || cachedBgW !== width || cachedBgH !== height) {
      cachedBgW = width; cachedBgH = height; cachedBg = ctx.createRadialGradient(width * 0.32, height * 0.45, 40, width * 0.5, height * 0.5, width * 0.9);
      cachedBg.addColorStop(0, '#132140'); cachedBg.addColorStop(0.55, '#0a1224'); cachedBg.addColorStop(1, '#040711');
    }
    ctx.fillStyle = cachedBg; ctx.fillRect(0, 0, width, height);
    ctx.save(); ctx.globalAlpha = 0.42; ctx.drawImage(nebulaCanvas, -camX * 0.015, -camY * 0.015, width + 60, height + 60); ctx.restore();
    ctx.save(); ctx.translate(width * 0.25 - camX * 0.04, height * 0.38 - camY * 0.04); fillCircle(ctx, 0, 0, 420, neb1Grad); ctx.restore();
    ctx.save(); ctx.translate(width * 0.72 - camX * 0.03, height * 0.65 - camY * 0.03); fillCircle(ctx, 0, 0, 440, neb2Grad); ctx.restore();
    for (let idx = 0; idx < stars.length; idx++) {
      const s = stars[idx], sx = ((s.x - camX * s.depth) % (width + 120) + (width + 120)) % (width + 120) - 60, sy = ((s.y - camY * s.depth) % (height + 120) + (height + 120)) % (height + 120) - 60;
      ctx.globalAlpha = 0.55 + 0.45 * sin(clock * 2.1 + s.phase); fillCircle(ctx, sx, sy, s.size, s.color);
      if (idx % 24 === 0 && s.size > 1.7) { ctx.strokeStyle = s.color; ctx.lineWidth = 0.8; line(ctx, sx - 6, sy, sx + 6, sy); line(ctx, sx, sy - 6, sx, sy + 6); }
    }
    ctx.globalAlpha = 1;
  }

  function renderTitleScene(width, height, clock) {
    drawBackdrop(width, height, clock * 14, -clock * 8, clock);
    ctx.save(); ctx.strokeStyle = brassA(0.15); ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(width * 0.08, height * 0.22, 340, -0.3, 1.25); ctx.stroke();
    ctx.beginPath(); ctx.arc(width * 0.08, height * 0.22, 490, -0.2, 1.1); ctx.stroke(); ctx.restore();
    const glacis = planetSprites.get('glacis-nine'), cinder = planetSprites.get('cinderwake');
    if (glacis) { ctx.save(); ctx.globalAlpha = 0.68; ctx.drawImage(glacis, width * 0.44 - 48, height * 0.16 - 48, 96, 96); ctx.restore(); }
    if (cinder) { ctx.save(); ctx.globalAlpha = 0.72; ctx.drawImage(cinder, width * 0.24 - 28, height * 0.14 - 28, 56, 56); ctx.restore(); }
    const sunX = width * 0.08, sunY = height * 0.22;
    ctx.save(); ctx.strokeStyle = brassA(0.34); ctx.lineWidth = 1.2;
    for (let ta = -0.22; ta <= 1.18; ta += 0.28) line(ctx, sunX + cos(ta) * 334, sunY + sin(ta) * 334, sunX + cos(ta) * 346, sunY + sin(ta) * 346);
    ctx.restore();
    fillCircle(ctx, sunX, sunY, 260, radGrad(ctx, sunX, sunY, 14, 260, [[0, '#fff7d6'], [0.22, '#f5b041'], [0.55, 'rgba(224,122,71,0.3)'], [1, 'rgba(224,122,71,0)']]));
    const heroSprite = planetSprites.get('ochre-crown'), px = width * 0.34, py = height * 0.52;
    if (heroSprite) ctx.drawImage(heroSprite, px - 185, py - 185, 370, 370);
    const moonAng = clock * 0.25 - 0.55, moonX = px + cos(moonAng) * 144, moonY = py + sin(moonAng) * 44;
    fillCircle(ctx, moonX, moonY, 5.2, '#f4dcb1'); fillCircle(ctx, moonX + 1.8, moonY + 1.2, 4.2, 'rgba(10,14,24,0.68)');
    const comX = width * 0.48 + sin(clock * 0.28) * 18, comY = height * 0.84 + cos(clock * 0.28) * 5;
    ctx.strokeStyle = linGrad(ctx, comX, comY, comX - 95, comY - 24, [[0, 'rgba(166,255,244,0.72)'], [1, tealA(0)]]); ctx.lineWidth = 3; line(ctx, comX, comY, comX - 95, comY - 24);
    fillCircle(ctx, comX, comY, 3, '#ffffff');
    const ringPulse = (clock * 0.38) % 1;
    strokeCircle(ctx, px, py, 108 + ringPulse * 110, tealA((1 - ringPulse) * 0.45), 2);
    ctx.save(); ctx.setLineDash([6, 6]); strokeCircle(ctx, px, py, 120, brassA(0.55), 1.4); ctx.setLineDash([]);
    for (const ang of [-0.9, 0.25, 1.4]) fillCircle(ctx, px + cos(ang) * 120, py + sin(ang) * 120, 4, gold);
    label(ctx, 'OCHRE CROWN · 2.2 AU · 3 ANOMALIES', px, py - 132, gold, `700 11px ${MONO}`); ctx.restore();
    const sx = width * 0.19 + sin(clock * 0.9) * 12, sy = height * 0.69 + cos(clock * 1.1) * 7;
    ctx.beginPath(); ctx.moveTo(sx - 165, sy + 58); ctx.quadraticCurveTo(sx - 72, sy + 26, sx - 18, sy + 6);
    ctx.strokeStyle = tealA(0.62); ctx.lineWidth = 3.2; ctx.stroke();
    drawAstrolabeShip(ctx, sx, sy, -0.34, true, false, clock, 1.95);
    const fTxt = 'HELIOS-VESPER · 6 WORLDS · 18 ANOMALIES · 3 BELT SALVAGE';
    ctx.font = `700 11px ${MONO}`; ctx.textAlign = 'left'; const fw = ctx.measureText(fTxt).width + 20;
    ctx.fillStyle = darkA(0.72); rrect(ctx, 16, height - 39, fw, 24, 6); ctx.fill();
    ctx.fillStyle = muted; ctx.fillText(fTxt, 26, height - 24);
  }

  function renderOrbitalScene(width, height, state) {
    const { ship, system, hazardField, scanState, clock } = state, { star, dock, planets } = system, shake = (ship.hitImpulse ?? 0) * 6;
    const camX = (state.camX ?? (ship.x + 115)) + (shake > 0.1 ? sin(clock * 67) * shake : 0);
    const camY = (state.camY ?? ship.y) + (shake > 0.1 ? cos(clock * 79) * shake : 0);
    drawBackdrop(width, height, camX, camY, clock);
    const speed = hypot(ship.vx, ship.vy);
    if (speed > 25) {
      const ang = Math.atan2(ship.vy, ship.vx), streakLen = min(28, speed * 0.12);
      ctx.save(); ctx.strokeStyle = 'rgba(207,230,255,0.22)'; ctx.lineWidth = 1.2;
      for (let i = 0; i < 16; i++) {
        const mx = ((i * 217 - camX * 1.1) % width + width) % width, my = ((i * 151 - camY * 1.1) % height + height) % height;
        line(ctx, mx, my, mx - cos(ang) * streakLen, my - sin(ang) * streakLen);
      }
      ctx.restore();
    }
    ctx.save(); ctx.translate(width * 0.5, height * 0.5);
    const zoom = state.camZoom || 1;
    if (zoom !== 1) ctx.scale(zoom, zoom);
    ctx.translate(-camX, -camY);
    for (const planet of planets) strokeCircle(ctx, star.x, star.y, planet.orbitRadius, planet.signalVisible ? brassA(0.14) : 'rgba(167,139,250,0.08)', 1.2);
    ctx.save(); ctx.setLineDash([4, 10]);
    for (const dr of [-0.5, 0.5]) strokeCircle(ctx, star.x, star.y, C.asteroidBeltRadius + dr * C.asteroidBeltWidth, 'rgba(148,178,219,0.14)', 1.1);
    ctx.restore();
    ctx.save(); ctx.translate(star.x, star.y); fillCircle(ctx, 0, 0, star.radius * 2.5, starGlow); ctx.restore();
    ctx.save(); ctx.lineCap = 'round';
    strokeCircle(ctx, star.x, star.y, star.radius * (0.98 + sin(clock * 2.6) * 0.025), 'rgba(255,244,200,0.34)', 2);
    for (let k = 0; k < 3; k++) {
      const a = clock * (0.14 - k * 0.03) + k * 2.1; ctx.strokeStyle = brassA((0.28 - k * 0.06).toFixed(2)); ctx.lineWidth = 3 - k * 0.6;
      ctx.beginPath(); ctx.arc(star.x, star.y, star.radius * (1.08 + k * 0.14), a, a + 0.9); ctx.stroke();
    }
    ctx.restore();
    if (dock) {
      ctx.save(); ctx.translate(dock.x, dock.y);
      ctx.setLineDash([5, 6]); strokeCircle(ctx, 0, 0, dock.dockRadius, ship.dockedAtOrrery ? tealA(0.7) : brassA(0.3), 1.4); ctx.setLineDash([]);
      ctx.rotate(clock * 0.25); ctx.strokeStyle = brass; ctx.lineWidth = 2.4; ctx.strokeRect(-14, -14, 28, 28);
      ctx.rotate(PI * 0.25); ctx.strokeStyle = teal; ctx.lineWidth = 1.6; ctx.strokeRect(-11, -11, 22, 22); ctx.restore();
      if (state.hoveredPlanetId === '__dock__') strokeCircle(ctx, dock.x, dock.y, dock.dockRadius + 5, tealA(0.85), 1.8);
      label(ctx, dock.resupplyUsed ? 'ORRERY DOCK (DEPLETED)' : 'ORRERY DOCK · +35F/+35H', dock.x, dock.y - 42, gold, `700 11px ${MONO}`);
      if (ship.dockedAtOrrery && (!dock.resupplyUsed || planets.reduce((n, p) => n + doneCount(p), 0) >= 6)) {
        drawPill(ctx, !dock.resupplyUsed ? 'PRESS [E] TO REFUEL' : 'PRESS [E] TO CONCLUDE', dock.x, dock.y + 44, teal, darkA(0.92), `700 10px ${MONO}`, 14, 17);
      }
    }
    if (hazardField) renderHazardField(ctx, hazardField, ship, system, clock);
    for (const planet of planets) {
      if (!planet.signalVisible) continue;
      const isOrbiting = ship.orbitingPlanetId === planet.id, isTarget = ship.targetPlanetId === planet.id;
      ctx.save(); ctx.setLineDash([7, 7]);
      strokeCircle(ctx, planet.x, planet.y, planet.radius + C.orbitCaptureBonus, isOrbiting ? tealA(0.78) : isTarget ? brassA(0.5) : 'rgba(152,171,199,0.22)', isOrbiting ? 2 : 1.2);
      ctx.restore();
      if (isOrbiting) strokeCircle(ctx, planet.x, planet.y, planet.radius + 22 + sin(clock * 4) * 2.5, tealA(0.32), 1.4);
      if (state.hoveredPlanetId === planet.id) strokeCircle(ctx, planet.x, planet.y, planet.radius + 14 + sin(clock * 6) * 1.5, tealA(0.75), 1.8);
      const sprite = planetSprites.get(planet.id);
      if (sprite) ctx.drawImage(sprite, planet.x - sprite.width / 2, planet.y - sprite.height / 2);
      planet.sites.forEach((site, idx) => {
        if (!site.revealed) return;
        const ang = [-0.65, 0.55, 2.35][idx % 3] + sin(clock * 0.4 + idx) * 0.03;
        const mx = planet.x + cos(ang) * (planet.radius + 16), my = planet.y + sin(ang) * (planet.radius + 16);
        fillCircle(ctx, mx, my, 4.5, site.collected ? teal : gold); strokeCircle(ctx, mx, my, 4.5, '#091122', 1.2);
        if (planet.scanned && planet.id === ship.targetPlanetId && !site.collected) {
          const lx = planet.x + cos(ang) * (planet.radius + 46), ly = planet.y + sin(ang) * (planet.radius + 46);
          ctx.strokeStyle = brassA(0.5); ctx.lineWidth = 1; line(ctx, mx, my, lx, ly);
          const shortName = site.title.split(' ').slice(0, 2).join(' ').toUpperCase(); ctx.font = `700 9px ${MONO}`;
          const tw = ctx.measureText(shortName).width + 10, boxX = cos(ang) >= 0 ? lx : lx - tw;
          ctx.fillStyle = 'rgba(8,14,28,0.88)'; rrect(ctx, boxX, ly - 7, tw, 14, 3); ctx.fill();
          ctx.fillStyle = gold; ctx.textAlign = 'left'; ctx.fillText(shortName, boxX + 5, ly + 3);
        }
      });
      label(ctx, planet.name, planet.x, planet.y - planet.radius - 26, ivory, `700 14px ${SANS}`);
      const done = doneCount(planet);
      drawPill(ctx, planet.scanned ? `${done}/${planet.sites.length} LOGGED` : `${planet.au.toFixed(1)} AU · UNSCANNED`, planet.x, planet.y + planet.radius + 35, planet.scanned ? teal : muted, darkA(0.8), `600 11px ${MONO}`, 14, 18, 5);
      if (isOrbiting) {
        const prompt = !planet.scanned ? 'PRESS [SPACE] TO SCAN' : done < planet.sites.length && ship.fuel >= C.landingFuelCost ? 'PRESS [E] TO LAND' : done === planet.sites.length ? 'WORLD COMPLETE' : null;
        if (prompt) drawPill(ctx, prompt, planet.x, planet.y + planet.radius + 56, !planet.scanned ? teal : gold, darkA(0.92), `700 10px ${MONO}`, 14, 17);
      } else if (state.hoveredPlanetId === planet.id && !isTarget) {
        drawPill(ctx, 'CLICK TO LOCK', planet.x, planet.y + planet.radius + 55, teal, darkA(0.9), `700 9px ${MONO}`, 10, 15);
      }
    }
    for (const wave of scanState.waves) {
      const alpha = 1 - wave.age / wave.duration;
      ctx.save(); fillCircle(ctx, wave.x, wave.y, wave.radius, radGrad(ctx, wave.x, wave.y, wave.radius * 0.68, wave.radius, [[0, tealA(0)], [1, tealA(alpha * 0.24)]]));
      strokeCircle(ctx, wave.x, wave.y, wave.radius, tealA(alpha * 0.96), 3);
      strokeCircle(ctx, wave.x, wave.y, wave.radius * 0.85, brassA(alpha * 0.55), 1.4);
      const sweepAng = wave.age * 4.2; ctx.beginPath(); ctx.moveTo(wave.x, wave.y); ctx.arc(wave.x, wave.y, wave.radius, sweepAng - 0.34, sweepAng); ctx.closePath();
      ctx.fillStyle = tealA(alpha * 0.24); ctx.fill(); ctx.restore();
    }
    for (const ping of scanState.pings) {
      const localAge = ping.age - ping.delay;
      if (localAge > 0) { const t = min(1, localAge / ping.duration); strokeCircle(ctx, ping.x, ping.y, 6 + t * 28, `${ping.color ?? 'rgba(255,217,142,'}${(1 - t) * 0.92})`, 2); }
    }
    if (speed > 18) {
      const arc = predictFlightArc(ship, system); ctx.beginPath(); ctx.moveTo(ship.x, ship.y); for (const pt of arc) ctx.lineTo(pt.x, pt.y);
      ctx.strokeStyle = ship.gravityAssist ? tealA(0.62) : brassA(0.28); ctx.setLineDash([4, 6]); ctx.lineWidth = ship.gravityAssist ? 2 : 1.4; ctx.stroke(); ctx.setLineDash([]);
    }
    if (speed > 15) {
      const velAng = Math.atan2(ship.vy, ship.vx);
      strokeCircle(ctx, ship.x, ship.y, 35, tealA(0.24), 1); ctx.strokeStyle = brassA(0.36); ctx.lineWidth = 1;
      for (let t = 0; t < 4; t++) { const ca = (t * PI) / 2; line(ctx, ship.x + cos(ca) * 32, ship.y + sin(ca) * 32, ship.x + cos(ca) * 38, ship.y + sin(ca) * 38); }
      if (speed > 28) {
        const rx = ship.x - cos(velAng) * 35, ry = ship.y - sin(velAng) * 35;
        ctx.strokeStyle = 'rgba(224,122,71,0.8)'; ctx.lineWidth = 1.4; line(ctx, rx - 3, ry - 3, rx + 3, ry + 3); line(ctx, rx + 3, ry - 3, rx - 3, ry + 3);
      }
      drawChevron(ctx, ship.x, ship.y, velAng, 35, 5, teal);
    }
    for (let i = 1; i < ship.trail.length; i++) {
      const a = ship.trail[i - 1], b = ship.trail[i], ratio = i / ship.trail.length;
      ctx.strokeStyle = b.thrusting ? tealA(ratio * 0.78) : brassA(ratio * 0.45); ctx.lineWidth = 1.5 + ratio * 2.4; line(ctx, a.x, a.y, b.x, b.y);
    }
    for (const s of ship.sparks) fillCircle(ctx, s.x, s.y, 2.3 * max(0, s.life / s.maxLife) + 0.6, `rgba(255,217,142,${max(0, s.life / s.maxLife)})`);
    if (ship.gravityAssist) {
      ctx.save(); ctx.translate(ship.x, ship.y); ctx.rotate(ship.angle);
      ctx.strokeStyle = tealA(0.72); ctx.lineWidth = 2;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(-4, 0, 27, s * 0.22, s * 0.92, s < 0); ctx.stroke(); }
      ctx.restore();
      drawPill(ctx, 'SLINGSHOT +VEL', ship.x, ship.y + 52, teal, darkA(0.88), `700 9px ${MONO}`, 10, 14);
    }
    drawAstrolabeShip(ctx, ship.x, ship.y, ship.angle, ship.thrusting, ship.braking, clock, 1.18);
    if (ship.scooping) strokeCircle(ctx, ship.x, ship.y, 29 + sin(clock * 16) * 2, brassA(0.68), 2);
    if (ship.aligning) {
      ctx.save(); ctx.translate(ship.x, ship.y); ctx.rotate(ship.angle);
      ctx.strokeStyle = gold; ctx.lineWidth = 1.8;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(4, 0, 26, s * 0.18, s * 0.62, s < 0); ctx.stroke(); }
      ctx.setLineDash([4, 6]); ctx.strokeStyle = brassA(0.45); ctx.lineWidth = 1.2; line(ctx, 28, 0, 155, 0);
      ctx.restore();
    }
    for (const ft of ship.floats ?? []) { ctx.globalAlpha = max(0, ft.life / ft.maxLife); label(ctx, ft.text, ft.x, ft.y, ft.color, `800 13px ${MONO}`); }
    ctx.globalAlpha = 1;
    const target = getPlanetById(system, ship.targetPlanetId);
    if (target) {
      const dx = target.x - ship.x, dy = target.y - ship.y, distT = hypot(dx, dy);
      if (distT > target.radius + 165) {
        const ang = Math.atan2(dy, dx), est = estimateRouteFuel(ship, target);
        drawChevron(ctx, ship.x, ship.y, ang, 56, 8.5, gold);
        drawPill(ctx, `${target.name} · ${est}F`, ship.x + cos(ang) * 82, ship.y + sin(ang) * 82 + 3, est > ship.fuel ? coral : gold, darkA(), `700 10px ${MONO}`, 10, 17);
      }
      if (!ship.orbitingPlanetId && speed > 175 && distT < target.radius + 240) drawPill(ctx, 'BRAKE [S]', ship.x, ship.y - 46, amber, darkA(0.9), `700 9px ${MONO}`, 10, 14);
    }
    let bestDs = null, bestDsDist = 900;
    for (const o of [...(hazardField?.salvages ?? []).filter((b) => !b.collected), ...(hazardField?.comet && !hazardField.comet.sampled ? [hazardField.comet] : [])]) {
      const d = hypot(o.x - ship.x, o.y - ship.y);
      if (d > 180 && d < bestDsDist) { bestDsDist = d; bestDs = o; }
    }
    if (bestDs) drawChevron(ctx, ship.x, ship.y, Math.atan2(bestDs.y - ship.y, bestDs.x - ship.x), 52, 7, teal);
    if ((ship.fuel < 35 || ship.hull < 45) && dock && !dock.resupplyUsed) {
      const ddx = dock.x - ship.x, ddy = dock.y - ship.y;
      if (hypot(ddx, ddy) > 140) {
        const ang = Math.atan2(ddy, ddx);
        drawChevron(ctx, ship.x, ship.y, ang, 60, 8, coral);
        drawPill(ctx, 'DOCK +35F', ship.x + cos(ang) * 84, ship.y + sin(ang) * 84 + 3, coral, 'rgba(18,10,16,0.9)', `700 9px ${MONO}`, 10, 15);
      }
    }
    ctx.restore();
    if (abs(zoom - 1) > 0.03) drawPill(ctx, `ZOOM ${zoom.toFixed(2)}× [Z]`, 86, height - 208, teal, darkA(0.88), `700 9px ${MONO}`, 10, 15);
    drawSectorMiniRadar(ctx, height, ship, system, scanState, hazardField, clock);
  }

  function renderSurfaceScene(width, height, state) {
    const { expedition: exp, system, ship, clock } = state, planet = getPlanetById(system, exp.planetId);
    if (!planet) return;
    const { terrain, rover, padX, padY } = exp, { width: tw, height: th } = terrain;
    if (!exp.terrainCanvas && terrain.heightmap) {
      exp.terrainCanvas = bakeBiomeTerrainCanvas(planet, tw, th, terrain.heightmap);
    }
    drawBackdrop(width, height, 0, 0, clock);
    const { ox, oy, scale } = getSurfaceViewport(width, height, exp);
    const mapW = tw * scale, mapH = th * scale, shake = (ship.hitImpulse ?? 0) * 5;
    const jx = ox + (shake > 0.1 ? sin(clock * 70) * shake : 0), jy = oy + (shake > 0.1 ? cos(clock * 82) * shake : 0);
    ctx.save(); ctx.translate(jx, jy); ctx.scale(scale, scale);
    rrect(ctx, 0, 0, tw, th, 14); ctx.clip();
    if (exp.terrainCanvas) ctx.drawImage(exp.terrainCanvas, 0, 0);
    else { ctx.fillStyle = planet.colors[1]; ctx.fillRect(0, 0, tw, th); }
    if (planet.biome === 'glacier') {
      ctx.fillStyle = linGrad(ctx, 0, 50, tw, 220, [[0, tealA(0)], [0.45, tealA(0.18)], [0.75, 'rgba(167,139,250,0.14)'], [1, tealA(0)]]);
      ctx.beginPath(); ctx.moveTo(0, 95); ctx.bezierCurveTo(280, 30 + sin(clock) * 16, 620, 175, tw, 75);
      ctx.lineTo(tw, 165); ctx.bezierCurveTo(620, 265, 280, 120, 0, 185); ctx.closePath(); ctx.fill();
    } else if (planet.biome === 'obsidian') {
      ctx.fillStyle = linGrad(ctx, 0, 20, tw, 180, [[0, 'rgba(167,139,250,0)'], [0.5, 'rgba(167,139,250,0.14)'], [1, 'rgba(79,209,197,0)']]);
      ctx.fillRect(0, 20 + sin(clock * 0.8) * 14, tw, 120);
    } else if (planet.biome === 'basalt') {
      ctx.fillStyle = linGrad(ctx, 0, th - 140, 0, th, [[0, 'rgba(255,114,56,0)'], [1, 'rgba(255,114,56,0.12)']]);
      ctx.fillRect(0, th - 140, tw, 140);
    } else if (planet.biome === 'relic') {
      ctx.save(); ctx.setLineDash([8, 12]);
      strokeCircle(ctx, padX, padY, 225, brassA(0.11), 1.4); strokeCircle(ctx, padX, padY, 155, tealA(0.09), 1);
      ctx.restore();
    }
    for (const hz of terrain.hazards) {
      const pulse = 0.74 + 0.26 * sin(clock * 3.4 + hz.phase);
      const hazardCore = planet.biome === 'basalt' ? 'rgba(255,114,56,0.72)' : planet.biome === 'glacier' ? 'rgba(125,211,252,0.65)' : planet.biome === 'obsidian' ? 'rgba(167,139,250,0.72)' : brassA(0.56);
      fillCircle(ctx, hz.x, hz.y, hz.radius * pulse, radGrad(ctx, hz.x, hz.y, 4, hz.radius, [[0, hazardCore], [1, 'rgba(0,0,0,0)']]));
      ctx.save(); ctx.translate(hz.x, hz.y); ctx.rotate(clock * 0.65 + hz.phase);
      ctx.setLineDash([5, 5]); strokeCircle(ctx, 0, 0, hz.radius * 0.78, 'rgba(242,95,92,0.56)', 1.3); ctx.restore();
    }
    const { tracks } = rover;
    if (tracks.length > 1) {
      ctx.strokeStyle = 'rgba(8,13,24,0.55)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); tracks.forEach((tr, idx) => (idx === 0 ? ctx.moveTo(tr.lx, tr.ly) : ctx.lineTo(tr.lx, tr.ly))); ctx.stroke();
      ctx.beginPath(); tracks.forEach((tr, idx) => (idx === 0 ? ctx.moveTo(tr.rx, tr.ry) : ctx.lineTo(tr.rx, tr.ry))); ctx.stroke();
    }
    ctx.save(); ctx.translate(padX, padY);
    fillCircle(ctx, 5, 7, 36, 'rgba(4,8,18,0.48)'); ctx.strokeStyle = brass; ctx.lineWidth = 2.6;
    for (let leg = 0; leg < 4; leg++) {
      const la = (leg / 4) * TAU + PI * 0.25;
      line(ctx, cos(la) * 26, sin(la) * 26, cos(la) * 40, sin(la) * 40);
      fillCircle(ctx, cos(la) * 40, sin(la) * 40, 2.5, sin(clock * 5 + leg) > 0 ? gold : amber);
    }
    fillCircle(ctx, 0, 0, 34, 'rgba(11,18,34,0.78)'); strokeCircle(ctx, 0, 0, 34, brass, 2);
    drawAstrolabeShip(ctx, 0, 0, -PI * 0.5, false, false, clock, 0.85);
    label(ctx, 'LANDER PAD', 0, -44, gold, `700 11px ${MONO}`); ctx.restore();
    const allLogged = planet.sites.every((s) => s.collected);
    if (allLogged) {
      strokeCircle(ctx, padX, padY, 39 + sin(clock * 5) * 2.5, tealA(0.75), 2);
      drawPill(ctx, 'ALL 3 LOGGED · PRESS [E] TO LIFT OFF', padX, padY - 56, teal, darkA(0.92), `700 10px ${MONO}`, 12, 17);
      if (hypot(padX - rover.x, padY - rover.y) > 70) {
        drawChevron(ctx, rover.x, rover.y, Math.atan2(padY - rover.y, padX - rover.x), 34, 6.5, teal);
      }
    }

    if (exp.pingGuideTimer > 0) {
      const a = min(1, exp.pingGuideTimer * 0.5);
      let near = null, nearD = Infinity;
      for (const s of planet.sites) {
        if (!s.revealed || s.collected) continue;
        const sx = s.nx * tw, sy = s.ny * th, d = hypot(sx - rover.x, sy - rover.y);
        strokeCircle(ctx, sx, sy, 16 + sin(clock * 8) * 2, `rgba(255, 217, 142, ${(a * 0.65).toFixed(2)})`, 1.8);
        if (d < nearD) { nearD = d; near = { x: sx, y: sy }; }
      }
      if (near && nearD > 42) {
        ctx.save(); ctx.strokeStyle = tealA((a * 0.45).toFixed(2)); ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 6]); line(ctx, rover.x, rover.y, near.x, near.y); ctx.restore();
      }
    }
    for (const site of planet.sites) {
      if (!site.revealed) continue;
      const sx = site.nx * tw, sy = site.ny * th;
      drawSiteLandmark(ctx, site, sx, sy, planet, clock);
      if (!site.collected && rover.extractingSiteId !== site.id && hypot(sx - rover.x, sy - rover.y) < 140) {
        ctx.save(); ctx.setLineDash([4, 4]); strokeCircle(ctx, sx, sy, C.extractionRadius, tealA(0.35), 1.2); ctx.restore();
      }
      if (state.hoveredSiteId === site.id && !site.collected) {
        strokeCircle(ctx, sx, sy, 25 + sin(clock * 8) * 1.5, gold, 1.8);
        ctx.strokeStyle = gold; ctx.lineWidth = 1.6;
        for (let k = 0; k < 4; k++) { const a = (k * PI) / 2; line(ctx, sx + cos(a) * 21, sy + sin(a) * 21, sx + cos(a) * 28, sy + sin(a) * 28); }
      }
      if (rover.extractingSiteId === site.id) {
        ctx.save(); ctx.strokeStyle = brassA(0.28); ctx.lineWidth = 5; line(ctx, rover.x, rover.y, sx, sy);
        ctx.strokeStyle = tealA(0.88); ctx.lineWidth = 2.4; line(ctx, rover.x, rover.y, sx, sy);
        fillCircle(ctx, sx, sy, 5 + sin(clock * 24) * 2, teal); ctx.restore();
      }
    }

    if (exp.extractionBeam) {
      const b = exp.extractionBeam, a = max(0, b.life / b.maxLife);
      ctx.save(); ctx.strokeStyle = tealA(a * 0.88); ctx.lineWidth = 2.6; line(ctx, rover.x, rover.y, b.x, b.y);
      strokeCircle(ctx, b.x, b.y, 18 + (1 - a) * 34, `rgba(255,217,142,${a * 0.72})`, 1.6); ctx.restore();
    }
    for (const site of planet.sites) {
      if (!site.revealed || site.collected) continue;
      const sx = site.nx * tw, sy = site.ny * th;
      if (hypot(sx - rover.x, sy - rover.y) > 70) drawChevron(ctx, rover.x, rover.y, Math.atan2(sy - rover.y, sx - rover.x), 34, 6, 'rgba(255,217,142,0.75)');
    }
    for (const ping of exp.pings ?? []) strokeCircle(ctx, ping.x, ping.y, ping.radius, tealA((1 - ping.age / ping.duration) * 0.88), 2.6);
    for (const b of exp.bursts ?? []) { const a = max(0, b.life / b.maxLife); ctx.globalAlpha = a; fillCircle(ctx, b.x, b.y, 3.2 * a + 1, b.color); }
    ctx.globalAlpha = 1;
    for (const ft of exp.floatingTexts ?? []) { ctx.globalAlpha = max(0, ft.life / ft.maxLife); label(ctx, ft.text, ft.x, ft.y, gold, `800 14px ${MONO}`); }
    ctx.globalAlpha = 1;
    if (rover.waypoint) {
      const wp = rover.waypoint;
      ctx.save(); ctx.strokeStyle = brassA(0.35); ctx.lineWidth = 1.3; ctx.setLineDash([4, 5]);
      line(ctx, rover.x, rover.y, wp.x, wp.y);
      ctx.setLineDash([]); strokeCircle(ctx, wp.x, wp.y, 8, gold, 1.6); fillCircle(ctx, wp.x, wp.y, 2.5, gold);
      for (let k = 0; k < 4; k++) { const a = (k * PI) / 2; line(ctx, wp.x + cos(a) * 10, wp.y + sin(a) * 10, wp.x + cos(a) * 14, wp.y + sin(a) * 14); }
      ctx.restore();
    }
    drawCompassRover(ctx, rover, clock);
    const warn = rover.hazardExposure > 0.35 ? 'HAZARD · HULL' : ship.fuel < 14 && !allLogged ? 'LOW FUEL · [E] LIFT OFF' : null;
    if (warn) drawPill(ctx, warn, rover.x, rover.y - 30, coral, 'rgba(24,10,16,0.9)', `700 9px ${MONO}`, 10, 14);
    const wColor = planet.biome === 'basalt' ? '#ffb26b' : planet.biome === 'marsh' ? '#4fd1c5' : planet.biome === 'glacier' ? '#dcf2ff' : planet.biome === 'obsidian' ? '#dfcfff' : planet.colors[3];
    const isFlicker = planet.biome === 'basalt' || planet.biome === 'obsidian', isBio = planet.biome === 'marsh' || planet.biome === 'relic';
    for (const w of exp.weather ?? []) {
      ctx.globalAlpha = isFlicker ? w.alpha * (0.55 + 0.45 * sin(clock * 8 + w.x)) : w.alpha;
      if (planet.biome === 'canyon') { ctx.fillStyle = wColor; ctx.fillRect(w.x, w.y, w.size * 3.2, 1.3); }
      else { if (isBio) fillCircle(ctx, w.x, w.y, w.size * 1.9, tealA(w.alpha * 0.25)); fillCircle(ctx, w.x, w.y, w.size, wColor); }
    }
    ctx.globalAlpha = 1;
    if (rover.hazardExposure > 0.05) { ctx.strokeStyle = `rgba(242,95,92,${rover.hazardExposure * 0.85})`; ctx.lineWidth = 8; ctx.strokeRect(4, 4, tw - 8, th - 8); }
    ctx.restore();
    ctx.save(); ctx.strokeStyle = planet.atmosphere; ctx.lineWidth = 6; rrect(ctx, jx + 2, jy + 2, mapW - 4, mapH - 4, 12); ctx.stroke();
    ctx.strokeStyle = brassA(0.68); ctx.lineWidth = 2; rrect(ctx, jx, jy, mapW, mapH, 14); ctx.stroke();
    ctx.fillStyle = brassA(0.55); ctx.font = `700 9px ${MONO}`; ctx.textAlign = 'center';
    ['A', 'B', 'C', 'D', 'E', 'F'].forEach((col, i) => ctx.fillText(col, jx + ((i + 0.5) / 6) * mapW, jy + mapH - 7));
    ctx.textBaseline = 'middle'; ['1', '2', '3', '4'].forEach((row, i) => ctx.fillText(row, jx + 9, jy + ((i + 0.5) / 4) * mapH));
    ctx.fillStyle = 'rgba(9,16,32,0.88)'; rrect(ctx, jx + 12, jy + 12, 316, 32, 7); ctx.fill();
    ctx.strokeStyle = tealA(0.52); ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = ivory; ctx.font = `700 12px ${MONO}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`${planet.name.toUpperCase()} SURFACE · COMPASS-4 ROVER`, jx + 22, jy + 28);
    const elev = sampleElevation(terrain.heightmap, rover.x / tw, rover.y / th);
    const biomeTemps = { basalt: '+412°C', marsh: '+28°C', canyon: '+46°C', glacier: '-148°C', obsidian: '-62°C', relic: '-214°C' };
    const altM = Math.round(elev * 1200 - 220), nextD = getNearestUncollectedDist(rover, planet);
    const teleTxt = `ELEV ${altM >= 0 ? '+' : ''}${altM}m · ${biomeTemps[planet.biome] ?? '-34°C'}${rover.extractingSiteId ? ` · EXTRACTING ${Math.round(rover.extractProgress * 100)}%` : nextD !== null ? ` · NEXT ${Math.round(nextD)}m` : ' · [E] LIFT OFF'}`;
    ctx.font = `700 11px ${MONO}`; const teleW = ctx.measureText(teleTxt).width + 20;
    ctx.fillStyle = 'rgba(9,16,32,0.88)'; rrect(ctx, jx + mapW - teleW - 12, jy + 12, teleW, 30, 7); ctx.fill();
    ctx.strokeStyle = brassA(0.45); ctx.stroke();
    ctx.fillStyle = teal; ctx.textAlign = 'center'; ctx.fillText(teleTxt, jx + mapW - teleW / 2 - 12, jy + 27);
    ctx.restore();
  }

  const getSurfaceViewport = (width, height, exp) => {
    const availW = max(540, width - 332), availH = max(400, height - 156);
    const scale = min(availW / exp.terrain.width, availH / exp.terrain.height);
    return { ox: 18 + (availW - exp.terrain.width * scale) * 0.5, oy: 84 + (availH - exp.terrain.height * scale) * 0.5, scale };
  };
  return {
    getSurfaceViewport,
    render(width, height, state) {
      if (state.mode !== 'title') ensureAllSprites();
      if (state.mode === 'title') renderTitleScene(width, height, state.clock);
      else if (state.mode === 'starmap') renderStarMapCanvas(ctx, width, height, state.ship, state.system, planetSprites, state.hoveredPlanetId, state.clock, state.hazardField, nebulaCanvas);
      else if (state.mode === 'surface' && state.expedition) renderSurfaceScene(width, height, state);
      else renderOrbitalScene(width, height, state);
      if (state.paused) {
        ctx.save(); ctx.fillStyle = 'rgba(7, 11, 22, 0.58)'; ctx.fillRect(0, 0, width, height);
        const pw = 420, ph = 52, px = (width - pw) * 0.5, py = (height - ph) * 0.5;
        ctx.fillStyle = 'rgba(11,18,34,0.94)'; ctx.strokeStyle = brass; ctx.lineWidth = 1.6;
        rrect(ctx, px, py, pw, ph, 10); ctx.fill(); ctx.stroke();
        ctx.textBaseline = 'middle';
        label(ctx, 'PAUSED · [P] / [ESC] OR CLICK TO RESUME', width * 0.5, height * 0.5, gold, `700 13px ${MONO}`);
        ctx.restore();
      } else if ((state.mode === 'flight' || state.mode === 'surface') && (state.ship.fuel < 22 || state.ship.hull < 30)) {
        const warnA = (0.14 + 0.12 * sin(state.clock * 7)).toFixed(3);
        ctx.save(); ctx.strokeStyle = `rgba(242, 95, 92, ${warnA})`; ctx.lineWidth = 14; ctx.strokeRect(7, 7, width - 14, height - 14); ctx.restore();
      }
      if (state.transitionAlpha > 0.01) {
        ctx.fillStyle = `rgba(7, 11, 22, ${(state.transitionAlpha * state.transitionAlpha).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      }
    },
  };
}
