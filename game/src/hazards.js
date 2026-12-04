import { GAME_CONFIG, PALETTE, TAU, MONO, tealA, brassA, goldA, fillCircle, strokeCircle, dashCircle, label, poly, radGrad, linGrad, seededRand } from './config.js';
const { brass, brassBright: gold, teal, muted } = PALETTE, C = GAME_CONFIG, { cos, sin, hypot, min, max } = Math;

const SALVAGE_TEMPLATES = [
  { id: 'salvage-pod', title: 'Scout Telemetry Pod', note: 'Drifting black-box beacon from an earlier unmanned Helios-Vesper probe.' },
  { id: 'salvage-canister', title: 'Belt Fuel Canister', note: 'Insulated hydrazine cylinder recovered intact from silicate debris.' },
  { id: 'salvage-relay', title: 'Astrogator Relay Buoy', note: 'Gyro-stabilized brass transponder logging outer belt drift vectors.' },
];

export function createHazardField(system) {
  const rand = seededRand(847291), asteroids = [], count = 34;
  for (let i = 0; i < count; i++) {
    const baseAngle = (i / count) * TAU + (rand() - 0.5) * 0.14;
    const orbitRadius = C.asteroidBeltRadius + (rand() - 0.5) * C.asteroidBeltWidth;
    const radius = 11 + rand() * 16, verts = [], sides = 7 + Math.floor(rand() * 3);
    for (let v = 0; v < sides; v++) { const a = (v / sides) * TAU, r = radius * (0.72 + rand() * 0.38); verts.push({ x: cos(a) * r, y: sin(a) * r }); }
    asteroids.push({ id: `rock-${i}`, orbitRadius, orbitAngle: baseAngle, orbitSpeed: (0.012 + rand() * 0.015) * (i % 2 === 0 ? 1 : 0.8), spin: rand() * TAU, spinSpeed: (rand() - 0.5) * 1.4, radius, verts, x: cos(baseAngle) * orbitRadius, y: sin(baseAngle) * orbitRadius });
  }
  const salvages = SALVAGE_TEMPLATES.map((tpl, idx) => {
    const angle = 0.85 + idx * 2.05, orbitRadius = C.asteroidBeltRadius + (idx - 1) * 38;
    return { ...tpl, orbitAngle: angle, orbitRadius, orbitSpeed: 0.014, x: cos(angle) * orbitRadius, y: sin(angle) * orbitRadius, collected: false };
  });
  const comet = { name: 'Comet Halcyon', orbitA: 1580, orbitB: 960, angle: -0.65, speed: 0.085, x: cos(-0.65) * 1580, y: sin(-0.65) * 960, sampled: false };
  return { beltRadius: C.asteroidBeltRadius, beltWidth: C.asteroidBeltWidth, asteroids, salvages, comet, starScoopInner: system.star.radius + 36, starScoopOuter: system.star.radius + C.solarScoopBand };
}

export function updateAsteroidBelt(hazardField, dt) {
  for (const r of hazardField.asteroids) {
    r.orbitAngle += r.orbitSpeed * dt; r.spin += r.spinSpeed * dt;
    r.x = cos(r.orbitAngle) * r.orbitRadius; r.y = sin(r.orbitAngle) * r.orbitRadius;
  }
  for (const b of hazardField.salvages ?? []) {
    if (b.collected) continue;
    b.orbitAngle += b.orbitSpeed * dt; b.x = cos(b.orbitAngle) * b.orbitRadius; b.y = sin(b.orbitAngle) * b.orbitRadius;
  }
  if (hazardField.comet) {
    const c = hazardField.comet; c.angle += c.speed * dt; c.x = cos(c.angle) * c.orbitA; c.y = sin(c.angle) * c.orbitB;
  }
}

