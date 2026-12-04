import { GAME_CONFIG, PALETTE } from './config.js';
import { estimateRouteFuel, predictFlightArc } from './flight.js';
import { renderStarMapCanvas } from './starmap.js';
import { getPlanetById } from './system.js';

function createStarfield(count = 240) {
  const stars = [];
  let s = 918273;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  const tints = ['#f4ecdc', '#cfe6ff', '#ffd99e', '#b9f3ea', '#dcd0ff'];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: rnd() * 2600 - 1300,
      y: rnd() * 2600 - 1300,
      depth: 0.12 + rnd() * 0.45,
      size: 0.8 + rnd() * 1.9,
      phase: rnd() * Math.PI * 2,
      color: tints[i % tints.length],
    });
  }
  return stars;
}

export function bakePlanetSprites(planets) {
  const sprites = new Map();

  for (const p of planets) {
    const pad = p.hasRings ? p.radius * 1.45 : p.radius * 0.65;
    const size = Math.ceil((p.radius + pad) * 2);
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const g = canvas.getContext('2d');
    const cx = size * 0.5;
    const cy = size * 0.5;
    const r = p.radius;

    // Outer atmosphere halo
    const halo = g.createRadialGradient(cx, cy, r * 0.75, cx, cy, r * 1.55);
    halo.addColorStop(0, p.atmosphere);
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(cx, cy, r * 1.55, 0, Math.PI * 2);
    g.fill();

    // Back ring arc
    if (p.hasRings) {
      drawRingHalf(g, cx, cy, r, p.ringColors, true);
    }

    // Planet body clipped sphere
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

    // Deterministic surface bands / landmasses
    let s = 4123 + p.name.length * 97;
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 11; i++) {
      g.fillStyle = i % 2 === 0 ? `${p.colors[1]}99` : `${p.colors[3]}55`;
      g.beginPath();
      const bx = cx + (rnd() - 0.5) * r * 1.6;
      const by = cy + (rnd() - 0.5) * r * 1.5;
      g.ellipse(bx, by, r * (0.18 + rnd() * 0.35), r * (0.08 + rnd() * 0.18), rnd() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }

    // Day/night terminator shadow
    const shadow = g.createRadialGradient(cx - r * 0.42, cy - r * 0.35, r * 0.25, cx + r * 0.35, cy + r * 0.35, r * 1.32);
    shadow.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
    shadow.addColorStop(0.55, 'rgba(0, 0, 0, 0.08)');
    shadow.addColorStop(1, 'rgba(4, 7, 16, 0.78)');
    g.fillStyle = shadow;
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
    g.restore();

    // Crisp brass-kissed rim highlight
    g.strokeStyle = 'rgba(255, 232, 186, 0.28)';
    g.lineWidth = 1.4;
    g.beginPath();
    g.arc(cx, cy, r - 0.5, 0, Math.PI * 2);
    g.stroke();

    // Front ring arc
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
    g.ellipse(0, 0, r * (1.68 + i * 0.24), r * (0.44 + i * 0.08), 0, start, end);
    g.strokeStyle = ringColors[i] ?? 'rgba(240, 185, 91, 0.45)';
    g.lineWidth = i === 0 ? 7 : 4;
    g.stroke();
  }
  g.restore();
}

