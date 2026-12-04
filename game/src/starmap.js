import { PALETTE } from './config.js';
import { estimateRouteFuel } from './flight.js';

export function computeStarMapRoutes(ship, system) {
  return system.planets.map((planet) => {
    const dist = Math.hypot(planet.x - ship.x, planet.y - ship.y);
    const estFuel = estimateRouteFuel(ship, planet);
    const doneSites = planet.sites.filter((s) => s.collected).length;
    let statusColor = PALETTE.teal;
    if (estFuel > ship.fuel) {
      statusColor = PALETTE.coral;
    } else if (estFuel > ship.fuel * 0.6) {
      statusColor = PALETTE.brass;
    }
    return {
      planet,
      dist,
      estFuel,
      doneSites,
      totalSites: planet.sites.length,
      statusColor,
    };
  });
}

export function hitTestStarMap(clickX, clickY, width, height, system) {
  const layout = getMapLayout(width, height);
  for (const planet of system.planets) {
    if (!planet.signalVisible) continue;
    const px = layout.cx + planet.x * layout.scale;
    const py = layout.cy + planet.y * layout.scale;
    const hitR = Math.max(24, planet.radius * layout.scale * 3 + 18);
    if (Math.hypot(clickX - px, clickY - py) <= hitR) {
      return planet;
    }
  }
  return null;
}

function getMapLayout(width, height) {
  // Keep right side clear for the Ship's Survey Log panel (288px + margins)
  const usableW = Math.max(480, width - 320);
  const usableH = Math.max(420, height - 150);
  const cx = usableW * 0.5 + 10;
  const cy = height * 0.52;
  const scale = Math.min(usableW, usableH) / 4550;
  return { cx, cy, scale };
}

