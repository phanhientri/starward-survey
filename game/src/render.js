import { GAME_CONFIG, PALETTE } from './config.js';
import { estimateRouteFuel, predictFlightArc } from './flight.js';
import { renderHazardField } from './hazards.js';
import { renderStarMapCanvas } from './starmap.js';
import { getPlanetById } from './system.js';
import { bakeBiomeTerrainCanvas, fbm2D, sampleElevation } from './terrain.js';

function createStarfield(count = 300) {
  const stars = [];
  let s = 918273;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const tints = ['#f4ecdc', '#cfe6ff', '#ffd99e', '#b9f3ea', '#dcd0ff'];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rnd() * 2800 - 1400,
      y: rnd() * 2800 - 1400,
      depth: 0.1 + rnd() * 0.48,
      size: 0.7 + rnd() * 2.0,
      phase: rnd() * Math.PI * 2,
      color: tints[i % tints.length],
    });
  }
  return stars;
}

function hexRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

function mixRgb(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ];
}

function drawRingHalf(g, cx, cy, r, ringColors, backHalf) {
  g.save();
  g.translate(cx, cy);
  g.rotate(-0.32);
  const start = backHalf ? Math.PI : 0;
  const end = backHalf ? Math.PI * 2 : Math.PI;
  const specs = [
    [1.62, 0.42, 7, ringColors[0] ?? 'rgba(240, 185, 91, 0.56)'],
    [1.82, 0.48, 3.5, 'rgba(255, 224, 160, 0.36)'],
    [1.98, 0.52, 4.5, ringColors[1] ?? 'rgba(224, 122, 71, 0.34)'],
  ];
  for (const [rxM, ryM, lw, col] of specs) {
    g.beginPath();
    g.ellipse(0, 0, r * rxM, r * ryM, 0, start, end);
    g.strokeStyle = col;
    g.lineWidth = lw;
    g.stroke();
  }
  g.restore();
}

export function bakePlanetSprites(planets) {
  const sprites = new Map();
  const lx = -0.58;
  const ly = -0.52;
  const lz = 0.63;

  for (let pi = 0; pi < planets.length; pi++) {
    const p = planets[pi];
    const pad = p.hasRings ? p.radius * 1.48 : p.radius * 0.68;
    const size = Math.ceil((p.radius + pad) * 2);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext('2d');
    const cx = size * 0.5;
    const cy = size * 0.5;
    const r = p.radius;

    // Outer atmospheric halo
    const halo = g.createRadialGradient(cx, cy, r * 0.72, cx, cy, r * 1.6);
    halo.addColorStop(0, p.atmosphere);
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(cx, cy, r * 1.6, 0, Math.PI * 2);
    g.fill();

    if (p.hasRings) {
      drawRingHalf(g, cx, cy, r, p.ringColors, true);
    }

    // 3D Spherical ImageData shader
    const d = Math.ceil(r * 2 + 4);
    const off = document.createElement('canvas');
    off.width = d;
    off.height = d;
    const og = off.getContext('2d');
    const img = og.createImageData(d, d);
    const buf = img.data;
    const c0 = hexRgb(p.colors[0]);
    const c1 = hexRgb(p.colors[1]);
    const c2 = hexRgb(p.colors[2]);
    const c3 = hexRgb(p.colors[3]);
    const seed = 700 + pi * 137;
    const half = d * 0.5;

    for (let py = 0; py < d; py++) {
      for (let px = 0; px < d; px++) {
        const nx = (px - half) / r;
        const ny = (py - half) / r;
        const r2 = nx * nx + ny * ny;
        if (r2 > 1) continue;

        const nz = Math.sqrt(1 - r2);
        const u = Math.atan2(nx, nz) * 1.1 + 3.2;
        const v = ny * 2.1 + 2.5;
        let n = fbm2D(u * 1.9, v * 1.9, seed, 4);
        let emissive = 0;
        let rgb;

        if (p.biome === 'basalt') {
          const crack = Math.abs(fbm2D(u * 3.4, v * 3.4, seed + 41, 3) - 0.5);
          if (crack < 0.048) {
            rgb = [255, 178, 78];
            emissive = 0.85;
          } else {
            rgb = mixRgb(c0, c2, n * 0.9);
          }
        } else if (p.biome === 'marsh') {
          const cloud = fbm2D(u * 2.5 + 0.7, v * 4.2, seed + 83, 3);
          rgb = n > 0.52 ? mixRgb(c2, c3, (n - 0.52) * 2) : mixRgb(c0, c1, n * 1.9);
          if (cloud > 0.58) rgb = mixRgb(rgb, [228, 252, 246], (cloud - 0.58) * 1.8);
        } else if (p.biome === 'canyon') {
          const strata = Math.sin((ny * 6.5 + n * 1.4) * Math.PI) * 0.5 + 0.5;
          rgb = mixRgb(c1, c3, strata * 0.75 + n * 0.25);
          // Feathered curved 3D ring shadow cast across sunlit hemisphere
          const rotY = ny * Math.cos(0.32) - nx * Math.sin(0.32) - nz * 0.08;
          const distBand = Math.abs(rotY - 0.14);
          if (distBand < 0.13 && nz > 0.1) {
            const k = 1 - distBand / 0.13;
            const soft = k * k * (3 - 2 * k) * 0.56;
            rgb = mixRgb(rgb, [20, 14, 18], soft);
          }
        } else if (p.biome === 'glacier') {
          const crack = Math.abs(fbm2D(u * 4.0, v * 4.0, seed + 19, 3) - 0.5);
          rgb = Math.abs(ny) > 0.72 ? mixRgb(c2, c3, 0.85) : mixRgb(c0, c2, n);
          if (crack < 0.036) rgb = mixRgb(rgb, [232, 248, 255], 0.85);
        } else if (p.biome === 'obsidian') {
          const vein = Math.abs(fbm2D(u * 3.8, v * 3.8, seed + 61, 3) - 0.5);
          rgb = mixRgb(c0, c2, n * 0.85);
          if (vein < 0.042) {
            rgb = [214, 178, 255];
            emissive = 0.55;
          }
        } else {
          // Relic megastructure brass plating
          const plate = Math.abs(((u * 3) % 1) - 0.5) < 0.06 || Math.abs(((v * 3) % 1) - 0.5) < 0.06;
          rgb = plate ? [240, 190, 102] : mixRgb(c0, c1, n);
          if (r2 < 0.22) {
            rgb = mixRgb(rgb, [110, 232, 214], 0.65);
            emissive = 0.45;
          }
        }

        const ndl = Math.max(0, nx * lx + ny * ly + nz * lz);
        const lit = Math.min(1.18, 0.14 + Math.pow(ndl, 0.85) * 0.98 + emissive * 0.75);
        const fresnel = Math.pow(1 - nz, 2.7) * 0.45;
        const idx = (py * d + px) * 4;
        buf[idx] = Math.min(255, Math.round(rgb[0] * lit + c3[0] * fresnel));
        buf[idx + 1] = Math.min(255, Math.round(rgb[1] * lit + c3[1] * fresnel));
        buf[idx + 2] = Math.min(255, Math.round(rgb[2] * lit + c3[2] * fresnel));
        buf[idx + 3] = 255;
      }
    }

    og.putImageData(img, 0, 0);
    g.drawImage(off, cx - half, cy - half);

    // Polar aurora ribbon for Glacis Nine
    if (p.biome === 'glacier') {
      const aur = g.createLinearGradient(cx - r, cy - r, cx + r, cy - r * 0.3);
      aur.addColorStop(0, 'rgba(79, 209, 197, 0)');
      aur.addColorStop(0.5, 'rgba(79, 209, 197, 0.75)');
      aur.addColorStop(1, 'rgba(167, 139, 250, 0)');
      g.strokeStyle = aur;
      g.lineWidth = 6;
      g.beginPath();
      g.arc(cx, cy - r * 0.18, r * 0.78, -Math.PI * 0.82, -Math.PI * 0.18);
      g.stroke();
    }

    if (p.hasRings) {
      drawRingHalf(g, cx, cy, r, p.ringColors, false);
    }

    sprites.set(p.id, canvas);
  }

  return sprites;
}

