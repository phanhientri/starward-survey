import { estimateRouteFuel } from './flight.js';
import { computeCommendations, getUpgradeLabels } from './log.js';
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

  let renderedLogCount = -1;
  let renderedUpgradesKey = '';
  let renderedSummary = false;

  function renderLogEntries(entries) {
    if (entries.length === 0) {
      el.logEntries.innerHTML =
        '<div class="log-empty">Sweep a planet with orbital sonar [Space] and land [E] to log surface anomalies.</div>';
      return;
    }

    el.logEntries.innerHTML = entries
      .slice(0, 8)
      .map(
        (entry, idx) => `
      <div class="log-card ${idx === 0 ? 'latest' : ''}">
        <div class="log-card-top">
          <span class="log-planet">${entry.planetName}</span>
          <span class="log-pts">+${entry.points} PTS</span>
        </div>
        <div class="log-title">${entry.title}</div>
        <div class="log-note">${entry.note}</div>
        ${entry.rewardBadge ? `<span class="log-reward">${entry.rewardBadge}</span>` : ''}
      </div>`
      )
      .join('');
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
      el.modePill.textContent = modeLabels[mode] ?? 'ORBITAL FLIGHT';

      const fuelInt = Math.ceil(ship.fuel);
      const pct = Math.max(0, Math.min(100, (ship.fuel / ship.maxFuel) * 100));
      el.fuelValue.textContent = `${fuelInt} / ${ship.maxFuel}`;
      el.fuelFill.style.width = `${pct.toFixed(1)}%`;
      el.fuelFill.classList.toggle('low', pct < 26);

      const hullInt = Math.ceil(ship.hull ?? 100);
      const hullPct = Math.max(0, Math.min(100, (hullInt / (ship.maxHull ?? 100)) * 100));
      if (el.hullValue && el.hullFill) {
        el.hullValue.textContent = `${hullInt}`;
        el.hullFill.style.width = `${hullPct.toFixed(1)}%`;
        el.hullFill.classList.toggle('low', hullPct < 35);
      }

      const worldDiscCount = system.planets.reduce(
        (sum, pl) => sum + pl.sites.filter((st) => st.collected).length,
        0
      );
      el.samplesValue.textContent = String(log.samples);
      el.catalogValue.textContent = `${worldDiscCount} / ${log.totalTarget}`;
      el.scoreValue.textContent = String(log.score);
      el.cyclesValue.textContent = String(Math.floor(ship.cycles));
      el.logCountBadge.textContent = `${log.entries.length} LOGS`;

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
      el.btnScan.textContent = mode === 'surface' ? 'PING [Space]' : 'SCAN [Space]';
      el.btnMap.classList.toggle('active', mode === 'starmap');
      el.btnAudio.textContent = muted ? 'MUTED' : 'AUDIO';

      const orbiting = ship.orbitingPlanetId ? getPlanetById(system, ship.orbitingPlanetId) : null;
      const speed = Math.round(Math.hypot(ship.vx, ship.vy));
      if (mode === 'starmap') {
        el.btnLand.disabled = true;
        el.btnLand.textContent = 'IN MAP VIEW';
      } else if (mode === 'surface') {
        el.btnLand.disabled = false;
        el.btnLand.textContent = 'LIFT OFF [E]';
        const surfaceWorld = getPlanetById(system, state.surfacePlanetId);
        const done = surfaceWorld ? surfaceWorld.sites.filter((s) => s.collected).length : 0;
        el.targetName.textContent = surfaceWorld ? surfaceWorld.name : 'Surface';
        el.targetMeta.textContent = surfaceWorld
          ? `Hazard: ${surfaceWorld.hazardLabel} · Sites Logged: ${done}/${surfaceWorld.sites.length}`
          : '';
        el.controlsHint.textContent = 'WASD / Click Drive · Space Ground Ping · E Lift Off · M Star Map';
      } else {
        const target = getPlanetById(system, ship.targetPlanetId) ?? system.planets[0];
        const canLand = Boolean(orbiting && getRevealedSiteCount(orbiting) > 0);
        const canDockRefuel = Boolean(!orbiting && ship.dockedAtOrrery && system.dock && !system.dock.resupplyUsed);
        const canDockConclude = Boolean(
          !orbiting && ship.dockedAtOrrery && system.dock?.resupplyUsed && log.entries.length >= 6
        );

        if (orbiting) {
          el.btnLand.disabled = !canLand;
          el.btnLand.textContent = canLand ? `LAND ${orbiting.name.toUpperCase()} [E]` : 'SCAN FIRST [Space]';
          const done = orbiting.sites.filter((s) => s.collected).length;
          const rev = getRevealedSiteCount(orbiting);
          el.targetName.textContent = `${orbiting.name} (In Orbit)`;
          el.targetMeta.textContent = `${orbiting.au.toFixed(1)} AU · Scanned: ${rev}/3 · Logged: ${done}/3 · VEL ${speed} m/s`;
        } else if (ship.dockedAtOrrery) {
          el.btnLand.disabled = !(canDockRefuel || canDockConclude);
          el.btnLand.textContent = canDockRefuel
            ? 'REFUEL +35 [E]'
            : canDockConclude
              ? 'CONCLUDE [E]'
              : 'ORRERY DOCK';
          el.targetName.textContent = 'Orrery Survey Dock';
          el.targetMeta.textContent = canDockRefuel
            ? `One-time emergency resupply ready (+${system.dock.resupplyAmount} Fuel) · VEL ${speed} m/s`
            : `Supply bay spent · Lock a world on Map [M] · VEL ${speed} m/s`;
        } else {
          el.btnLand.disabled = true;
          el.btnLand.textContent = 'LAND [E]';
          if (target) {
            const est = estimateRouteFuel(ship, target);
            const done = target.sites.filter((s) => s.collected).length;
            const tag = ship.scooping ? ' · SOLAR SCOOP' : ship.gravityAssist ? ' · SLINGSHOT' : '';
            el.targetName.textContent = `${target.name}${tag}`;
            el.targetMeta.textContent = `${target.au.toFixed(1)} AU · Est. Fuel: ${est} · Logged: ${done}/${target.sites.length} · VEL ${speed} m/s`;
          }
        }
        el.controlsHint.textContent = 'W/↑ Thrust · A/D Turn · F Align · S Brake · Space Scan · E Land · M Map';
      }

      // Celebratory discovery banner
      if (log.banner && log.banner.timer > 0) {
        el.discoveryBanner.classList.remove('hidden');
        el.bannerPlanet.textContent = log.banner.planetName.toUpperCase();
        el.bannerTitle.textContent = log.banner.title;
        el.bannerDesc.textContent = log.banner.desc;
        el.bannerReward.textContent = log.banner.rewardBadge;
        el.bannerPoints.textContent = `+${log.banner.points} PTS`;
      } else {
        el.discoveryBanner.classList.add('hidden');
      }

      // End debrief overlay
      if (log.ended) {
        el.summaryOverlay.classList.remove('hidden');
        if (!renderedSummary) {
          renderedSummary = true;
          el.summaryKicker.textContent = log.victory ? 'FULL SYSTEM CATALOGUED' : 'EXPEDITION CONCLUDED';
          el.summaryHeading.textContent = rankTitle(log.entries.length, log.victory);
          el.summarySub.textContent = log.endReason;
          el.summaryScore.textContent = String(log.score);
          el.summaryDiscoveries.textContent = `${log.entries.length} / ${log.totalTarget}`;
          el.summarySamples.textContent = String(log.samples);
          el.summaryWorlds.textContent = `${log.completedWorldIds.size} / ${system.planets.length}`;
          if (el.summaryCommendations) {
            const medals = computeCommendations(log, system, state.hazardField);
            el.summaryCommendations.innerHTML = medals
              .map((m) => `<span class="commend-badge">${m}</span>`)
              .join('');
          }
          el.summaryLogList.innerHTML = log.entries
            .map(
              (entry) => `
            <div class="log-card">
              <div class="log-card-top">
                <span class="log-planet">${entry.planetName}</span>
                <span class="log-pts">+${entry.points}</span>
              </div>
              <div class="log-title">${entry.title}</div>
            </div>`
            )
            .join('');
        }
      } else {
        el.summaryOverlay.classList.add('hidden');
        renderedSummary = false;
      }
    },
  };
}
