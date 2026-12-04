export const STAR_DEF = Object.freeze({
  name: 'Helios-Vesper', subtitle: 'K2 Orange Subgiant', x: 0, y: 0, radius: 112,
  coreColor: '#fff2c4', midColor: '#f5b041', glowColor: 'rgba(240, 152, 56, 0.36)',
});

export const ORRERY_DOCK_DEF = Object.freeze({
  id: 'orrery-dock', name: 'Orrery Dock', x: 255, y: -120, radius: 34, dockRadius: 78, resupplyAmount: 35,
});

export const PLANET_SPECS = Object.freeze([
  {
    id: 'cinderwake', name: 'Cinderwake', au: 1.0, orbitRadius: 480, angle: 3.35, radius: 52, gravityMass: 0.9,
    biome: 'basalt', hazardLabel: 'Magma Fissures', hazardPower: 1.0,
    colors: ['#331b1a', '#7c2f24', '#e07a47', '#ffb26b'], atmosphere: 'rgba(240, 122, 64, 0.34)',
    hasRings: false, initiallyHidden: false,
    description: 'Tidally scorched basalt crust split by glowing thermal rifts.',
    sites: [
      { id: 'cinder-catalyst', title: 'Thermal Catalyst Vent', kind: 'Fuel Reserve', note: 'Superheated methane condensate harvested straight into reserve tanks.', nx: 0.28, ny: 0.34, points: 180, samples: 2, reward: { type: 'fuel', amount: 25, badge: '+25 FUEL' } },
      { id: 'cinder-glass', title: 'Magma Glass Core', kind: 'Geological Specimen', note: 'Vitrified obsidian cylinder preserving ancient solar flare magnetism.', nx: 0.72, ny: 0.3, points: 200, samples: 3, reward: null },
      { id: 'cinder-slag', title: 'Solar Slag Vein', kind: 'Tread Alloy', note: 'Dense refractory alloy reinforcing Compass-4 wheel torque on rough crust.', nx: 0.56, ny: 0.74, points: 210, samples: 2, reward: { type: 'upgrade', key: 'roverSpeed', badge: 'ROVER +25% SPEED' } },
    ],
  },
  {
    id: 'verdant-silt', name: 'Verdant Silt', au: 1.6, orbitRadius: 720, angle: 0.52, radius: 60, gravityMass: 1.05,
    biome: 'marsh', hazardLabel: 'Alkaline Mist & Tide Pools', hazardPower: 1.15,
    colors: ['#102a2e', '#1f615d', '#4fd1c5', '#a6efe3'], atmosphere: 'rgba(79, 209, 197, 0.34)',
    hasRings: false, initiallyHidden: false,
    description: 'Bioluminescent tidal flats veiled in jade vapor and spore mats.',
    sites: [
      { id: 'silt-biofuel', title: 'Exo-Algae Biofuel Bloom', kind: 'Bio-Refinery', note: 'Dense lipid mats refined onboard into clean high-impulse propellant.', nx: 0.25, ny: 0.65, points: 210, samples: 3, reward: { type: 'fuel', amount: 35, badge: '+35 FUEL' } },
      { id: 'silt-lens', title: 'Deep-Range Quartz Lens', kind: 'Optic Relic', note: 'Polished crystalline dome boosting orbital sonar scan range by 40%.', nx: 0.68, ny: 0.26, points: 240, samples: 2, reward: { type: 'upgrade', key: 'scanRange', badge: '+40% SCAN RADIUS' } },
      { id: 'silt-spore', title: 'Sunken Reef Spore', kind: 'Xenobiology', note: 'Calcified polyp colony humming with rhythmic circadian luminescence.', nx: 0.75, ny: 0.72, points: 220, samples: 4, reward: null },
    ],
  },
  {
    id: 'ochre-crown', name: 'Ochre Crown', au: 2.2, orbitRadius: 1030, angle: -1.18, radius: 68, gravityMass: 1.25,
    biome: 'canyon', hazardLabel: 'Dust Squalls', hazardPower: 1.35,
    colors: ['#3b2416', '#9a542d', '#e59a4c', '#f7d192'], atmosphere: 'rgba(240, 185, 91, 0.32)',
    hasRings: true, ringColors: ['rgba(240, 185, 91, 0.56)', 'rgba(224, 122, 71, 0.3)'], initiallyHidden: false,
    description: 'Gilded sandstone plateau encircled by twin silicate ring arcs.',
    sites: [
      { id: 'ochre-fossil', title: 'Strata Amber Fossil', kind: 'Paleo Record', note: 'Winged seed pods locked inside translucent iron-stained resin.', nx: 0.26, ny: 0.32, points: 250, samples: 4, reward: null },
      { id: 'ochre-beacon', title: 'Resonance Survey Beacon', kind: 'Cartography Array', note: 'Restored relay locks onto the faint signal at the system frontier.', nx: 0.74, ny: 0.42, points: 280, samples: 3, reward: { type: 'upgrade', key: 'revealOuter', badge: 'REVEALS HOLLOW DRIFT' } },
      { id: 'ochre-cache', title: 'Canyon Fuel Cache', kind: 'Survey Drop', note: 'Intact pressurized hydrazine drum buried by an earlier scout probe.', nx: 0.48, ny: 0.78, points: 230, samples: 2, reward: { type: 'fuel', amount: 30, badge: '+30 FUEL' } },
    ],
  },
  {
    id: 'glacis-nine', name: 'Glacis Nine', au: 2.9, orbitRadius: 1360, angle: 1.48, radius: 64, gravityMass: 1.3,
    biome: 'glacier', hazardLabel: 'Cryo Geysers & Crevasses', hazardPower: 1.5,
    colors: ['#102242', '#265896', '#67b7f5', '#dcf2ff'], atmosphere: 'rgba(103, 183, 245, 0.36)',
    hasRings: false, initiallyHidden: false,
    description: 'Fractured cobalt ice shelf illuminated by shimmering polar auroras.',
    sites: [
      { id: 'glacis-cryo', title: 'Cryo-Thruster Tuning', kind: 'Propulsion Mod', note: 'Supercooled nozzle manifold cuts orbital thruster fuel burn by 22%.', nx: 0.32, ny: 0.34, points: 310, samples: 3, reward: { type: 'upgrade', key: 'fuelEfficiency', badge: '-22% FUEL BURN' } },
      { id: 'glacis-echo', title: 'Sub-Ice Leviathan Echo', kind: 'Acoustic Anomaly', note: 'Low-frequency hydrophone chorus recorded beneath four miles of shelf.', nx: 0.74, ny: 0.68, points: 290, samples: 5, reward: null },
      { id: 'glacis-brine', title: 'Thermal Brine Pocket', kind: 'Deuterium Well', note: 'Warm geothermal pocket yielding purified fusion reaction mass.', nx: 0.24, ny: 0.72, points: 260, samples: 3, reward: { type: 'fuel', amount: 30, badge: '+30 FUEL' } },
    ],
  },
  {
    id: 'vesper-spire', name: 'Vesper Spire', au: 3.7, orbitRadius: 1710, angle: -2.05, radius: 58, gravityMass: 1.45,
    biome: 'obsidian', hazardLabel: 'Ion Arc Storms', hazardPower: 1.7,
    colors: ['#1f163b', '#4f3587', '#9672f2', '#dfcfff'], atmosphere: 'rgba(167, 139, 250, 0.38)',
    hasRings: false, initiallyHidden: false,
    description: 'Jagged basalt spires crackling with violet electrostatic discharges.',
    sites: [
      { id: 'vesper-shard', title: 'Precursor Astrolabe Shard', kind: 'Star Instrument', note: 'Etched brass-and-quartz gimbal mapping six nearby star corridors.', nx: 0.24, ny: 0.3, points: 350, samples: 5, reward: null },
      { id: 'vesper-siphon', title: 'Quantum Fuel Siphon', kind: 'Tank Expansion', note: 'Magnetic containment cell adds +20 max fuel capacity and tops off +45.', nx: 0.72, ny: 0.34, points: 370, samples: 4, reward: { type: 'fuelAndMax', fuel: 45, maxBonus: 20, badge: '+45 FUEL · +20 CAP' } },
      { id: 'vesper-monolith', title: 'Harmonic Monolith', kind: 'Resonance Pillar', note: 'Tall obsidian needle singing cleanly in G-minor under radar sweep.', nx: 0.52, ny: 0.76, points: 340, samples: 5, reward: null },
    ],
  },
  {
    id: 'hollow-drift', name: 'The Hollow Drift', au: 4.4, orbitRadius: 2060, angle: 0.16, radius: 72, gravityMass: 1.55,
    biome: 'relic', hazardLabel: 'Gravity Shear Eddies', hazardPower: 1.85,
    colors: ['#192130', '#3d516e', '#d6a453', '#fff0c7'], atmosphere: 'rgba(240, 185, 91, 0.34)',
    hasRings: true, ringColors: ['rgba(167, 139, 250, 0.5)', 'rgba(240, 185, 91, 0.45)'], initiallyHidden: true,
    description: 'Shattered megastructure halo orbiting in silence at the outer frontier.',
    sites: [
      { id: 'hollow-choir', title: 'Choir of the Cartographers', kind: 'Relic Core', note: 'Suspended brass rings projecting star coordinates of a vanished fleet.', nx: 0.28, ny: 0.3, points: 420, samples: 6, reward: null },
      { id: 'hollow-archive', title: 'Starlight Archive Core', kind: 'Data Vault', note: 'Prism memory matrix packed with millennia of stellar drift charts.', nx: 0.74, ny: 0.36, points: 460, samples: 7, reward: null },
      { id: 'hollow-chrono', title: 'Astral Chrono-Dial', kind: 'Navigation Crown', note: 'Final keystone artifact completing the Helios-Vesper grand survey.', nx: 0.5, ny: 0.74, points: 500, samples: 8, reward: { type: 'fuel', amount: 25, badge: '+25 FUEL' } },
    ],
  },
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
