import { GAME_CONFIG, PALETTE, TAU, MONO, SANS, tealA, brassA, darkA, doneCount, fillCircle, strokeCircle, line, dashCircle, dashLine, crossTicks, rrect, drawPill, label, poly, radGrad } from './config.js';
import { estimateRouteFuel } from './flight.js';
const { brass, brassBright: gold, teal, amber, coral, violet, ivory, muted } = PALETTE, { cos, sin, hypot, min, max, PI } = Math;

export function computeStarMapRoutes(ship, system) {
  return system.planets.map((planet) => {
    const dist = hypot(planet.x - ship.x, planet.y - ship.y), estFuel = estimateRouteFuel(ship, planet);
    const doneSites = doneCount(planet), statusColor = estFuel > ship.fuel ? coral : estFuel > ship.fuel * 0.6 ? brass : teal;
    return { planet, dist, estFuel, doneSites, totalSites: planet.sites.length, statusColor };
  });
}

export function hitTestStarMap(clickX, clickY, width, height, system) {
  const { cx, cy, scale } = getMapLayout(width, height);
  return system.planets.find((p) => p.signalVisible && hypot(clickX - (cx + p.x * scale), clickY - (cy + p.y * scale)) <= max(24, p.radius * scale * 3 + 18)) ?? null;
}

export function hitTestStarMapDock(clickX, clickY, width, height, system) {
  const { cx, cy, scale } = getMapLayout(width, height);
  return Boolean(system.dock && hypot(clickX - (cx + system.dock.x * scale), clickY - (cy + system.dock.y * scale)) <= 24);
}

function getMapLayout(width, height) {
  const usableW = max(480, width - 320), usableH = max(420, height - 175);
  return { cx: usableW * 0.5 + 34, cy: height * 0.51, scale: min(usableW, usableH) / 4880 };
}

function drawTargetDossierCard(ctx, width, height, targetRoute, ship, sprites, dockHover, dock) {
  if (!dockHover && !targetRoute?.planet.signalVisible) return;
  const cardX = 22, cardY = height - 196;
  ctx.save(); ctx.fillStyle = 'rgba(10,17,33,0.92)'; ctx.strokeStyle = brassA(0.55); ctx.lineWidth = 1.3; rrect(ctx, cardX, cardY, 258, 122, 10); ctx.fill(); ctx.stroke();
  if (dockHover && dock) {
    const estFuel = estimateRouteFuel(ship, dock), arrivalFuel = max(0, Math.round(ship.fuel - estFuel));
    const dc = estFuel > ship.fuel ? coral : estFuel > ship.fuel * 0.6 ? brass : teal;
    ctx.save(); ctx.translate(cardX + 33, cardY + 41); ctx.strokeStyle = brass; ctx.lineWidth = 2; ctx.strokeRect(-11, -11, 22, 22);
    ctx.rotate(PI * 0.25); ctx.strokeStyle = teal; ctx.lineWidth = 1.4; ctx.strokeRect(-8, -8, 16, 16); ctx.restore();
    label(ctx, 'HOME BASE DOSSIER', cardX + 64, cardY + 18, teal, `700 9px ${MONO}`, 'left');
    label(ctx, 'Orrery Survey Dock', cardX + 64, cardY + 35, ivory, `700 15px ${SANS}`, 'left');
    label(ctx, `0.5 AU · ${Math.round(ship.fuel)}F -> ${arrivalFuel}F`, cardX + 64, cardY + 51, dc, `700 10px ${MONO}`, 'left');
    ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(cardX + 64, cardY + 59, 176, 5);
    ctx.fillStyle = dc; ctx.fillRect(cardX + 64, cardY + 59, 176 * min(1, arrivalFuel / ship.maxFuel), 5);
    label(ctx, dock.resupplyUsed ? 'Supply bay spent · Safe harbor' : '+35 Fuel & +35 Hull ready', cardX + 14, cardY + 84, dock.resupplyUsed ? amber : teal, `600 10px ${MONO}`, 'left');
    label(ctx, 'CLICK DOCK TO RETURN TO FLIGHT', cardX + 14, cardY + 102, gold, `600 10px ${MONO}`, 'left'); ctx.restore();
    return;
  }
  const { planet, estFuel, doneSites, totalSites, statusColor } = targetRoute;
  const arrivalFuel = max(0, Math.round(ship.fuel - estFuel)), sprite = sprites.get(planet.id);
  if (sprite) ctx.drawImage(sprite, cardX + 8, cardY + 16, 50, 50);
  label(ctx, 'TARGET DOSSIER', cardX + 64, cardY + 18, teal, `700 9px ${MONO}`, 'left');
  label(ctx, planet.name, cardX + 64, cardY + 35, ivory, `700 15px ${SANS}`, 'left');
  label(ctx, `${planet.au.toFixed(1)} AU · ${Math.round(ship.fuel)}F -> ${arrivalFuel}F`, cardX + 64, cardY + 51, statusColor, `700 10px ${MONO}`, 'left');
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; ctx.fillRect(cardX + 64, cardY + 59, 176, 5);
  ctx.fillStyle = statusColor; ctx.fillRect(cardX + 64, cardY + 59, 176 * min(1, arrivalFuel / ship.maxFuel), 5);
  label(ctx, `Hazard: ${planet.hazardLabel}`, cardX + 14, cardY + 84, amber, `600 10px ${MONO}`, 'left');
  const nextSite = planet.sites.find((s) => !s.collected && s.reward) ?? planet.sites.find((s) => !s.collected);
  const remPts = planet.sites.reduce((s, x) => s + (x.collected ? 0 : x.points), 0);
  label(ctx, nextSite?.reward ? `${nextSite.reward.badge} · +${remPts} PTS` : doneSites === totalSites ? `WORLD SURVEY COMPLETE · ${doneSites}/${totalSites}` : `${doneSites}/${totalSites} logged · +${remPts} PTS`, cardX + 14, cardY + 102, doneSites === totalSites ? teal : gold, `600 10px ${MONO}`, 'left'); ctx.restore();
}

