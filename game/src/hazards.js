import { GAME_CONFIG, PALETTE } from './config.js';

function seededRand(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const SALVAGE_TEMPLATES = [
  {
    id: 'salvage-pod',
    title: 'Scout Telemetry Pod',
    note: 'Drifting black-box beacon from an earlier unmanned Helios-Vesper probe.',
  },
  {
    id: 'salvage-canister',
    title: 'Belt Fuel Canister',
    note: 'Insulated hydrazine cylinder recovered intact from silicate debris.',
  },
  {
    id: 'salvage-relay',
    title: 'Astrogator Relay Buoy',
    note: 'Gyro-stabilized brass transponder logging outer belt drift vectors.',
  },
];

export function createHazardField(system) {
  const rand = seededRand(847291);
  const asteroids = [];
  const count = 34;

  for (let i = 0; i < count; i++) {
    const baseAngle = (i / count) * Math.PI * 2 + (rand() - 0.5) * 0.14;
    const orbitRadius = GAME_CONFIG.asteroidBeltRadius + (rand() - 0.5) * GAME_CONFIG.asteroidBeltWidth;
    const radius = 11 + rand() * 16;
    const verts = [];
    const sides = 7 + Math.floor(rand() * 3);
    for (let v = 0; v < sides; v++) {
      const a = (v / sides) * Math.PI * 2;
      const r = radius * (0.72 + rand() * 0.38);
      verts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    asteroids.push({
      id: `rock-${i}`,
      orbitRadius,
      orbitAngle: baseAngle,
      orbitSpeed: (0.012 + rand() * 0.015) * (i % 2 === 0 ? 1 : 0.8),
      spin: rand() * Math.PI * 2,
      spinSpeed: (rand() - 0.5) * 1.4,
      radius,
      verts,
      x: Math.cos(baseAngle) * orbitRadius,
      y: Math.sin(baseAngle) * orbitRadius,
    });
  }

  const salvages = SALVAGE_TEMPLATES.map((tpl, idx) => {
    const angle = 0.85 + idx * 2.05;
    const orbitRadius = GAME_CONFIG.asteroidBeltRadius + (idx - 1) * 38;
    return {
      ...tpl,
      orbitAngle: angle,
      orbitRadius,
      orbitSpeed: 0.014,
      x: Math.cos(angle) * orbitRadius,
      y: Math.sin(angle) * orbitRadius,
      collected: false,
    };
  });

  const comet = {
    name: 'Comet Halcyon',
    orbitA: 1580,
    orbitB: 960,
    angle: -0.65,
    speed: 0.085,
    x: Math.cos(-0.65) * 1580,
    y: Math.sin(-0.65) * 960,
    sampled: false,
  };

  return {
    beltRadius: GAME_CONFIG.asteroidBeltRadius,
    beltWidth: GAME_CONFIG.asteroidBeltWidth,
    asteroids,
    salvages,
    comet,
    starScoopInner: system.star.radius + 36,
    starScoopOuter: system.star.radius + GAME_CONFIG.solarScoopBand,
  };
}

export function updateAsteroidBelt(hazardField, dt) {
  for (const rock of hazardField.asteroids) {
    rock.orbitAngle += rock.orbitSpeed * dt;
    rock.spin += rock.spinSpeed * dt;
    rock.x = Math.cos(rock.orbitAngle) * rock.orbitRadius;
    rock.y = Math.sin(rock.orbitAngle) * rock.orbitRadius;
  }
  for (const buoy of hazardField.salvages ?? []) {
    if (buoy.collected) continue;
    buoy.orbitAngle += buoy.orbitSpeed * dt;
    buoy.x = Math.cos(buoy.orbitAngle) * buoy.orbitRadius;
    buoy.y = Math.sin(buoy.orbitAngle) * buoy.orbitRadius;
  }
  if (hazardField.comet) {
    const c = hazardField.comet;
    c.angle += c.speed * dt;
    c.x = Math.cos(c.angle) * c.orbitA;
    c.y = Math.sin(c.angle) * c.orbitB;
  }
}

export function resolveAsteroidCollisions(ship, hazardField) {
  let hit = false;
  for (const rock of hazardField.asteroids) {
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const minDist = rock.radius + 16;
    const dist = Math.hypot(dx, dy);
    if (dist < minDist) {
      hit = true;
      const nx = dist > 0.001 ? dx / dist : 1;
      const ny = dist > 0.001 ? dy / dist : 0;
      ship.x = rock.x + nx * (minDist + 2);
      ship.y = rock.y + ny * (minDist + 2);
      const dot = ship.vx * nx + ship.vy * ny;
      if (dot < 0) {
        ship.vx -= 1.65 * dot * nx;
        ship.vy -= 1.65 * dot * ny;
      } else {
        ship.vx += nx * 70;
        ship.vy += ny * 70;
      }
      ship.fuel = Math.max(0, ship.fuel - GAME_CONFIG.asteroidImpactFuelLoss);
      ship.hull = Math.max(0, ship.hull - GAME_CONFIG.asteroidImpactHullLoss);
      ship.hitImpulse = Math.min(1, (ship.hitImpulse ?? 0) + 0.9);
    }
  }
  return hit;
}

export function collectNearbySalvage(ship, hazardField, onCollect) {
  for (const buoy of hazardField.salvages ?? []) {
    if (buoy.collected) continue;
    if (Math.hypot(ship.x - buoy.x, ship.y - buoy.y) <= GAME_CONFIG.salvagePickupRadius) {
      buoy.collected = true;
      if (typeof onCollect === 'function') onCollect(buoy);
      return buoy;
    }
  }
  return null;
}

export function sampleCometTail(ship, hazardField, onSample) {
  const c = hazardField.comet;
  if (!c || c.sampled) return null;
  const tailAng = Math.atan2(c.y, c.x);
  const tx = c.x + Math.cos(tailAng) * 48;
  const ty = c.y + Math.sin(tailAng) * 48;
  if (Math.hypot(ship.x - c.x, ship.y - c.y) <= 95 || Math.hypot(ship.x - tx, ship.y - ty) <= 75) {
    c.sampled = true;
    if (typeof onSample === 'function') onSample(c);
    return c;
  }
  return null;
}

export function updateSolarCoronaScoop(ship, system, dt) {
  const dx = ship.x - system.star.x;
  const dy = ship.y - system.star.y;
  const dist = Math.hypot(dx, dy);
  const inner = system.star.radius + 36;
  const outer = system.star.radius + GAME_CONFIG.solarScoopBand;

  if (dist >= inner && dist <= outer && ship.fuel < ship.maxFuel) {
    ship.scooping = true;
    ship.fuel = Math.min(ship.maxFuel, ship.fuel + GAME_CONFIG.solarScoopRate * dt);
    const nx = dx / (dist || 1);
    const ny = dy / (dist || 1);
    ship.vx += nx * 36 * dt;
    ship.vy += ny * 36 * dt;
    return true;
  }

  ship.scooping = false;
  return false;
}

export function renderHazardField(ctx, hazardField, ship, system, clock) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(system.star.x, system.star.y, hazardField.starScoopOuter, 0, Math.PI * 2);
  ctx.setLineDash([6, 8]);
  ctx.strokeStyle = ship.scooping ? 'rgba(255, 217, 142, 0.72)' : 'rgba(240, 185, 91, 0.28)';
  ctx.lineWidth = ship.scooping ? 2 : 1.2;
  ctx.stroke();
  ctx.setLineDash([]);

  if (ship.scooping) {
    const ang = Math.atan2(ship.y - system.star.y, ship.x - system.star.x);
    const sx = system.star.x + Math.cos(ang) * system.star.radius;
    const sy = system.star.y + Math.sin(ang) * system.star.radius;
    const pulse = 0.65 + 0.35 * Math.sin(clock * 20);
    const grad = ctx.createLinearGradient(sx, sy, ship.x, ship.y);
    grad.addColorStop(0, `rgba(255, 217, 142, ${0.85 * pulse})`);
    grad.addColorStop(1, 'rgba(79, 209, 197, 0.75)');
    ctx.strokeStyle = grad;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(
      (sx + ship.x) * 0.5 + Math.sin(clock * 9) * 18,
      (sy + ship.y) * 0.5 + Math.cos(clock * 9) * 18,
      ship.x,
      ship.y
    );
    ctx.stroke();

    ctx.fillStyle = PALETTE.brassBright;
    ctx.font = '700 11px "SF Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('SOLAR SCOOP ACTIVE +FUEL', ship.x, ship.y - 30);
  }

  // Deep-Space Salvage Buoys
  for (const buoy of hazardField.salvages ?? []) {
    if (buoy.collected) continue;
    const pulse = 1 + 0.22 * Math.sin(clock * 5);
    const glow = ctx.createRadialGradient(buoy.x, buoy.y, 2, buoy.x, buoy.y, 26 * pulse);
    glow.addColorStop(0, 'rgba(79, 209, 197, 0.85)');
    glow.addColorStop(1, 'rgba(79, 209, 197, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(buoy.x, buoy.y, 26 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(buoy.x, buoy.y);
    ctx.rotate(clock * 0.9);
    ctx.fillStyle = PALETTE.brassBright;
    ctx.strokeStyle = '#091122';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(9, 0);
    ctx.lineTo(0, 10);
    ctx.lineTo(-9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = PALETTE.teal;
    ctx.font = '700 10px "SF Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`SALVAGE · ${buoy.title}`, buoy.x, buoy.y - 18);
  }

  // Sculpted 3D-Faceted Silicate Asteroids
  for (const rock of hazardField.asteroids) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.rotate(rock.spin);
    ctx.beginPath();
    rock.verts.forEach((v, idx) => (idx === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
    ctx.closePath();
    const grad = ctx.createLinearGradient(-rock.radius, -rock.radius, rock.radius, rock.radius);
    grad.addColorStop(0, '#a6b5cc');
    grad.addColorStop(0.45, '#596882');
    grad.addColorStop(1, '#182132');
    ctx.fillStyle = grad;
    ctx.fill();

    // Sunlit ridge & shadowed lower facet
    const v0 = rock.verts[0];
    const v2 = rock.verts[Math.floor(rock.verts.length / 2)];
    ctx.fillStyle = 'rgba(255, 224, 175, 0.16)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(v0.x, v0.y);
    ctx.lineTo(rock.verts[1].x, rock.verts[1].y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(8, 12, 22, 0.34)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(v2.x, v2.y);
    ctx.lineTo(rock.verts[rock.verts.length - 1].x, rock.verts[rock.verts.length - 1].y);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    rock.verts.forEach((v, idx) => (idx === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
    ctx.closePath();
    ctx.strokeStyle = 'rgba(240, 185, 91, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(10, 15, 28, 0.5)';
    ctx.beginPath();
    ctx.arc(rock.radius * 0.2, -rock.radius * 0.15, rock.radius * 0.23, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Comet Halcyon with glowing ice coma & dual anti-solar tail
  if (hazardField.comet) {
    const c = hazardField.comet;
    const tailAng = Math.atan2(c.y, c.x);
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(tailAng);

    const ionTail = ctx.createLinearGradient(0, 0, 155, 0);
    ionTail.addColorStop(0, 'rgba(130, 240, 255, 0.72)');
    ionTail.addColorStop(0.5, 'rgba(79, 209, 197, 0.28)');
    ionTail.addColorStop(1, 'rgba(79, 209, 197, 0)');
    ctx.fillStyle = ionTail;
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(155, -24);
    ctx.lineTo(155, 24);
    ctx.lineTo(0, 7);
    ctx.closePath();
    ctx.fill();

    const dustTail = ctx.createLinearGradient(0, 0, 110, 16);
    dustTail.addColorStop(0, 'rgba(255, 217, 142, 0.55)');
    dustTail.addColorStop(1, 'rgba(255, 217, 142, 0)');
    ctx.fillStyle = dustTail;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(110, 2);
    ctx.lineTo(110, 26);
    ctx.lineTo(0, 5);
    ctx.closePath();
    ctx.fill();

    const coma = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
    coma.addColorStop(0, '#ffffff');
    coma.addColorStop(0.45, '#a6fff4');
    coma.addColorStop(1, 'rgba(79, 209, 197, 0)');
    ctx.fillStyle = coma;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = c.sampled ? PALETTE.muted : PALETTE.teal;
    ctx.font = '700 10px "SF Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(c.sampled ? 'COMET HALCYON (SAMPLED)' : 'COMET HALCYON · SCOOP TAIL', c.x, c.y - 24);
  }

  ctx.restore();
}