export function resolveAsteroidCollisions(ship, hazardField) {
  let hit = false;
  for (const rock of hazardField.asteroids) {
    const dx = ship.x - rock.x, dy = ship.y - rock.y, minDist = rock.radius + 16, dist = hypot(dx, dy);
    if (dist < minDist) {
      hit = true;
      const nx = dist > 0.001 ? dx / dist : 1, ny = dist > 0.001 ? dy / dist : 0;
      ship.x = rock.x + nx * (minDist + 2); ship.y = rock.y + ny * (minDist + 2);
      const dot = ship.vx * nx + ship.vy * ny;
      if (dot < 0) { ship.vx -= 1.65 * dot * nx; ship.vy -= 1.65 * dot * ny; } else { ship.vx += nx * 70; ship.vy += ny * 70; }
      ship.fuel = max(0, ship.fuel - C.asteroidImpactFuelLoss);
      ship.hull = max(0, ship.hull - C.asteroidImpactHullLoss);
      ship.hitImpulse = min(1, (ship.hitImpulse ?? 0) + 0.9);
      for (let i = 0; i < 12 && ship.sparks.length < 85; i++) {
        const a = (i / 12) * TAU + Math.random() * 0.3, s = 80 + Math.random() * 110;
        ship.sparks.push({ x: ship.x - nx * 10, y: ship.y - ny * 10, vx: cos(a) * s, vy: sin(a) * s, life: 0.45, maxLife: 0.45 });
      }
    }
  }
  return hit;
}

export function collectNearbySalvage(ship, hazardField, onCollect) {
  for (const buoy of hazardField.salvages ?? []) {
    if (!buoy.collected && hypot(ship.x - buoy.x, ship.y - buoy.y) <= C.salvagePickupRadius) {
      buoy.collected = true; if (typeof onCollect === 'function') onCollect(buoy); return buoy;
    }
  }
  return null;
}

export function sampleCometTail(ship, hazardField, onSample) {
  const c = hazardField.comet;
  if (!c || c.sampled) return null;
  const tailAng = Math.atan2(c.y, c.x), tx = cos(tailAng), ty = sin(tailAng);
  if (hypot(ship.x - c.x, ship.y - c.y) <= 95 || hypot(ship.x - (c.x + tx * 65), ship.y - (c.y + ty * 65)) <= 78 || hypot(ship.x - (c.x + tx * 115), ship.y - (c.y + ty * 115)) <= 70) {
    c.sampled = true; if (typeof onSample === 'function') onSample(c); return c;
  }
  return null;
}

export function updateSolarCoronaScoop(ship, system, dt) {
  const { star } = system, dx = ship.x - star.x, dy = ship.y - star.y, dist = hypot(dx, dy);
  const inner = star.radius + 36, outer = star.radius + C.solarScoopBand;
  if (dist >= inner && dist <= outer && ship.fuel < ship.maxFuel) {
    ship.scooping = true;
    ship.fuel = min(ship.maxFuel, ship.fuel + C.solarScoopRate * dt);
    const nx = dx / (dist || 1), ny = dy / (dist || 1);
    ship.vx += nx * 36 * dt; ship.vy += ny * 36 * dt;
    return true;
  }
  ship.scooping = false;
  return false;
}

