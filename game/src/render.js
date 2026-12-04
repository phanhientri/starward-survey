import { GAME_CONFIG, PALETTE } from './config.js';
import { estimateRouteFuel, predictFlightArc } from './flight.js';
import { renderHazardField } from './hazards.js';
import { renderStarMapCanvas } from './starmap.js';
import { getNearestUncollectedDist } from './surface.js';
import { getPlanetById } from './system.js';
import { bakeBiomeTerrainCanvas, bakeNebulaCanvas, fbm2D, hexRgb, sampleElevation } from './terrain.js';

const MONO = '"SF Mono", ui-monospace, monospace';
const SANS = '"SF Pro Display", system-ui, sans-serif';

function createStarfield(count = 300) {
  const stars = [], tints = ['#f4ecdc', '#cfe6ff', '#ffd99e', '#b9f3ea', '#dcd0ff'];
  let s = 918273;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < count; i++) {
    stars.push({ x: rnd() * 2800 - 1400, y: rnd() * 2800 - 1400, depth: 0.1 + rnd() * 0.48, size: 0.7 + rnd() * 2.0, phase: rnd() * Math.PI * 2, color: tints[i % tints.length] });
  }
  return stars;
}

const fillCircle = (g, x, y, r, style) => { g.fillStyle = style; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
const strokeCircle = (g, x, y, r, style, lw = 1.2) => { g.strokeStyle = style; g.lineWidth = lw; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); };

function drawRingHalf(g, cx, cy, r, ringColors, backHalf) {
  g.save(); g.translate(cx, cy); g.rotate(-0.32);
  const start = backHalf ? Math.PI : 0, end = backHalf ? Math.PI * 2 : Math.PI;
  for (const [rxM, ryM, lw, col] of [[1.62, 0.42, 7, ringColors[0] ?? 'rgba(240, 185, 91, 0.56)'], [1.82, 0.48, 3.5, 'rgba(255, 224, 160, 0.36)'], [1.98, 0.52, 4.5, ringColors[1] ?? 'rgba(224, 122, 71, 0.34)']]) {
    g.beginPath(); g.ellipse(0, 0, r * rxM, r * ryM, 0, start, end); g.strokeStyle = col; g.lineWidth = lw; g.stroke();
  }
  g.restore();
}

export function bakePlanetSprites(planets) {
  const sprites = new Map(), lx = -0.58, ly = -0.52, lz = 0.63;
  for (let pi = 0; pi < planets.length; pi++) {
    const p = planets[pi], r = p.radius, pad = p.hasRings ? r * 1.48 : r * 0.68, size = Math.ceil((r + pad) * 2);
    const canvas = document.createElement('canvas'); canvas.width = size; canvas.height = size;
    const g = canvas.getContext('2d'), cx = size * 0.5, cy = size * 0.5;
    const halo = g.createRadialGradient(cx, cy, r * 0.72, cx, cy, r * 1.6);
    halo.addColorStop(0, p.atmosphere); halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    fillCircle(g, cx, cy, r * 1.6, halo);
    if (p.hasRings) drawRingHalf(g, cx, cy, r, p.ringColors, true);
    const d = Math.ceil(r * 2 + 4), off = document.createElement('canvas'); off.width = d; off.height = d;
    const og = off.getContext('2d'), img = og.createImageData(d, d), buf = img.data;
    const c0 = hexRgb(p.colors[0]), c1 = hexRgb(p.colors[1]), c2 = hexRgb(p.colors[2]), c3 = hexRgb(p.colors[3]);
    const seed = 700 + pi * 137, half = d * 0.5;
    let r0 = 0, g0 = 0, b0 = 0;
    const setMix = (a, b, k) => { const t = k < 0 ? 0 : k > 1 ? 1 : k; r0 = a[0] + (b[0] - a[0]) * t; g0 = a[1] + (b[1] - a[1]) * t; b0 = a[2] + (b[2] - a[2]) * t; };
    const blend = (tr, tg, tb, k) => { r0 += (tr - r0) * k; g0 += (tg - g0) * k; b0 += (tb - b0) * k; };

    for (let py = 0; py < d; py++) {
      for (let px = 0; px < d; px++) {
        const nx = (px - half) / r, ny = (py - half) / r, r2 = nx * nx + ny * ny;
        if (r2 > 1) continue;
        const nz = Math.sqrt(1 - r2), u = Math.atan2(nx, nz) * 1.1 + 3.2, v = ny * 2.1 + 2.5;
        const n = fbm2D(u * 1.9, v * 1.9, seed, 4);
        let emissive = 0;

    if (p.biome === 'basalt') {
      if (Math.abs(fbm2D(u * 3.4, v * 3.4, seed + 41, 3) - 0.5) < 0.048) { r0 = 255; g0 = 178; b0 = 78; emissive = 0.85; } else setMix(c0, c2, n * 0.9);
    } else if (p.biome === 'marsh') {
      const cloud = fbm2D(u * 2.5 + 0.7, v * 4.2, seed + 83, 3);
      if (n > 0.52) setMix(c2, c3, (n - 0.52) * 2); else setMix(c0, c1, n * 1.9);
      if (cloud > 0.58) blend(228, 252, 246, Math.min(1, (cloud - 0.58) * 1.8));
    } else if (p.biome === 'canyon') {
      const strata = Math.sin((ny * 6.5 + n * 1.4) * Math.PI) * 0.5 + 0.5; setMix(c1, c3, strata * 0.75 + n * 0.25);
      const rotY = ny * 0.9492 - nx * 0.3146 - nz * 0.08, distBand = Math.abs(rotY - 0.14);
      if (distBand < 0.13 && nz > 0.1) { const k = 1 - distBand / 0.13; blend(20, 14, 18, k * k * (3 - 2 * k) * 0.56); }
    } else if (p.biome === 'glacier') {
      const crack = Math.abs(fbm2D(u * 4.0, v * 4.0, seed + 19, 3) - 0.5);
      if (Math.abs(ny) > 0.72) setMix(c2, c3, 0.85); else setMix(c0, c2, n);
      if (crack < 0.036) blend(232, 248, 255, 0.85);
    } else if (p.biome === 'obsidian') {
      setMix(c0, c2, n * 0.85); if (Math.abs(fbm2D(u * 3.8, v * 3.8, seed + 61, 3) - 0.5) < 0.042) { r0 = 214; g0 = 178; b0 = 255; emissive = 0.55; }
    } else {
      if (Math.abs(((u * 3) % 1) - 0.5) < 0.06 || Math.abs(((v * 3) % 1) - 0.5) < 0.06) { r0 = 240; g0 = 190; b0 = 102; } else setMix(c0, c1, n);
      if (r2 < 0.22) { blend(110, 232, 214, 0.65); emissive = 0.45; }
    }
    const ndl = Math.max(0, nx * lx + ny * ly + nz * lz), diff = ndl > 0 ? Math.sqrt(ndl) * (0.45 + 0.55 * ndl) : 0;
    const lit = Math.min(1.18, 0.14 + diff * 0.98 + emissive * 0.75), omz = 1 - nz, fresnel = omz * omz * omz * 0.52, idx = (py * d + px) * 4;
    buf[idx] = Math.min(255, (r0 * lit + c3[0] * fresnel) | 0); buf[idx + 1] = Math.min(255, (g0 * lit + c3[1] * fresnel) | 0); buf[idx + 2] = Math.min(255, (b0 * lit + c3[2] * fresnel) | 0); buf[idx + 3] = 255;
  }
}

    og.putImageData(img, 0, 0);
    g.drawImage(off, cx - half, cy - half);

    if (p.biome === 'glacier') {
      const aur = g.createLinearGradient(cx - r, cy - r, cx + r, cy - r * 0.3);
      aur.addColorStop(0, 'rgba(79, 209, 197, 0)'); aur.addColorStop(0.5, 'rgba(79, 209, 197, 0.75)'); aur.addColorStop(1, 'rgba(167, 139, 250, 0)');
      g.strokeStyle = aur; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy - r * 0.18, r * 0.78, -Math.PI * 0.82, -Math.PI * 0.18); g.stroke();
    }
    if (p.hasRings) drawRingHalf(g, cx, cy, r, p.ringColors, false);
    sprites.set(p.id, canvas);
  }
  return sprites;
}

