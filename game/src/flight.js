import { GAME_CONFIG } from './config.js';

export function createShipState() {
  return {
    x: 255,
    y: -120,
    vx: 0,
    vy: 0,
    angle: -0.35,
    thrusting: false,
    braking: false,
    fuel: GAME_CONFIG.startingFuel,
    maxFuel: GAME_CONFIG.startingMaxFuel,
    hull: GAME_CONFIG.startingHull,
    maxHull: GAME_CONFIG.startingMaxHull,
    fuelEfficiencyMultiplier: 1.0,
    scanRangeMultiplier: 1.0,
    roverSpeedMultiplier: 1.0,
    trail: [],
    sparks: [],
    orbitingPlanetId: null,
    dockedAtOrrery: true,
    scooping: false,
    gravityAssist: false,
    hitImpulse: 0,
    targetPlanetId: 'cinderwake',
    cycles: 0,
  };
}

export function computeGravityAcceleration(shipX, shipY, system) {
  let ax = 0;
  let ay = 0;

  // Mild solar gravity pull keeping orbital drift tactile
  const sdx = system.star.x - shipX;
  const sdy = system.star.y - shipY;
  const sDistSq = sdx * sdx + sdy * sdy;
  const sDist = Math.sqrt(sDistSq) || 1;
  if (sDist > system.star.radius + 40) {
    const sPull = (GAME_CONFIG.gravityStrength * 0.45) / Math.max(sDistSq, 36000);
    ax += (sdx / sDist) * sPull;
    ay += (sdy / sDist) * sPull;
  }

  for (const planet of system.planets) {
    if (!planet.signalVisible) continue;
    const dx = planet.x - shipX;
    const dy = planet.y - shipY;
    const distSq = dx * dx + dy * dy;
    const dist = Math.sqrt(distSq) || 1;
    const wellLimit = planet.radius * 4.4;
    if (dist < wellLimit && dist > planet.radius + 14) {
      const clampedSq = Math.max(distSq, GAME_CONFIG.gravityFalloffMin * GAME_CONFIG.gravityFalloffMin);
      const pull = (GAME_CONFIG.gravityStrength * planet.gravityMass) / clampedSq;
      ax += (dx / dist) * pull;
      ay += (dy / dist) * pull;
    }
  }

  return { ax, ay };
}

export function findNearestOrbitPlanet(ship, system) {
  let best = null;
  let bestDist = Infinity;
  for (const planet of system.planets) {
    const dx = planet.x - ship.x;
    const dy = planet.y - ship.y;
    const dist = Math.hypot(dx, dy);
    const orbitBand = planet.radius + GAME_CONFIG.orbitCaptureBonus;
    if (dist <= orbitBand && dist < bestDist) {
      best = planet;
      bestDist = dist;
    }
  }
  return best;
}

export function estimateRouteFuel(ship, planet) {
  const dx = planet.x - ship.x;
  const dy = planet.y - ship.y;
  const dist = Math.hypot(dx, dy);
  const effectiveBurn = GAME_CONFIG.fuelBurnPerSecond * ship.fuelEfficiencyMultiplier;
  // Realistic transit estimate assuming coasting between burn impulses
  const transitSeconds = dist / 195;
  return Math.max(1, Math.round(transitSeconds * effectiveBurn * 0.58));
}

export function predictFlightArc(ship, system, steps = 18, stepDt = 0.14) {
  const points = [];
  let px = ship.x;
  let py = ship.y;
  let vx = ship.vx;
  let vy = ship.vy;
  for (let i = 0; i < steps; i++) {
    const { ax, ay } = computeGravityAcceleration(px, py, system);
    vx += ax * stepDt;
    vy += ay * stepDt;
    const damp = Math.exp(-GAME_CONFIG.spaceDriftDamping * stepDt);
    vx *= damp;
    vy *= damp;
    px += vx * stepDt;
    py += vy * stepDt;
    points.push({ x: px, y: py });
  }
  return points;
}

