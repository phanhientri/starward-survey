import { GAME_CONFIG, PALETTE } from './config.js';
import { estimateRouteFuel, predictFlightArc } from './flight.js';
import { renderHazardField } from './hazards.js';
import { renderStarMapCanvas } from './starmap.js';
import { getPlanetById } from './system.js';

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

function drawBiomeSphereDetail(g, p, cx, cy, r) {
  let s = 4123 + p.name.length * 97;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };

  if (p.biome === 'basalt') {
    // Glowing branching magma fissures
    g.strokeStyle = 'rgba(255, 166, 77, 0.85)';
    g.lineWidth = 2.2;
    for (let i = 0; i < 6; i++) {
      let x = cx + (rnd() - 0.5) * r * 1.1;
      let y = cy + (rnd() - 0.5) * r * 1.1;
      g.beginPath();
      g.moveTo(x, y);
      for (let seg = 0; seg < 4; seg++) {
        x += (rnd() - 0.5) * r * 0.55;
        y += (rnd() - 0.5) * r * 0.55;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    for (let i = 0; i < 6; i++) {
      g.fillStyle = 'rgba(255, 198, 120, 0.45)';
      g.beginPath();
      g.arc(cx + (rnd() - 0.5) * r, cy + (rnd() - 0.5) * r, 3 + rnd() * 5, 0, Math.PI * 2);
      g.fill();
    }
  } else if (p.biome === 'marsh') {
    // Emerald archipelago & swirling mist clouds
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i % 2 === 0 ? 'rgba(34, 122, 108, 0.75)' : 'rgba(130, 232, 212, 0.32)';
      g.beginPath();
      g.ellipse(
        cx + (rnd() - 0.5) * r * 1.3,
        cy + (rnd() - 0.5) * r * 1.2,
        r * (0.16 + rnd() * 0.25),
        r * (0.08 + rnd() * 0.14),
        rnd() * Math.PI,
        0,
        Math.PI * 2
      );
      g.fill();
    }
    g.strokeStyle = 'rgba(235, 255, 250, 0.35)';
    g.lineWidth = 2.4;
    for (let b = -1; b <= 1; b++) {
      g.beginPath();
      g.moveTo(cx - r, cy + b * r * 0.36);
      g.bezierCurveTo(cx - r * 0.3, cy + b * r * 0.22, cx + r * 0.3, cy + b * r * 0.5, cx + r, cy + b * r * 0.3);
      g.stroke();
    }
  } else if (p.biome === 'canyon') {
    // Stratified sandstone bands + dramatic ring shadow cast on sphere
    for (let i = -3; i <= 3; i++) {
      g.fillStyle = i % 2 === 0 ? 'rgba(138, 68, 32, 0.45)' : 'rgba(250, 206, 138, 0.25)';
      g.fillRect(cx - r, cy + i * r * 0.24 - 5, r * 2, 10);
    }
    // Cast ring shadow across planet body
    g.save();
    g.translate(cx, cy);
    g.rotate(-0.32);
    g.strokeStyle = 'rgba(10, 12, 24, 0.52)';
    g.lineWidth = 10;
    g.beginPath();
    g.ellipse(0, 7, r * 1.5, r * 0.36, 0, Math.PI * 0.05, Math.PI * 0.95);
    g.stroke();
    g.restore();
  } else if (p.biome === 'glacier') {
    // Sharp ice fractures + glowing cyan-violet polar aurora arc
    g.strokeStyle = 'rgba(224, 244, 255, 0.62)';
    g.lineWidth = 1.6;
    for (let i = 0; i < 7; i++) {
      let x = cx + (rnd() - 0.5) * r * 1.2;
      let y = cy + (rnd() - 0.5) * r * 1.1;
      g.beginPath();
      g.moveTo(x, y);
      for (let s2 = 0; s2 < 3; s2++) {
        x += (rnd() - 0.5) * r * 0.6;
        y += (rnd() - 0.5) * r * 0.6;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    const aurora = g.createLinearGradient(cx - r, cy - r * 0.85, cx + r, cy - r * 0.35);
    aurora.addColorStop(0, 'rgba(79, 209, 197, 0)');
    aurora.addColorStop(0.5, 'rgba(79, 209, 197, 0.65)');
    aurora.addColorStop(1, 'rgba(167, 139, 250, 0)');
    g.strokeStyle = aurora;
    g.lineWidth = 7;
    g.beginPath();
    g.arc(cx, cy - r * 0.15, r * 0.72, -Math.PI * 0.82, -Math.PI * 0.18);
    g.stroke();
  } else if (p.biome === 'obsidian') {
    // Faceted glowing amethyst crystal clusters
    for (let i = 0; i < 9; i++) {
      const x = cx + (rnd() - 0.5) * r * 1.2;
      const y = cy + (rnd() - 0.5) * r * 1.2;
      g.fillStyle = i % 2 === 0 ? 'rgba(192, 165, 255, 0.65)' : 'rgba(125, 84, 214, 0.6)';
      g.beginPath();
      g.moveTo(x, y - 9);
      g.lineTo(x + 6, y + 3);
      g.lineTo(x - 5, y + 7);
      g.closePath();
      g.fill();
    }
  } else if (p.biome === 'relic') {
    // Megastructure brass armor plating over luminous core
    g.fillStyle = 'rgba(255, 224, 150, 0.45)';
    g.beginPath();
    g.arc(cx, cy, r * 0.42, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(240, 185, 91, 0.85)';
    g.lineWidth = 4;
    for (let a = 0; a < 4; a++) {
      g.beginPath();
      g.arc(cx, cy, r * (0.64 + (a % 2) * 0.16), a * 1.5, a * 1.5 + 1.05);
      g.stroke();
    }
  }
}

export function bakePlanetSprites(planets) {
  const sprites = new Map();

  for (const p of planets) {
    const pad = p.hasRings ? p.radius * 1.48 : p.radius * 0.68;
    const size = Math.ceil((p.radius + pad) * 2);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext('2d');
    const cx = size * 0.5;
    const cy = size * 0.5;
    const r = p.radius;

    // Outer atmosphere halo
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

    g.save();
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.clip();

    const bodyGrad = g.createLinearGradient(cx - r, cy - r * 0.6, cx + r, cy + r);
    bodyGrad.addColorStop(0, p.colors[3]);
    bodyGrad.addColorStop(0.35, p.colors[2]);
    bodyGrad.addColorStop(0.75, p.colors[1]);
    bodyGrad.addColorStop(1, p.colors[0]);
    g.fillStyle = bodyGrad;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);

    drawBiomeSphereDetail(g, p, cx, cy, r);

    // Day/night terminator shadow
    const shadow = g.createRadialGradient(cx - r * 0.42, cy - r * 0.35, r * 0.25, cx + r * 0.35, cy + r * 0.35, r * 1.32);
    shadow.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
    shadow.addColorStop(0.55, 'rgba(0, 0, 0, 0.08)');
    shadow.addColorStop(1, 'rgba(4, 7, 16, 0.82)');
    g.fillStyle = shadow;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
    g.restore();

    g.strokeStyle = 'rgba(255, 232, 186, 0.34)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
    g.stroke();

    if (p.hasRings) {
      drawRingHalf(g, cx, cy, r, p.ringColors, false);
    }

    sprites.set(p.id, canvas);
  }

  return sprites;
}

function drawRingHalf(g, cx, cy, r, ringColors, backHalf) {
  g.save();
  g.translate(cx, cy);
  g.rotate(-0.32);
  const start = backHalf ? Math.PI : 0;
  const end = backHalf ? Math.PI * 2 : Math.PI;
  for (let i = 0; i < 2; i++) {
    g.beginPath();
    g.ellipse(0, 0, r * (1.68 + i * 0.26), r * (0.44 + i * 0.08), 0, start, end);
    g.strokeStyle = ringColors[i] ?? 'rgba(240, 185, 91, 0.45)';
    g.lineWidth = i === 0 ? 7.5 : 4;
    g.stroke();
  }
  g.restore();
}

export function drawAstrolabeShip(ctx, x, y, angle, thrusting, braking, clock, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // Vivid multi-layered twin ion plumes when thrusting
  if (thrusting) {
    const flicker = 0.88 + Math.sin(clock * 48) * 0.18;
    for (const py of [-7.8, 7.8]) {
      const outer = ctx.createLinearGradient(-15, py, -15 - 50 * flicker, py);
      outer.addColorStop(0, 'rgba(79, 209, 197, 0.92)');
      outer.addColorStop(0.45, 'rgba(240, 185, 91, 0.55)');
      outer.addColorStop(1, 'rgba(79, 209, 197, 0)');
      ctx.fillStyle = outer;
      ctx.beginPath();
      ctx.moveTo(-14, py - 5.2);
      ctx.lineTo(-14 - 50 * flicker, py);
      ctx.lineTo(-14, py + 5.2);
      ctx.closePath();
      ctx.fill();

      const core = ctx.createLinearGradient(-15, py, -15 - 28 * flicker, py);
      core.addColorStop(0, '#fff9de');
      core.addColorStop(0.55, '#a6fff4');
      core.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.moveTo(-14, py - 2.4);
      ctx.lineTo(-14 - 28 * flicker, py);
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

  // Twin catamaran outriggers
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

  // Port-side gold astrolabe sensor dish
  ctx.strokeStyle = PALETTE.brassBright;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.arc(4, -12.5, 4.5, Math.PI * 0.15, Math.PI * 0.95);
  ctx.stroke();
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath();
  ctx.arc(4, -13.5, 1.6, 0, Math.PI * 2);
  ctx.fill();

  // Central fuselage + amber-teal canopy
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
  ctx.rotate(rover.angle);

  const cone = ctx.createRadialGradient(14, 0, 4, 60, 0, 74);
  cone.addColorStop(0, 'rgba(255, 238, 184, 0.38)');
  cone.addColorStop(1, 'rgba(255, 238, 184, 0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(12, -5);
  ctx.lineTo(116, -38);
  ctx.lineTo(116, 38);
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
    ctx.strokeStyle = 'rgba(79, 209, 197, 0.6)';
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

    ctx.fillStyle = PALETTE.teal;
    ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`LOGGED · ${site.title}`, sx, sy - 24);
    return;
  }

  // Holographic ground reticle + glowing biome monument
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
  ctx.strokeStyle = 'rgba(255, 217, 142, 0.65)';
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Illustrated icon per landmark type
  ctx.save();
  ctx.translate(sx, sy);
  ctx.fillStyle = PALETTE.brassBright;
  ctx.strokeStyle = '#091122';
  ctx.lineWidth = 1.6;
  if (planet.biome === 'glacier' || planet.biome === 'obsidian') {
    // Faceted crystal spire
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(10, 0);
    ctx.lineTo(0, 13);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Brass survey core dome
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

  ctx.fillStyle = PALETTE.ivory;
  ctx.font = '700 12px "SF Pro Display", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(site.title, sx, sy - 25);
  ctx.fillStyle = PALETTE.teal;
  ctx.font = '700 10px "SF Mono", ui-monospace, monospace';
  ctx.fillText(site.reward ? site.reward.badge : `+${site.points} PTS`, sx, sy + 28);
}

function drawSectorMiniRadar(ctx, height, ship, system, scanState) {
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

  // Concentric radar rings
  ctx.strokeStyle = 'rgba(240, 185, 91, 0.16)';
  ctx.lineWidth = 1;
  for (const frac of [0.35, 0.7]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * frac, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Sun dot
  ctx.fillStyle = '#f5b041';
  ctx.beginPath();
  ctx.arc(cx, cy, 4, 0, Math.PI * 2);
  ctx.fill();

  // Planets
  for (const p of system.planets) {
    if (!p.signalVisible) continue;
    const px = cx + p.x * scale;
    const py = cy + p.y * scale;
    ctx.fillStyle = p.id === ship.targetPlanetId ? PALETTE.brassBright : p.colors[2];
    ctx.beginPath();
    ctx.arc(px, py, p.id === ship.targetPlanetId ? 3.5 : 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Active sonar wave
  for (const wave of scanState.waves) {
    ctx.beginPath();
    ctx.arc(cx + wave.x * scale, cy + wave.y * scale, wave.radius * scale, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(79, 209, 197, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Ship blip
  const sx = cx + ship.x * scale;
  const sy = cy + ship.y * scale;
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath();
  ctx.arc(sx, sy, 3.2, 0, Math.PI * 2);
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
    const neb1 = ctx.createRadialGradient(n1x, n1y, 20, n1x, n1y, 410);
    neb1.addColorStop(0, 'rgba(79, 209, 197, 0.1)');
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

    for (const s of stars) {
      const sx = ((s.x - camX * s.depth) % (width + 120) + (width + 120)) % (width + 120) - 60;
      const sy = ((s.y - camY * s.depth) % (height + 120) + (height + 120)) % (height + 120) - 60;
      const twinkle = 0.55 + 0.45 * Math.sin(clock * 2.1 + s.phase);
      ctx.globalAlpha = twinkle;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(sx, sy, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function renderTitleScene(width, height, clock) {
    drawBackdrop(width, height, clock * 14, -clock * 8, clock);

    // Subtle astrolabe brass compass arcs across title canvas
    ctx.save();
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.14)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(width * 0.08, height * 0.24, 340, -0.3, 1.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width * 0.08, height * 0.24, 490, -0.2, 1.1);
    ctx.stroke();
    ctx.restore();

    // Distant Glacis Nine crescent world in upper center background
    const glacis = planetSprites.get('glacis-nine');
    if (glacis) {
      ctx.save();
      ctx.globalAlpha = 0.62;
      ctx.drawImage(glacis, width * 0.44 - 46, height * 0.16 - 46, 92, 92);
      ctx.restore();
    }

    // Helios-Vesper glow on upper left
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

    // Hero ringed Ochre Crown with ring shadow & telemetry reticle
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

    // Brass survey reticle + 3 anomaly markers on hero planet
    ctx.save();
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.55)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px, py, 118, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const ang of [-0.9, 0.25, 1.4]) {
      ctx.fillStyle = PALETTE.brassBright;
      ctx.beginPath();
      ctx.arc(px + Math.cos(ang) * 118, py + Math.sin(ang) * 118, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('OCHRE CROWN · 2.2 AU · 3 ANOMALIES', px, py - 130);
    ctx.restore();

    // Subtle foreground asteroid silhouettes
    for (const [ax, ay, ar] of [
      [width * 0.12, height * 0.84, 14],
      [width * 0.46, height * 0.88, 10],
    ]) {
      ctx.fillStyle = '#33405c';
      ctx.strokeStyle = 'rgba(240, 185, 91, 0.25)';
      ctx.beginPath();
      ctx.arc(ax, ay, ar, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Ship cruising gracefully in foreground
    const sx = width * 0.19 + Math.sin(clock * 0.9) * 12;
    const sy = height * 0.69 + Math.cos(clock * 1.1) * 7;
    ctx.beginPath();
    ctx.moveTo(sx - 165, sy + 58);
    ctx.quadraticCurveTo(sx - 72, sy + 26, sx - 18, sy + 6);
    ctx.strokeStyle = 'rgba(79, 209, 197, 0.62)';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    drawAstrolabeShip(ctx, sx, sy, -0.34, true, false, clock, 1.95);
  }

  function renderOrbitalScene(width, height, state) {
    const { ship, system, hazardField, scanState, clock } = state;
    const shake = (ship.hitImpulse ?? 0) * 6;
    const sxOff = shake > 0.1 ? Math.sin(clock * 67) * shake : 0;
    const syOff = shake > 0.1 ? Math.cos(clock * 79) * shake : 0;
    const camX = ship.x + 115 + sxOff;
    const camY = ship.y + syOff;

    drawBackdrop(width, height, camX, camY, clock);

    // Velocity dust motes in screen space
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

    // Orbital track arcs
    for (const planet of system.planets) {
      ctx.beginPath();
      ctx.arc(system.star.x, system.star.y, planet.orbitRadius, 0, Math.PI * 2);
      ctx.strokeStyle = planet.signalVisible
        ? 'rgba(240, 185, 91, 0.14)'
        : 'rgba(167, 139, 250, 0.08)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Helios-Vesper star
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

    // Orrery Survey Carrier Dock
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
      ctx.fillText(dock.resupplyUsed ? 'ORRERY DOCK (DEPLETED)' : 'ORRERY DOCK · +35 FUEL', dock.x, dock.y - 42);
    }

    // Hazard field: Asteroid belt + Solar Scoop arc
    if (hazardField) {
      renderHazardField(ctx, hazardField, ship, system, clock);
    }

    // Planets & orbit capture zones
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

    // Active orbital sonar scan waves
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
      if (dist > target.radius + 95) {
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
        ctx.fillStyle = est > ship.fuel ? PALETTE.coral : PALETTE.brassBright;
        ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${target.name} · ${est}F`, ship.x + Math.cos(ang) * 88, ship.y + Math.sin(ang) * 88);
      }
    }

    ctx.restore();

    drawSectorMiniRadar(ctx, height, ship, system, scanState);
  }

  function renderSurfaceScene(width, height, state) {
    const { expedition, system, ship, clock } = state;
    const planet = getPlanetById(system, expedition.planetId);
    if (!planet) return;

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

    const surfGrad = ctx.createLinearGradient(0, 0, expedition.terrain.width, expedition.terrain.height);
    surfGrad.addColorStop(0, planet.colors[0]);
    surfGrad.addColorStop(0.65, planet.colors[1]);
    surfGrad.addColorStop(1, planet.colors[0]);
    ctx.fillStyle = surfGrad;
    ctx.fillRect(0, 0, expedition.terrain.width, expedition.terrain.height);

    // Subtle cartographic grid lines
    ctx.strokeStyle = 'rgba(244, 236, 220, 0.06)';
    ctx.lineWidth = 1;
    for (let gx = 160; gx < expedition.terrain.width; gx += 160) {
      ctx.beginPath();
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, expedition.terrain.height);
      ctx.stroke();
    }
    for (let gy = 155; gy < expedition.terrain.height; gy += 155) {
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.lineTo(expedition.terrain.width, gy);
      ctx.stroke();
    }

    // Multi-ring topographic elevation contours
    for (const c of expedition.terrain.contours ?? []) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      for (let lv = 0; lv < c.levels; lv++) {
        const fac = 1 - lv * 0.3;
        ctx.fillStyle = c.shade > 0.5 ? `${planet.colors[2]}1c` : 'rgba(4, 8, 18, 0.22)';
        ctx.beginPath();
        ctx.ellipse(0, 0, c.rx * fac, c.ry * fac, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `${planet.colors[3]}33`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Shadow-cast craters
    for (const cr of expedition.terrain.craters ?? []) {
      ctx.fillStyle = 'rgba(4, 8, 18, 0.34)';
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, cr.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `${planet.colors[3]}28`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cr.x, cr.y, cr.r, -0.4, Math.PI * 0.9);
      ctx.stroke();
    }

    // Biome signature features
    ctx.save();
    if (planet.biome === 'glacier') {
      const aurora = ctx.createLinearGradient(0, 50, expedition.terrain.width, 220);
      aurora.addColorStop(0, 'rgba(79, 209, 197, 0)');
      aurora.addColorStop(0.45, 'rgba(79, 209, 197, 0.17)');
      aurora.addColorStop(0.75, 'rgba(167, 139, 250, 0.13)');
      aurora.addColorStop(1, 'rgba(79, 209, 197, 0)');
      ctx.fillStyle = aurora;
      ctx.beginPath();
      ctx.moveTo(0, 95);
      ctx.bezierCurveTo(280, 30 + Math.sin(clock) * 16, 620, 175, expedition.terrain.width, 75);
      ctx.lineTo(expedition.terrain.width, 165);
      ctx.bezierCurveTo(620, 265, 280, 120, 0, 185);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(220, 242, 255, 0.32)';
      ctx.lineWidth = 1.8;
      for (const [x1, y1, x2, y2, x3, y3] of [
        [90, 480, 230, 420, 370, 455],
        [590, 140, 710, 210, 845, 175],
        [660, 495, 780, 430, 910, 465],
      ]) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x3, y3);
        ctx.stroke();
      }
    } else if (planet.biome === 'basalt') {
      ctx.strokeStyle = 'rgba(255, 130, 64, 0.42)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(60, 520);
      ctx.lineTo(290, 380);
      ctx.lineTo(440, 415);
      ctx.moveTo(620, 120);
      ctx.lineTo(760, 250);
      ctx.lineTo(890, 210);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = `${planet.colors[3]}44`;
    for (const pb of expedition.terrain.pebbles) {
      ctx.beginPath();
      ctx.arc(pb.x, pb.y, pb.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hazards & animated rising mist/sparks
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
      ctx.strokeStyle = 'rgba(242, 95, 92, 0.45)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Continuous dual rover tread tracks
    const tracks = expedition.rover.tracks;
    if (tracks.length > 1) {
      ctx.strokeStyle = 'rgba(8, 13, 24, 0.52)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      tracks.forEach((tr, idx) => (idx === 0 ? ctx.moveTo(tr.lx, tr.ly) : ctx.lineTo(tr.lx, tr.ly)));
      ctx.stroke();
      ctx.beginPath();
      tracks.forEach((tr, idx) => (idx === 0 ? ctx.moveTo(tr.rx, tr.ry) : ctx.lineTo(tr.rx, tr.ry)));
      ctx.stroke();
    }

    // Lander Pad
    ctx.save();
    ctx.translate(expedition.padX, expedition.padY);
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(11, 18, 34, 0.74)';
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

    // Surface anomaly landmarks & active extraction beam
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

    // Rover ground-penetrating ping waves & nearest site chevron
    for (const ping of expedition.pings ?? []) {
      const alpha = 1 - ping.age / ping.duration;
      ctx.beginPath();
      ctx.arc(ping.x, ping.y, ping.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(79, 209, 197, ${alpha * 0.88})`;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    // Extraction celebratory bursts & floating score tags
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

    // Brass surface frame border + coordinate indices A–F / 1–4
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
          state.clock
        );
      } else if (state.mode === 'surface' && state.expedition) {
        renderSurfaceScene(width, height, state);
      } else {
        renderOrbitalScene(width, height, state);
      }
    },
  };
}
