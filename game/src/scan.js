import { GAME_CONFIG } from './config.js';

export function createScanState() { return { waves: [], pings: [] }; }

export function triggerOrbitalScan(ship, system, scanState) {
  if (ship.fuel < GAME_CONFIG.scanFuelCost) return { ok: false, reason: 'Insufficient fuel for sonar pulse', revealedNow: 0 };
  ship.fuel = Math.max(0, ship.fuel - GAME_CONFIG.scanFuelCost); ship.cycles += 1;
  const maxRadius = GAME_CONFIG.baseScanRadius * ship.scanRangeMultiplier;
  scanState.waves.push({ x: ship.x, y: ship.y, radius: 18, maxRadius, age: 0, duration: GAME_CONFIG.scanDuration, checkedPlanets: new Set(), checkedObjects: new Set() });
  return { ok: true, maxRadius, revealedNow: 0 };
}

export function updateOrbitalScans(scanState, system, dt, onPlanetScanned, hazardField = null) {
  let newlyRevealedTotal = 0;
  for (let i = scanState.waves.length - 1; i >= 0; i--) {
    const wave = scanState.waves[i]; wave.age += dt;
    const progress = Math.min(1, wave.age / wave.duration);
    wave.radius = 18 + (wave.maxRadius - 18) * (1 - Math.pow(1 - progress, 2));
    for (const planet of system.planets) {
      if (wave.checkedPlanets.has(planet.id)) continue;
      if (Math.hypot(planet.x - wave.x, planet.y - wave.y) - planet.radius <= wave.radius) {
        wave.checkedPlanets.add(planet.id); planet.signalVisible = true; planet.scanned = true;
        let newlyRevealedHere = 0;
        const angles = [-0.65, 0.55, 2.35];
        planet.sites.forEach((site, idx) => {
          if (!site.revealed) { site.revealed = true; newlyRevealedHere++; newlyRevealedTotal++; }
          const orbitAng = angles[idx % 3];
          scanState.pings.push({ x: planet.x + Math.cos(orbitAng) * (planet.radius + 16), y: planet.y + Math.sin(orbitAng) * (planet.radius + 16), planetId: planet.id, delay: idx * 0.12, age: 0, duration: 1.35 });
        });
        if (typeof onPlanetScanned === 'function') onPlanetScanned(planet, newlyRevealedHere);
      }
    }
    if (hazardField) {
      wave.checkedObjects ??= new Set();
      let deepPing = 0;
      for (const b of hazardField.salvages ?? []) {
        if (!b.collected && !wave.checkedObjects.has(b.id) && Math.hypot(b.x - wave.x, b.y - wave.y) <= wave.radius) {
          wave.checkedObjects.add(b.id); deepPing++;
          scanState.pings.push({ x: b.x, y: b.y, delay: 0.04, age: 0, duration: 1.2, color: 'rgba(79, 209, 197, ' });
        }
      }
      const c = hazardField.comet;
      if (c && !c.sampled && !wave.checkedObjects.has('halcyon') && Math.hypot(c.x - wave.x, c.y - wave.y) <= wave.radius) {
        wave.checkedObjects.add('halcyon'); deepPing++;
        scanState.pings.push({ x: c.x, y: c.y, delay: 0.04, age: 0, duration: 1.2, color: 'rgba(79, 209, 197, ' });
      }
      if (deepPing > 0 && typeof onPlanetScanned === 'function') onPlanetScanned(null, 0, deepPing);
    }
    if (wave.age >= wave.duration) scanState.waves.splice(i, 1);
  }
  for (let i = scanState.pings.length - 1; i >= 0; i--) {
    const p = scanState.pings[i]; p.age += dt;
    if (p.age >= p.duration + p.delay) scanState.pings.splice(i, 1);
  }
  return newlyRevealedTotal;
}

export function getRevealedSiteCount(planet) {
  let count = 0; for (const s of planet.sites) if (s.revealed) count++; return count;
}