export function drawAstrolabeShip(ctx, x, y, angle, thrusting, braking, clock, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  // Twin ion plumes when thrusting
  if (thrusting) {
    const flicker = 0.85 + Math.sin(clock * 48) * 0.18;
    for (const py of [-7.5, 7.5]) {
      const grad = ctx.createLinearGradient(-15, py, -15 - 30 * flicker, py);
      grad.addColorStop(0, '#fff7d6');
      grad.addColorStop(0.35, PALETTE.teal);
      grad.addColorStop(1, 'rgba(79, 209, 197, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-14, py - 3.6);
      ctx.lineTo(-14 - 30 * flicker, py);
      ctx.lineTo(-14, py + 3.6);
      ctx.closePath();
      ctx.fill();
    }
  } else if (braking) {
    ctx.fillStyle = 'rgba(240, 185, 91, 0.72)';
    ctx.beginPath();
    ctx.moveTo(15, -4);
    ctx.lineTo(24, -7);
    ctx.lineTo(20, -2);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(15, 4);
    ctx.lineTo(24, 7);
    ctx.lineTo(20, 2);
    ctx.closePath();
    ctx.fill();
  }

  // Twin catamaran outriggers (recognisable asymmetrical survey silhouette)
  ctx.fillStyle = '#d8e3f4';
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

    // Brass thruster bells
    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(-17, py - 2.6, 3.5, 5.2);
    ctx.fillStyle = '#d8e3f4';
  }

  // Cross-spar wing & brass trim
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
  ctx.arc(4, -13.5, 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Central fuselage nose + amber glass cockpit canopy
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

  // Forward headlamp cone
  const cone = ctx.createRadialGradient(14, 0, 4, 56, 0, 68);
  cone.addColorStop(0, 'rgba(255, 238, 184, 0.34)');
  cone.addColorStop(1, 'rgba(255, 238, 184, 0)');
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(12, -5);
  ctx.lineTo(106, -34);
  ctx.lineTo(106, 34);
  ctx.lineTo(12, 5);
  ctx.closePath();
  ctx.fill();

  // Six articulated wheels
  ctx.fillStyle = '#182132';
  ctx.strokeStyle = PALETTE.brass;
  ctx.lineWidth = 1;
  for (const wx of [-9, 0, 9]) {
    for (const wy of [-11, 8]) {
      ctx.fillRect(wx - 3.2, wy, 6.4, 3.4);
      ctx.strokeRect(wx - 3.2, wy, 6.4, 3.4);
    }
  }

  // Chassis
  ctx.fillStyle = PALETTE.ivory;
  ctx.strokeStyle = '#1b2944';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(-13, -8, 26, 16, 4);
  ctx.fill();
  ctx.stroke();

  // Brass solar deck + teal scanner mast
  ctx.fillStyle = PALETTE.brass;
  ctx.fillRect(-10, -5.5, 11, 11);
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath();
  ctx.arc(6, 0, 3.8, 0, Math.PI * 2);
  ctx.fill();

  // Pulsing extraction halo
  if (rover.extractingSiteId) {
    ctx.restore();
    ctx.save();
    ctx.translate(rover.x, rover.y);
    ctx.beginPath();
    ctx.arc(0, 0, 26, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * rover.extractProgress);
    ctx.strokeStyle = PALETTE.teal;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 21 + Math.sin(clock * 12) * 2, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  ctx.restore();
}

export function createGameRenderer(canvas, system) {
  const ctx = canvas.getContext('2d');
  const stars = createStarfield(280);
  const planetSprites = bakePlanetSprites(system.planets);

  function drawBackdrop(width, height, camX, camY, clock) {
    const bg = ctx.createRadialGradient(width * 0.32, height * 0.45, 40, width * 0.5, height * 0.5, width * 0.9);
    bg.addColorStop(0, '#13203d');
    bg.addColorStop(0.55, '#0b1224');
    bg.addColorStop(1, '#050812');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle painterly nebula clouds
    const n1x = width * 0.25 - camX * 0.04;
    const n1y = height * 0.38 - camY * 0.04;
    const neb1 = ctx.createRadialGradient(n1x, n1y, 20, n1x, n1y, 380);
    neb1.addColorStop(0, 'rgba(79, 209, 197, 0.08)');
    neb1.addColorStop(1, 'rgba(79, 209, 197, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, width, height);

    const n2x = width * 0.72 - camX * 0.03;
    const n2y = height * 0.65 - camY * 0.03;
    const neb2 = ctx.createRadialGradient(n2x, n2y, 20, n2x, n2y, 420);
    neb2.addColorStop(0, 'rgba(224, 122, 71, 0.09)');
    neb2.addColorStop(1, 'rgba(224, 122, 71, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, width, height);

    // Parallax starfield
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

    // Distant warm Helios-Vesper glow on the far left
    const sunX = width * 0.08;
    const sunY = height * 0.24;
    const sunGrad = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 240);
    sunGrad.addColorStop(0, '#fff7d6');
    sunGrad.addColorStop(0.22, '#f5b041');
    sunGrad.addColorStop(0.55, 'rgba(224, 122, 71, 0.28)');
    sunGrad.addColorStop(1, 'rgba(224, 122, 71, 0)');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 240, 0, Math.PI * 2);
    ctx.fill();

    // Showcase Ochre Crown hero planet on left-center
    const heroSprite = planetSprites.get('ochre-crown');
    const px = width * 0.34;
    const py = height * 0.54;
    if (heroSprite) {
      const heroSize = 360;
      ctx.drawImage(heroSprite, px - heroSize / 2, py - heroSize / 2, heroSize, heroSize);
    }

    // Subtle sonar ring around hero planet
    const ringPulse = (clock * 0.38) % 1;
    ctx.beginPath();
    ctx.arc(px, py, 108 + ringPulse * 110, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(79, 209, 197, ${(1 - ringPulse) * 0.42})`;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Ship cruising gracefully in foreground
    const sx = width * 0.2 + Math.sin(clock * 0.9) * 14;
    const sy = height * 0.69 + Math.cos(clock * 1.1) * 8;
    ctx.beginPath();
    ctx.moveTo(sx - 150, sy + 52);
    ctx.quadraticCurveTo(sx - 68, sy + 24, sx - 16, sy + 5);
    ctx.strokeStyle = 'rgba(79, 209, 197, 0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();

    drawAstrolabeShip(ctx, sx, sy, -0.34, true, false, clock, 1.85);
  }

  function renderOrbitalScene(width, height, state) {
    const { ship, system, scanState, clock } = state;
    // Offset camera so right-side Ship's Survey Log panel stays clear
    const camX = ship.x + 115;
    const camY = ship.y;

    drawBackdrop(width, height, camX, camY, clock);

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

    // Planets & orbit capture zones
    for (const planet of system.planets) {
      if (!planet.signalVisible) continue;

      const isOrbiting = ship.orbitingPlanetId === planet.id;
      const isTarget = ship.targetPlanetId === planet.id;

      // Gravity/orbit capture ring
      ctx.save();
      ctx.beginPath();
      ctx.arc(planet.x, planet.y, planet.radius + GAME_CONFIG.orbitCaptureBonus, 0, Math.PI * 2);
      ctx.setLineDash([7, 7]);
      ctx.strokeStyle = isOrbiting
        ? 'rgba(79, 209, 197, 0.72)'
        : isTarget
          ? 'rgba(240, 185, 91, 0.48)'
          : 'rgba(152, 171, 199, 0.22)';
      ctx.lineWidth = isOrbiting ? 2 : 1.2;
      ctx.stroke();
      ctx.restore();

      const sprite = planetSprites.get(planet.id);
      if (sprite) {
        ctx.drawImage(sprite, planet.x - sprite.width / 2, planet.y - sprite.height / 2);
      }

      // Revealed site markers around planet rim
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

      // World label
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
      ctx.fillStyle = 'rgba(7, 11, 22, 0.78)';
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
      pulseFill.addColorStop(1, `rgba(79, 209, 197, ${alpha * 0.22})`);
      ctx.fillStyle = pulseFill;
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(79, 209, 197, ${alpha * 0.95})`;
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius * 0.85, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(240, 185, 91, ${alpha * 0.55})`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Rotating sweep wedge
      const sweepAng = wave.age * 4.2;
      ctx.beginPath();
      ctx.moveTo(wave.x, wave.y);
      ctx.arc(wave.x, wave.y, wave.radius, sweepAng - 0.32, sweepAng);
      ctx.closePath();
      ctx.fillStyle = `rgba(79, 209, 197, ${alpha * 0.24})`;
      ctx.fill();
      ctx.restore();
    }

    // Echoing site pings
    for (const ping of scanState.pings) {
      const localAge = ping.age - ping.delay;
      if (localAge <= 0) continue;
      const t = Math.min(1, localAge / ping.duration);
      const alpha = 1 - t;
      ctx.beginPath();
      ctx.arc(ping.x, ping.y, 6 + t * 28, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 217, 142, ${alpha * 0.9})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Predicted drift curve ahead of ship
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 18) {
      const arc = predictFlightArc(ship, system);
      ctx.beginPath();
      ctx.moveTo(ship.x, ship.y);
      for (const pt of arc) ctx.lineTo(pt.x, pt.y);
      ctx.strokeStyle = 'rgba(240, 185, 91, 0.25)';
      ctx.setLineDash([4, 6]);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Ship fading drift ribbon
    if (ship.trail.length > 1) {
      for (let i = 1; i < ship.trail.length; i++) {
        const a = ship.trail[i - 1];
        const b = ship.trail[i];
        const ratio = i / ship.trail.length;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = b.thrusting
          ? `rgba(79, 209, 197, ${ratio * 0.72})`
          : `rgba(240, 185, 91, ${ratio * 0.42})`;
        ctx.lineWidth = 1.5 + ratio * 2.2;
        ctx.stroke();
      }
    }

    // Thruster sparks
    for (const s of ship.sparks) {
      const a = Math.max(0, s.life / s.maxLife);
      ctx.fillStyle = `rgba(255, 217, 142, ${a})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 2.2 * a + 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ship silhouette
    drawAstrolabeShip(ctx, ship.x, ship.y, ship.angle, ship.thrusting, ship.braking, clock, 1.15);

    // Waypoint compass indicator around ship pointing to locked planet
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
        ctx.fillText(`${target.name} · ${est}F`, ship.x + Math.cos(ang) * 86, ship.y + Math.sin(ang) * 86);
      }
    }

    ctx.restore();
  }

  function renderSurfaceScene(width, height, state) {
    const { expedition, system, clock } = state;
    const planet = getPlanetById(system, expedition.planetId);
    if (!planet) return;

    drawBackdrop(width, height, 0, 0, clock);

    // Center surface map in the open area left of the Survey Log panel
    const availW = Math.max(540, width - 332);
    const availH = Math.max(400, height - 156);
    const scale = Math.min(availW / expedition.terrain.width, availH / expedition.terrain.height);
    const mapW = expedition.terrain.width * scale;
    const mapH = expedition.terrain.height * scale;
    const ox = 18 + (availW - mapW) * 0.5;
    const oy = 84 + (availH - mapH) * 0.5;

    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(scale, scale);

    // Frame & biome surface gradient
    ctx.beginPath();
    ctx.roundRect(0, 0, expedition.terrain.width, expedition.terrain.height, 14);
    ctx.clip();

    const surfGrad = ctx.createLinearGradient(0, 0, expedition.terrain.width, expedition.terrain.height);
    surfGrad.addColorStop(0, planet.colors[0]);
    surfGrad.addColorStop(0.65, planet.colors[1]);
    surfGrad.addColorStop(1, planet.colors[0]);
    ctx.fillStyle = surfGrad;
    ctx.fillRect(0, 0, expedition.terrain.width, expedition.terrain.height);

    // Terrain ridges / strata
    for (const ridge of expedition.terrain.ridges) {
      ctx.save();
      ctx.translate(ridge.x, ridge.y);
      ctx.rotate(ridge.rot);
      ctx.fillStyle = ridge.shade > 0.5 ? `${planet.colors[2]}2a` : 'rgba(4, 8, 18, 0.28)';
      ctx.beginPath();
      ctx.ellipse(0, 0, ridge.rx, ridge.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `${planet.colors[3]}22`;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }

    // Biome signature features (crevasses, aurora ribbons, magma veins, or relic arcs)
    ctx.save();
    if (planet.biome === 'glacier') {
      const aurora = ctx.createLinearGradient(0, 60, expedition.terrain.width, 220);
      aurora.addColorStop(0, 'rgba(79, 209, 197, 0)');
      aurora.addColorStop(0.45, 'rgba(79, 209, 197, 0.16)');
      aurora.addColorStop(0.75, 'rgba(167, 139, 250, 0.12)');
      aurora.addColorStop(1, 'rgba(79, 209, 197, 0)');
      ctx.fillStyle = aurora;
      ctx.beginPath();
      ctx.moveTo(0, 95);
      ctx.bezierCurveTo(280, 30 + Math.sin(clock) * 16, 620, 175, expedition.terrain.width, 75);
      ctx.lineTo(expedition.terrain.width, 165);
      ctx.bezierCurveTo(620, 265, 280, 120, 0, 185);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(220, 242, 255, 0.28)';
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
      ctx.strokeStyle = 'rgba(255, 130, 64, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(60, 520);
      ctx.lineTo(290, 380);
      ctx.lineTo(440, 415);
      ctx.moveTo(620, 120);
      ctx.lineTo(760, 250);
      ctx.lineTo(890, 210);
      ctx.stroke();
    } else {
      ctx.strokeStyle = `${planet.colors[3]}24`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(expedition.terrain.width * 0.5, expedition.terrain.height * 0.5, 220, 0.2, 2.3);
      ctx.stroke();
    }
    ctx.restore();

    // Pebbles
    ctx.fillStyle = `${planet.colors[3]}44`;
    for (const pb of expedition.terrain.pebbles) {
      ctx.beginPath();
      ctx.arc(pb.x, pb.y, pb.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Biome-specific animated hazards
    for (const hz of expedition.terrain.hazards) {
      const pulse = 0.72 + 0.28 * Math.sin(clock * 3.4 + hz.phase);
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
      ctx.arc(hz.x, hz.y, hz.radius * 0.75, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(242, 95, 92, 0.42)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Persistent rover wheel tracks
    ctx.fillStyle = 'rgba(10, 16, 28, 0.42)';
    for (const tr of expedition.rover.tracks) {
      ctx.beginPath();
      ctx.arc(tr.lx, tr.ly, 2.2, 0, Math.PI * 2);
      ctx.arc(tr.rx, tr.ry, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // S.V. Astrolabe landing pad
    ctx.save();
    ctx.translate(expedition.padX, expedition.padY);
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(11, 18, 34, 0.72)';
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

    // Surface anomaly sites
    for (const site of planet.sites) {
      const sx = site.nx * expedition.terrain.width;
      const sy = site.ny * expedition.terrain.height;

      if (!site.revealed) continue;

      if (site.collected) {
        ctx.beginPath();
        ctx.arc(sx, sy, 14, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(79, 209, 197, 0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = PALETTE.teal;
        ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`LOGGED · ${site.title}`, sx, sy - 20);
      } else {
        const pulse = 1 + 0.22 * Math.sin(clock * 4.5);
        const sGlow = ctx.createRadialGradient(sx, sy, 2, sx, sy, 42 * pulse);
        sGlow.addColorStop(0, 'rgba(79, 209, 197, 0.92)');
        sGlow.addColorStop(0.5, 'rgba(240, 185, 91, 0.35)');
        sGlow.addColorStop(1, 'rgba(79, 209, 197, 0)');
        ctx.fillStyle = sGlow;
        ctx.beginPath();
        ctx.arc(sx, sy, 42 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(sx, sy, 10, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.brassBright;
        ctx.fill();
        ctx.strokeStyle = '#091122';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = PALETTE.ivory;
        ctx.font = '700 12px "SF Pro Display", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(site.title, sx, sy - 22);
        ctx.fillStyle = PALETTE.teal;
        ctx.font = '700 10px "SF Mono", ui-monospace, monospace';
        ctx.fillText(site.reward ? site.reward.badge : `+${site.points} PTS`, sx, sy + 26);
      }
    }

    // Active click waypoint
    if (expedition.rover.waypoint) {
      const wp = expedition.rover.waypoint;
      ctx.beginPath();
      ctx.arc(wp.x, wp.y, 8, 0, Math.PI * 2);
      ctx.strokeStyle = PALETTE.brassBright;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // Compass-4 Rover
    drawCompassRover(ctx, expedition.rover, clock);

    // Hazard exposure tint border
    if (expedition.rover.hazardExposure > 0.05) {
      ctx.strokeStyle = `rgba(242, 95, 92, ${expedition.rover.hazardExposure * 0.85})`;
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, expedition.terrain.width - 8, expedition.terrain.height - 8);
    }

    ctx.restore();

    // Brass surface frame border + title tag
    ctx.save();
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(ox, oy, mapW, mapH, 14);
    ctx.stroke();

    ctx.fillStyle = 'rgba(9, 16, 32, 0.86)';
    ctx.beginPath();
    ctx.roundRect(ox + 12, oy + 12, 310, 32, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(79, 209, 197, 0.5)';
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
