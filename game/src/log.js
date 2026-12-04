import { GAME_CONFIG, UPGRADE_DEFS } from './config.js';
import { getTotalDiscoveryCount } from './system.js';

export function countWorldDiscoveries(system) {
  let count = 0;
  for (const p of system.planets) {
    for (const s of p.sites) if (s.collected) count++;
  }
  return count;
}

export function createSurveyLog(system) {
  return {
    entries: [],
    samples: 0,
    score: 0,
    upgrades: [],
    totalTarget: getTotalDiscoveryCount(system),
    completedWorldIds: new Set(),
    banner: null,
    ended: false,
    victory: false,
    endReason: '',
  };
}

export function applyUpgradeEffect(ship, system, log, reward) {
  if (!reward) return;

  if (reward.type === 'fuel') {
    ship.fuel = Math.min(ship.maxFuel, ship.fuel + reward.amount);
    ship.hull = Math.min(ship.maxHull, ship.hull + 12);
  } else if (reward.type === 'fuelAndMax') {
    ship.maxFuel += reward.maxBonus;
    ship.fuel = Math.min(ship.maxFuel, ship.fuel + reward.fuel);
    ship.hull = Math.min(ship.maxHull, ship.hull + 18);
    if (!log.upgrades.includes('maxFuel')) {
      log.upgrades.push('maxFuel');
    }
  } else if (reward.type === 'upgrade') {
    const key = reward.key;
    if (!log.upgrades.includes(key)) {
      log.upgrades.push(key);
    }
    if (key === 'scanRange') {
      ship.scanRangeMultiplier = 1.4;
    } else if (key === 'fuelEfficiency') {
      ship.fuelEfficiencyMultiplier = 0.78;
    } else if (key === 'roverSpeed') {
      ship.roverSpeedMultiplier = 1.25;
    } else if (key === 'revealOuter') {
      const hollow = system.planets.find((p) => p.id === 'hollow-drift');
      if (hollow) {
        hollow.signalVisible = true;
      }
    }
  }
}

export function recordDiscovery(log, ship, system, planet, site) {
  if (site.collected) return null;
  site.collected = true;
  site.revealed = true;

  log.samples += site.samples;
  log.score += site.points;

  applyUpgradeEffect(ship, system, log, site.reward);

  const worldDone = planet.sites.every((s) => s.collected);
  if (worldDone && !log.completedWorldIds.has(planet.id)) {
    log.completedWorldIds.add(planet.id);
    log.score += GAME_CONFIG.worldCompletionBonus;
  }

  if (countWorldDiscoveries(system) >= log.totalTarget) {
    log.score += GAME_CONFIG.fullCatalogBonus + Math.round(ship.fuel * GAME_CONFIG.remainingFuelScoreFactor);
    log.victory = true;
    log.ended = true;
    log.endReason = 'Every anomaly across the six Helios-Vesper worlds has been logged!';
  }

  const entry = {
    id: site.id,
    planetId: planet.id,
    planetName: planet.name,
    title: site.title,
    kind: site.kind,
    note: site.note,
    points: site.points,
    samples: site.samples,
    rewardBadge: site.reward ? site.reward.badge : null,
    cycle: Math.round(ship.cycles),
  };

  log.entries.unshift(entry);
  log.banner = {
    planetName: planet.name,
    title: site.title,
    desc: site.note,
    rewardBadge: site.reward ? site.reward.badge : `+${site.samples} SAMPLES`,
    points: site.points,
    timer: 4.5,
  };

  return entry;
}

export function recordSalvage(log, ship, buoy) {
  ship.fuel = Math.min(ship.maxFuel, ship.fuel + GAME_CONFIG.salvageFuelReward);
  ship.hull = Math.min(ship.maxHull, ship.hull + GAME_CONFIG.salvageHullReward);
  log.samples += 1;
  log.score += GAME_CONFIG.salvagePoints;

  const entry = {
    id: buoy.id,
    planetId: 'deep-space',
    planetName: 'DEEP SPACE',
    title: buoy.title,
    kind: 'Belt Salvage',
    note: buoy.note,
    points: GAME_CONFIG.salvagePoints,
    samples: 1,
    rewardBadge: `+${GAME_CONFIG.salvageFuelReward}F · +${GAME_CONFIG.salvageHullReward} HULL`,
    cycle: Math.round(ship.cycles),
  };

  log.entries.unshift(entry);
  log.banner = {
    planetName: 'ASTEROID BELT SALVAGE',
    title: buoy.title,
    desc: buoy.note,
    rewardBadge: entry.rewardBadge,
    points: GAME_CONFIG.salvagePoints,
    timer: 3.8,
  };
  return entry;
}

export function recordCometSample(log, ship, comet) {
  ship.fuel = Math.min(ship.maxFuel, ship.fuel + 12);
  ship.hull = Math.min(ship.maxHull, ship.hull + 10);
  log.samples += 2;
  log.score += 150;

  const entry = {
    id: 'comet-halcyon',
    planetId: 'comet-halcyon',
    planetName: 'SOLAR COMET',
    title: `${comet.name} Tail`,
    kind: 'Volatile Plume',
    note: 'Scooped sublimated water-ice and ionized deuterium directly from Halcyon coma.',
    points: 150,
    samples: 2,
    rewardBadge: '+12F · +10 HULL',
    cycle: Math.round(ship.cycles),
  };

  log.entries.unshift(entry);
  log.banner = {
    planetName: 'COMET TAIL SCOOP',
    title: entry.title,
    desc: entry.note,
    rewardBadge: entry.rewardBadge,
    points: 150,
    timer: 3.8,
  };
  return entry;
}

export function evaluateExpeditionStatus(log, ship, mode) {
  if (log.ended) return log;

  if (ship.hull <= 0.01) {
    log.ended = true;
    log.victory = false;
    log.endReason = 'Hull integrity breached. S.V. Astrolabe emergency beacon transmitted log.';
    return log;
  }

  const strandedInSpace = mode === 'flight' && ship.fuel <= 0.01 && Math.hypot(ship.vx, ship.vy) < 9;
  const strandedOnSurface = mode === 'surface' && ship.fuel <= 0.01;

  if (strandedInSpace || strandedOnSurface) {
    log.ended = true;
    log.victory = false;
    log.endReason = 'Reserve fuel exhausted. Emergency telemetry beamed back to Orrery Dock.';
  }

  return log;
}

export function getUpgradeLabels(log) {
  return log.upgrades.map((k) => UPGRADE_DEFS[k]?.short ?? k);
}

export function computeCommendations(log, system, hazardField) {
  const badges = [];
  if (log.entries.length >= 1) badges.push('FIRST CONTACT');
  if (log.completedWorldIds.size >= 1) badges.push('WORLD CARTOGRAPHER');
  if (hazardField?.salvages?.some((b) => b.collected)) badges.push('BELT SCAVENGER');
  if (hazardField?.comet?.sampled) badges.push('COMET CHASER');
  const hollow = system.planets.find((p) => p.id === 'hollow-drift');
  if (hollow?.signalVisible) badges.push('FRONTIER PATHFINDER');
  if (log.victory) badges.push('MASTER ASTROGATOR');
  return badges;
}
