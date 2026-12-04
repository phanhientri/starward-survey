import { GAME_CONFIG } from './config.js';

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

  const ridges = [];
  for (let i = 0; i < 16; i++) {
    ridges.push({
      x: 70 + rand() * (w - 140),
      y: 70 + rand() * (h - 140),
      rx: 38 + rand() * 78,
      ry: 24 + rand() * 52,
      rot: rand() * Math.PI,
      shade: rand(),
    });
  }

  const hazards = [];
  for (let i = 0; i < 5; i++) {
    const hx = 140 + rand() * (w - 280);
    const hy = 110 + rand() * (h - 220);
    // Keep landing pad center (0.5, 0.5) clear
    if (Math.hypot(hx - w * 0.5, hy - h * 0.5) < 95) continue;
    hazards.push({
      x: hx,
      y: hy,
      radius: 34 + rand() * 18,
      phase: rand() * Math.PI * 2,
    });
  }

  const pebbles = [];
  for (let i = 0; i < 55; i++) {
    pebbles.push({
      x: 24 + rand() * (w - 48),
      y: 24 + rand() * (h - 48),
      r: 2 + rand() * 5,
    });
  }

  return { width: w, height: h, ridges, hazards, pebbles };
}

export function createSurfaceExpedition(planet) {
  const terrain = generatePlanetTerrain(planet);
  const padX = terrain.width * 0.5;
  const padY = terrain.height * 0.52;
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
      tracks: [],
      extractingSiteId: null,
      extractProgress: 0,
      hazardExposure: 0,
      waypoint: null,
    },
    clock: 0,
  };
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
  const speed = Math.hypot(rover.vx, rover.vy);
  if (speed > maxSpeed) {
    rover.vx = (rover.vx / speed) * maxSpeed;
    rover.vy = (rover.vy / speed) * maxSpeed;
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
      const push = (1 - dist / hz.radius) * 160 * planet.hazardPower * dt;
      const nx = dist > 0.01 ? dx / dist : 1;
      const ny = dist > 0.01 ? dy / dist : 0;
      rover.vx += nx * push;
      rover.vy += ny * push;
      ship.fuel = Math.max(0, ship.fuel - 1.15 * planet.hazardPower * dt);
    }
  }
  rover.hazardExposure = exposed ? Math.min(1, rover.hazardExposure + dt * 4) : Math.max(0, rover.hazardExposure - dt * 3);

  // Leave twin rover wheel tracks
  const last = rover.tracks[rover.tracks.length - 1];
  if (speed > 14 && (!last || Math.hypot(rover.x - last.x, rover.y - last.y) > 9)) {
    const sideX = -Math.sin(rover.angle) * 9;
    const sideY = Math.cos(rover.angle) * 9;
    rover.tracks.push({
      x: rover.x,
      y: rover.y,
      lx: rover.x + sideX,
      ly: rover.y + sideY,
      rx: rover.x - sideX,
      ry: rover.y - sideY,
    });
    if (rover.tracks.length > 160) {
      rover.tracks.shift();
    }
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
