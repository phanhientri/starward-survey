import { GAME_CONFIG, TAU, wrapAngle } from './config.js';
export function createShipState() {
  return {
    x: 255, y: -120, vx: 0, vy: 0, angle: -0.35, thrusting: false, braking: false,
    fuel: GAME_CONFIG.startingFuel, maxFuel: GAME_CONFIG.startingMaxFuel, hull: GAME_CONFIG.startingHull, maxHull: GAME_CONFIG.startingMaxHull,
    fuelEfficiencyMultiplier: 1.0, scanRangeMultiplier: 1.0, roverSpeedMultiplier: 1.0,
    trail: [], sparks: [], floats: [], orbitingPlanetId: null, dockedAtOrrery: true, scooping: false, gravityAssist: false, aligning: false,
    hitImpulse: 0, targetPlanetId: 'cinderwake', cycles: 0,
  };
}
export function spawnShipBurst(ship, x, y, text, color = '#4fd1c5', count = 14) {
  for (let i = 0; i < count && ship.sparks.length < 90; i++) {
    const a = (i / count) * TAU + Math.random() * 0.25, s = 55 + Math.random() * 95;
    ship.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.48, maxLife: 0.48 });
  }
  if (text) (ship.floats ??= []).push({ x, y: y - 24, text, color, life: 1.5, maxLife: 1.5 });
}
export function computeGravityAcceleration(shipX, shipY, system) {
  let ax = 0, ay = 0;
  const sdx = system.star.x - shipX, sdy = system.star.y - shipY, sDistSq = sdx * sdx + sdy * sdy, sDist = Math.sqrt(sDistSq) || 1;
  if (sDist > system.star.radius + 40) { const sPull = (GAME_CONFIG.gravityStrength * 0.45) / Math.max(sDistSq, 36000); ax += (sdx / sDist) * sPull; ay += (sdy / sDist) * sPull; }
  for (const planet of system.planets) {
    if (!planet.signalVisible) continue;
    const dx = planet.x - shipX, dy = planet.y - shipY, distSq = dx * dx + dy * dy, dist = Math.sqrt(distSq) || 1;
    if (dist < planet.radius * 4.4 && dist > planet.radius + 14) { const pull = (GAME_CONFIG.gravityStrength * planet.gravityMass) / Math.max(distSq, GAME_CONFIG.gravityFalloffMin * GAME_CONFIG.gravityFalloffMin); ax += (dx / dist) * pull; ay += (dy / dist) * pull; }
  }
  return { ax, ay };
}
export function findNearestOrbitPlanet(ship, system) {
  let best = null, bestDist = Infinity;
  for (const planet of system.planets) { const dist = Math.hypot(planet.x - ship.x, planet.y - ship.y); if (dist <= planet.radius + GAME_CONFIG.orbitCaptureBonus && dist < bestDist) { best = planet; bestDist = dist; } }
  return best;
}
export function estimateRouteFuel(ship, planet) {
  return Math.max(1, Math.round((Math.hypot(planet.x - ship.x, planet.y - ship.y) / 195) * GAME_CONFIG.fuelBurnPerSecond * ship.fuelEfficiencyMultiplier * 0.58));
}
export function predictFlightArc(ship, system, steps = 18, stepDt = 0.14) {
  const points = []; let px = ship.x, py = ship.y, vx = ship.vx, vy = ship.vy;
  for (let i = 0; i < steps; i++) {
    const { ax, ay } = computeGravityAcceleration(px, py, system), damp = Math.exp(-GAME_CONFIG.spaceDriftDamping * stepDt);
    vx = (vx + ax * stepDt) * damp; vy = (vy + ay * stepDt) * damp; px += vx * stepDt; py += vy * stepDt; points.push({ x: px, y: py });
  }
  return points;
}
export function updateOrbitalFlight(ship, inputState, system, dt) {
  const turnDir = (inputState.right ? 1 : 0) - (inputState.left ? 1 : 0);
  ship.aligning = false;
  if (turnDir === 0 && inputState.align && ship.targetPlanetId) {
    const tgt = system.planets.find((p) => p.id === ship.targetPlanetId);
    if (tgt) { const diff = wrapAngle(Math.atan2(tgt.y - ship.y, tgt.x - ship.x) - ship.angle); if (Math.abs(diff) > 0.03) { ship.angle += Math.sign(diff) * Math.min(Math.abs(diff), GAME_CONFIG.turnSpeed * dt); ship.aligning = true; } }
  } else ship.angle += turnDir * GAME_CONFIG.turnSpeed * dt;
  ship.thrusting = false; ship.braking = false;
  const canBurn = ship.fuel > 0.01;
  if (inputState.thrust && canBurn) {
    ship.thrusting = true; ship.vx += Math.cos(ship.angle) * GAME_CONFIG.thrustAccel * dt; ship.vy += Math.sin(ship.angle) * GAME_CONFIG.thrustAccel * dt;
    ship.fuel = Math.max(0, ship.fuel - GAME_CONFIG.fuelBurnPerSecond * ship.fuelEfficiencyMultiplier * dt); ship.cycles += dt * 1.4;
    if (ship.sparks.length < 70) {
      const ea = ship.angle + Math.PI + (Math.random() - 0.5) * 0.45, es = 95 + Math.random() * 85;
      ship.sparks.push({ x: ship.x - Math.cos(ship.angle) * 20, y: ship.y - Math.sin(ship.angle) * 20, vx: ship.vx * 0.35 + Math.cos(ea) * es, vy: ship.vy * 0.35 + Math.sin(ea) * es, life: 0.42 + Math.random() * 0.2, maxLife: 0.62 });
    }
  } else if (inputState.brake && canBurn) {
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 4) {
      ship.braking = true; const decel = Math.min(speed, GAME_CONFIG.retroAccel * dt);
      ship.vx -= (ship.vx / speed) * decel; ship.vy -= (ship.vy / speed) * decel;
      ship.fuel = Math.max(0, ship.fuel - GAME_CONFIG.retroFuelPerSecond * ship.fuelEfficiencyMultiplier * dt); ship.cycles += dt * 0.9;
      if (ship.sparks.length < 70) {
        const ba = ship.angle + (Math.random() - 0.5) * 0.55, bs = 70 + Math.random() * 65;
        ship.sparks.push({ x: ship.x + Math.cos(ship.angle) * 18, y: ship.y + Math.sin(ship.angle) * 18, vx: ship.vx * 0.4 + Math.cos(ba) * bs, vy: ship.vy * 0.4 + Math.sin(ba) * bs, life: 0.28 + Math.random() * 0.14, maxLife: 0.42 });
      }
    }
  }
  const { ax, ay } = computeGravityAcceleration(ship.x, ship.y, system); ship.vx += ax * dt; ship.vy += ay * dt;
  ship.gravityAssist = false;
  if (Math.hypot(ship.vx, ship.vy) > 115 && !ship.braking) {
    for (const planet of system.planets) {
      if (!planet.signalVisible) continue;
      const dx = ship.x - planet.x, dy = ship.y - planet.y, dist = Math.hypot(dx, dy);
      if (dist >= planet.radius + 55 && dist <= planet.radius + 135) {
        const tx = -dy / (dist || 1), ty = dx / (dist || 1), sign = ship.vx * tx + ship.vy * ty >= 0 ? 1 : -1;
        ship.vx += tx * sign * 22 * dt; ship.vy += ty * sign * 22 * dt; ship.gravityAssist = true; break;
      }
    }
  }
  const damp = Math.exp(-GAME_CONFIG.spaceDriftDamping * (findNearestOrbitPlanet(ship, system) && !ship.thrusting && !ship.braking ? 2.4 : 1) * dt);
  ship.vx *= damp; ship.vy *= damp;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > GAME_CONFIG.maxShipSpeed) { const ratio = GAME_CONFIG.maxShipSpeed / speed; ship.vx *= ratio; ship.vy *= ratio; }
  ship.x += ship.vx * dt; ship.y += ship.vy * dt;
  const starDist = Math.hypot(ship.x - system.star.x, ship.y - system.star.y), safeStarMin = system.star.radius + 36;
  if (starDist < safeStarMin && starDist > 0.001) {
    const nx = (ship.x - system.star.x) / starDist, ny = (ship.y - system.star.y) / starDist;
    ship.x = system.star.x + nx * safeStarMin; ship.y = system.star.y + ny * safeStarMin; ship.vx += nx * 85; ship.vy += ny * 85;
  }
  const outerDist = Math.hypot(ship.x, ship.y);
  if (outerDist > GAME_CONFIG.systemOuterRadius) { const ratio = GAME_CONFIG.systemOuterRadius / outerDist; ship.x *= ratio; ship.y *= ratio; ship.vx *= -0.35; ship.vy *= -0.35; }
  const lastTrail = ship.trail[ship.trail.length - 1];
  if (!lastTrail || Math.hypot(ship.x - lastTrail.x, ship.y - lastTrail.y) > 7) {
    ship.trail.push({ x: ship.x, y: ship.y, age: 0, thrusting: ship.thrusting });
    if (ship.trail.length > 64) ship.trail.shift();
  }
  for (const pt of ship.trail) pt.age += dt;
  for (let i = ship.sparks.length - 1; i >= 0; i--) { const s = ship.sparks[i]; s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; if (s.life <= 0) ship.sparks.splice(i, 1); }
  for (let i = (ship.floats?.length ?? 0) - 1; i >= 0; i--) { const ft = ship.floats[i]; ft.y -= 26 * dt; ft.life -= dt; if (ft.life <= 0) ship.floats.splice(i, 1); }
  const orbiting = findNearestOrbitPlanet(ship, system);
  ship.orbitingPlanetId = orbiting ? orbiting.id : null;
  if (orbiting) { orbiting.signalVisible = true; if (!orbiting.visited) { orbiting.visited = true; system.visitedRoute.push(orbiting.id); } }
  if (system.dock) ship.dockedAtOrrery = Math.hypot(ship.x - system.dock.x, ship.y - system.dock.y) <= system.dock.dockRadius;
  if (ship.hitImpulse > 0) ship.hitImpulse = Math.max(0, ship.hitImpulse - dt * 2.5);
}
