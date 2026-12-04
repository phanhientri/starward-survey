import { GAME_CONFIG, UPGRADE_DEFS } from './config.js';
import { getTotalDiscoveryCount } from './system.js';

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
  } else if (reward.type === 'fuelAndMax') {
    ship.maxFuel += reward.maxBonus;
    ship.fuel = Math.min(ship.maxFuel, ship.fuel + reward.fuel);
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

  if (log.entries.length + 1 >= log.totalTarget) {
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

export function evaluateExpeditionStatus(log, ship, mode) {
  if (log.ended) return log;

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