export function drawAstrolabeShip(ctx, x, y, angle, thrusting, braking, clock, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  if (thrusting) {
    const flicker = 0.88 + Math.sin(clock * 48) * 0.18;
    for (const py of [-7.8, 7.8]) {
      const outer = ctx.createLinearGradient(-15, py, -15 - 52 * flicker, py);
      outer.addColorStop(0, 'rgba(79, 209, 197, 0.94)');
      outer.addColorStop(0.45, 'rgba(240, 185, 91, 0.56)');
      outer.addColorStop(1, 'rgba(79, 209, 197, 0)');
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.moveTo(-14, py - 5.2);
      ctx.lineTo(-14 - 52 * flicker, py);
      ctx.lineTo(-14, py + 5.2);
      ctx.closePath();
      ctx.fill();

      const core = ctx.createLinearGradient(-15, py, -15 - 30 * flicker, py);
      core.addColorStop(0, '#fff9de');
      core.addColorStop(0.55, '#a6fff4');
      core.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.moveTo(-14, py - 2.4);
      ctx.lineTo(-14 - 30 * flicker, py);
      ctx.lineTo(-14, py + 2.4);
      ctx.closePath();
      ctx.fill();
    }
  } else if (braking) {
    ctx.fillStyle = 'rgba(240, 185, 91, 0.78)';
    ctx.beginPath();
    ctx.moveTo(15, -4);
    ctx.lineTo(26, -8);
    ctx.lineTo(21, -2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(15, 4);
    ctx.lineTo(26, 8);
    ctx.lineTo(21, 2);
    ctx.closePath();
    ctx.fill();
  }

  ctx.fillStyle = '#dce7f7';
  ctx.strokeStyle = '#1b2b48';
  ctx.lineWidth = 1.4;
  for (const py of [-8, 8]) {
    ctx.beginPath();
    ctx.moveTo(14, py - 2.3);
    ctx.lineTo(18, py);
    ctx.lineTo(14, py + 2.3);
    ctx.lineTo(-14, py + 3.2);
    ctx.lineTo(-16, py);
    ctx.lineTo(-14, py - 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(-17, py - 2.6, 3.6, 5.2);
    ctx.fillStyle = '#dce7f7';
  }

  ctx.fillStyle = '#8aa1c4';
  ctx.fillRect(-6, -9.5, 8, 19);
  ctx.fillStyle = PALETTE.brass;
  ctx.fillRect(-3, -10.5, 2.6, 21);

  ctx.strokeStyle = PALETTE.brassBright;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.arc(4, -12.5, 4.5, Math.PI * 0.15, Math.PI * 0.95);
  ctx.stroke();
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath();
  ctx.arc(4, -13.5, 1.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.ivory;
  ctx.beginPath();
  ctx.moveTo(21, 0);
  ctx.lineTo(4, 5.6);
  ctx.lineTo(-11, 4.5);
  ctx.lineTo(-11, -4.5);
  ctx.lineTo(4, -5.6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#19263e';
  ctx.stroke();

  const canopy = ctx.createLinearGradient(0, -3, 12, 3);
  canopy.addColorStop(0, PALETTE.teal);
  canopy.addColorStop(1, PALETTE.brassBright);
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(6, 0, 5.6, 2.9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawCompassRover(ctx, rover, clock) {
  ctx.save();
  ctx.translate(rover.x, rover.y);

  // Soft directional drop shadow
  ctx.fillStyle = 'rgba(4, 8, 18, 0.45)';
  ctx.beginPath();
  ctx.ellipse(4, 6, 15, 11, rover.angle, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(rover.angle);

  const cone = ctx.createRadialGradient(14, 0, 4, 62, 0, 76);
  cone.addColorStop(0, 'rgba(255, 238, 184, 0.38)');
  cone.addColorStop(1, 'rgba(255, 238, 184, 0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(12, -5);
  ctx.lineTo(118, -38);
  ctx.lineTo(118, 38);
  ctx.lineTo(12, 5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#182132';
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 1;
  for (const wx of [-9, 0, 9]) {
    for (const wy of [-11, 8]) {
      ctx.fillRect(wx - 3.2, wy, 6.4, 3.4);
      ctx.strokeRect(wx - 3.2, wy, 6.4, 3.4);
    }
  }

  ctx.fillStyle = PALETTE.ivory;
  ctx.strokeStyle = '#1b2944';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-13, -8, 26, 16, 4);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PALETTE.brass;
  ctx.fillRect(-10, -5.5, 11, 11);
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath();
  ctx.arc(6, 0, 3.8, 0, Math.PI * 2);
  ctx.fill();

  if (rover.extractingSiteId) {
    ctx.restore();
    ctx.save();
    ctx.translate(rover.x, rover.y);
    ctx.beginPath();
    ctx.arc(0, 0, 27, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * rover.extractProgress);
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 21 + Math.sin(clock * 12) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  ctx.restore();
}

function drawSiteLandmark(ctx, site, sx, sy, planet, clock) {
  const pulse = 1 + 0.18 * Math.sin(clock * 4.5);

  if (site.collected) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(79, 209, 197, 0.65)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(-1, 5);
    ctx.lineTo(7, -5);
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.restore();

    ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    const doneTxt = `LOGGED · ${site.title}`;
    const dw = ctx.measureText(doneTxt).width + 12;
    ctx.fillStyle = 'rgba(7, 11, 22, 0.78)';
    ctx.beginPath();
    ctx.roundRect(sx - dw / 2, sy - 35, dw, 17, 4);
    ctx.fill();
    ctx.fillStyle = PALETTE.teal;
    ctx.fillText(doneTxt, sx, sy - 23);
    return;
  }

  const sGlow = ctx.createRadialGradient(sx, sy, 2, sx, sy, 46 * pulse);
  sGlow.addColorStop(0, 'rgba(79, 209, 197, 0.88)');
  sGlow.addColorStop(0.5, 'rgba(240, 185, 91, 0.34)');
  sGlow.addColorStop(1, 'rgba(79, 209, 197, 0)');
  ctx.fillStyle = sGlow;
  ctx.beginPath();
  ctx.arc(sx, sy, 46 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(clock * 0.8);
  ctx.strokeStyle = 'rgba(255, 217, 142, 0.72)';
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(sx, sy);
  // Drop shadow
  ctx.fillStyle = 'rgba(4, 8, 18, 0.45)';
  ctx.beginPath();
  ctx.ellipse(4, 6, 11, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.brassBright;
  ctx.strokeStyle = '#091122';
  ctx.lineWidth = 1.6;
  if (planet.biome === 'glacier' || planet.biome === 'obsidian') {
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(10, 0);
    ctx.lineTo(0, 13);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.teal;
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.font = '700 12px "SF Pro Display", system-ui, sans-serif';
  ctx.textAlign = 'center';
  const tw = ctx.measureText(site.title).width + 12;
  ctx.fillStyle = 'rgba(7, 11, 22, 0.72)';
  ctx.beginPath();
  ctx.roundRect(sx - tw / 2, sy - 37, tw, 18, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.ivory;
  ctx.fillText(site.title, sx, sy - 24);

  const badgeTxt = site.reward ? site.reward.badge : `+${site.points} PTS`;
  ctx.font = '700 10px "SF Mono", ui-monospace, monospace';
  const bw = ctx.measureText(badgeTxt).width + 10;
  ctx.fillStyle = 'rgba(7, 11, 22, 0.76)';
  ctx.beginPath();
  ctx.roundRect(sx - bw / 2, sy + 18, bw, 15, 4);
  ctx.fill();
  ctx.fillStyle = PALETTE.teal;
  ctx.fillText(badgeTxt, sx, sy + 29);
}

function drawSectorMiniRadar(ctx, height, ship, system, scanState, hazardField) {
  const cx = 86;
  const cy = height - 134;
  const r = 58;
  const maxSys = 2250;
  const scale = r / maxSys;

  ctx.save();
  ctx.fillStyle = 'rgba(8, 14, 28, 0.86)';
  ctx.strokeStyle = 'rgba(240, 185, 91, 0.52)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(240, 185, 91, 0.16)';
  ctx.lineWidth = 1;
  for (const frac of [0.35, 0.7]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * frac, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = '#f5b041';
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();

  for (const buoy of hazardField?.salvages ?? []) {
    if (buoy.collected) continue;
    ctx.fillStyle = PALETTE.teal;
    ctx.fillRect(cx + buoy.x * scale - 1.5, cy + buoy.y * scale - 1.5, 3, 3);
  }

  for (const p of system.planets) {
    if (!p.signalVisible) continue;
    const px = cx + p.x * scale;
    const py = cy + p.y * scale;
    ctx.fillStyle = p.id === ship.targetPlanetId ? PALETTE.brassBright : p.colors[2];
    ctx.beginPath();
    ctx.arc(px, py, p.id === ship.targetPlanetId ? 3.5 : 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const wave of scanState.waves) {
    ctx.beginPath();
    ctx.arc(cx + wave.x * scale, cy + wave.y * scale, wave.radius * scale, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(79, 209, 197, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath();
  ctx.arc(cx + ship.x * scale, cy + ship.y * scale, 3.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.muted;
  ctx.font = '700 9px "SF Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('SECTOR RADAR', cx, cy + r + 13);
  ctx.restore();
}

export function createGameRenderer(canvas, system) {
  const ctx = canvas.getContext('2d');
  const stars = createStarfield(300);
  const planetSprites = bakePlanetSprites(system.planets);

  function drawBackdrop(width, height, camX, camY, clock) {
    const bg = ctx.createRadialGradient(width * 0.32, height * 0.45, 40, width * 0.5, height * 0.5, width * 0.9);
    bg.addColorStop(0, '#132140');
    bg.addColorStop(0.55, '#0a1224');
    bg.addColorStop(1, '#040711');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const n1x = width * 0.25 - camX * 0.04;
    const n1y = height * 0.38 - camY * 0.04;
    const neb1 = ctx.createRadialGradient(n1x, n1y, 20, n1x, n1y, 420);
    neb1.addColorStop(0, 'rgba(79, 209, 197, 0.11)');
    neb1.addColorStop(1, 'rgba(79, 209, 197, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, width, height);

    const n2x = width * 0.72 - camX * 0.03;
    const n2y = height * 0.65 - camY * 0.03;
    const neb2 = ctx.createRadialGradient(n2x, n2y, 20, n2x, n2y, 440);
    neb2.addColorStop(0, 'rgba(224, 122, 71, 0.1)');
    neb2.addColorStop(1, 'rgba(224, 122, 71, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, width, height);

    for (let idx = 0; idx < stars.length; idx++) {
      const s = stars[idx];
      const sx = ((s.x - camX * s.depth) % (width + 120) + (width + 120)) % (width + 120) - 60;
      const sy = ((s.y - camY * s.depth) % (height + 120) + (height + 120)) % (height + 120) - 60;
      const twinkle = 0.55 + 0.45 * Math.sin(clock * 2.1 + s.phase);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
      ctx.fill();
      if (idx % 24 === 0 && s.size > 1.7) {
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(sx - 6, sy);
        ctx.lineTo(sx + 6, sy);
        ctx.moveTo(sx, sy - 6);
        ctx.lineTo(sx, sy + 6);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  function renderTitleScene(width, height, clock) {
    drawBackdrop(width, height, clock * 14, -clock * 8, clock);

    ctx.save();
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.15)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(width * 0.08, height * 0.22, 340, -0.3, 1.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width * 0.08, height * 0.22, 490, -0.2, 1.1);
    ctx.stroke();
    ctx.restore();

    const glacis = planetSprites.get('glacis-nine');
    if (glacis) {
      ctx.save();
      ctx.globalAlpha = 0.68;
      ctx.drawImage(glacis, width * 0.44 - 48, height * 0.16 - 48, 96, 96);
      ctx.restore();
    }

    const cinder = planetSprites.get('cinderwake');
    if (cinder) {
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.drawImage(cinder, width * 0.24 - 28, height * 0.14 - 28, 56, 56);
      ctx.restore();
    }

    const sunX = width * 0.08;
    const sunY = height * 0.22;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 14, sunX, sunY, 260);
    sunGrad.addColorStop(0, '#fff7d6');
    sunGrad.addColorStop(0.22, '#f5b041');
    sunGrad.addColorStop(0.55, 'rgba(224, 122, 71, 0.3)');
    sunGrad.addColorStop(1, 'rgba(224, 122, 71, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 260, 0, Math.PI * 2);
    ctx.fill();

    const heroSprite = planetSprites.get('ochre-crown');
    const px = width * 0.34;
    const py = height * 0.52;
    if (heroSprite) {
      const heroSize = 370;
      ctx.drawImage(heroSprite, px - heroSize / 2, py - heroSize / 2, heroSize, heroSize);
    }

    const ringPulse = (clock * 0.38) % 1;
    ctx.beginPath();
    ctx.arc(px, py, 108 + ringPulse * 110, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(79, 209, 197, ${(1 - ringPulse) * 0.45})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.save();
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.55)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px, py, 120, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const ang of [-0.9, 0.25, 1.4]) {
      ctx.fillStyle = PALETTE.brassBright;
      ctx.beginPath();
      ctx.arc(px + Math.cos(ang) * 120, py + Math.sin(ang) * 120, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('OCHRE CROWN · 2.2 AU · 3 ANOMALIES', px, py - 132);
    ctx.restore();

    const sx = width * 0.19 + Math.sin(clock * 0.9) * 12;
    const sy = height * 0.69 + Math.cos(clock * 1.1) * 7;
    ctx.beginPath();
    ctx.moveTo(sx - 165, sy + 58);
    ctx.quadraticCurveTo(sx - 72, sy + 26, sx - 18, sy + 6);
    ctx.strokeStyle = 'rgba(79, 209, 197, 0.62)';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    drawAstrolabeShip(ctx, sx, sy, -0.34, true, false, clock, 1.95);

    ctx.fillStyle = PALETTE.muted;
    ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('HELIOS-VESPER · 6 WORLDS · 18 ANOMALIES · 3 BELT SALVAGE', 26, height - 24);
  }

  function renderOrbitalScene(width, height, state) {
    const { ship, system, hazardField, scanState, clock } = state;
    const shake = (ship.hitImpulse ?? 0) * 6;
    const camX = ship.x + 115 + (shake > 0.1 ? Math.sin(clock * 67) * shake : 0);
    const camY = ship.y + (shake > 0.1 ? Math.cos(clock * 79) * shake : 0);

    drawBackdrop(width, height, camX, camY, clock);

    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 25) {
      const ang = Math.atan2(ship.vy, ship.vx);
      const streakLen = Math.min(28, speed * 0.12);
      ctx.save();
      ctx.strokeStyle = 'rgba(207, 230, 255, 0.22)';
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 16; i++) {
        const mx = ((i * 217 - camX * 1.1) % width + width) % width;
        const my = ((i * 151 - camY * 1.1) % height + height) % height;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx - Math.cos(ang) * streakLen, my - Math.sin(ang) * streakLen);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(width * 0.5 - camX, height * 0.5 - camY);

    for (const planet of system.planets) {
      ctx.beginPath();
      ctx.arc(system.star.x, system.star.y, planet.orbitRadius, 0, Math.PI * 2);
      ctx.strokeStyle = planet.signalVisible
        ? 'rgba(240, 185, 91, 0.14)'
        : 'rgba(167, 139, 250, 0.08)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    const starGlow = ctx.createRadialGradient(
      system.star.x,
      system.star.y,
      system.star.radius * 0.2,
      system.star.x,
      system.star.y,
      system.star.radius * 2.5
    );
    starGlow.addColorStop(0, '#fff7d6');
    starGlow.addColorStop(0.36, system.star.midColor);
    starGlow.addColorStop(0.62, system.star.glowColor);
    starGlow.addColorStop(1, 'rgba(240, 152, 56, 0)');
    ctx.fillStyle = starGlow;
    ctx.beginPath();
    ctx.arc(system.star.x, system.star.y, system.star.radius * 2.5, 0, Math.PI * 2);
    ctx.fill();

    if (system.dock) {
      const dock = system.dock;
      ctx.save();
      ctx.translate(dock.x, dock.y);
      ctx.beginPath();
      ctx.arc(0, 0, dock.dockRadius, 0, Math.PI * 2);
      ctx.setLineDash([5, 6]);
      ctx.strokeStyle = ship.dockedAtOrrery ? 'rgba(79, 209, 197, 0.7)' : 'rgba(240, 185, 91, 0.3)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.rotate(clock * 0.25);
      ctx.strokeStyle = PALETTE.brass;
      ctx.lineWidth = 2.4;
      ctx.strokeRect(-14, -14, 28, 28);
      ctx.rotate(Math.PI * 0.25);
      ctx.strokeStyle = PALETTE.teal;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-11, -11, 22, 22);
      ctx.restore();

      ctx.fillStyle = PALETTE.brassBright;
      ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(dock.resupplyUsed ? 'ORRERY DOCK (DEPLETED)' : 'ORRERY DOCK · +35F/+35H', dock.x, dock.y - 42);
    }

    if (hazardField) {
      renderHazardField(ctx, hazardField, ship, system, clock);
    }

    for (const planet of system.planets) {
      if (!planet.signalVisible) continue;
      const isOrbiting = ship.orbitingPlanetId === planet.id;
      const isTarget = ship.targetPlanetId === planet.id;

      ctx.save();
      ctx.beginPath();
      ctx.arc(planet.x, planet.y, planet.radius + GAME_CONFIG.orbitCaptureBonus, 0, Math.PI * 2);
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = isOrbiting
        ? 'rgba(79, 209, 197, 0.78)'
        : isTarget
          ? 'rgba(240, 185, 91, 0.5)'
          : 'rgba(152, 171, 199, 0.22)';
      ctx.lineWidth = isOrbiting ? 2 : 1.2;
      ctx.stroke();
      ctx.restore();

      const sprite = planetSprites.get(planet.id);
      if (sprite) {
        ctx.drawImage(sprite, planet.x - sprite.width / 2, planet.y - sprite.height / 2);
      }

      planet.sites.forEach((site, idx) => {
        if (!site.revealed) return;
        const ang = -0.8 + idx * 1.15 + clock * 0.15;
        const mx = planet.x + Math.cos(ang) * (planet.radius + 16);
        const my = planet.y + Math.sin(ang) * (planet.radius + 16);
        ctx.beginPath();
        ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = site.collected ? PALETTE.teal : PALETTE.brassBright;
        ctx.fill();
        ctx.strokeStyle = '#091122';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Telemetry callout tags on active scanned target planet
        if (planet.scanned && planet.id === ship.targetPlanetId && !site.collected) {
          const lx = planet.x + Math.cos(ang) * (planet.radius + 42);
          const ly = planet.y + Math.sin(ang) * (planet.radius + 42);
          const shortName = site.title.split(' ').slice(0, 2).join(' ').toUpperCase();
          ctx.font = '700 9px "SF Mono", ui-monospace, monospace';
          const tw = ctx.measureText(shortName).width + 8;
          ctx.fillStyle = 'rgba(8, 14, 28, 0.84)';
          ctx.fillRect(lx - tw / 2, ly - 7, tw, 13);
          ctx.fillStyle = PALETTE.brassBright;
          ctx.textAlign = 'center';
          ctx.fillText(shortName, lx, ly + 3);
        }
      });

      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.ivory;
      ctx.font = '700 14px "SF Pro Display", system-ui, sans-serif';
      ctx.fillText(planet.name, planet.x, planet.y - planet.radius - 26);
      const done = planet.sites.filter((s) => s.collected).length;
      const statusText = planet.scanned
        ? `${done}/${planet.sites.length} LOGGED`
        : `${planet.au.toFixed(1)} AU · UNSCANNED`;
      ctx.font = '600 11px "SF Mono", ui-monospace, monospace';
      const stW = ctx.measureText(statusText).width + 14;
      ctx.fillStyle = 'rgba(7, 11, 22, 0.8)';
      ctx.beginPath();
      ctx.roundRect(planet.x - stW / 2, planet.y + planet.radius + 23, stW, 18, 5);
      ctx.fill();
      ctx.fillStyle = planet.scanned ? PALETTE.teal : PALETTE.muted;
      ctx.fillText(statusText, planet.x, planet.y + planet.radius + 35);
    }

    for (const wave of scanState.waves) {
      const alpha = 1 - wave.age / wave.duration;
      ctx.save();
      const pulseFill = ctx.createRadialGradient(wave.x, wave.y, wave.radius * 0.68, wave.x, wave.y, wave.radius);
      pulseFill.addColorStop(0, 'rgba(79, 209, 197, 0)');
      pulseFill.addColorStop(1, `rgba(79, 209, 197, ${alpha * 0.24})`);
      ctx.fillStyle = pulseFill;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(79, 209, 197, ${alpha * 0.96})`;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius * 0.85, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(240, 185, 91, ${alpha * 0.55})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      const sweepAng = wave.age * 4.2;
      ctx.beginPath();
      ctx.moveTo(wave.x, wave.y);
      ctx.arc(wave.x, wave.y, wave.radius, sweepAng - 0.34, sweepAng);
      ctx.closePath();
      ctx.fillStyle = `rgba(79, 209, 197, ${alpha * 0.24})`;
      ctx.fill();
      ctx.restore();
    }

    for (const ping of scanState.pings) {
      const localAge = ping.age - ping.delay;
      if (localAge <= 0) continue;
      const t = Math.min(1, localAge / ping.duration);
      const alpha = 1 - t;
      ctx.beginPath();
      ctx.arc(ping.x, ping.y, 6 + t * 28, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 217, 142, ${alpha * 0.92})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    if (speed > 18) {
      const arc = predictFlightArc(ship, system);
      ctx.beginPath();
      ctx.moveTo(ship.x, ship.y);
      for (const pt of arc) ctx.lineTo(pt.x, pt.y);
      ctx.strokeStyle = 'rgba(240, 185, 91, 0.28)';
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (ship.trail.length > 1) {
      for (let i = 1; i < ship.trail.length; i++) {
        const a = ship.trail[i - 1];
        const b = ship.trail[i];
        const ratio = i / ship.trail.length;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = b.thrusting
          ? `rgba(79, 209, 197, ${ratio * 0.78})`
          : `rgba(240, 185, 91, ${ratio * 0.45})`;
        ctx.lineWidth = 1.5 + ratio * 2.4;
        ctx.stroke();
      }
    }

    for (const s of ship.sparks) {
      const a = Math.max(0, s.life / s.maxLife);
      ctx.fillStyle = `rgba(255, 217, 142, ${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.3 * a + 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    drawAstrolabeShip(ctx, ship.x, ship.y, ship.angle, ship.thrusting, ship.braking, clock, 1.18);

    const target = getPlanetById(system, ship.targetPlanetId);
    if (target) {
      const dx = target.x - ship.x;
      const dy = target.y - ship.y;
      const dist = Math.hypot(dx, dy);
      if (dist > target.radius + 165) {
        const ang = Math.atan2(dy, dx);
        const rx = ship.x + Math.cos(ang) * 56;
        const ry = ship.y + Math.sin(ang) * 56;
        ctx.save();
        ctx.translate(rx, ry);
        ctx.rotate(ang);
        ctx.fillStyle = PALETTE.brassBright;
        ctx.beginPath();
        ctx.moveTo(9, 0);
        ctx.lineTo(-4, 5);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-4, -5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        const est = estimateRouteFuel(ship, target);
        const ptrText = `${target.name} · ${est}F`;
        ctx.font = '700 10px "SF Mono", ui-monospace, monospace';
        const pw = ctx.measureText(ptrText).width + 10;
        const pxT = ship.x + Math.cos(ang) * 82;
        const pyT = ship.y + Math.sin(ang) * 82;
        ctx.fillStyle = 'rgba(7, 11, 22, 0.82)';
        ctx.beginPath();
        ctx.roundRect(pxT - pw / 2, pyT - 9, pw, 17, 4);
        ctx.fill();
        ctx.fillStyle = est > ship.fuel ? PALETTE.coral : PALETTE.brassBright;
        ctx.textAlign = 'center';
        ctx.fillText(ptrText, pxT, pyT + 3);
      }
    }

    ctx.restore();
    drawSectorMiniRadar(ctx, height, ship, system, scanState, hazardField);
  }

  function renderSurfaceScene(width, height, state) {
    const { expedition, system, ship, clock } = state;
    const planet = getPlanetById(system, expedition.planetId);
    if (!planet) return;

    if (!expedition.terrainCanvas && expedition.terrain.heightmap) {
      expedition.terrainCanvas = bakeBiomeTerrainCanvas(
        planet,
        expedition.terrain.width,
        expedition.terrain.height,
        expedition.terrain.heightmap
      );
    }

    drawBackdrop(width, height, 0, 0, clock);

    const availW = Math.max(540, width - 332);
    const availH = Math.max(400, height - 156);
    const scale = Math.min(availW / expedition.terrain.width, availH / expedition.terrain.height);
    const mapW = expedition.terrain.width * scale;
    const mapH = expedition.terrain.height * scale;
    const shake = (ship.hitImpulse ?? 0) * 5;
    const ox = 18 + (availW - mapW) * 0.5 + (shake > 0.1 ? Math.sin(clock * 70) * shake : 0);
    const oy = 84 + (availH - mapH) * 0.5 + (shake > 0.1 ? Math.cos(clock * 82) * shake : 0);

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    ctx.beginPath();
    ctx.roundRect(0, 0, expedition.terrain.width, expedition.terrain.height, 14);
    ctx.clip();

    if (expedition.terrainCanvas) {
      ctx.drawImage(expedition.terrainCanvas, 0, 0);
    } else {
      ctx.fillStyle = planet.colors[1];
      ctx.fillRect(0, 0, expedition.terrain.width, expedition.terrain.height);
    }

    if (planet.biome === 'glacier') {
      const aurora = ctx.createLinearGradient(0, 50, expedition.terrain.width, 220);
      aurora.addColorStop(0, 'rgba(79, 209, 197, 0)');
      aurora.addColorStop(0.45, 'rgba(79, 209, 197, 0.18)');
      aurora.addColorStop(0.75, 'rgba(167, 139, 250, 0.14)');
      aurora.addColorStop(1, 'rgba(79, 209, 197, 0)');
      ctx.fillStyle = aurora;
      ctx.beginPath();
      ctx.moveTo(0, 95);
      ctx.bezierCurveTo(280, 30 + Math.sin(clock) * 16, 620, 175, expedition.terrain.width, 75);
      ctx.lineTo(expedition.terrain.width, 165);
      ctx.bezierCurveTo(620, 265, 280, 120, 0, 185);
      ctx.closePath();
      ctx.fill();
    }

    for (const hz of expedition.terrain.hazards) {
      const pulse = 0.74 + 0.26 * Math.sin(clock * 3.4 + hz.phase);
      const hGrad = ctx.createRadialGradient(hz.x, hz.y, 4, hz.x, hz.y, hz.radius);
      const hazardCore =
        planet.biome === 'basalt'
          ? 'rgba(255, 114, 56, 0.72)'
          : planet.biome === 'glacier'
            ? 'rgba(125, 211, 252, 0.65)'
            : planet.biome === 'obsidian'
              ? 'rgba(167, 139, 250, 0.72)'
              : 'rgba(240, 185, 91, 0.56)';
      hGrad.addColorStop(0, hazardCore);
      hGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = hGrad;
      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(hz.x, hz.y, hz.radius * 0.76, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(242, 95, 92, 0.5)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const tracks = expedition.rover.tracks;
    if (tracks.length > 1) {
      ctx.strokeStyle = 'rgba(8, 13, 24, 0.55)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      tracks.forEach((tr, idx) => (idx === 0 ? ctx.moveTo(tr.lx, tr.ly) : ctx.lineTo(tr.lx, tr.ly)));
      ctx.stroke();
      ctx.beginPath();
      tracks.forEach((tr, idx) => (idx === 0 ? ctx.moveTo(tr.rx, tr.ry) : ctx.lineTo(tr.rx, tr.ry)));
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(expedition.padX, expedition.padY);
    ctx.fillStyle = 'rgba(4, 8, 18, 0.48)';
    ctx.beginPath();
    ctx.arc(5, 7, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(11, 18, 34, 0.78)';
    ctx.fill();
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 2;
    ctx.stroke();
    drawAstrolabeShip(ctx, 0, 0, -Math.PI * 0.5, false, false, clock, 0.85);
    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('LANDER PAD', 0, -40);
    ctx.restore();

    for (const site of planet.sites) {
      if (!site.revealed) continue;
      const sx = site.nx * expedition.terrain.width;
      const sy = site.ny * expedition.terrain.height;
      drawSiteLandmark(ctx, site, sx, sy, planet, clock);

      if (expedition.rover.extractingSiteId === site.id) {
        ctx.save();
        ctx.strokeStyle = 'rgba(79, 209, 197, 0.88)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(expedition.rover.x, expedition.rover.y);
        ctx.lineTo(sx, sy);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (expedition.extractionBeam) {
      const b = expedition.extractionBeam;
      const a = Math.max(0, b.life / b.maxLife);
      ctx.save();
      ctx.strokeStyle = `rgba(79, 209, 197, ${a * 0.88})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(expedition.rover.x, expedition.rover.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 217, 142, ${a * 0.72})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 18 + (1 - a) * 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Directional brass compass chevrons toward remaining uncollected sites
    for (const site of planet.sites) {
      if (!site.revealed || site.collected) continue;
      const sx = site.nx * expedition.terrain.width;
      const sy = site.ny * expedition.terrain.height;
      const ang = Math.atan2(sy - expedition.rover.y, sx - expedition.rover.x);
      const dist = Math.hypot(sx - expedition.rover.x, sy - expedition.rover.y);
      if (dist > 70) {
        const cxR = expedition.rover.x + Math.cos(ang) * 34;
        const cyR = expedition.rover.y + Math.sin(ang) * 34;
        ctx.save();
        ctx.translate(cxR, cyR);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(255, 217, 142, 0.75)';
        ctx.beginPath();
        ctx.moveTo(6, 0);
        ctx.lineTo(-3, 3.5);
        ctx.lineTo(-3, -3.5);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    for (const ping of expedition.pings ?? []) {
      const alpha = 1 - ping.age / ping.duration;
      ctx.beginPath();
      ctx.arc(ping.x, ping.y, ping.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(79, 209, 197, ${alpha * 0.88})`;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    for (const b of expedition.bursts ?? []) {
      const a = Math.max(0, b.life / b.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3.2 * a + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (const ft of expedition.floatingTexts ?? []) {
      const a = Math.max(0, ft.life / ft.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = PALETTE.brassBright;
      ctx.font = '800 14px "SF Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;

    if (expedition.rover.waypoint) {
      const wp = expedition.rover.waypoint;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 8, 0, Math.PI * 2);
      ctx.strokeStyle = PALETTE.brassBright;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    drawCompassRover(ctx, expedition.rover, clock);

    if (expedition.rover.hazardExposure > 0.05) {
      ctx.strokeStyle = `rgba(242, 95, 92, ${expedition.rover.hazardExposure * 0.85})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, expedition.terrain.width - 8, expedition.terrain.height - 8);
    }

    ctx.restore();

    ctx.save();
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.68)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(ox, oy, mapW, mapH, 14);
    ctx.stroke();

    ctx.fillStyle = 'rgba(240, 185, 91, 0.55)';
    ctx.font = '700 9px "SF Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    const cols = ['A', 'B', 'C', 'D', 'E', 'F'];
    for (let i = 0; i < cols.length; i++) {
      ctx.fillText(cols[i], ox + ((i + 0.5) / cols.length) * mapW, oy + mapH - 7);
    }

    ctx.fillStyle = 'rgba(9, 16, 32, 0.88)';
    ctx.beginPath();
    ctx.roundRect(ox + 12, oy + 12, 316, 32, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(79, 209, 197, 0.52)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = PALETTE.ivory;
    ctx.font = '700 12px "SF Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${planet.name.toUpperCase()} SURFACE · COMPASS-4 ROVER`, ox + 22, oy + 28);

    // Live rover terrain elevation telemetry pill in top-right of surface frame
    const elev = sampleElevation(
      expedition.terrain.heightmap,
      expedition.rover.x / expedition.terrain.width,
      expedition.rover.y / expedition.terrain.height
    );
    const altM = Math.round(elev * 1200 - 220);
    const tempC = planet.biome === 'basalt' ? '+412°C' : planet.biome === 'glacier' ? '-148°C' : '-34°C';
    const teleTxt = `ELEV ${altM >= 0 ? '+' : ''}${altM}m · ${tempC}`;
    ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
    const teleW = ctx.measureText(teleTxt).width + 20;
    ctx.fillStyle = 'rgba(9, 16, 32, 0.88)';
    ctx.beginPath();
    ctx.roundRect(ox + mapW - teleW - 12, oy + 12, teleW, 30, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.45)';
    ctx.stroke();
    ctx.fillStyle = PALETTE.teal;
    ctx.textAlign = 'center';
    ctx.fillText(teleTxt, ox + mapW - teleW / 2 - 12, oy + 27);
    ctx.restore();
  }

  return {
    getSurfaceViewport(width, height, expedition) {
      const availW = Math.max(540, width - 332);
      const availH = Math.max(400, height - 156);
      const scale = Math.min(availW / expedition.terrain.width, availH / expedition.terrain.height);
      const mapW = expedition.terrain.width * scale;
      const mapH = expedition.terrain.height * scale;
      return {
        ox: 18 + (availW - mapW) * 0.5,
        oy: 84 + (availH - mapH) * 0.5,
        scale,
      };
    },
    render(width, height, state) {
      if (state.mode === 'title') {
        renderTitleScene(width, height, state.clock);
      } else if (state.mode === 'starmap') {
        renderStarMapCanvas(
          ctx,
          width,
          height,
          state.ship,
          state.system,
          planetSprites,
          state.hoveredPlanetId,
          state.clock,
          state.hazardField
        );
      } else if (state.mode === 'surface' && state.expedition) {
        renderSurfaceScene(width, height, state);
      } else {
        renderOrbitalScene(width, height, state);
      }
    },
  };
}
