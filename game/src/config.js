export const TAU = Math.PI * 2;
export const MONO = '"SF Mono", ui-monospace, monospace';
export const SANS = '"SF Pro Display", system-ui, sans-serif';
export const tealA = (a) => `rgba(79,209,197,${a})`;
export const brassA = (a) => `rgba(240,185,91,${a})`;
export const goldA = (a) => `rgba(255,217,142,${a})`;
export const darkA = (a = 0.82) => `rgba(7,11,22,${a})`;
export const doneCount = (p) => p.sites.filter((s) => s.collected).length;
export const fillCircle = (g, x, y, r, s) => { g.fillStyle = s; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
export const strokeCircle = (g, x, y, r, s, lw = 1.2) => { g.strokeStyle = s; g.lineWidth = lw; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); };
export const line = (g, x1, y1, x2, y2) => { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
export const dashCircle = (g, x, y, r, s, lw, d) => { g.save(); g.setLineDash(d); strokeCircle(g, x, y, r, s, lw); g.restore(); };
export const dashLine = (g, x1, y1, x2, y2, s, lw, d) => { g.save(); g.setLineDash(d); g.strokeStyle = s; g.lineWidth = lw; line(g, x1, y1, x2, y2); g.restore(); };
export const crossTicks = (g, x, y, r0, r1, n = 4, off = 0) => { for (let k = 0; k < n; k++) { const a = off + (k * TAU) / n; line(g, x + Math.cos(a) * r0, y + Math.sin(a) * r0, x + Math.cos(a) * r1, y + Math.sin(a) * r1); } };
export const rrect = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
export const drawPill = (g, txt, x, y, fg, bg = darkA(), font = `700 10px ${MONO}`, pad = 12, h = 17, r = 4, stroke = null) => {
  g.font = font; g.textAlign = 'center'; const w = g.measureText(txt).width + pad;
  g.fillStyle = bg; rrect(g, x - w / 2, y - h + 5, w, h, r); g.fill();
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1.2; g.stroke(); }
  g.fillStyle = fg; g.fillText(txt, x, y);
};
export const wrapAngle = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };
export const drawChevron = (g, x, y, ang, r, sz, col) => {
  g.save(); g.translate(x + Math.cos(ang) * r, y + Math.sin(ang) * r); g.rotate(ang); g.fillStyle = col;
  g.beginPath(); g.moveTo(sz, 0); g.lineTo(-sz * 0.55, sz * 0.58); g.lineTo(-sz * 0.25, 0); g.lineTo(-sz * 0.55, -sz * 0.58); g.closePath(); g.fill(); g.restore();
};
export const label = (g, t, x, y, c, f, a = 'center') => { g.fillStyle = c; g.font = f; g.textAlign = a; g.fillText(t, x, y); };
export const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
export const radGrad = (g, x, y, r0, r1, stops) => { const gr = g.createRadialGradient(x, y, r0, x, y, r1); for (const [t, c] of stops) gr.addColorStop(t, c); return gr; };
export const linGrad = (g, x0, y0, x1, y1, stops) => { const gr = g.createLinearGradient(x0, y0, x1, y1); for (const [t, c] of stops) gr.addColorStop(t, c); return gr; };
export const seededRand = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
export const hashStr = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const onIdle = (fn, ms = 80) => (window.requestIdleCallback ?? ((f) => setTimeout(f, ms)))(fn);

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
  scanRange: { short: 'SCAN +40%' }, fuelEfficiency: { short: 'BURN -22%' },
  revealOuter: { short: 'OUTER LOCK' }, roverSpeed: { short: 'ROVER +25%' }, maxFuel: { short: 'MAX FUEL 120' },
});