export function drawAstrolabeShip(ctx, x, y, angle, thrusting, braking, clock, scale = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.scale(scale, scale);

  if (thrusting) {
    const fl = 0.88 + Math.sin(clock * 48) * 0.18;
    for (const py of [-7.8, 7.8]) {
      const outer = ctx.createLinearGradient(-15, py, -15 - 52 * fl, py);
      outer.addColorStop(0, 'rgba(79, 209, 197, 0.94)'); outer.addColorStop(0.45, 'rgba(240, 185, 91, 0.56)'); outer.addColorStop(1, 'rgba(79, 209, 197, 0)');
      ctx.fillStyle = outer; ctx.beginPath(); ctx.moveTo(-14, py - 5.2); ctx.lineTo(-14 - 52 * fl, py); ctx.lineTo(-14, py + 5.2); ctx.closePath(); ctx.fill();
      const core = ctx.createLinearGradient(-15, py, -15 - 30 * fl, py);
      core.addColorStop(0, '#fff9de'); core.addColorStop(0.55, '#a6fff4'); core.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = core; ctx.beginPath(); ctx.moveTo(-14, py - 2.4); ctx.lineTo(-14 - 30 * fl, py); ctx.lineTo(-14, py + 2.4); ctx.closePath(); ctx.fill();
    }
  } else if (braking) {
    ctx.fillStyle = 'rgba(240, 185, 91, 0.78)';
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.moveTo(15, 4 * s); ctx.lineTo(26, 8 * s); ctx.lineTo(21, 2 * s); ctx.closePath(); ctx.fill(); }
  }

  ctx.fillStyle = '#dce7f7'; ctx.strokeStyle = '#1b2b48'; ctx.lineWidth = 1.4;
  for (const py of [-8, 8]) {
    ctx.beginPath(); ctx.moveTo(14, py - 2.3); ctx.lineTo(18, py); ctx.lineTo(14, py + 2.3);
    ctx.lineTo(-14, py + 3.2); ctx.lineTo(-16, py); ctx.lineTo(-14, py - 3.2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = PALETTE.brass; ctx.fillRect(-17, py - 2.6, 3.6, 5.2); ctx.fillStyle = '#dce7f7';
  }

  ctx.fillStyle = '#8aa1c4'; ctx.fillRect(-6, -9.5, 8, 19);
  ctx.fillStyle = PALETTE.brass; ctx.fillRect(-3, -10.5, 2.6, 21);
  ctx.strokeStyle = PALETTE.brassBright; ctx.lineWidth = 1.7;
  ctx.beginPath(); ctx.arc(4, -12.5, 4.5, Math.PI * 0.15, Math.PI * 0.95); ctx.stroke();
  fillCircle(ctx, 4, -13.5, 1.6, PALETTE.teal);

  ctx.fillStyle = PALETTE.ivory;
  ctx.beginPath(); ctx.moveTo(21, 0); ctx.lineTo(4, 5.6); ctx.lineTo(-11, 4.5); ctx.lineTo(-11, -4.5); ctx.lineTo(4, -5.6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#19263e'; ctx.stroke();

  const canopy = ctx.createLinearGradient(0, -3, 12, 3);
  canopy.addColorStop(0, PALETTE.teal); canopy.addColorStop(1, PALETTE.brassBright);
  ctx.fillStyle = canopy; ctx.beginPath(); ctx.ellipse(6, 0, 5.6, 2.9, 0, 0, Math.PI * 2); ctx.fill();

  ctx.globalAlpha = 0.55 + 0.45 * Math.sin(clock * 6);
  fillCircle(ctx, -2, -10.2, 1.4, PALETTE.coral);
  fillCircle(ctx, -2, 10.2, 1.4, PALETTE.teal);
  ctx.globalAlpha = 1; ctx.restore();
}

export function drawCompassRover(ctx, rover, clock) {
  ctx.save(); ctx.translate(rover.x, rover.y);
  ctx.fillStyle = 'rgba(4, 8, 18, 0.45)'; ctx.beginPath(); ctx.ellipse(4, 6, 15, 11, rover.angle, 0, Math.PI * 2); ctx.fill();
  ctx.rotate(rover.angle);
  const cone = ctx.createRadialGradient(14, 0, 4, 62, 0, 76); cone.addColorStop(0, 'rgba(255, 238, 184, 0.38)'); cone.addColorStop(1, 'rgba(255, 238, 184, 0)');
  ctx.fillStyle = cone; ctx.beginPath(); ctx.moveTo(12, -5); ctx.lineTo(118, -38); ctx.lineTo(118, 38); ctx.lineTo(12, 5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#182132'; ctx.strokeStyle = PALETTE.brass; ctx.lineWidth = 1;
  for (const wx of [-9, 0, 9]) for (const wy of [-11, 8]) { ctx.fillRect(wx - 3.2, wy, 6.4, 3.4); ctx.strokeRect(wx - 3.2, wy, 6.4, 3.4); }
  ctx.fillStyle = PALETTE.ivory; ctx.strokeStyle = '#1b2944'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.roundRect(-13, -8, 26, 16, 4); ctx.fill(); ctx.stroke();
  ctx.fillStyle = PALETTE.brass; ctx.fillRect(-10, -5.5, 11, 11); fillCircle(ctx, 6, 0, 3.8, PALETTE.teal);
  ctx.save(); ctx.translate(-4, 0); ctx.rotate(clock * 3.5); ctx.strokeStyle = PALETTE.brassBright; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.stroke(); ctx.restore();
  if (rover.extractingSiteId) {
    ctx.restore(); ctx.save(); ctx.translate(rover.x, rover.y);
    ctx.beginPath(); ctx.arc(0, 0, 27, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * rover.extractProgress);
    ctx.strokeStyle = PALETTE.teal; ctx.lineWidth = 3.5; ctx.stroke();
    strokeCircle(ctx, 0, 0, 21 + Math.sin(clock * 12) * 2, 'rgba(240, 185, 91, 0.55)', 1.2);
  }
  ctx.restore();
}

function drawSiteLandmark(ctx, site, sx, sy, planet, clock) {
  const pulse = 1 + 0.18 * Math.sin(clock * 4.5);
  if (site.collected) {
    ctx.save(); ctx.translate(sx, sy);
    strokeCircle(ctx, 0, 0, 16, 'rgba(79, 209, 197, 0.65)', 2);
    ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-1, 5); ctx.lineTo(7, -5);
    ctx.strokeStyle = PALETTE.teal; ctx.lineWidth = 2.4; ctx.stroke(); ctx.restore();
    ctx.font = `700 11px ${MONO}`; ctx.textAlign = 'center';
    const doneTxt = `LOGGED · ${site.title}`, dw = ctx.measureText(doneTxt).width + 12;
    ctx.fillStyle = 'rgba(7, 11, 22, 0.78)'; ctx.beginPath(); ctx.roundRect(sx - dw / 2, sy - 35, dw, 17, 4); ctx.fill();
    ctx.fillStyle = PALETTE.teal; ctx.fillText(doneTxt, sx, sy - 23);
    return;
  }
  const sGlow = ctx.createRadialGradient(sx, sy, 2, sx, sy, 46 * pulse);
  sGlow.addColorStop(0, 'rgba(79, 209, 197, 0.88)'); sGlow.addColorStop(0.5, 'rgba(240, 185, 91, 0.34)'); sGlow.addColorStop(1, 'rgba(79, 209, 197, 0)');
  fillCircle(ctx, sx, sy, 46 * pulse, sGlow);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(clock * 0.8);
  ctx.setLineDash([6, 5]); strokeCircle(ctx, 0, 0, 20, 'rgba(255, 217, 142, 0.72)', 1.4); ctx.restore();
  ctx.save(); ctx.translate(sx, sy);
  ctx.fillStyle = 'rgba(4, 8, 18, 0.45)'; ctx.beginPath(); ctx.ellipse(4, 6, 11, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.brassBright; ctx.strokeStyle = '#091122'; ctx.lineWidth = 1.6;
  if (site.reward?.type === 'fuel' || site.reward?.type === 'fuelAndMax') {
    ctx.beginPath(); ctx.arc(0, 0, 10.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    fillCircle(ctx, 0, 0, 5, PALETTE.amber);
  } else if (site.reward?.type === 'upgrade') {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; i === 0 ? ctx.moveTo(Math.cos(a) * 11, Math.sin(a) * 11) : ctx.lineTo(Math.cos(a) * 11, Math.sin(a) * 11); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
    fillCircle(ctx, 0, 0, 4, PALETTE.teal);
  } else {
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(10, 0); ctx.lineTo(0, 13); ctx.lineTo(-10, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
  ctx.font = `700 12px ${SANS}`; ctx.textAlign = 'center';
  const tw = ctx.measureText(site.title).width + 12;
  ctx.fillStyle = 'rgba(7, 11, 22, 0.72)'; ctx.beginPath(); ctx.roundRect(sx - tw / 2, sy - 37, tw, 18, 4); ctx.fill();
  ctx.fillStyle = PALETTE.ivory; ctx.fillText(site.title, sx, sy - 24);
  const badgeTxt = site.reward ? site.reward.badge : `+${site.points} PTS`;
  ctx.font = `700 10px ${MONO}`;
  const bw = ctx.measureText(badgeTxt).width + 10;
  ctx.fillStyle = 'rgba(7, 11, 22, 0.76)'; ctx.beginPath(); ctx.roundRect(sx - bw / 2, sy + 18, bw, 15, 4); ctx.fill();
  ctx.fillStyle = PALETTE.teal; ctx.fillText(badgeTxt, sx, sy + 29);
}

function drawSectorMiniRadar(ctx, height, ship, system, scanState, hazardField) {
  const cx = 86, cy = height - 134, r = 58, scale = r / 2250;
  ctx.save();
  fillCircle(ctx, cx, cy, r, 'rgba(8, 14, 28, 0.86)');
  strokeCircle(ctx, cx, cy, r, 'rgba(240, 185, 91, 0.52)', 1.5);
  for (const frac of [0.35, 0.7]) strokeCircle(ctx, cx, cy, r * frac, 'rgba(240, 185, 91, 0.16)', 1);
  fillCircle(ctx, cx, cy, 4, '#f5b041');
  for (const buoy of hazardField?.salvages ?? []) {
    if (!buoy.collected) { ctx.fillStyle = PALETTE.teal; ctx.fillRect(cx + buoy.x * scale - 1.5, cy + buoy.y * scale - 1.5, 3, 3); }
  }
  for (const p of system.planets) {
    if (p.signalVisible) fillCircle(ctx, cx + p.x * scale, cy + p.y * scale, p.id === ship.targetPlanetId ? 3.5 : 2.3, p.id === ship.targetPlanetId ? PALETTE.brassBright : p.colors[2]);
  }
  for (const wave of scanState.waves) strokeCircle(ctx, cx + wave.x * scale, cy + wave.y * scale, wave.radius * scale, 'rgba(79, 209, 197, 0.75)', 1.2);
  fillCircle(ctx, cx + ship.x * scale, cy + ship.y * scale, 3.2, PALETTE.teal);
  ctx.fillStyle = PALETTE.muted; ctx.font = `700 9px ${MONO}`; ctx.textAlign = 'center';
  ctx.fillText('SECTOR RADAR', cx, cy + r + 13);
  ctx.restore();
}

export function createGameRenderer(canvas, system) {
  const ctx = canvas.getContext('2d');
  const stars = createStarfield(300);
  const planetSprites = bakePlanetSprites(system.planets);
  const nebulaCanvas = bakeNebulaCanvas(240, 150);
  const neb1Grad = ctx.createRadialGradient(0, 0, 20, 0, 0, 420);
  neb1Grad.addColorStop(0, 'rgba(79, 209, 197, 0.11)'); neb1Grad.addColorStop(1, 'rgba(79, 209, 197, 0)');
  const neb2Grad = ctx.createRadialGradient(0, 0, 20, 0, 0, 440);
  neb2Grad.addColorStop(0, 'rgba(224, 122, 71, 0.1)'); neb2Grad.addColorStop(1, 'rgba(224, 122, 71, 0)');
  let cachedBg = null, cachedBgW = 0, cachedBgH = 0;

  function drawBackdrop(width, height, camX, camY, clock) {
    if (!cachedBg || cachedBgW !== width || cachedBgH !== height) {
      cachedBgW = width; cachedBgH = height;
      cachedBg = ctx.createRadialGradient(width * 0.32, height * 0.45, 40, width * 0.5, height * 0.5, width * 0.9);
      cachedBg.addColorStop(0, '#132140'); cachedBg.addColorStop(0.55, '#0a1224'); cachedBg.addColorStop(1, '#040711');
    }
    ctx.fillStyle = cachedBg; ctx.fillRect(0, 0, width, height);

    ctx.save(); ctx.globalAlpha = 0.42; ctx.drawImage(nebulaCanvas, -camX * 0.015, -camY * 0.015, width + 60, height + 60); ctx.restore();
    ctx.save(); ctx.translate(width * 0.25 - camX * 0.04, height * 0.38 - camY * 0.04); fillCircle(ctx, 0, 0, 420, neb1Grad); ctx.restore();
    ctx.save(); ctx.translate(width * 0.72 - camX * 0.03, height * 0.65 - camY * 0.03); fillCircle(ctx, 0, 0, 440, neb2Grad); ctx.restore();
    for (let idx = 0; idx < stars.length; idx++) {
      const s = stars[idx], sx = ((s.x - camX * s.depth) % (width + 120) + (width + 120)) % (width + 120) - 60, sy = ((s.y - camY * s.depth) % (height + 120) + (height + 120)) % (height + 120) - 60;
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(clock * 2.1 + s.phase); fillCircle(ctx, sx, sy, s.size, s.color);
      if (idx % 24 === 0 && s.size > 1.7) {
        ctx.strokeStyle = s.color; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.moveTo(sx - 6, sy); ctx.lineTo(sx + 6, sy); ctx.moveTo(sx, sy - 6); ctx.lineTo(sx, sy + 6); ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function renderTitleScene(width, height, clock) {
    drawBackdrop(width, height, clock * 14, -clock * 8, clock);
    ctx.save(); ctx.strokeStyle = 'rgba(240, 185, 91, 0.15)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(width * 0.08, height * 0.22, 340, -0.3, 1.25); ctx.stroke();
    ctx.beginPath(); ctx.arc(width * 0.08, height * 0.22, 490, -0.2, 1.1); ctx.stroke(); ctx.restore();
    const glacis = planetSprites.get('glacis-nine'), cinder = planetSprites.get('cinderwake');
    if (glacis) { ctx.save(); ctx.globalAlpha = 0.68; ctx.drawImage(glacis, width * 0.44 - 48, height * 0.16 - 48, 96, 96); ctx.restore(); }
    if (cinder) { ctx.save(); ctx.globalAlpha = 0.72; ctx.drawImage(cinder, width * 0.24 - 28, height * 0.14 - 28, 56, 56); ctx.restore(); }
    const sunX = width * 0.08, sunY = height * 0.22;
    ctx.save(); ctx.strokeStyle = 'rgba(240, 185, 91, 0.34)'; ctx.lineWidth = 1.2;
    for (let ta = -0.22; ta <= 1.18; ta += 0.28) {
      ctx.beginPath(); ctx.moveTo(sunX + Math.cos(ta) * 334, sunY + Math.sin(ta) * 334); ctx.lineTo(sunX + Math.cos(ta) * 346, sunY + Math.sin(ta) * 346); ctx.stroke();
    }
    ctx.restore();
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 14, sunX, sunY, 260);
    sunGrad.addColorStop(0, '#fff7d6'); sunGrad.addColorStop(0.22, '#f5b041'); sunGrad.addColorStop(0.55, 'rgba(224, 122, 71, 0.3)'); sunGrad.addColorStop(1, 'rgba(224, 122, 71, 0)');
    fillCircle(ctx, sunX, sunY, 260, sunGrad);
    const heroSprite = planetSprites.get('ochre-crown'), px = width * 0.34, py = height * 0.52;
    if (heroSprite) ctx.drawImage(heroSprite, px - 185, py - 185, 370, 370);
    const moonAng = clock * 0.25 - 0.55, moonX = px + Math.cos(moonAng) * 144, moonY = py + Math.sin(moonAng) * 44;
    fillCircle(ctx, moonX, moonY, 5.2, '#f4dcb1'); fillCircle(ctx, moonX + 1.8, moonY + 1.2, 4.2, 'rgba(10, 14, 24, 0.68)');
    const comX = width * 0.48, comY = height * 0.84, cTail = ctx.createLinearGradient(comX, comY, comX - 95, comY - 24);
    cTail.addColorStop(0, 'rgba(166, 255, 244, 0.72)'); cTail.addColorStop(1, 'rgba(79, 209, 197, 0)');
    ctx.strokeStyle = cTail; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(comX, comY); ctx.lineTo(comX - 95, comY - 24); ctx.stroke();
    fillCircle(ctx, comX, comY, 3, '#ffffff');
    const ringPulse = (clock * 0.38) % 1;
    strokeCircle(ctx, px, py, 108 + ringPulse * 110, `rgba(79, 209, 197, ${(1 - ringPulse) * 0.45})`, 2);
    ctx.save(); ctx.setLineDash([6, 6]); strokeCircle(ctx, px, py, 120, 'rgba(240, 185, 91, 0.55)', 1.4); ctx.setLineDash([]);
    for (const ang of [-0.9, 0.25, 1.4]) fillCircle(ctx, px + Math.cos(ang) * 120, py + Math.sin(ang) * 120, 4, PALETTE.brassBright);
    ctx.fillStyle = PALETTE.brassBright; ctx.font = `700 11px ${MONO}`; ctx.textAlign = 'center';
    ctx.fillText('OCHRE CROWN · 2.2 AU · 3 ANOMALIES', px, py - 132); ctx.restore();
    const sx = width * 0.19 + Math.sin(clock * 0.9) * 12, sy = height * 0.69 + Math.cos(clock * 1.1) * 7;
    ctx.beginPath(); ctx.moveTo(sx - 165, sy + 58); ctx.quadraticCurveTo(sx - 72, sy + 26, sx - 18, sy + 6);
    ctx.strokeStyle = 'rgba(79, 209, 197, 0.62)'; ctx.lineWidth = 3.2; ctx.stroke();
    drawAstrolabeShip(ctx, sx, sy, -0.34, true, false, clock, 1.95);
    const fTxt = 'HELIOS-VESPER · 6 WORLDS · 18 ANOMALIES · 3 BELT SALVAGE';
    ctx.font = `700 11px ${MONO}`; ctx.textAlign = 'left';
    const fw = ctx.measureText(fTxt).width + 20;
    ctx.fillStyle = 'rgba(7, 11, 22, 0.72)'; ctx.beginPath(); ctx.roundRect(16, height - 39, fw, 24, 6); ctx.fill();
    ctx.fillStyle = PALETTE.muted; ctx.fillText(fTxt, 26, height - 24);
  }

  function renderOrbitalScene(width, height, state) {
    const { ship, system, hazardField, scanState, clock } = state, shake = (ship.hitImpulse ?? 0) * 6;
    const camX = (state.camX ?? (ship.x + 115)) + (shake > 0.1 ? Math.sin(clock * 67) * shake : 0);
    const camY = (state.camY ?? ship.y) + (shake > 0.1 ? Math.cos(clock * 79) * shake : 0);
    drawBackdrop(width, height, camX, camY, clock);
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 25) {
      const ang = Math.atan2(ship.vy, ship.vx), streakLen = Math.min(28, speed * 0.12);
      ctx.save(); ctx.strokeStyle = 'rgba(207, 230, 255, 0.22)'; ctx.lineWidth = 1.2;
      for (let i = 0; i < 16; i++) {
        const mx = ((i * 217 - camX * 1.1) % width + width) % width, my = ((i * 151 - camY * 1.1) % height + height) % height;
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx - Math.cos(ang) * streakLen, my - Math.sin(ang) * streakLen); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.save(); ctx.translate(width * 0.5 - camX, height * 0.5 - camY);
    for (const planet of system.planets) strokeCircle(ctx, system.star.x, system.star.y, planet.orbitRadius, planet.signalVisible ? 'rgba(240, 185, 91, 0.14)' : 'rgba(167, 139, 250, 0.08)', 1.2);
    const starGlow = ctx.createRadialGradient(system.star.x, system.star.y, system.star.radius * 0.2, system.star.x, system.star.y, system.star.radius * 2.5);
    starGlow.addColorStop(0, '#fff7d6'); starGlow.addColorStop(0.36, system.star.midColor); starGlow.addColorStop(0.62, system.star.glowColor); starGlow.addColorStop(1, 'rgba(240, 152, 56, 0)');
    fillCircle(ctx, system.star.x, system.star.y, system.star.radius * 2.5, starGlow);
    if (system.dock) {
      const dock = system.dock; ctx.save(); ctx.translate(dock.x, dock.y);
      ctx.setLineDash([5, 6]); strokeCircle(ctx, 0, 0, dock.dockRadius, ship.dockedAtOrrery ? 'rgba(79, 209, 197, 0.7)' : 'rgba(240, 185, 91, 0.3)', 1.4); ctx.setLineDash([]);
      ctx.rotate(clock * 0.25); ctx.strokeStyle = PALETTE.brass; ctx.lineWidth = 2.4; ctx.strokeRect(-14, -14, 28, 28);
      ctx.rotate(Math.PI * 0.25); ctx.strokeStyle = PALETTE.teal; ctx.lineWidth = 1.6; ctx.strokeRect(-11, -11, 22, 22); ctx.restore();
      ctx.fillStyle = PALETTE.brassBright; ctx.font = `700 11px ${MONO}`; ctx.textAlign = 'center';
      ctx.fillText(dock.resupplyUsed ? 'ORRERY DOCK (DEPLETED)' : 'ORRERY DOCK · +35F/+35H', dock.x, dock.y - 42);
    }
    if (hazardField) renderHazardField(ctx, hazardField, ship, system, clock);
    for (const planet of system.planets) {
      if (!planet.signalVisible) continue;
      const isOrbiting = ship.orbitingPlanetId === planet.id, isTarget = ship.targetPlanetId === planet.id;
      ctx.save(); ctx.setLineDash([7, 7]);
      strokeCircle(ctx, planet.x, planet.y, planet.radius + GAME_CONFIG.orbitCaptureBonus, isOrbiting ? 'rgba(79, 209, 197, 0.78)' : isTarget ? 'rgba(240, 185, 91, 0.5)' : 'rgba(152, 171, 199, 0.22)', isOrbiting ? 2 : 1.2);
      ctx.restore();
      const sprite = planetSprites.get(planet.id);
      if (sprite) ctx.drawImage(sprite, planet.x - sprite.width / 2, planet.y - sprite.height / 2);
      planet.sites.forEach((site, idx) => {
        if (!site.revealed) return;
        const ang = [-0.65, 0.55, 2.35][idx % 3] + Math.sin(clock * 0.4 + idx) * 0.03;
        const mx = planet.x + Math.cos(ang) * (planet.radius + 16), my = planet.y + Math.sin(ang) * (planet.radius + 16);
        fillCircle(ctx, mx, my, 4.5, site.collected ? PALETTE.teal : PALETTE.brassBright); strokeCircle(ctx, mx, my, 4.5, '#091122', 1.2);
        if (planet.scanned && planet.id === ship.targetPlanetId && !site.collected) {
          const lx = planet.x + Math.cos(ang) * (planet.radius + 46), ly = planet.y + Math.sin(ang) * (planet.radius + 46);
          ctx.strokeStyle = 'rgba(240, 185, 91, 0.5)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(lx, ly); ctx.stroke();
          const shortName = site.title.split(' ').slice(0, 2).join(' ').toUpperCase(); ctx.font = `700 9px ${MONO}`;
          const tw = ctx.measureText(shortName).width + 10, boxX = Math.cos(ang) >= 0 ? lx : lx - tw;
          ctx.fillStyle = 'rgba(8, 14, 28, 0.88)'; ctx.beginPath(); ctx.roundRect(boxX, ly - 7, tw, 14, 3); ctx.fill();
          ctx.fillStyle = PALETTE.brassBright; ctx.textAlign = 'left'; ctx.fillText(shortName, boxX + 5, ly + 3);
        }
      });
      ctx.textAlign = 'center'; ctx.fillStyle = PALETTE.ivory; ctx.font = `700 14px ${SANS}`;
      ctx.fillText(planet.name, planet.x, planet.y - planet.radius - 26);
      const done = planet.sites.filter((s) => s.collected).length, statusText = planet.scanned ? `${done}/${planet.sites.length} LOGGED` : `${planet.au.toFixed(1)} AU · UNSCANNED`;
      ctx.font = `600 11px ${MONO}`; const stW = ctx.measureText(statusText).width + 14;
      ctx.fillStyle = 'rgba(7, 11, 22, 0.8)'; ctx.beginPath(); ctx.roundRect(planet.x - stW / 2, planet.y + planet.radius + 23, stW, 18, 5); ctx.fill();
      ctx.fillStyle = planet.scanned ? PALETTE.teal : PALETTE.muted; ctx.fillText(statusText, planet.x, planet.y + planet.radius + 35);
      if (isOrbiting) {
        const prompt = !planet.scanned ? 'PRESS [SPACE] TO SCAN' : done < planet.sites.length && ship.fuel >= GAME_CONFIG.landingFuelCost ? 'PRESS [E] TO LAND' : done === planet.sites.length ? 'WORLD COMPLETE' : null;
        if (prompt) {
          ctx.font = `700 10px ${MONO}`; const pmW = ctx.measureText(prompt).width + 14;
          ctx.fillStyle = 'rgba(10, 18, 34, 0.92)'; ctx.beginPath(); ctx.roundRect(planet.x - pmW / 2, planet.y + planet.radius + 45, pmW, 17, 4); ctx.fill();
          ctx.fillStyle = !planet.scanned ? PALETTE.teal : PALETTE.brassBright; ctx.fillText(prompt, planet.x, planet.y + planet.radius + 56);
        }
      }
    }
    for (const wave of scanState.waves) {
      const alpha = 1 - wave.age / wave.duration, pulseFill = ctx.createRadialGradient(wave.x, wave.y, wave.radius * 0.68, wave.x, wave.y, wave.radius);
      ctx.save(); pulseFill.addColorStop(0, 'rgba(79, 209, 197, 0)'); pulseFill.addColorStop(1, `rgba(79, 209, 197, ${alpha * 0.24})`);
      fillCircle(ctx, wave.x, wave.y, wave.radius, pulseFill);
      strokeCircle(ctx, wave.x, wave.y, wave.radius, `rgba(79, 209, 197, ${alpha * 0.96})`, 3);
      strokeCircle(ctx, wave.x, wave.y, wave.radius * 0.85, `rgba(240, 185, 91, ${alpha * 0.55})`, 1.4);
      const sweepAng = wave.age * 4.2; ctx.beginPath(); ctx.moveTo(wave.x, wave.y); ctx.arc(wave.x, wave.y, wave.radius, sweepAng - 0.34, sweepAng); ctx.closePath();
      ctx.fillStyle = `rgba(79, 209, 197, ${alpha * 0.24})`; ctx.fill(); ctx.restore();
    }
    for (const ping of scanState.pings) {
      const localAge = ping.age - ping.delay;
      if (localAge > 0) { const t = Math.min(1, localAge / ping.duration); strokeCircle(ctx, ping.x, ping.y, 6 + t * 28, `rgba(255, 217, 142, ${(1 - t) * 0.92})`, 2); }
    }
    if (speed > 18) {
      const arc = predictFlightArc(ship, system); ctx.beginPath(); ctx.moveTo(ship.x, ship.y); for (const pt of arc) ctx.lineTo(pt.x, pt.y);
      ctx.strokeStyle = ship.gravityAssist ? 'rgba(79, 209, 197, 0.62)' : 'rgba(240, 185, 91, 0.28)';
      ctx.setLineDash([4, 6]); ctx.lineWidth = ship.gravityAssist ? 2 : 1.4; ctx.stroke(); ctx.setLineDash([]);
    }
    if (speed > 15) {
      const velAng = Math.atan2(ship.vy, ship.vx);
      ctx.save(); strokeCircle(ctx, ship.x, ship.y, 35, 'rgba(79, 209, 197, 0.24)', 1);
      ctx.strokeStyle = 'rgba(240, 185, 91, 0.36)'; ctx.lineWidth = 1;
      for (let t = 0; t < 4; t++) {
        const ca = (t * Math.PI) / 2;
        ctx.beginPath(); ctx.moveTo(ship.x + Math.cos(ca) * 32, ship.y + Math.sin(ca) * 32); ctx.lineTo(ship.x + Math.cos(ca) * 38, ship.y + Math.sin(ca) * 38); ctx.stroke();
      }
      if (speed > 28) {
        const rx = ship.x - Math.cos(velAng) * 35, ry = ship.y - Math.sin(velAng) * 35;
        ctx.strokeStyle = 'rgba(224, 122, 71, 0.8)'; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(rx - 3, ry - 3); ctx.lineTo(rx + 3, ry + 3); ctx.moveTo(rx + 3, ry - 3); ctx.lineTo(rx - 3, ry + 3); ctx.stroke();
      }
      ctx.translate(ship.x + Math.cos(velAng) * 35, ship.y + Math.sin(velAng) * 35); ctx.rotate(velAng);
      ctx.fillStyle = PALETTE.teal; ctx.beginPath(); ctx.moveTo(5, 0); ctx.lineTo(-3, 3.5); ctx.lineTo(-3, -3.5); ctx.closePath(); ctx.fill(); ctx.restore();
    }
    for (let i = 1; i < ship.trail.length; i++) {
      const a = ship.trail[i - 1], b = ship.trail[i], ratio = i / ship.trail.length;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = b.thrusting ? `rgba(79, 209, 197, ${ratio * 0.78})` : `rgba(240, 185, 91, ${ratio * 0.45})`;
      ctx.lineWidth = 1.5 + ratio * 2.4; ctx.stroke();
    }
    for (const s of ship.sparks) fillCircle(ctx, s.x, s.y, 2.3 * Math.max(0, s.life / s.maxLife) + 0.6, `rgba(255, 217, 142, ${Math.max(0, s.life / s.maxLife)})`);
    if (ship.gravityAssist) {
      ctx.save(); ctx.translate(ship.x, ship.y); ctx.rotate(ship.angle);
      ctx.strokeStyle = 'rgba(79, 209, 197, 0.72)'; ctx.lineWidth = 2;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(-4, 0, 27, s * 0.22, s * 0.92, s < 0); ctx.stroke(); }
      ctx.restore();
      ctx.save(); ctx.font = `700 9px ${MONO}`; ctx.textAlign = 'center';
      const sTxt = 'SLINGSHOT +VEL', sw = ctx.measureText(sTxt).width + 10;
      ctx.fillStyle = 'rgba(8, 16, 32, 0.88)'; ctx.beginPath(); ctx.roundRect(ship.x - sw / 2, ship.y + 42, sw, 14, 4); ctx.fill();
      ctx.fillStyle = PALETTE.teal; ctx.fillText(sTxt, ship.x, ship.y + 52); ctx.restore();
    }
    drawAstrolabeShip(ctx, ship.x, ship.y, ship.angle, ship.thrusting, ship.braking, clock, 1.18);
    const target = getPlanetById(system, ship.targetPlanetId);
    if (target) {
      const dx = target.x - ship.x, dy = target.y - ship.y;
      if (Math.hypot(dx, dy) > target.radius + 165) {
        const ang = Math.atan2(dy, dx);
        ctx.save(); ctx.translate(ship.x + Math.cos(ang) * 56, ship.y + Math.sin(ang) * 56); ctx.rotate(ang);
        ctx.fillStyle = PALETTE.brassBright; ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-4, 5); ctx.lineTo(-2, 0); ctx.lineTo(-4, -5); ctx.closePath(); ctx.fill(); ctx.restore();
        const est = estimateRouteFuel(ship, target), ptrText = `${target.name} · ${est}F`; ctx.font = `700 10px ${MONO}`;
        const pw = ctx.measureText(ptrText).width + 10, pxT = ship.x + Math.cos(ang) * 82, pyT = ship.y + Math.sin(ang) * 82;
        ctx.fillStyle = 'rgba(7, 11, 22, 0.82)'; ctx.beginPath(); ctx.roundRect(pxT - pw / 2, pyT - 9, pw, 17, 4); ctx.fill();
        ctx.fillStyle = est > ship.fuel ? PALETTE.coral : PALETTE.brassBright; ctx.textAlign = 'center'; ctx.fillText(ptrText, pxT, pyT + 3);
      }
    }
    ctx.restore();
    drawSectorMiniRadar(ctx, height, ship, system, scanState, hazardField);
  }

  function renderSurfaceScene(width, height, state) {
    const { expedition, system, ship, clock } = state, planet = getPlanetById(system, expedition.planetId);
    if (!planet) return;
    if (!expedition.terrainCanvas && expedition.terrain.heightmap) {
      expedition.terrainCanvas = bakeBiomeTerrainCanvas(planet, expedition.terrain.width, expedition.terrain.height, expedition.terrain.heightmap);
    }
    drawBackdrop(width, height, 0, 0, clock);
    const availW = Math.max(540, width - 332), availH = Math.max(400, height - 156);
    const scale = Math.min(availW / expedition.terrain.width, availH / expedition.terrain.height);
    const mapW = expedition.terrain.width * scale, mapH = expedition.terrain.height * scale, shake = (ship.hitImpulse ?? 0) * 5;
    const ox = 18 + (availW - mapW) * 0.5 + (shake > 0.1 ? Math.sin(clock * 70) * shake : 0);
    const oy = 84 + (availH - mapH) * 0.5 + (shake > 0.1 ? Math.cos(clock * 82) * shake : 0);
    ctx.save(); ctx.translate(ox, oy); ctx.scale(scale, scale);
    ctx.beginPath(); ctx.roundRect(0, 0, expedition.terrain.width, expedition.terrain.height, 14); ctx.clip();
    if (expedition.terrainCanvas) ctx.drawImage(expedition.terrainCanvas, 0, 0);
    else { ctx.fillStyle = planet.colors[1]; ctx.fillRect(0, 0, expedition.terrain.width, expedition.terrain.height); }
    if (planet.biome === 'glacier') {
      const aurora = ctx.createLinearGradient(0, 50, expedition.terrain.width, 220);
      aurora.addColorStop(0, 'rgba(79, 209, 197, 0)'); aurora.addColorStop(0.45, 'rgba(79, 209, 197, 0.18)');
      aurora.addColorStop(0.75, 'rgba(167, 139, 250, 0.14)'); aurora.addColorStop(1, 'rgba(79, 209, 197, 0)');
      ctx.fillStyle = aurora; ctx.beginPath(); ctx.moveTo(0, 95);
      ctx.bezierCurveTo(280, 30 + Math.sin(clock) * 16, 620, 175, expedition.terrain.width, 75);
      ctx.lineTo(expedition.terrain.width, 165); ctx.bezierCurveTo(620, 265, 280, 120, 0, 185); ctx.closePath(); ctx.fill();
    }
    for (const hz of expedition.terrain.hazards) {
      const pulse = 0.74 + 0.26 * Math.sin(clock * 3.4 + hz.phase), hGrad = ctx.createRadialGradient(hz.x, hz.y, 4, hz.x, hz.y, hz.radius);
      const hazardCore = planet.biome === 'basalt' ? 'rgba(255, 114, 56, 0.72)' : planet.biome === 'glacier' ? 'rgba(125, 211, 252, 0.65)' : planet.biome === 'obsidian' ? 'rgba(167, 139, 250, 0.72)' : 'rgba(240, 185, 91, 0.56)';
      hGrad.addColorStop(0, hazardCore); hGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      fillCircle(ctx, hz.x, hz.y, hz.radius * pulse, hGrad);
      ctx.setLineDash([4, 4]); strokeCircle(ctx, hz.x, hz.y, hz.radius * 0.76, 'rgba(242, 95, 92, 0.5)', 1.2); ctx.setLineDash([]);
    }
    const tracks = expedition.rover.tracks;
    if (tracks.length > 1) {
      ctx.strokeStyle = 'rgba(8, 13, 24, 0.55)'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); tracks.forEach((tr, idx) => (idx === 0 ? ctx.moveTo(tr.lx, tr.ly) : ctx.lineTo(tr.lx, tr.ly))); ctx.stroke();
      ctx.beginPath(); tracks.forEach((tr, idx) => (idx === 0 ? ctx.moveTo(tr.rx, tr.ry) : ctx.lineTo(tr.rx, tr.ry))); ctx.stroke();
    }
    ctx.save(); ctx.translate(expedition.padX, expedition.padY);
    fillCircle(ctx, 5, 7, 36, 'rgba(4, 8, 18, 0.48)'); ctx.strokeStyle = PALETTE.brass; ctx.lineWidth = 2.6;
    for (let leg = 0; leg < 4; leg++) {
      const la = (leg / 4) * Math.PI * 2 + Math.PI * 0.25;
      ctx.beginPath(); ctx.moveTo(Math.cos(la) * 26, Math.sin(la) * 26); ctx.lineTo(Math.cos(la) * 40, Math.sin(la) * 40); ctx.stroke();
      fillCircle(ctx, Math.cos(la) * 40, Math.sin(la) * 40, 2.5, Math.sin(clock * 5 + leg) > 0 ? PALETTE.brassBright : PALETTE.amber);
    }
    fillCircle(ctx, 0, 0, 34, 'rgba(11, 18, 34, 0.78)'); strokeCircle(ctx, 0, 0, 34, PALETTE.brass, 2);
    drawAstrolabeShip(ctx, 0, 0, -Math.PI * 0.5, false, false, clock, 0.85);
    ctx.fillStyle = PALETTE.brassBright; ctx.font = `700 11px ${MONO}`; ctx.textAlign = 'center';
    ctx.fillText('LANDER PAD', 0, -44); ctx.restore();

    if (expedition.pingGuideTimer > 0) {
      const a = Math.min(1, expedition.pingGuideTimer * 0.5);
      let near = null, nearD = Infinity;
      for (const s of planet.sites) {
        if (!s.revealed || s.collected) continue;
        const sx = s.nx * expedition.terrain.width, sy = s.ny * expedition.terrain.height, d = Math.hypot(sx - expedition.rover.x, sy - expedition.rover.y);
        strokeCircle(ctx, sx, sy, 16 + Math.sin(clock * 8) * 2, `rgba(255, 217, 142, ${(a * 0.65).toFixed(2)})`, 1.8);
        if (d < nearD) { nearD = d; near = { x: sx, y: sy }; }
      }
      if (near && nearD > 42) {
        ctx.save(); ctx.strokeStyle = `rgba(79, 209, 197, ${(a * 0.45).toFixed(2)})`; ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.moveTo(expedition.rover.x, expedition.rover.y); ctx.lineTo(near.x, near.y); ctx.stroke(); ctx.restore();
      }
    }
    for (const site of planet.sites) {
      if (!site.revealed) continue;
      const sx = site.nx * expedition.terrain.width, sy = site.ny * expedition.terrain.height;
      drawSiteLandmark(ctx, site, sx, sy, planet, clock);
      if (expedition.rover.extractingSiteId === site.id) {
        ctx.save(); ctx.strokeStyle = 'rgba(79, 209, 197, 0.88)'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(expedition.rover.x, expedition.rover.y); ctx.lineTo(sx, sy); ctx.stroke(); ctx.restore();
      }
    }

    if (expedition.extractionBeam) {
      const b = expedition.extractionBeam, a = Math.max(0, b.life / b.maxLife);
      ctx.save(); ctx.strokeStyle = `rgba(79, 209, 197, ${a * 0.88})`; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(expedition.rover.x, expedition.rover.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      strokeCircle(ctx, b.x, b.y, 18 + (1 - a) * 34, `rgba(255, 217, 142, ${a * 0.72})`, 1.6); ctx.restore();
    }

    for (const site of planet.sites) {
      if (!site.revealed || site.collected) continue;
      const sx = site.nx * expedition.terrain.width, sy = site.ny * expedition.terrain.height;
      const ang = Math.atan2(sy - expedition.rover.y, sx - expedition.rover.x);
      if (Math.hypot(sx - expedition.rover.x, sy - expedition.rover.y) > 70) {
        ctx.save(); ctx.translate(expedition.rover.x + Math.cos(ang) * 34, expedition.rover.y + Math.sin(ang) * 34); ctx.rotate(ang);
        ctx.fillStyle = 'rgba(255, 217, 142, 0.75)'; ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-3, 3.5); ctx.lineTo(-3, -3.5); ctx.closePath(); ctx.fill(); ctx.restore();
      }
    }

    for (const ping of expedition.pings ?? []) strokeCircle(ctx, ping.x, ping.y, ping.radius, `rgba(79, 209, 197, ${(1 - ping.age / ping.duration) * 0.88})`, 2.6);
    for (const b of expedition.bursts ?? []) { const a = Math.max(0, b.life / b.maxLife); ctx.globalAlpha = a; fillCircle(ctx, b.x, b.y, 3.2 * a + 1, b.color); }
    ctx.globalAlpha = 1;
    for (const ft of expedition.floatingTexts ?? []) { ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife); ctx.fillStyle = PALETTE.brassBright; ctx.font = `800 14px ${MONO}`; ctx.textAlign = 'center'; ctx.fillText(ft.text, ft.x, ft.y); }
    ctx.globalAlpha = 1;
    if (expedition.rover.waypoint) strokeCircle(ctx, expedition.rover.waypoint.x, expedition.rover.waypoint.y, 8, PALETTE.brassBright, 1.6);
    drawCompassRover(ctx, expedition.rover, clock);
    const wColor = planet.biome === 'basalt' ? '#ffb26b' : planet.biome === 'marsh' ? '#4fd1c5' : planet.biome === 'glacier' ? '#dcf2ff' : planet.biome === 'obsidian' ? '#dfcfff' : planet.colors[3];
    for (const w of expedition.weather ?? []) {
      ctx.globalAlpha = w.alpha;
      if (planet.biome === 'canyon') { ctx.fillStyle = wColor; ctx.fillRect(w.x, w.y, w.size * 3.2, 1.3); } else fillCircle(ctx, w.x, w.y, w.size, wColor);
    }
    ctx.globalAlpha = 1;
    if (expedition.rover.hazardExposure > 0.05) { ctx.strokeStyle = `rgba(242, 95, 92, ${expedition.rover.hazardExposure * 0.85})`; ctx.lineWidth = 8; ctx.strokeRect(4, 4, expedition.terrain.width - 8, expedition.terrain.height - 8); }
    ctx.restore();
    ctx.save(); ctx.strokeStyle = planet.atmosphere; ctx.lineWidth = 6; ctx.beginPath(); ctx.roundRect(ox + 2, oy + 2, mapW - 4, mapH - 4, 12); ctx.stroke();
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.68)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(ox, oy, mapW, mapH, 14); ctx.stroke();
    ctx.fillStyle = 'rgba(240, 185, 91, 0.55)'; ctx.font = `700 9px ${MONO}`; ctx.textAlign = 'center';
    ['A', 'B', 'C', 'D', 'E', 'F'].forEach((col, i) => ctx.fillText(col, ox + ((i + 0.5) / 6) * mapW, oy + mapH - 7));
    ctx.fillStyle = 'rgba(9, 16, 32, 0.88)'; ctx.beginPath(); ctx.roundRect(ox + 12, oy + 12, 316, 32, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(79, 209, 197, 0.52)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = PALETTE.ivory; ctx.font = `700 12px ${MONO}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText(`${planet.name.toUpperCase()} SURFACE · COMPASS-4 ROVER`, ox + 22, oy + 28);
    const elev = sampleElevation(expedition.terrain.heightmap, expedition.rover.x / expedition.terrain.width, expedition.rover.y / expedition.terrain.height);
    const biomeTemps = { basalt: '+412°C', marsh: '+28°C', canyon: '+46°C', glacier: '-148°C', obsidian: '-62°C', relic: '-214°C' };
    const altM = Math.round(elev * 1200 - 220), nextD = getNearestUncollectedDist(expedition.rover, planet);
    const teleTxt = `ELEV ${altM >= 0 ? '+' : ''}${altM}m · ${biomeTemps[planet.biome] ?? '-34°C'}${nextD !== null ? ` · NEXT ${Math.round(nextD)}m` : ' · COMPLETE'}`;
    ctx.font = `700 11px ${MONO}`; const teleW = ctx.measureText(teleTxt).width + 20;
    ctx.fillStyle = 'rgba(9, 16, 32, 0.88)'; ctx.beginPath(); ctx.roundRect(ox + mapW - teleW - 12, oy + 12, teleW, 30, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.45)'; ctx.stroke();
    ctx.fillStyle = PALETTE.teal; ctx.textAlign = 'center'; ctx.fillText(teleTxt, ox + mapW - teleW / 2 - 12, oy + 27);
    ctx.restore();
  }

  return {
    getSurfaceViewport(width, height, expedition) {
      const availW = Math.max(540, width - 332), availH = Math.max(400, height - 156);
      const scale = Math.min(availW / expedition.terrain.width, availH / expedition.terrain.height);
      const mapW = expedition.terrain.width * scale, mapH = expedition.terrain.height * scale;
      return { ox: 18 + (availW - mapW) * 0.5, oy: 84 + (availH - mapH) * 0.5, scale };
    },
    render(width, height, state) {
      if (state.mode === 'title') renderTitleScene(width, height, state.clock);
      else if (state.mode === 'starmap') renderStarMapCanvas(ctx, width, height, state.ship, state.system, planetSprites, state.hoveredPlanetId, state.clock, state.hazardField, nebulaCanvas);
      else if (state.mode === 'surface' && state.expedition) renderSurfaceScene(width, height, state);
      else renderOrbitalScene(width, height, state);
      if (state.paused) {
        ctx.save(); ctx.fillStyle = 'rgba(7, 11, 22, 0.58)'; ctx.fillRect(0, 0, width, height);
        const pw = 420, ph = 52, px = (width - pw) * 0.5, py = (height - ph) * 0.5;
        ctx.fillStyle = 'rgba(11, 18, 34, 0.94)'; ctx.strokeStyle = PALETTE.brass; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 10); ctx.fill(); ctx.stroke();
        ctx.fillStyle = PALETTE.brassBright; ctx.font = `700 13px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('PAUSED · [P] / [ESC] OR CLICK TO RESUME', width * 0.5, height * 0.5);
        ctx.restore();
      } else if ((state.mode === 'flight' || state.mode === 'surface') && (state.ship.fuel < 22 || state.ship.hull < 30)) {
        const warnA = (0.14 + 0.12 * Math.sin(state.clock * 7)).toFixed(3);
        ctx.save(); ctx.strokeStyle = `rgba(242, 95, 92, ${warnA})`; ctx.lineWidth = 14; ctx.strokeRect(7, 7, width - 14, height - 14); ctx.restore();
      }
      if (state.transitionAlpha > 0.01) {
        ctx.fillStyle = `rgba(7, 11, 22, ${(state.transitionAlpha * state.transitionAlpha).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      }
    },
  };
}