export function updateOrbitalFlight(ship, inputState, system, dt) {
  let turnDir = (inputState.right ? 1 : 0) - (inputState.left ? 1 : 0);
  if (turnDir === 0 && inputState.align && ship.targetPlanetId) {
    const tgt = system.planets.find((p) => p.id === ship.targetPlanetId);
    if (tgt) {
      const desired = Math.atan2(tgt.y - ship.y, tgt.x - ship.x);
      let diff = desired - ship.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > 0.03) {
        const step = Math.sign(diff) * Math.min(Math.abs(diff), GAME_CONFIG.turnSpeed * dt);
        ship.angle += step;
      }
    }
  } else {
    ship.angle += turnDir * GAME_CONFIG.turnSpeed * dt;
  }

  ship.thrusting = false;
  ship.braking = false;

  const canBurn = ship.fuel > 0.01;
  if (inputState.thrust && canBurn) {
    ship.thrusting = true;
    ship.vx += Math.cos(ship.angle) * GAME_CONFIG.thrustAccel * dt;
    ship.vy += Math.sin(ship.angle) * GAME_CONFIG.thrustAccel * dt;
    const drain = GAME_CONFIG.fuelBurnPerSecond * ship.fuelEfficiencyMultiplier * dt;
    ship.fuel = Math.max(0, ship.fuel - drain);
    ship.cycles += dt * 1.4;

    if (ship.sparks.length < 70) {
      const exhaustAngle = ship.angle + Math.PI + (Math.random() - 0.5) * 0.45;
      const ejectSpeed = 95 + Math.random() * 85;
      ship.sparks.push({
        x: ship.x - Math.cos(ship.angle) * 20,
        y: ship.y - Math.sin(ship.angle) * 20,
        vx: ship.vx * 0.35 + Math.cos(exhaustAngle) * ejectSpeed,
        vy: ship.vy * 0.35 + Math.sin(exhaustAngle) * ejectSpeed,
        life: 0.42 + Math.random() * 0.2,
        maxLife: 0.62,
      });
    }
  } else if (inputState.brake && canBurn) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 4) {
      ship.braking = true;
      const nx = ship.vx / speed;
      const ny = ship.vy / speed;
      const decel = Math.min(speed, GAME_CONFIG.retroAccel * dt);
      ship.vx -= nx * decel;
      ship.vy -= ny * decel;
      const drain = GAME_CONFIG.retroFuelPerSecond * ship.fuelEfficiencyMultiplier * dt;
      ship.fuel = Math.max(0, ship.fuel - drain);
      ship.cycles += dt * 0.9;
    }
  }

  const { ax, ay } = computeGravityAcceleration(ship.x, ship.y, system);
  ship.vx += ax * dt;
  ship.vy += ay * dt;

  // Gravity Slingshot boost when skimming a world's rim at high speed
  ship.gravityAssist = false;
  const spdNow = Math.hypot(ship.vx, ship.vy);
  if (spdNow > 115 && !ship.braking) {
    for (const planet of system.planets) {
      if (!planet.signalVisible) continue;
      const dx = ship.x - planet.x;
      const dy = ship.y - planet.y;
      const dist = Math.hypot(dx, dy);
      if (dist >= planet.radius + 55 && dist <= planet.radius + 135) {
        const tx = -dy / (dist || 1);
        const ty = dx / (dist || 1);
        const sign = ship.vx * tx + ship.vy * ty >= 0 ? 1 : -1;
        ship.vx += tx * sign * 22 * dt;
        ship.vy += ty * sign * 22 * dt;
        ship.gravityAssist = true;
        break;
      }
    }
  }

  const damp = Math.exp(-GAME_CONFIG.spaceDriftDamping * dt);
  ship.vx *= damp;
  ship.vy *= damp;

  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > GAME_CONFIG.maxShipSpeed) {
    const ratio = GAME_CONFIG.maxShipSpeed / speed;
    ship.vx *= ratio;
    ship.vy *= ratio;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Soft solar corona boundary keeps ship safe around Helios-Vesper
  const starDist = Math.hypot(ship.x - system.star.x, ship.y - system.star.y);
  const safeStarMin = system.star.radius + 36;
  if (starDist < safeStarMin && starDist > 0.001) {
    const nx = (ship.x - system.star.x) / starDist;
    const ny = (ship.y - system.star.y) / starDist;
    ship.x = system.star.x + nx * safeStarMin;
    ship.y = system.star.y + ny * safeStarMin;
    ship.vx += nx * 85;
    ship.vy += ny * 85;
  }

  // Outer system boundary
  const outerDist = Math.hypot(ship.x, ship.y);
  if (outerDist > GAME_CONFIG.systemOuterRadius) {
    const ratio = GAME_CONFIG.systemOuterRadius / outerDist;
    ship.x *= ratio;
    ship.y *= ratio;
    ship.vx *= -0.35;
    ship.vy *= -0.35;
  }

  // Trail ribbon points
  const lastTrail = ship.trail[ship.trail.length - 1];
  if (!lastTrail || Math.hypot(ship.x - lastTrail.x, ship.y - lastTrail.y) > 7) {
    ship.trail.push({ x: ship.x, y: ship.y, age: 0, thrusting: ship.thrusting });
    if (ship.trail.length > 64) {
      ship.trail.shift();
    }
  }
  for (const pt of ship.trail) {
    pt.age += dt;
  }

  for (let i = ship.sparks.length - 1; i >= 0; i--) {
    const s = ship.sparks[i];
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0) {
      ship.sparks.splice(i, 1);
    }
  }

  const orbiting = findNearestOrbitPlanet(ship, system);
  ship.orbitingPlanetId = orbiting ? orbiting.id : null;
  if (orbiting) {
    orbiting.signalVisible = true;
    if (!orbiting.visited) {
      orbiting.visited = true;
      system.visitedRoute.push(orbiting.id);
    }
  }

  if (system.dock) {
    ship.dockedAtOrrery =
      Math.hypot(ship.x - system.dock.x, ship.y - system.dock.y) <= system.dock.dockRadius;
  }
  if (ship.hitImpulse > 0) {
    ship.hitImpulse = Math.max(0, ship.hitImpulse - dt * 2.5);
  }
}
