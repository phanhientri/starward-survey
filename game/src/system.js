export const STAR_DEF = Object.freeze({ name: 'Helios-Vesper', subtitle: 'K2 Orange Subgiant', x: 0, y: 0, radius: 112, coreColor: '#fff2c4', midColor: '#f5b041', glowColor: 'rgba(240, 152, 56, 0.36)' });
export const ORRERY_DOCK_DEF = Object.freeze({ id: 'orrery-dock', name: 'Orrery Dock', x: 255, y: -120, radius: 34, dockRadius: 78, resupplyAmount: 35 });

const site = (id, title, kind, note, nx, ny, points, samples, reward = null) => ({ id, title, kind, note, nx, ny, points, samples, reward });
const world = (id, name, au, orbitRadius, angle, radius, gravityMass, biome, hazardLabel, hazardPower, colors, atmosphere, description, sites, extra) => ({ id, name, au, orbitRadius, angle, radius, gravityMass, biome, hazardLabel, hazardPower, colors, atmosphere, hasRings: false, initiallyHidden: false, description, sites, ...extra });

export const PLANET_SPECS = Object.freeze([
  world('cinderwake', 'Cinderwake', 1.0, 480, 3.35, 52, 0.9, 'basalt', 'Magma Fissures', 1.0, ['#331b1a', '#7c2f24', '#e07a47', '#ffb26b'], 'rgba(240, 122, 64, 0.34)', 'Tidally scorched basalt crust split by glowing thermal rifts.', [
    site('cinder-catalyst', 'Thermal Catalyst Vent', 'Fuel Reserve', 'Superheated methane condensate harvested straight into reserve tanks.', 0.28, 0.34, 180, 2, { type: 'fuel', amount: 25, badge: '+25 FUEL' }),
    site('cinder-glass', 'Magma Glass Core', 'Geological Specimen', 'Vitrified obsidian cylinder preserving ancient solar flare magnetism.', 0.72, 0.3, 200, 3),
    site('cinder-slag', 'Solar Slag Vein', 'Tread Alloy', 'Dense refractory alloy reinforcing Compass-4 wheel torque on rough crust.', 0.56, 0.74, 210, 2, { type: 'upgrade', key: 'roverSpeed', badge: 'ROVER +25% SPEED' }),
  ]),
  world('verdant-silt', 'Verdant Silt', 1.6, 720, 0.52, 60, 1.05, 'marsh', 'Alkaline Mist & Tide Pools', 1.15, ['#102a2e', '#1f615d', '#4fd1c5', '#a6efe3'], 'rgba(79, 209, 197, 0.34)', 'Bioluminescent tidal flats veiled in jade vapor and spore mats.', [
    site('silt-biofuel', 'Exo-Algae Biofuel Bloom', 'Bio-Refinery', 'Dense lipid mats refined onboard into clean high-impulse propellant.', 0.25, 0.65, 210, 3, { type: 'fuel', amount: 35, badge: '+35 FUEL' }),
    site('silt-lens', 'Deep-Range Quartz Lens', 'Optic Relic', 'Polished crystalline dome boosting orbital sonar scan range by 40%.', 0.68, 0.26, 240, 2, { type: 'upgrade', key: 'scanRange', badge: '+40% SCAN RADIUS' }),
    site('silt-spore', 'Sunken Reef Spore', 'Xenobiology', 'Calcified polyp colony humming with rhythmic circadian luminescence.', 0.75, 0.72, 220, 4),
  ]),
  world('ochre-crown', 'Ochre Crown', 2.2, 1030, -1.18, 68, 1.25, 'canyon', 'Dust Squalls', 1.35, ['#3b2416', '#9a542d', '#e59a4c', '#f7d192'], 'rgba(240, 185, 91, 0.32)', 'Gilded sandstone plateau encircled by twin silicate ring arcs.', [
    site('ochre-fossil', 'Strata Amber Fossil', 'Paleo Record', 'Winged seed pods locked inside translucent iron-stained resin.', 0.26, 0.32, 250, 4),
    site('ochre-beacon', 'Resonance Survey Beacon', 'Cartography Array', 'Restored relay locks onto the faint signal at the system frontier.', 0.74, 0.42, 280, 3, { type: 'upgrade', key: 'revealOuter', badge: 'REVEALS HOLLOW DRIFT' }),
    site('ochre-cache', 'Canyon Fuel Cache', 'Survey Drop', 'Intact pressurized hydrazine drum buried by an earlier scout probe.', 0.48, 0.78, 230, 2, { type: 'fuel', amount: 30, badge: '+30 FUEL' }),
  ], { hasRings: true, ringColors: ['rgba(240, 185, 91, 0.56)', 'rgba(224, 122, 71, 0.3)'] }),
  world('glacis-nine', 'Glacis Nine', 2.9, 1360, 1.48, 64, 1.3, 'glacier', 'Cryo Geysers & Crevasses', 1.5, ['#102242', '#265896', '#67b7f5', '#dcf2ff'], 'rgba(103, 183, 245, 0.36)', 'Fractured cobalt ice shelf illuminated by shimmering polar auroras.', [
    site('glacis-cryo', 'Cryo-Thruster Tuning', 'Propulsion Mod', 'Supercooled nozzle manifold cuts orbital thruster fuel burn by 22%.', 0.32, 0.34, 310, 3, { type: 'upgrade', key: 'fuelEfficiency', badge: '-22% FUEL BURN' }),
    site('glacis-echo', 'Sub-Ice Leviathan Echo', 'Acoustic Anomaly', 'Low-frequency hydrophone chorus recorded beneath four miles of shelf.', 0.74, 0.68, 290, 5),
    site('glacis-brine', 'Thermal Brine Pocket', 'Deuterium Well', 'Warm geothermal pocket yielding purified fusion reaction mass.', 0.24, 0.72, 260, 3, { type: 'fuel', amount: 30, badge: '+30 FUEL' }),
  ]),
  world('vesper-spire', 'Vesper Spire', 3.7, 1710, -2.05, 58, 1.45, 'obsidian', 'Ion Arc Storms', 1.7, ['#1f163b', '#4f3587', '#9672f2', '#dfcfff'], 'rgba(167, 139, 250, 0.38)', 'Jagged basalt spires crackling with violet electrostatic discharges.', [
    site('vesper-shard', 'Precursor Astrolabe Shard', 'Star Instrument', 'Etched brass-and-quartz gimbal mapping six nearby star corridors.', 0.24, 0.3, 350, 5),
    site('vesper-siphon', 'Quantum Fuel Siphon', 'Tank Expansion', 'Magnetic containment cell adds +20 max fuel capacity and tops off +45.', 0.72, 0.34, 370, 4, { type: 'fuelAndMax', fuel: 45, maxBonus: 20, badge: '+45 FUEL · +20 CAP' }),
    site('vesper-monolith', 'Harmonic Monolith', 'Resonance Pillar', 'Tall obsidian needle singing cleanly in G-minor under radar sweep.', 0.52, 0.76, 340, 5),
  ]),
  world('hollow-drift', 'The Hollow Drift', 4.4, 2060, 0.16, 72, 1.55, 'relic', 'Gravity Shear Eddies', 1.85, ['#192130', '#3d516e', '#d6a453', '#fff0c7'], 'rgba(240, 185, 91, 0.34)', 'Shattered megastructure halo orbiting in silence at the outer frontier.', [
    site('hollow-choir', 'Choir of the Cartographers', 'Relic Core', 'Suspended brass rings projecting star coordinates of a vanished fleet.', 0.28, 0.3, 420, 6),
    site('hollow-archive', 'Starlight Archive Core', 'Data Vault', 'Prism memory matrix packed with millennia of stellar drift charts.', 0.74, 0.36, 460, 7),
    site('hollow-chrono', 'Astral Chrono-Dial', 'Navigation Crown', 'Final keystone artifact completing the Helios-Vesper grand survey.', 0.5, 0.74, 500, 8, { type: 'fuel', amount: 25, badge: '+25 FUEL' }),
  ], { hasRings: true, ringColors: ['rgba(167, 139, 250, 0.5)', 'rgba(240, 185, 91, 0.45)'], initiallyHidden: true }),
]);

export function createSystemState() {
  const planets = PLANET_SPECS.map((spec) => ({
    ...spec, x: Math.cos(spec.angle) * spec.orbitRadius, y: Math.sin(spec.angle) * spec.orbitRadius, signalVisible: !spec.initiallyHidden, scanned: false, visited: false,
    sites: spec.sites.map((site) => ({ ...site, revealed: false, collected: false })),
  }));
  return { star: { ...STAR_DEF }, dock: { ...ORRERY_DOCK_DEF, resupplyUsed: false }, planets, visitedRoute: [] };
}

export function getPlanetById(system, id) { return system.planets.find((p) => p.id === id) ?? null; }
export function getTotalDiscoveryCount(system) { return system.planets.reduce((s, p) => s + p.sites.length, 0); }
export function findNextSurveyTarget(ship, system, excludeId = null) {
  let best = null, bestD = Infinity;
  for (const p of system.planets) {
    if (!p.signalVisible || p.id === excludeId || !p.sites.some((s) => !s.collected)) continue;
    const d = Math.hypot(p.x - ship.x, p.y - ship.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}
