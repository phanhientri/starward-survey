import { GAME_CONFIG } from './config.js';
import { buildBiomeHeightmap, sampleElevation } from './terrain.js';

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function hashId(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function generatePlanetTerrain(planet) {
  const rand = seededRand(hashId(planet.id));
  const w = GAME_CONFIG.surfaceWidth;
  const h = GAME_CONFIG.surfaceHeight;

  const contours = [];
  for (let i = 0; i < 9; i++) {
    contours.push({
      x: 90 + rand() * (w - 180),
      y: 80 + rand() * (h - 160),
      rx: 65 + rand() * 115,
      ry: 40 + rand() * 75,
      rot: rand() * Math.PI,
      levels: 2 + Math.floor(rand() * 2),
      shade: rand(),
    });
  }

  const craters = [];
  for (let i = 0; i < 14; i++) {
    const cx = 60 + rand() * (w - 120);
    const cy = 60 + rand() * (h - 120);
    if (Math.hypot(cx - w * 0.5, cy - h * 0.52) < 75) continue;
    craters.push({
      x: cx,
      y: cy,
      r: 10 + rand() * 22,
    });
  }

  const hazards = [];
  for (let i = 0; i < 5; i++) {
    const hx = 140 + rand() * (w - 280);
    const hy = 110 + rand() * (h - 220);
    if (Math.hypot(hx - w * 0.5, hy - h * 0.52) < 98) continue;
    hazards.push({
      x: hx,
      y: hy,
      radius: 34 + rand() * 18,
      phase: rand() * Math.PI * 2,
    });
  }

  const pebbles = [];
  for (let i = 0; i < 65; i++) {
    pebbles.push({
      x: 24 + rand() * (w - 48),
      y: 24 + rand() * (h - 48),
      r: 1.5 + rand() * 4.2,
    });
  }

  return { width: w, height: h, contours, craters, hazards, pebbles };
}

export function createSurfaceExpedition(planet) {
  const terrain = generatePlanetTerrain(planet);
  terrain.heightmap = buildBiomeHeightmap(planet, terrain.craters);
  const padX = terrain.width * 0.5;
  const padY = terrain.height * 0.52;
  const rand = seededRand(hashId(planet.id) ^ 0x51a7);
  const weather = Array.from({ length: 28 }, () => ({
    x: rand() * terrain.width,
    y: rand() * terrain.height,
    vx: 14 + rand() * 24,
    vy: (rand() - 0.5) * 14,
    size: 1.3 + rand() * 2.2,
    alpha: 0.25 + rand() * 0.45,
  }));
  return {
    planetId: planet.id,
    terrain,
    padX,
    padY,
    rover: {
      x: padX,
      y: padY + 46,
      vx: 0,
      vy: 0,
      angle: -Math.PI * 0.5,
      tracks: [{ x: padX, y: padY + 46, lx: padX - 9, ly: padY + 46, rx: padX + 9, ry: padY + 46 }],
      extractingSiteId: null,
      extractProgress: 0,
      hazardExposure: 0,
      waypoint: null,
    },
    pings: [],
    bursts: [],
    floatingTexts: [],
    weather,
    extractionBeam: null,
    clock: 0,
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
  if (!expedition || ship.fuel < GAME_CONFIG.surfacePingFuelCost) {
    return { ok: false };
  }
  ship.fuel = Math.max(0, ship.fuel - GAME_CONFIG.surfacePingFuelCost);
  expedition.pings.push({
    x: expedition.rover.x,
    y: expedition.rover.y,
    radius: 16,
    maxRadius: GAME_CONFIG.surfacePingRadius,
    age: 0,
    duration: GAME_CONFIG.surfacePingDuration,
  });
  return { ok: true };
}

export function spawnExtractionBurst(expedition, site, planetColor) {
  const sx = site.nx * expedition.terrain.width;
  const sy = site.ny * expedition.terrain.height;
  for (let i = 0; i < 24; i++) {
    const ang = (i / 24) * Math.PI * 2 + Math.random() * 0.2;
    const spd = 45 + Math.random() * 115;
    expedition.bursts.push({
      x: sx,
      y: sy,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: 0.75 + Math.random() * 0.35,
      maxLife: 1.1,
      color: i % 2 === 0 ? '#ffd98e' : planetColor || '#4fd1c5',
    });
  }
  expedition.floatingTexts.push({
    x: sx,
    y: sy - 42,
    text: `+${site.points} PTS`,
    life: 1.4,
    maxLife: 1.4,
  });
}

export function getActiveSiteInRange(rover, planet) {
  for (const site of planet.sites) {
    if (!site.revealed || site.collected) continue;
    const sx = site.nx * GAME_CONFIG.surfaceWidth;
    const sy = site.ny * GAME_CONFIG.surfaceHeight;
    if (Math.hypot(rover.x - sx, rover.y - sy) <= GAME_CONFIG.extractionRadius) {
      return site;
    }
  }
  return null;
}

export function updateSurfaceRover(expedition, planet, ship, inputState, dt, onExtractSite) {
  const rover = expedition.rover;
  expedition.clock += dt;

  let moveX = (inputState.right ? 1 : 0) - (inputState.left ? 1 : 0);
  let moveY = (inputState.brake ? 1 : 0) - (inputState.thrust ? 1 : 0);

  if (moveX !== 0 || moveY !== 0) {
    rover.waypoint = null;
  } else if (rover.waypoint) {
    const dx = rover.waypoint.x - rover.x;
    const dy = rover.waypoint.y - rover.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 10) {
      rover.waypoint = null;
    } else {
      moveX = dx / dist;
      moveY = dy / dist;
    }
  }

  const mag = Math.hypot(moveX, moveY);
  const canDrive = ship.fuel > 0.01;
  if (mag > 0.01 && canDrive) {
    const nx = moveX / mag;
    const ny = moveY / mag;
    const accel = GAME_CONFIG.roverAccel * ship.roverSpeedMultiplier;
    rover.vx += nx * accel * dt;
    rover.vy += ny * accel * dt;

    const targetAngle = Math.atan2(ny, nx);
    let diff = targetAngle - rover.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    rover.angle += diff * Math.min(1, dt * 10);

    const burn = GAME_CONFIG.roverFuelPerSecond * ship.fuelEfficiencyMultiplier * dt;
    ship.fuel = Math.max(0, ship.fuel - burn);
    ship.cycles += dt * 0.7;
  }

  const dragFactor = Math.exp(-GAME_CONFIG.roverDrag * dt);
  rover.vx *= dragFactor;
  rover.vy *= dragFactor;

  const maxSpeed = GAME_CONFIG.roverMaxSpeed * ship.roverSpeedMultiplier;
  const elev = sampleElevation(
    expedition.terrain.heightmap,
    rover.x / expedition.terrain.width,
    rover.y / expedition.terrain.height
  );
  const terrainScale = 1.05 - Math.max(0, elev - 0.5) * 0.32;
  const effectiveMaxSpeed = maxSpeed * terrainScale;
  const speed = Math.hypot(rover.vx, rover.vy);
  if (speed > effectiveMaxSpeed) {
    rover.vx = (rover.vx / speed) * effectiveMaxSpeed;
    rover.vy = (rover.vy / speed) * effectiveMaxSpeed;
  }

  rover.x = Math.max(36, Math.min(expedition.terrain.width - 36, rover.x + rover.vx * dt));
  rover.y = Math.max(36, Math.min(expedition.terrain.height - 36, rover.y + rover.vy * dt));

  // Hazard interaction
  let exposed = false;
  for (const hz of expedition.terrain.hazards) {
    const dx = rover.x - hz.x;
    const dy = rover.y - hz.y;
    const dist = Math.hypot(dx, dy);
    if (dist < hz.radius) {
      exposed = true;
      const push = (1 - dist / hz.radius) * 165 * planet.hazardPower * dt;
      const nx = dist > 0.01 ? dx / dist : 1;
      const ny = dist > 0.01 ? dy / dist : 0;
      rover.vx += nx * push;
      rover.vy += ny * push;
      ship.fuel = Math.max(0, ship.fuel - 1.15 * planet.hazardPower * dt);
      ship.hull = Math.max(0, ship.hull - GAME_CONFIG.surfaceHazardHullPerSec * dt);
      ship.hitImpulse = Math.max(ship.hitImpulse ?? 0, 0.35);
    }
  }
  rover.hazardExposure = exposed ? Math.min(1, rover.hazardExposure + dt * 4) : Math.max(0, rover.hazardExposure - dt * 3);

  // Continuous dual rover tread tracks
  const last = rover.tracks[rover.tracks.length - 1];
  if (speed > 10 && (!last || Math.hypot(rover.x - last.x, rover.y - last.y) > 7)) {
    const sideX = -Math.sin(rover.angle) * 9.5;
    const sideY = Math.cos(rover.angle) * 9.5;
    rover.tracks.push({
      x: rover.x,
      y: rover.y,
      lx: rover.x + sideX,
      ly: rover.y + sideY,
      rx: rover.x - sideX,
      ry: rover.y - sideY,
    });
    if (rover.tracks.length > 240) {
      rover.tracks.shift();
    }
  }

  // Update ground pings
  for (let i = expedition.pings.length - 1; i >= 0; i--) {
    const p = expedition.pings[i];
    p.age += dt;
    const t = Math.min(1, p.age / p.duration);
    p.radius = 16 + (p.maxRadius - 16) * (1 - Math.pow(1 - t, 2));
    if (p.age >= p.duration) expedition.pings.splice(i, 1);
  }

  // Update burst particles & floating score tags
  for (let i = expedition.bursts.length - 1; i >= 0; i--) {
    const b = expedition.bursts[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vx *= Math.exp(-3.2 * dt);
    b.vy *= Math.exp(-3.2 * dt);
    b.life -= dt;
    if (b.life <= 0) expedition.bursts.splice(i, 1);
  }
  for (let i = expedition.floatingTexts.length - 1; i >= 0; i--) {
    const ft = expedition.floatingTexts[i];
    ft.y -= 24 * dt;
    ft.life -= dt;
    if (ft.life <= 0) expedition.floatingTexts.splice(i, 1);
  }
  if (expedition.extractionBeam) {
    expedition.extractionBeam.life -= dt;
    if (expedition.extractionBeam.life <= 0) expedition.extractionBeam = null;
  }

  for (const w of expedition.weather ?? []) {
    w.x = (w.x + w.vx * dt + expedition.terrain.width) % expedition.terrain.width;
    w.y = (w.y + w.vy * dt + expedition.terrain.height) % expedition.terrain.height;
  }

  // Site extraction
  const activeSite = getActiveSiteInRange(rover, planet);
  if (activeSite) {
    if (rover.extractingSiteId !== activeSite.id) {
      rover.extractingSiteId = activeSite.id;
      rover.extractProgress = 0;
    }
    rover.extractProgress += dt / GAME_CONFIG.extractionDuration;
    if (rover.extractProgress >= 1) {
      rover.extractingSiteId = null;
      rover.extractProgress = 0;
      expedition.extractionBeam = {
        x: activeSite.nx * expedition.terrain.width,
        y: activeSite.ny * expedition.terrain.height,
        life: 1.8,
        maxLife: 1.8,
      };
      spawnExtractionBurst(expedition, activeSite, planet.colors[3]);
      if (typeof onExtractSite === 'function') {
        onExtractSite(activeSite);
      }
    }
  } else {
    rover.extractingSiteId = null;
    rover.extractProgress = 0;
  }

  return { exposed, activeSite };
}
