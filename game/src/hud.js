import { GAME_CONFIG } from './config.js';
import { estimateRouteFuel } from './flight.js';
import { computeCommendations, countWorldDiscoveries, getUpgradeLabels } from './log.js';
import { getRevealedSiteCount } from './scan.js';
import { getPlanetById } from './system.js';

export function createHudController(callbacks) {
  const el = {
    top: document.getElementById('hud-top'),
    bottom: document.getElementById('hud-bottom'),
    logPanel: document.getElementById('survey-log-panel'),
    titleOverlay: document.getElementById('title-overlay'),
    summaryOverlay: document.getElementById('summary-overlay'),
    modePill: document.getElementById('mode-pill'),
    fuelValue: document.getElementById('fuel-value'),
    fuelFill: document.getElementById('fuel-fill'),
    hullValue: document.getElementById('hull-value'),
    hullFill: document.getElementById('hull-fill'),
    samplesValue: document.getElementById('samples-value'),
    catalogValue: document.getElementById('catalog-value'),
    scoreValue: document.getElementById('score-value'),
    cyclesValue: document.getElementById('cycles-value'),
    upgradesStrip: document.getElementById('upgrades-strip'),
    logCountBadge: document.getElementById('log-count-badge'),
    logEntries: document.getElementById('log-entries'),
    targetName: document.getElementById('target-name'),
    targetMeta: document.getElementById('target-meta'),
    controlsHint: document.getElementById('controls-hint'),
    discoveryBanner: document.getElementById('discovery-banner'),
    bannerPlanet: document.getElementById('banner-planet'),
    bannerTitle: document.getElementById('banner-title'),
    bannerDesc: document.getElementById('banner-desc'),
    bannerReward: document.getElementById('banner-reward'),
    bannerPoints: document.getElementById('banner-points'),
    btnScan: document.getElementById('btn-scan'),
    btnLand: document.getElementById('btn-land'),
    btnMap: document.getElementById('btn-map'),
    btnAudio: document.getElementById('btn-audio'),
    btnLaunch: document.getElementById('btn-launch'),
    btnRestart: document.getElementById('btn-restart'),
    summaryKicker: document.getElementById('summary-kicker'),
    summaryHeading: document.getElementById('summary-heading'),
    summarySub: document.getElementById('summary-sub'),
    summaryScore: document.getElementById('summary-score'),
    summaryDiscoveries: document.getElementById('summary-discoveries'),
    summarySamples: document.getElementById('summary-samples'),
    summaryWorlds: document.getElementById('summary-worlds'),
    summaryCommendations: document.getElementById('summary-commendations'),
    summaryLogList: document.getElementById('summary-log-list'),
  };

  el.btnLaunch.addEventListener('click', () => callbacks.onLaunch?.());
  el.btnRestart.addEventListener('click', () => callbacks.onRestart?.());
  el.btnScan.addEventListener('click', () => callbacks.onScan?.());
  el.btnLand.addEventListener('click', () => callbacks.onPrimaryAction?.());
  el.btnMap.addEventListener('click', () => callbacks.onToggleMap?.());
  el.btnAudio.addEventListener('click', () => callbacks.onToggleAudio?.());
  el.logEntries.addEventListener('click', (e) => {
    const card = e.target.closest('.log-card[data-planet-id]');
    if (card?.dataset.planetId) callbacks.onSelectPlanet?.(card.dataset.planetId);
  });

  let renderedLogCount = -1;
  let renderedUpgradesKey = '';
  let renderedSummary = false;
  let lastFuelW = '';
  let lastHullW = '';
  let lastBannerKey = '';
  const txtCache = new Map();
  const setTxt = (node, val) => {
    const str = String(val);
    if (txtCache.get(node) !== str) {
      txtCache.set(node, str);
      node.textContent = str;
    }
  };

  function renderLogEntries(entries) {
    if (entries.length === 0) {
      el.logEntries.innerHTML = '<div class="log-empty">Sweep a planet with orbital sonar [Space] and land [E] to log surface anomalies.</div>';
      return;
    }
    el.logEntries.innerHTML = entries.slice(0, 8).map((entry, idx) =>
      `<div class="log-card ${idx === 0 ? 'latest' : ''}"${entry.planetId && entry.planetId !== 'deep-space' && entry.planetId !== 'comet-halcyon' ? ` data-planet-id="${entry.planetId}" title="Click to lock ${entry.planetName}"` : ''}><div class="log-card-top"><span class="log-planet">${entry.planetName}</span><span class="log-pts">+${entry.points} PTS</span></div><div class="log-title">${entry.title}</div><div class="log-note">${entry.note}</div>${entry.rewardBadge ? `<span class="log-reward">${entry.rewardBadge}</span>` : ''}</div>`
    ).join('');
  }

  function rankTitle(count, victory) {
    if (victory) return 'Master Astrogator';
    if (count >= 12) return 'Senior Cartographer';
    if (count >= 6) return 'Sector Surveyor';
    if (count >= 2) return 'Frontier Scout';
    return 'Astrolabe Apprentice';
  }

  return {
    reset() {
      renderedLogCount = -1;
      renderedUpgradesKey = '';
      renderedSummary = false;
      lastFuelW = '';
      lastHullW = '';
      lastBannerKey = '';
      txtCache.clear();
    },
    sync(state) {
      const { mode, ship, system, log, muted } = state;

      const showHud = mode !== 'title';
      el.top.classList.toggle('hidden', !showHud);
      el.bottom.classList.toggle('hidden', !showHud);
      el.logPanel.classList.toggle('hidden', !showHud);
      el.titleOverlay.classList.toggle('hidden', mode !== 'title');

      if (!showHud) {
        el.summaryOverlay.classList.add('hidden');
        el.discoveryBanner.classList.add('hidden');
        return;
      }

      const modeLabels = {
        flight: 'ORBITAL FLIGHT',
        surface: 'SURFACE ROVER',
        starmap: 'ASTROLABE MAP',
      };
      setTxt(el.modePill, state.paused ? 'PAUSED [P]' : (modeLabels[mode] ?? 'ORBITAL FLIGHT'));

      const fuelInt = Math.ceil(ship.fuel);
      const pct = Math.max(0, Math.min(100, (ship.fuel / ship.maxFuel) * 100));
      setTxt(el.fuelValue, `${fuelInt} / ${ship.maxFuel}`);
      const fuelW = `${pct.toFixed(1)}%`;
      if (fuelW !== lastFuelW) {
        lastFuelW = fuelW;
        el.fuelFill.style.width = fuelW;
      }
      el.fuelFill.classList.toggle('low', pct < 26);

      const hullInt = Math.ceil(ship.hull ?? 100);
      const hullPct = Math.max(0, Math.min(100, (hullInt / (ship.maxHull ?? 100)) * 100));
      if (el.hullValue && el.hullFill) {
        setTxt(el.hullValue, hullInt);
        const hullW = `${hullPct.toFixed(1)}%`;
        if (hullW !== lastHullW) {
          lastHullW = hullW;
          el.hullFill.style.width = hullW;
        }
        el.hullFill.classList.toggle('low', hullPct < 35);
      }

      const worldDiscCount = countWorldDiscoveries(system);
      setTxt(el.samplesValue, log.samples);
      setTxt(el.catalogValue, `${worldDiscCount} / ${log.totalTarget}`);
      setTxt(el.scoreValue, log.score);
      setTxt(el.cyclesValue, Math.floor(ship.cycles));
      setTxt(el.logCountBadge, `${log.entries.length} LOGS`);

      const upLabels = getUpgradeLabels(log);
      const upKey = upLabels.join('|');
      if (upKey !== renderedUpgradesKey) {
        renderedUpgradesKey = upKey;
        el.upgradesStrip.innerHTML = upLabels
          .map((lbl) => `<span class="upgrade-chip">${lbl}</span>`)
          .join('');
      }

      if (renderedLogCount !== log.entries.length) {
        renderedLogCount = log.entries.length;
        renderLogEntries(log.entries);
      }

      // Contextual action buttons
      el.btnScan.disabled = mode === 'starmap';
      setTxt(el.btnScan, mode === 'surface' ? 'PING [Space]' : 'SCAN [Space]');
      el.btnMap.classList.toggle('active', mode === 'starmap');
      setTxt(el.btnAudio, muted ? 'MUTED' : 'AUDIO');

      const orbiting = ship.orbitingPlanetId ? getPlanetById(system, ship.orbitingPlanetId) : null;
      const speed = Math.round(Math.hypot(ship.vx, ship.vy));
      if (mode === 'starmap') {
        el.btnLand.disabled = true;
        setTxt(el.btnLand, 'IN MAP VIEW');
      } else if (mode === 'surface') {
        el.btnLand.disabled = false;
        setTxt(el.btnLand, 'LIFT OFF [E]');
        const surfaceWorld = getPlanetById(system, state.surfacePlanetId);
        const done = surfaceWorld ? surfaceWorld.sites.filter((s) => s.collected).length : 0;
        setTxt(el.targetName, surfaceWorld ? surfaceWorld.name : 'Surface');
        setTxt(el.targetMeta, surfaceWorld
          ? `Hazard: ${surfaceWorld.hazardLabel} · Sites Logged: ${done}/${surfaceWorld.sites.length}`
          : '');
        setTxt(el.controlsHint, 'WASD / Click Drive · Space Ground Ping · E Lift Off · M Star Map');
      } else {
        const target = getPlanetById(system, ship.targetPlanetId) ?? system.planets[0];
        const hasFuelToLand = ship.fuel >= GAME_CONFIG.landingFuelCost;
        const canLand = Boolean(orbiting && getRevealedSiteCount(orbiting) > 0 && hasFuelToLand);
        const canDockRefuel = Boolean(!orbiting && ship.dockedAtOrrery && system.dock && !system.dock.resupplyUsed);
        const canDockConclude = Boolean(
          !orbiting && ship.dockedAtOrrery && system.dock?.resupplyUsed && worldDiscCount >= 6
        );

        if (orbiting) {
          const rev = getRevealedSiteCount(orbiting);
          el.btnLand.disabled = !canLand;
          setTxt(el.btnLand, canLand ? `LAND ${orbiting.name.toUpperCase()} [E]` : rev === 0 ? 'SCAN FIRST [Space]' : `LOW FUEL (<${GAME_CONFIG.landingFuelCost})`);
          const done = orbiting.sites.filter((s) => s.collected).length;
          setTxt(el.targetName, `${orbiting.name} (In Orbit)`);
          setTxt(el.targetMeta, `${orbiting.au.toFixed(1)} AU · Scanned: ${rev}/3 · Logged: ${done}/3 · VEL ${speed} m/s`);
        } else if (ship.dockedAtOrrery) {
          el.btnLand.disabled = !(canDockRefuel || canDockConclude);
          setTxt(el.btnLand, canDockRefuel ? 'REFUEL +35 [E]' : canDockConclude ? 'CONCLUDE [E]' : 'ORRERY DOCK');
          setTxt(el.targetName, 'Orrery Survey Dock');
          setTxt(el.targetMeta, canDockRefuel
            ? `One-time emergency resupply ready (+${system.dock.resupplyAmount} Fuel) · VEL ${speed} m/s`
            : `Supply bay spent · Lock a world on Map [M] · VEL ${speed} m/s`);
        } else {
          el.btnLand.disabled = true;
          setTxt(el.btnLand, 'LAND [E]');
          if (target) {
            const est = estimateRouteFuel(ship, target);
            const done = target.sites.filter((s) => s.collected).length;
            const tag = ship.scooping ? ' · SOLAR SCOOP' : ship.gravityAssist ? ' · SLINGSHOT' : '';
            setTxt(el.targetName, `${target.name}${tag}`);
            setTxt(el.targetMeta, `${target.au.toFixed(1)} AU · Est. Fuel: ${est} · Logged: ${done}/${target.sites.length} · VEL ${speed} m/s`);
          }
        }
        setTxt(el.controlsHint, 'W/↑ Thrust · A/D Turn · F Align · S Brake · Space Scan · E Land · M Map');
      }

      if (log.banner && log.banner.timer > 0) {
        el.discoveryBanner.classList.remove('hidden');
        const bKey = `${log.banner.planetName}|${log.banner.title}|${log.banner.points}`;
        if (bKey !== lastBannerKey) {
          lastBannerKey = bKey;
          setTxt(el.bannerPlanet, log.banner.planetName.toUpperCase());
          setTxt(el.bannerTitle, log.banner.title);
          setTxt(el.bannerDesc, log.banner.desc);
          setTxt(el.bannerReward, log.banner.rewardBadge);
          setTxt(el.bannerPoints, `+${log.banner.points} PTS`);
        }
      } else {
        el.discoveryBanner.classList.add('hidden');
        lastBannerKey = '';
      }

      // End debrief overlay
      if (log.ended) {
        el.summaryOverlay.classList.remove('hidden');
        if (!renderedSummary) {
          renderedSummary = true;
          el.summaryKicker.textContent = log.victory ? 'FULL SYSTEM CATALOGUED' : 'EXPEDITION CONCLUDED';
          el.summaryHeading.textContent = rankTitle(worldDiscCount, log.victory);
          el.summarySub.textContent = log.endReason;
          el.summaryScore.textContent = String(log.score);
          el.summaryDiscoveries.textContent = `${worldDiscCount} / ${log.totalTarget}`;
          el.summarySamples.textContent = String(log.samples);
          el.summaryWorlds.textContent = `${log.completedWorldIds.size} / ${system.planets.length}`;
          if (el.summaryCommendations) {
            el.summaryCommendations.innerHTML = computeCommendations(log, system, state.hazardField).map((m) => `<span class="commend-badge">${m}</span>`).join('');
          }
          el.summaryLogList.innerHTML = log.entries.map((entry) =>
            `<div class="log-card"><div class="log-card-top"><span class="log-planet">${entry.planetName}</span><span class="log-pts">+${entry.points}</span></div><div class="log-title">${entry.title}</div></div>`
          ).join('');
        }
      } else {
        el.summaryOverlay.classList.add('hidden');
        renderedSummary = false;
      }
    },
  };
}
