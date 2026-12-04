export const PALETTE = Object.freeze({
  spaceDeep: '#070b16', spaceMid: '#101a32', brass: '#f0b95b', brassBright: '#ffd98e',
  teal: '#4fd1c5', amber: '#e07a47', coral: '#f25f5c', violet: '#a78bfa', ivory: '#f4ecdc', muted: '#98abc7',
});

export const GAME_CONFIG = Object.freeze({
  starRadius: 115, systemOuterRadius: 2350, startingFuel: 100, startingMaxFuel: 100, startingHull: 100, startingMaxHull: 100,
  thrustAccel: 375, retroAccel: 260, turnSpeed: 3.1, spaceDriftDamping: 0.18, maxShipSpeed: 420,
  fuelBurnPerSecond: 3.8, retroFuelPerSecond: 2.3, scanFuelCost: 1.5, landingFuelCost: 2.0, liftoffFuelCost: 2.5,
  baseScanRadius: 430, scanDuration: 1.55, orbitCaptureBonus: 55, gravityStrength: 34000, gravityFalloffMin: 90,
  roverMaxSpeed: 168, roverAccel: 520, roverDrag: 5.5, roverFuelPerSecond: 0.72, extractionDuration: 1.15, extractionRadius: 46,
  surfaceWidth: 960, surfaceHeight: 620, worldCompletionBonus: 200, fullCatalogBonus: 600, remainingFuelScoreFactor: 6,
  asteroidBeltRadius: 1195, asteroidBeltWidth: 165, asteroidImpactFuelLoss: 2.5, asteroidImpactHullLoss: 12,
  surfaceHazardHullPerSec: 7, salvagePickupRadius: 58, salvageFuelReward: 15, salvageHullReward: 10, salvagePoints: 120,
  solarScoopBand: 138, solarScoopRate: 7.5, orreryResupplyAmount: 35,
  surfacePingRadius: 340, surfacePingDuration: 1.15, surfacePingFuelCost: 0.6,
});

export const UPGRADE_DEFS = Object.freeze({
  scanRange: { id: 'scanRange', label: 'DEEP LENS +40%', short: 'SCAN +40%' },
  fuelEfficiency: { id: 'fuelEfficiency', label: 'CRYO NOZZLE -22%', short: 'BURN -22%' },
  revealOuter: { id: 'revealOuter', label: 'OUTER BEACON', short: 'OUTER LOCK' },
  roverSpeed: { id: 'roverSpeed', label: 'ION TREADS +25%', short: 'ROVER +25%' },
  maxFuel: { id: 'maxFuel', label: 'QUANTUM TANK +20', short: 'MAX FUEL 120' },
});
