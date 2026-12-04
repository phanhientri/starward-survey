import { GAME_CONFIG, TAU, wrapAngle, seededRand, hashStr } from './config.js';
import { bakeBiomeTerrainCanvas, buildBiomeHeightmap, sampleElevation } from './terrain.js';

export function generatePlanetTerrain(planet) {
  const rand = seededRand(hashStr(planet.id)), w = GAME_CONFIG.surfaceWidth, h = GAME_CONFIG.surfaceHeight, craters = [], hazards = [];
  for (let i = 0; i < 14; i++) {
    const cx = 60 + rand() * (w - 120), cy = 60 + rand() * (h - 120);
    if (Math.hypot(cx - w * 0.5, cy - h * 0.52) >= 75) craters.push({ x: cx, y: cy, r: 10 + rand() * 22 });
  }
  for (let i = 0; i < 5; i++) {
    const hx = 140 + rand() * (w - 280), hy = 110 + rand() * (h - 220);
    if (Math.hypot(hx - w * 0.5, hy - h * 0.52) >= 98) hazards.push({ x: hx, y: hy, radius: 34 + rand() * 18, phase: rand() * TAU });
  }
  return { width: w, height: h, craters, hazards };
}
export function prewarmPlanetTerrain(planet) {
  const t = generatePlanetTerrain(planet), hm = buildBiomeHeightmap(planet, t.craters);
  if (typeof document !== 'undefined') bakeBiomeTerrainCanvas(planet, t.width, t.height, hm);
  return hm;
}
export function createSurfaceExpedition(planet) {
  const terrain = generatePlanetTerrain(planet);
  terrain.heightmap = buildBiomeHeightmap(planet, terrain.craters);
  const padX = terrain.width * 0.5, padY = terrain.height * 0.52, rand = seededRand(hashStr(planet.id) ^ 0x51a7);
  const weather = Array.from({ length: 28 }, () => ({ x: rand() * terrain.width, y: rand() * terrain.height, vx: 14 + rand() * 24, vy: (rand() - 0.5) * 14, size: 1.3 + rand() * 2.2, alpha: 0.25 + rand() * 0.45 }));
  return {
    planetId: planet.id, terrain, padX, padY,
    rover: { x: padX, y: padY + 46, vx: 0, vy: 0, angle: -Math.PI * 0.5, tracks: [{ x: padX, y: padY + 46, lx: padX - 9, ly: padY + 46, rx: padX + 9, ry: padY + 46 }], extractingSiteId: null, extractProgress: 0, hazardExposure: 0, waypoint: null },
    pings: [], bursts: [], floatingTexts: [], weather, extractionBeam: null, pingGuideTimer: 0, clock: 0,
  };
}
export function getNearestUncollectedDist(rover, planet) {
  let best = null;
  for (const site of planet.sites) {
    if (!site.revealed || site.collected) continue;
    const d = Math.hypot(site.nx * GAME_CONFIG.surfaceWidth - rover.x, site.ny * GAME_CONFIG.surfaceHeight - rover.y);
    if (best === null || d < best) best = d;
  }
  return best;
}
export function triggerSurfacePing(expedition, ship) {
  if (!expedition || ship.fuel < GAME_CONFIG.surfacePingFuelCost) return { ok: false };
  ship.fuel = Math.max(0, ship.fuel - GAME_CONFIG.surfacePingFuelCost); expedition.pingGuideTimer = 3.5;
  expedition.pings.push({ x: expedition.rover.x, y: expedition.rover.y, radius: 16, maxRadius: GAME_CONFIG.surfacePingRadius, age: 0, duration: GAME_CONFIG.surfacePingDuration });
  return { ok: true };
}
export function spawnExtractionBurst(expedition, site, planetColor) {
  const sx = site.nx * expedition.terrain.width, sy = site.ny * expedition.terrain.height;
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * TAU + Math.random() * 0.2, spd = 45 + Math.random() * 115;
    expedition.bursts.push({ x: sx, y: sy, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, life: 0.75 + Math.random() * 0.35, maxLife: 1.1, color: i % 2 === 0 ? '#ffd98e' : planetColor || '#4fd1c5' });
  }
  expedition.floatingTexts.push({ x: sx, y: sy - 54, text: `+${site.points} PTS`, life: 1.4, maxLife: 1.4 });
}
export function getActiveSiteInRange(rover, planet) {
  for (const site of planet.sites) {
    if (!site.revealed || site.collected) continue;
    if (Math.hypot(rover.x - site.nx * GAME_CONFIG.surfaceWidth, rover.y - site.ny * GAME_CONFIG.surfaceHeight) <= GAME_CONFIG.extractionRadius) return site;
  }
  return null;
}
export function findClickedSurfaceSite(planet, sx, sy, radius = 44) {
  if (!planet) return null;
  for (const site of planet.sites) {
    if (!site.revealed || site.collected) continue;
    const x = site.nx * GAME_CONFIG.surfaceWidth, y = site.ny * GAME_CONFIG.surfaceHeight;
    if (Math.hypot(sx - x, sy - y) <= radius) return { site, x, y };
  }
  return null;
}
export function updateSurfaceRover(expedition, planet, ship, inputState, dt, onExtractSite) {
  const rover = expedition.rover, { width: w, height: h } = expedition.terrain;
  expedition.clock += dt;
  let moveX = (inputState.right ? 1 : 0) - (inputState.left ? 1 : 0), moveY = (inputState.brake ? 1 : 0) - (inputState.thrust ? 1 : 0);
  if (moveX !== 0 || moveY !== 0) rover.waypoint = null;
  else if (rover.waypoint) {
    const dx = rover.waypoint.x - rover.x, dy = rover.waypoint.y - rover.y, dist = Math.hypot(dx, dy);
    if (dist < 10) rover.waypoint = null; else { moveX = dx / dist; moveY = dy / dist; }
  }
  const mag = Math.hypot(moveX, moveY);
  if (mag > 0.01 && ship.fuel > 0.01) {
    const nx = moveX / mag, ny = moveY / mag, accel = GAME_CONFIG.roverAccel * ship.roverSpeedMultiplier;
    rover.vx += nx * accel * dt; rover.vy += ny * accel * dt;
    rover.angle += wrapAngle(Math.atan2(ny, nx) - rover.angle) * Math.min(1, dt * 10);
    ship.fuel = Math.max(0, ship.fuel - GAME_CONFIG.roverFuelPerSecond * ship.fuelEfficiencyMultiplier * dt); ship.cycles += dt * 0.7;
  }
  const dragFactor = Math.exp(-GAME_CONFIG.roverDrag * dt); rover.vx *= dragFactor; rover.vy *= dragFactor;
  const elev = sampleElevation(expedition.terrain.heightmap, rover.x / w, rover.y / h);
  const maxSpd = GAME_CONFIG.roverMaxSpeed * ship.roverSpeedMultiplier * (1.05 - Math.max(0, elev - 0.5) * 0.32), speed = Math.hypot(rover.vx, rover.vy);
  if (speed > maxSpd) { rover.vx = (rover.vx / speed) * maxSpd; rover.vy = (rover.vy / speed) * maxSpd; }
  rover.x = Math.max(36, Math.min(w - 36, rover.x + rover.vx * dt)); rover.y = Math.max(36, Math.min(h - 36, rover.y + rover.vy * dt));
  let exposed = false;
  for (const hz of expedition.terrain.hazards) {
    const dx = rover.x - hz.x, dy = rover.y - hz.y, dist = Math.hypot(dx, dy);
    if (dist < hz.radius) {
      exposed = true; const push = (1 - dist / hz.radius) * 165 * planet.hazardPower * dt;
      rover.vx += (dist > 0.01 ? dx / dist : 1) * push; rover.vy += (dist > 0.01 ? dy / dist : 0) * push;
      ship.fuel = Math.max(0, ship.fuel - 1.15 * planet.hazardPower * dt);
      ship.hull = Math.max(0, ship.hull - GAME_CONFIG.surfaceHazardHullPerSec * dt);
      ship.hitImpulse = Math.max(ship.hitImpulse ?? 0, 0.35);
    }
  }
  rover.hazardExposure = exposed ? Math.min(1, rover.hazardExposure + dt * 4) : Math.max(0, rover.hazardExposure - dt * 3);
  const last = rover.tracks[rover.tracks.length - 1];
  if (speed > 10 && (!last || Math.hypot(rover.x - last.x, rover.y - last.y) > 7)) {
    const sideX = -Math.sin(rover.angle) * 9.5, sideY = Math.cos(rover.angle) * 9.5;
    rover.tracks.push({ x: rover.x, y: rover.y, lx: rover.x + sideX, ly: rover.y + sideY, rx: rover.x - sideX, ry: rover.y - sideY });
    if (rover.tracks.length > 240) rover.tracks.shift();
    if (speed > 45 && expedition.bursts.length < 48) expedition.bursts.push({ x: rover.x - Math.cos(rover.angle) * 14 + (Math.random() - 0.5) * 8, y: rover.y - Math.sin(rover.angle) * 14 + (Math.random() - 0.5) * 8, vx: -rover.vx * 0.25 + (Math.random() - 0.5) * 18, vy: -rover.vy * 0.25 + (Math.random() - 0.5) * 18, life: 0.42, maxLife: 0.42, color: planet.colors[3] ?? '#ffd98e' });
  }
  if (expedition.pingGuideTimer > 0) expedition.pingGuideTimer = Math.max(0, expedition.pingGuideTimer - dt);
  for (let i = expedition.pings.length - 1; i >= 0; i--) { const p = expedition.pings[i]; p.age += dt; p.radius = 16 + (p.maxRadius - 16) * (1 - Math.pow(1 - Math.min(1, p.age / p.duration), 2)); if (p.age >= p.duration) expedition.pings.splice(i, 1); }
  for (let i = expedition.bursts.length - 1; i >= 0; i--) { const b = expedition.bursts[i]; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= Math.exp(-3.2 * dt); b.vy *= Math.exp(-3.2 * dt); b.life -= dt; if (b.life <= 0) expedition.bursts.splice(i, 1); }
  for (let i = expedition.floatingTexts.length - 1; i >= 0; i--) { const ft = expedition.floatingTexts[i]; ft.y -= 24 * dt; ft.life -= dt; if (ft.life <= 0) expedition.floatingTexts.splice(i, 1); }
  if (expedition.extractionBeam && (expedition.extractionBeam.life -= dt) <= 0) expedition.extractionBeam = null;
  for (const wth of expedition.weather ?? []) { wth.x = (wth.x + wth.vx * dt + w) % w; wth.y = (wth.y + wth.vy * dt + h) % h; }
  const activeSite = getActiveSiteInRange(rover, planet);
  if (activeSite) {
    if (rover.extractingSiteId !== activeSite.id) { rover.extractingSiteId = activeSite.id; rover.extractProgress = 0; }
    rover.extractProgress += dt / GAME_CONFIG.extractionDuration;
    if (rover.extractProgress >= 1) {
      rover.extractingSiteId = null; rover.extractProgress = 0;
      expedition.extractionBeam = { x: activeSite.nx * w, y: activeSite.ny * h, life: 1.8, maxLife: 1.8 };
      spawnExtractionBurst(expedition, activeSite, planet.colors[3]);
      if (typeof onExtractSite === 'function') onExtractSite(activeSite);
    }
  } else { rover.extractingSiteId = null; rover.extractProgress = 0; }
  return { exposed, activeSite };
}