export function renderStarMapCanvas(ctx, width, height, ship, system, sprites, hoveredPlanetId, clock, hazardField, nebulaCanvas) {
  const { cx, cy, scale } = getMapLayout(width, height), { dock, planets } = system;
  ctx.save();
  ctx.fillStyle = 'rgba(6, 11, 22, 0.92)'; ctx.fillRect(0, 0, width, height);
  if (nebulaCanvas) { ctx.globalAlpha = 0.28; ctx.drawImage(nebulaCanvas, 0, 0, width, height); ctx.globalAlpha = 1; }

  const outerRingR = 2190 * scale;
  strokeCircle(ctx, cx, cy, outerRingR, brassA(0.28), 1.4);
  for (let deg = 0; deg < 360; deg += 15) {
    const a = (deg * PI) / 180, major = deg % 90 === 0, r0 = outerRingR - (major ? 10 : 5), r1 = outerRingR + (major ? 5 : 2);
    ctx.strokeStyle = brassA(major ? 0.55 : 0.22); ctx.lineWidth = major ? 1.5 : 1;
    line(ctx, cx + cos(a) * r0, cy + sin(a) * r0, cx + cos(a) * r1, cy + sin(a) * r1);
    if (major) {
      ctx.fillStyle = brassA(0.65); ctx.font = `700 10px ${MONO}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, cx + cos(a) * (outerRingR + 18), cy + sin(a) * (outerRingR + 18));
    }
  }
  ctx.strokeStyle = brassA(0.09); ctx.lineWidth = 1;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; line(ctx, cx + cos(a) * 32, cy + sin(a) * 32, cx + cos(a) * outerRingR, cy + sin(a) * outerRingR); }
  const sweep = clock * 0.16; ctx.strokeStyle = brassA(0.2); ctx.lineWidth = 1.2;
  line(ctx, cx + cos(sweep) * 32, cy + sin(sweep) * 32, cx + cos(sweep) * outerRingR, cy + sin(sweep) * outerRingR);
  fillCircle(ctx, cx + cos(sweep) * outerRingR, cy + sin(sweep) * outerRingR, 2.5, gold);
  dashCircle(ctx, cx, cy, GAME_CONFIG.asteroidBeltRadius * scale, 'rgba(148,178,219,0.16)', GAME_CONFIG.asteroidBeltWidth * scale, [3, 7]);
  for (const planet of planets) {
    ctx.setLineDash(planet.signalVisible ? [] : [5, 7]); strokeCircle(ctx, cx, cy, planet.orbitRadius * scale, planet.signalVisible ? brassA(0.24) : 'rgba(167,139,250,0.18)', 1.2);
  }
  ctx.setLineDash([]);
  if (system.visitedRoute.length > 0 && dock) {
    ctx.beginPath(); ctx.moveTo(cx + dock.x * scale, cy + dock.y * scale);
    system.visitedRoute.forEach((pid) => { const pl = planets.find((p) => p.id === pid); if (pl) ctx.lineTo(cx + pl.x * scale, cy + pl.y * scale); });
    ctx.strokeStyle = tealA(0.68); ctx.lineWidth = 2.4; ctx.stroke();
  }
  const shipX = cx + ship.x * scale, shipY = cy + ship.y * scale, routes = computeStarMapRoutes(ship, system);
  for (const { planet, statusColor } of routes) {
    if (!planet.signalVisible) continue;
    const isTarget = ship.targetPlanetId === planet.id, isHover = hoveredPlanetId === planet.id;
    dashLine(ctx, shipX, shipY, cx + planet.x * scale, cy + planet.y * scale, isTarget || isHover ? statusColor : 'rgba(152,171,199,0.22)', isTarget ? 2.4 : 1.1, isTarget ? [8, 5] : [4, 7]);
  }
  const lockedPlanet = planets.find((p) => p.id === ship.targetPlanetId);
  const nextHop = planets.find((p) => p.id !== ship.targetPlanetId && p.sites.some((s) => !s.collected) && p.orbitRadius > (lockedPlanet?.orbitRadius ?? 0));
  if (lockedPlanet && nextHop) dashLine(ctx, cx + lockedPlanet.x * scale, cy + lockedPlanet.y * scale, cx + nextHop.x * scale, cy + nextHop.y * scale, 'rgba(167,139,250,0.35)', 1.3, [3, 7]);
  fillCircle(ctx, cx, cy, 45.6, radGrad(ctx, cx, cy, 4, 45.6, [[0, '#fff7d6'], [0.45, '#f5b041'], [1, 'rgba(245,176,65,0)']]));
  ctx.fillStyle = darkA(0.8); ctx.fillRect(cx - 46, cy + 26, 92, 14);
  label(ctx, 'HELIOS-VESPER', cx, cy + 36, gold, `700 10px ${MONO}`);
  if (dock) {
    const dockX = cx + dock.x * scale, dockY = cy + dock.y * scale, dockHover = hoveredPlanetId === '__dock__';
    if (dockHover) {
      const dockFuel = estimateRouteFuel(ship, dock), dc = dockFuel > ship.fuel ? coral : teal;
      dashLine(ctx, shipX, shipY, dockX, dockY, dc, 2, [6, 5]);
      drawPill(ctx, `-${dockFuel} FUEL`, shipX + (dockX - shipX) * 0.65, shipY + (dockY - shipY) * 0.65, dc, darkA(0.94), `700 10px ${MONO}`, 12, 20, 5);
    }
    ctx.save(); ctx.translate(dockX, dockY);
    if (dockHover) strokeCircle(ctx, 0, 0, 14, tealA(0.9), 1.8);
    else if (!dock.resupplyUsed && (ship.fuel < 50 || ship.hull < 60)) strokeCircle(ctx, 0, 0, 12 + sin(clock * 5) * 2.5, tealA(0.75), 1.4);
    ctx.strokeStyle = brass; ctx.lineWidth = 1.6; ctx.strokeRect(-5, -5, 10, 10);
    ctx.fillStyle = darkA(0.82); ctx.fillRect(7, -6, 76, 12);
    label(ctx, 'ORRERY DOCK', 9, 3, gold, `700 9px ${MONO}`, 'left'); ctx.restore();
  }
  for (const { planet, estFuel, doneSites, totalSites, statusColor } of routes) {
    const px = cx + planet.x * scale, py = cy + planet.y * scale, pr = max(13, planet.radius * scale * 2.2);
    if (!planet.signalVisible) {
      const pulse = 0.5 + 0.5 * sin(clock * 3);
      dashCircle(ctx, px, py, pr + 4 * pulse, 'rgba(167,139,250,0.55)', 1, [3, 4]);
      ctx.strokeStyle = 'rgba(167,139,250,0.55)'; ctx.lineWidth = 1; crossTicks(ctx, px, py, 6, pr + 4, 4, clock * 0.45);
      label(ctx, 'UNCHARTED SIGNAL · 4.4 AU', px, py + pr + 18, violet, `700 11px ${MONO}`); continue;
    }
    const sprite = sprites.get(planet.id);
    if (sprite) ctx.drawImage(sprite, px - pr * 1.45, py - pr * 1.45, pr * 2.9, pr * 2.9);
    if (ship.targetPlanetId === planet.id) strokeCircle(ctx, px, py, pr + 7 + sin(clock * 5) * 1.5, gold, 2);
    else if (hoveredPlanetId === planet.id) strokeCircle(ctx, px, py, pr + 6, tealA(0.85), 1.6);
    label(ctx, planet.name, px, py - pr - 11, ivory, `700 13px ${SANS}`);
    drawPill(ctx, `${planet.au.toFixed(1)} AU · ${estFuel}F`, px, py + pr + 16, statusColor, darkA(0.84), `600 11px ${MONO}`, 10, 16, 4);
    const pipStart = px - ((totalSites - 1) * 10) / 2;
    for (let i = 0; i < totalSites; i++) {
      const site = planet.sites[i], sx = pipStart + i * 10, sy = py + pr + 27;
      if (site.collected || site.revealed) fillCircle(ctx, sx, sy, 3.2, site.collected ? teal : brass);
      else strokeCircle(ctx, sx, sy, 3.2, muted, 1.2);
    }
    if (doneSites === totalSites) { strokeCircle(ctx, px, py, pr + 3, tealA(0.45), 1.4); label(ctx, 'SURVEYED', px, py + pr + 41, teal, `700 10px ${MONO}`); }
  }
  for (const { planet, estFuel, statusColor } of routes) {
    if (!planet.signalVisible || (ship.targetPlanetId !== planet.id && hoveredPlanetId !== planet.id)) continue;
    const mx = shipX + (cx + planet.x * scale - shipX) * 0.72, my = shipY + (cy + planet.y * scale - shipY) * 0.72;
    ctx.save(); ctx.fillStyle = 'rgba(10,18,34,0.94)'; ctx.strokeStyle = statusColor; ctx.lineWidth = 1.2;
    const tag = `-${estFuel} FUEL`; ctx.font = `700 11px ${MONO}`; const tw = ctx.measureText(tag).width + 14;
    rrect(ctx, mx - tw / 2, my - 11, tw, 22, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = statusColor; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tag, mx, my); ctx.restore();
  }
  ctx.save(); ctx.translate(shipX, shipY);
  const bRad = 12 + ((clock * 14) % 14);
  strokeCircle(ctx, 0, 0, bRad, tealA(((1 - (bRad - 12) / 14) * 0.65).toFixed(2)), 1.4);
  ctx.rotate(ship.angle); ctx.fillStyle = teal; ctx.strokeStyle = ivory; ctx.lineWidth = 1.5;
  poly(ctx, [[11, 0], [-7, 6], [-4, 0], [-7, -6]]); ctx.fill(); ctx.stroke(); ctx.restore();
  const safeRangePx = min(outerRingR * 1.6, (ship.fuel / (GAME_CONFIG.fuelBurnPerSecond * ship.fuelEfficiencyMultiplier * 0.58)) * 195 * scale);
  if (safeRangePx > 32) {
    dashCircle(ctx, shipX, shipY, safeRangePx, tealA(0.24), 1.2, [5, 7]);
    if (safeRangePx < outerRingR * 1.15 && shipY - safeRangePx > 160) label(ctx, 'FUEL REACH', shipX, shipY - safeRangePx - 5, tealA(0.65), `700 8px ${MONO}`);
  }
  for (const buoy of hazardField?.salvages ?? []) {
    if (buoy.collected) continue;
    ctx.save(); ctx.translate(cx + buoy.x * scale, cy + buoy.y * scale); ctx.rotate(PI * 0.25); ctx.fillStyle = teal; ctx.fillRect(-3, -3, 6, 6); ctx.restore();
  }
  if (hazardField?.comet) {
    const c = hazardField.comet; ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, c.orbitA * scale, c.orbitB * scale, 0, 0, TAU);
    ctx.strokeStyle = 'rgba(130,240,255,0.16)'; ctx.setLineDash([4, 8]); ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
    const comX = cx + c.x * scale, comY = cy + c.y * scale;
    fillCircle(ctx, comX, comY, 3.5, '#a6fff4');
    label(ctx, 'HALCYON', comX + 6, comY + 3, 'rgba(166,255,244,0.85)', `700 9px ${MONO}`, 'left');
  }
  drawTargetDossierCard(ctx, width, height, routes.find((r) => r.planet.id === hoveredPlanetId) ?? routes.find((r) => r.planet.id === ship.targetPlanetId), ship, sprites, hoveredPlanetId === '__dock__', dock);
  const doneWorlds = planets.filter((p) => doneCount(p) === p.sites.length).length;
  const pct = Math.round((planets.reduce((acc, p) => acc + doneCount(p), 0) / 18) * 100);
  label(ctx, 'ASTROLABE SYSTEM CHART · CLICK A WORLD TO LOCK COURSE', 24, 108, gold, `700 14px ${MONO}`, 'left');
  label(ctx, 'Teal = Safe Fuel · Brass = Tight Reserve · Coral = Out of Range', 24, 128, muted, `500 12px ${MONO}`, 'left');
  label(ctx, `SECTOR SURVEY ${pct}% · ${doneWorlds}/6 WORLDS COMPLETE · DIAMOND = BELT SALVAGE${ship.fuel < 40 && dock && !dock.resupplyUsed ? ' · CLICK DOCK TO RETURN' : ''}`, 24, 146, teal, `700 11px ${MONO}`, 'left');
  ctx.restore();
}