export function renderStarMapCanvas(ctx, width, height, ship, system, sprites, hoveredPlanetId, clock) {
  const { cx, cy, scale } = getMapLayout(width, height);

  // Subtle brass astrolabe background grid
  ctx.save();
  ctx.fillStyle = 'rgba(6, 11, 22, 0.88)';
  ctx.fillRect(0, 0, width, height);

  // Radial astrolabe compass spokes
  ctx.strokeStyle = 'rgba(240, 185, 91, 0.1)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32);
    ctx.lineTo(cx + Math.cos(a) * 2180 * scale, cy + Math.sin(a) * 2180 * scale);
    ctx.stroke();
  }

  // Concentric orbital rings
  for (const planet of system.planets) {
    const r = planet.orbitRadius * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = planet.signalVisible
      ? 'rgba(240, 185, 91, 0.24)'
      : 'rgba(167, 139, 250, 0.16)';
    ctx.setLineDash(planet.signalVisible ? [] : [5, 7]);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Visited flight history chain
  if (system.visitedRoute.length > 1) {
    ctx.beginPath();
    system.visitedRoute.forEach((pid, idx) => {
      const pl = system.planets.find((p) => p.id === pid);
      if (!pl) return;
      const px = cx + pl.x * scale;
      const py = cy + pl.y * scale;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.strokeStyle = 'rgba(79, 209, 197, 0.65)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  const shipX = cx + ship.x * scale;
  const shipY = cy + ship.y * scale;
  const routes = computeStarMapRoutes(ship, system);

  // Projected route legs from ship to every visible planet
  for (const route of routes) {
    const { planet, estFuel, statusColor } = route;
    const px = cx + planet.x * scale;
    const py = cy + planet.y * scale;

    if (!planet.signalVisible) continue;
    const isTarget = ship.targetPlanetId === planet.id;
    const isHover = hoveredPlanetId === planet.id;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(shipX, shipY);
    ctx.lineTo(px, py);
    ctx.setLineDash(isTarget ? [8, 5] : [4, 7]);
    ctx.strokeStyle = isTarget || isHover ? statusColor : 'rgba(152, 171, 199, 0.25)';
    ctx.lineWidth = isTarget ? 2.2 : 1.1;
    ctx.stroke();
    ctx.restore();
  }

  // Helios-Vesper star
  const starR = 24;
  const starGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, starR * 1.9);
  starGrad.addColorStop(0, '#fff7d6');
  starGrad.addColorStop(0.45, '#f5b041');
  starGrad.addColorStop(1, 'rgba(245, 176, 65, 0)');
  ctx.fillStyle = starGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, starR * 1.9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('HELIOS-VESPER', cx, cy + 38);

  // Planets on chart
  for (const route of routes) {
    const { planet, estFuel, doneSites, totalSites, statusColor } = route;
    const px = cx + planet.x * scale;
    const py = cy + planet.y * scale;
    const pr = Math.max(13, planet.radius * scale * 2.2);

    if (!planet.signalVisible) {
      // Faint uncharted frontier marker
      const pulse = 0.5 + 0.5 * Math.sin(clock * 3);
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, pr + 4 * pulse, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(167, 139, 250, 0.55)';
      ctx.setLineDash([3, 4]);
      ctx.stroke();
      ctx.fillStyle = PALETTE.violet;
      ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('UNCHARTED SIGNAL · 4.4 AU', px, py + pr + 18);
      ctx.restore();
      continue;
    }

    const isTarget = ship.targetPlanetId === planet.id;
    const sprite = sprites.get(planet.id);
    if (sprite) {
      ctx.drawImage(sprite, px - pr * 1.45, py - pr * 1.45, pr * 2.9, pr * 2.9);
    } else {
      ctx.fillStyle = planet.colors[2];
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    if (isTarget) {
      ctx.beginPath();
      ctx.arc(px, py, pr + 7 + Math.sin(clock * 5) * 1.5, 0, Math.PI * 2);
      ctx.strokeStyle = PALETTE.brassBright;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Label & site pips (placed cleanly outside planet radius)
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.ivory;
    ctx.font = '700 13px "SF Pro Display", system-ui, sans-serif';
    ctx.fillText(planet.name, px, py - pr - 11);

    ctx.font = '600 11px "SF Mono", ui-monospace, monospace';
    ctx.fillStyle = statusColor;
    ctx.fillText(`${planet.au.toFixed(1)} AU · ${estFuel}F`, px, py + pr + 15);

    // Site completion pips
    const pipStart = px - ((totalSites - 1) * 10) / 2;
    for (let i = 0; i < totalSites; i++) {
      const site = planet.sites[i];
      ctx.beginPath();
      ctx.arc(pipStart + i * 10, py + pr + 27, 3.2, 0, Math.PI * 2);
      if (site.collected) {
        ctx.fillStyle = PALETTE.teal;
        ctx.fill();
      } else if (site.revealed) {
        ctx.fillStyle = PALETTE.brass;
        ctx.fill();
      } else {
        ctx.strokeStyle = PALETTE.muted;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    if (doneSites === totalSites) {
      ctx.fillStyle = PALETTE.teal;
      ctx.font = '700 10px "SF Mono", ui-monospace, monospace';
      ctx.fillText('SURVEYED', px, py + pr + 44);
    }
  }

  // Active route fuel-cost pill rendered above planets/sun so it is never clipped
  for (const route of routes) {
    const { planet, estFuel, statusColor } = route;
    if (!planet.signalVisible) continue;
    const isTarget = ship.targetPlanetId === planet.id;
    const isHover = hoveredPlanetId === planet.id;
    if (!isTarget && !isHover) continue;

    const px = cx + planet.x * scale;
    const py = cy + planet.y * scale;
    const mx = shipX + (px - shipX) * 0.72;
    const my = shipY + (py - shipY) * 0.72;
    ctx.save();
    ctx.fillStyle = 'rgba(10, 18, 34, 0.94)';
    ctx.strokeStyle = statusColor;
    ctx.lineWidth = 1.2;
    const tag = `-${estFuel} FUEL`;
    ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
    const tw = ctx.measureText(tag).width + 14;
    ctx.beginPath();
    ctx.roundRect(mx - tw / 2, my - 11, tw, 22, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = statusColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, mx, my);
    ctx.restore();
  }

  // Ship marker
  ctx.save();
  ctx.translate(shipX, shipY);
  ctx.rotate(ship.angle);
  ctx.fillStyle = PALETTE.teal;
  ctx.strokeStyle = PALETTE.ivory;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-7, 6);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-7, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Map header caption
  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = '700 14px "SF Mono", ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('ASTROLABE SYSTEM CHART · CLICK A WORLD TO LOCK COURSE', 24, 108);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '500 12px "SF Mono", ui-monospace, monospace';
  ctx.fillText('Teal = Safe Fuel · Brass = Tight Reserve · Coral = Out of Range', 24, 128);

  ctx.restore();
}