function bakeRockSprite(rock) {
  const size = Math.ceil(rock.radius * 2.8), half = size * 0.5, c = document.createElement('canvas');
  c.width = size; c.height = size; const g = c.getContext('2d'); g.translate(half, half);
  const pts = rock.verts.map((v) => [v.x, v.y]), mid = Math.floor(pts.length / 2);
  poly(g, pts); g.fillStyle = linGrad(g, -rock.radius, -rock.radius, rock.radius, rock.radius, [[0, '#a6b5cc'], [0.45, '#596882'], [1, '#182132']]); g.fill();
  g.fillStyle = 'rgba(255,224,175,0.16)'; poly(g, [[0, 0], pts[0], pts[1]]); g.fill();
  g.fillStyle = 'rgba(8,12,22,0.34)'; poly(g, [[0, 0], pts[mid], pts[pts.length - 1]]); g.fill();
  poly(g, pts); g.strokeStyle = brassA(0.42); g.lineWidth = 1.1; g.stroke();
  fillCircle(g, rock.radius * 0.2, -rock.radius * 0.15, rock.radius * 0.23, 'rgba(10,15,28,0.5)');
  fillCircle(g, -rock.radius * 0.24, rock.radius * 0.18, rock.radius * 0.14, 'rgba(10,15,28,0.42)');
  return (rock._sprite = c);
}
export function renderHazardField(ctx, hazardField, ship, system, clock) {
  const { star } = system;
  dashCircle(ctx, star.x, star.y, hazardField.starScoopOuter, ship.scooping ? goldA(0.72) : brassA(0.28), ship.scooping ? 2 : 1.2, [6, 8]);
  if (ship.scooping) {
    const ang = Math.atan2(ship.y - star.y, ship.x - star.x), sx = star.x + cos(ang) * star.radius, sy = star.y + sin(ang) * star.radius;
    const pulse = 0.65 + 0.35 * sin(clock * 20), cpx = (sx + ship.x) * 0.5 + sin(clock * 9) * 18, cpy = (sy + ship.y) * 0.5 + cos(clock * 9) * 18;
    ctx.save(); ctx.strokeStyle = linGrad(ctx, sx, sy, ship.x, ship.y, [[0, goldA(0.85 * pulse)], [1, tealA(0.75)]]); ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(cpx, cpy, ship.x, ship.y); ctx.stroke();
    for (let k = 0; k < 3; k++) {
      const t = (clock * 1.35 + k / 3) % 1, u = 1 - t;
      fillCircle(ctx, u * u * sx + 2 * u * t * cpx + t * t * ship.x, u * u * sy + 2 * u * t * cpy + t * t * ship.y, 2.2 + (1 - t) * 2.2, k === 0 ? '#fff7d6' : goldA(0.9));
    }
    ctx.restore(); label(ctx, 'SOLAR SCOOP ACTIVE +FUEL', ship.x, ship.y - 30, gold, `700 11px ${MONO}`);
  } else if (ship.fuel < ship.maxFuel - 5 && hypot(ship.x - star.x, ship.y - star.y) < hazardField.starScoopOuter + 120) {
    label(ctx, 'CORONA SCOOP ZONE', star.x, star.y - hazardField.starScoopOuter - 10, gold, `700 10px ${MONO}`);
  }
  for (const buoy of hazardField.salvages ?? []) {
    if (buoy.collected) continue;
    const pulse = 1 + 0.22 * sin(clock * 5);
    fillCircle(ctx, buoy.x, buoy.y, 26 * pulse, radGrad(ctx, buoy.x, buoy.y, 2, 26 * pulse, [[0, tealA(0.85)], [1, tealA(0)]]));
    ctx.save(); ctx.translate(buoy.x, buoy.y); ctx.rotate(clock * 0.9); ctx.fillStyle = gold; ctx.strokeStyle = '#091122'; ctx.lineWidth = 1.4;
    poly(ctx, [[0, -10], [9, 0], [0, 10], [-9, 0]]); ctx.fill(); ctx.stroke(); ctx.restore();
    label(ctx, `SALVAGE · ${buoy.title}`, buoy.x, buoy.y - 18, teal, `700 10px ${MONO}`);
  }
  for (const rock of hazardField.asteroids) {
    const sp = rock._sprite ?? bakeRockSprite(rock);
    ctx.save(); ctx.translate(rock.x, rock.y); ctx.rotate(rock.spin); ctx.drawImage(sp, -sp.width * 0.5, -sp.height * 0.5); ctx.restore();
  }
  if (hazardField.comet) {
    const c = hazardField.comet; ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(Math.atan2(c.y, c.x));
    ctx.fillStyle = linGrad(ctx, 0, 0, 155, 0, [[0, 'rgba(130,240,255,0.72)'], [0.5, tealA(0.28)], [1, tealA(0)]]); poly(ctx, [[0, -7], [155, -24], [155, 24], [0, 7]]); ctx.fill();
    ctx.fillStyle = linGrad(ctx, 0, 0, 110, 16, [[0, goldA(0.55)], [1, goldA(0)]]); poly(ctx, [[0, -4], [110, 2], [110, 26], [0, 5]]); ctx.fill();
    fillCircle(ctx, 0, 0, 22, radGrad(ctx, 0, 0, 2, 22, [[0, '#ffffff'], [0.45, '#a6fff4'], [1, tealA(0)]])); ctx.restore();
    label(ctx, c.sampled ? 'COMET HALCYON (SAMPLED)' : 'COMET HALCYON · SCOOP TAIL', c.x, c.y - 24, c.sampled ? muted : teal, `700 10px ${MONO}`);
  }
}
