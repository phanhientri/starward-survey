import { GAME_CONFIG, PALETTE } from './config.js';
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
  const usableW = Math.max(480, width - 320);
  const usableH = Math.max(420, height - 175);
  const cx = usableW * 0.5 + 34;
  const cy = height * 0.51;
  const scale = Math.min(usableW, usableH) / 4880;
  return { cx, cy, scale };
}

function drawTargetDossierCard(ctx, width, height, targetRoute, ship, sprites) {
  if (!targetRoute || !targetRoute.planet.signalVisible) return;
  const { planet, estFuel, doneSites, totalSites, statusColor } = targetRoute;
  const cardX = 22;
  const cardY = height - 196;
  const cardW = 258;
  const cardH = 122;

  ctx.save();
  ctx.fillStyle = 'rgba(10, 17, 33, 0.92)';
  ctx.strokeStyle = 'rgba(240, 185, 91, 0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.roundRect(cardX, cardY, cardW, cardH, 10);
  ctx.fill();
  ctx.stroke();

  const sprite = sprites.get(planet.id);
  if (sprite) {
    ctx.drawImage(sprite, cardX + 8, cardY + 16, 50, 50);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = PALETTE.teal;
  ctx.font = '700 9px "SF Mono", ui-monospace, monospace';
  ctx.fillText('TARGET DOSSIER', cardX + 64, cardY + 18);

  ctx.fillStyle = PALETTE.ivory;
  ctx.font = '700 15px "SF Pro Display", system-ui, sans-serif';
  ctx.fillText(planet.name, cardX + 64, cardY + 35);

  const arrivalFuel = Math.max(0, Math.round(ship.fuel - estFuel));
  ctx.fillStyle = statusColor;
  ctx.font = '700 10px "SF Mono", ui-monospace, monospace';
  ctx.fillText(`${planet.au.toFixed(1)} AU · ${Math.round(ship.fuel)}F -> ${arrivalFuel}F`, cardX + 64, cardY + 51);

  // Visual Fuel Projection Bar
  const barX = cardX + 64;
  const barY = cardY + 59;
  const barW = 176;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(barX, barY, barW, 5);
  ctx.fillStyle = statusColor;
  ctx.fillRect(barX, barY, barW * Math.min(1, arrivalFuel / ship.maxFuel), 5);

  ctx.fillStyle = PALETTE.amber;
  ctx.font = '600 10px "SF Mono", ui-monospace, monospace';
  ctx.fillText(`Hazard: ${planet.hazardLabel}`, cardX + 14, cardY + 84);

  const nextSite = planet.sites.find((s) => !s.collected);
  const remPts = planet.sites.reduce((s, x) => s + (x.collected ? 0 : x.points), 0);
  const teaser = nextSite?.reward
    ? `${nextSite.reward.badge} · +${remPts} PTS`
    : `${doneSites}/${totalSites} logged · +${remPts} PTS`;
  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = '600 10px "SF Mono", ui-monospace, monospace';
  ctx.fillText(teaser, cardX + 14, cardY + 102);

  ctx.restore();
}

export function renderStarMapCanvas(
  ctx,
  width,
  height,
  ship,
  system,
  sprites,
  hoveredPlanetId,
  clock,
  hazardField,
  nebulaCanvas
) {
  const { cx, cy, scale } = getMapLayout(width, height);

  ctx.save();
  ctx.fillStyle = 'rgba(6, 11, 22, 0.92)';
  ctx.fillRect(0, 0, width, height);
  if (nebulaCanvas) {
    ctx.globalAlpha = 0.28;
    ctx.drawImage(nebulaCanvas, 0, 0, width, height);
    ctx.globalAlpha = 1;
  }

  // Outer Astrolabe brass calibration ring & degree tick marks
  const outerRingR = 2190 * scale;
  ctx.beginPath();
  ctx.arc(cx, cy, outerRingR, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(240, 185, 91, 0.28)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  for (let deg = 0; deg < 360; deg += 15) {
    const a = (deg * Math.PI) / 180;
    const major = deg % 90 === 0;
    const r0 = outerRingR - (major ? 10 : 5);
    const r1 = outerRingR + (major ? 5 : 2);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.strokeStyle = major ? 'rgba(240, 185, 91, 0.55)' : 'rgba(240, 185, 91, 0.22)';
    ctx.lineWidth = major ? 1.5 : 1;
    ctx.stroke();

    if (major) {
      ctx.fillStyle = 'rgba(240, 185, 91, 0.65)';
      ctx.font = '700 10px "SF Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, cx + Math.cos(a) * (outerRingR + 18), cy + Math.sin(a) * (outerRingR + 18));
    }
  }

  // Radial astrolabe compass spokes
  ctx.strokeStyle = 'rgba(240, 185, 91, 0.09)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32);
    ctx.lineTo(cx + Math.cos(a) * outerRingR, cy + Math.sin(a) * outerRingR);
    ctx.stroke();
  }

  // Silicate Asteroid Belt band between Ochre Crown and Glacis Nine
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, GAME_CONFIG.asteroidBeltRadius * scale, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(148, 178, 219, 0.16)';
  ctx.lineWidth = GAME_CONFIG.asteroidBeltWidth * scale;
  ctx.setLineDash([3, 7]);
  ctx.stroke();
  ctx.restore();

  // Concentric planetary orbital rings
  for (const planet of system.planets) {
    const r = planet.orbitRadius * scale;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = planet.signalVisible
      ? 'rgba(240, 185, 91, 0.24)'
      : 'rgba(167, 139, 250, 0.18)';
    ctx.setLineDash(planet.signalVisible ? [] : [5, 7]);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Visited flight history chain starting from Orrery Dock
  if (system.visitedRoute.length > 0 && system.dock) {
    ctx.beginPath();
    ctx.moveTo(cx + system.dock.x * scale, cy + system.dock.y * scale);
    system.visitedRoute.forEach((pid) => {
      const pl = system.planets.find((p) => p.id === pid);
      if (pl) ctx.lineTo(cx + pl.x * scale, cy + pl.y * scale);
    });
    ctx.strokeStyle = 'rgba(79, 209, 197, 0.68)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  const shipX = cx + ship.x * scale;
  const shipY = cy + ship.y * scale;
  const routes = computeStarMapRoutes(ship, system);

  // Projected route legs from ship to every visible planet
  for (const route of routes) {
    const { planet, statusColor } = route;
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
    ctx.strokeStyle = isTarget || isHover ? statusColor : 'rgba(152, 171, 199, 0.22)';
    ctx.lineWidth = isTarget ? 2.4 : 1.1;
    ctx.stroke();
    ctx.restore();
  }

  // Secondary continuation hop from locked target to outer world
  const lockedPlanet = system.planets.find((p) => p.id === ship.targetPlanetId);
  const nextHop = system.planets.find(
    (p) => p.id !== ship.targetPlanetId && p.sites.some((s) => !s.collected) && p.orbitRadius > (lockedPlanet?.orbitRadius ?? 0)
  );
  if (lockedPlanet && nextHop) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx + lockedPlanet.x * scale, cy + lockedPlanet.y * scale);
    ctx.lineTo(cx + nextHop.x * scale, cy + nextHop.y * scale);
    ctx.setLineDash([3, 7]);
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.35)';
    ctx.lineWidth = 1.3;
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

  ctx.font = '700 10px "SF Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(6, 11, 22, 0.8)';
  ctx.fillRect(cx - 46, cy + 26, 92, 14);
  ctx.fillStyle = PALETTE.brassBright;
  ctx.fillText('HELIOS-VESPER', cx, cy + 36);

  // Orrery Dock origin marker
  if (system.dock) {
    const dx = cx + system.dock.x * scale;
    const dy = cy + system.dock.y * scale;
    ctx.save();
    ctx.translate(dx, dy);
    ctx.strokeStyle = PALETTE.brass;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-5, -5, 10, 10);
    ctx.fillStyle = 'rgba(6, 11, 22, 0.82)';
    ctx.fillRect(7, -6, 76, 12);
    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = '700 9px "SF Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('ORRERY DOCK', 9, 3);
    ctx.restore();
  }

  // Planets on chart
  for (const route of routes) {
    const { planet, estFuel, doneSites, totalSites, statusColor } = route;
    const px = cx + planet.x * scale;
    const py = cy + planet.y * scale;
    const pr = Math.max(13, planet.radius * scale * 2.2);

    if (!planet.signalVisible) {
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
    }

    if (isTarget) {
      ctx.beginPath();
      ctx.arc(px, py, pr + 7 + Math.sin(clock * 5) * 1.5, 0, Math.PI * 2);
      ctx.strokeStyle = PALETTE.brassBright;
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.ivory;
    ctx.font = '700 13px "SF Pro Display", system-ui, sans-serif';
    ctx.fillText(planet.name, px, py - pr - 11);

    ctx.font = '600 11px "SF Mono", ui-monospace, monospace';
    const metaTxt = `${planet.au.toFixed(1)} AU · ${estFuel}F`;
    const mw = ctx.measureText(metaTxt).width + 10;
    ctx.fillStyle = 'rgba(6, 11, 22, 0.84)';
    ctx.beginPath();
    ctx.roundRect(px - mw / 2, py + pr + 5, mw, 16, 4);
    ctx.fill();
    ctx.fillStyle = statusColor;
    ctx.fillText(metaTxt, px, py + pr + 16);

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
      ctx.fillText('SURVEYED', px, py + pr + 41);
    }
  }

  // Active route fuel-cost pill rendered above planets/sun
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

  // Salvage buoys & Comet Halcyon orbit in Asteroid Belt
  for (const buoy of hazardField?.salvages ?? []) {
    if (buoy.collected) continue;
    const bx = cx + buoy.x * scale;
    const by = cy + buoy.y * scale;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(Math.PI * 0.25);
    ctx.fillStyle = PALETTE.teal;
    ctx.fillRect(-3, -3, 6, 6);
    ctx.restore();
  }

  if (hazardField?.comet) {
    const c = hazardField.comet;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(cx, cy, c.orbitA * scale, c.orbitB * scale, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(130, 240, 255, 0.16)';
    ctx.setLineDash([4, 8]);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);

    const comX = cx + c.x * scale;
    const comY = cy + c.y * scale;
    ctx.fillStyle = '#a6fff4';
    ctx.beginPath();
    ctx.arc(comX, comY, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(166, 255, 244, 0.85)';
    ctx.font = '700 9px "SF Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('HALCYON', comX + 6, comY + 3);
    ctx.restore();
  }

  // Target World Dossier Card
  const activeRoute = routes.find((r) => r.planet.id === (hoveredPlanetId || ship.targetPlanetId));
  drawTargetDossierCard(ctx, width, height, activeRoute, ship, sprites);

  // Map header caption + Sector Survey Progress badge
  const doneWorlds = system.planets.filter((p) => p.sites.every((s) => s.collected)).length;
  const doneSitesTotal = system.planets.reduce((acc, p) => acc + p.sites.filter((s) => s.collected).length, 0);
  const pct = Math.round((doneSitesTotal / 18) * 100);
  ctx.fillStyle = PALETTE.brassBright;
  ctx.font = '700 14px "SF Mono", ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('ASTROLABE SYSTEM CHART · CLICK A WORLD TO LOCK COURSE', 24, 108);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '500 12px "SF Mono", ui-monospace, monospace';
  ctx.fillText('Teal = Safe Fuel · Brass = Tight Reserve · Coral = Out of Range', 24, 128);
  ctx.fillStyle = PALETTE.teal;
  ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
  ctx.fillText(`SECTOR SURVEY ${pct}% · ${doneWorlds}/6 WORLDS COMPLETE · DIAMOND = BELT SALVAGE`, 24, 146);

  ctx.restore();
}
