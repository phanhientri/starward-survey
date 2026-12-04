import { GAME_CONFIG, clamp, doneCount } from './config.js';
import { estimateRouteFuel } from './flight.js';
import { computeCommendations, countWorldDiscoveries, getUpgradeLabels } from './log.js';
import { getRevealedSiteCount } from './scan.js';
import { getPlanetById } from './system.js';

const C = GAME_CONFIG, $ = (id) => document.getElementById(id);

export function createHudController(callbacks) {
  const el = { launchHint: document.querySelector('.launch-hint'), targetTelemetry: document.querySelector('.target-telemetry') };
  for (const id of 'hud-top hud-bottom survey-log-panel title-overlay summary-overlay mode-pill fuel-value fuel-fill hull-value hull-fill samples-value catalog-value score-value cycles-value upgrades-strip log-count-badge log-progress-fill log-entries target-name target-meta controls-hint discovery-banner banner-planet banner-title banner-desc banner-reward banner-points btn-scan btn-land btn-map btn-audio btn-launch btn-restart summary-kicker summary-heading summary-sub summary-score summary-discoveries summary-samples summary-worlds summary-commendations summary-log-list'.split(' ')) {
    el[id.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = $(id);
  }

  for (const [k, cb] of [['btnLaunch', 'onLaunch'], ['btnRestart', 'onRestart'], ['btnScan', 'onScan'], ['btnLand', 'onPrimaryAction'], ['btnMap', 'onToggleMap'], ['btnAudio', 'onToggleAudio']]) {
    el[k].addEventListener('click', () => { el[k].blur(); callbacks[cb]?.(); });
  }
  el.logEntries.addEventListener('click', (e) => {
    const card = e.target.closest('.log-card[data-planet-id]');
    if (card?.dataset.planetId) callbacks.onSelectPlanet?.(card.dataset.planetId);
  });
  el.discoveryBanner.title = 'Click to dismiss';
  el.discoveryBanner.addEventListener('click', () => callbacks.onDismissBanner?.());
  if (el.targetTelemetry) {
    el.targetTelemetry.title = 'Click to open Astrolabe Map [M]';
    el.targetTelemetry.addEventListener('click', () => callbacks.onToggleMap?.());
  }

  let renderedLogCount = -1, renderedUpgradesKey = '', renderedSummary = false, lastBannerKey = '', lastScore = 0, lastDisc = 0;
  const txtCache = new Map(), barCache = new Map();
  const popEl = (node) => { if (!node) return; node.classList.remove('stat-pop'); void node.offsetWidth; node.classList.add('stat-pop'); };
  const setTxt = (node, val) => { const s = String(val); if (txtCache.get(node) !== s) { txtCache.set(node, s); node.textContent = s; } };
  const setBar = (node, pct, lowThresh = -1) => {
    if (!node) return;
    const w = `${clamp(pct, 0, 100).toFixed(1)}%`;
    if (barCache.get(node) !== w) { barCache.set(node, w); node.style.width = w; }
    if (lowThresh >= 0) node.classList.toggle('low', pct < lowThresh);
  };

  function renderLogEntries(entries) {
    if (entries.length === 0) {
      el.logEntries.innerHTML = '<div class="log-empty">Sweep a planet with orbital sonar [Space] and land [E] to log surface anomalies.</div>';
      return;
    }
    el.logEntries.innerHTML = entries.slice(0, 8).map((entry, idx) =>
      `<div class="log-card ${idx === 0 ? 'latest' : ''}"${entry.planetId && entry.planetId !== 'deep-space' && entry.planetId !== 'comet-halcyon' ? ` data-planet-id="${entry.planetId}" title="Click to lock ${entry.planetName}"` : ''}><div class="log-card-top"><span class="log-planet">${entry.planetName}</span><span class="log-pts">+${entry.points} PTS</span></div><div class="log-title">${entry.title}</div><div class="log-note">${entry.note}</div>${entry.rewardBadge ? `<span class="log-reward">${entry.rewardBadge}</span>` : ''}</div>`
    ).join('');
    el.logEntries.scrollTop = 0;
  }

  function rankTitle(count, victory) {
    if (victory) return 'Master Astrogator';
    if (count >= 12) return 'Senior Cartographer';
    if (count >= 6) return 'Sector Surveyor';
    if (count >= 2) return 'Frontier Scout';
    return 'Astrolabe Apprentice';
  }

  return {
    reset() { renderedLogCount = -1; renderedUpgradesKey = ''; renderedSummary = false; lastBannerKey = ''; lastScore = 0; lastDisc = 0; txtCache.clear(); barCache.clear(); },
    sync(state) {
      const { mode, ship, system, log, muted } = state, showHud = mode !== 'title';
      el.hudTop.classList.toggle('hidden', !showHud); el.hudBottom.classList.toggle('hidden', !showHud); el.surveyLogPanel.classList.toggle('hidden', !showHud); el.titleOverlay.classList.toggle('hidden', mode !== 'title');
      if (!showHud) {
        el.summaryOverlay.classList.add('hidden'); el.discoveryBanner.classList.add('hidden');
        if (el.launchHint) setTxt(el.launchHint, `Keyboard & Mouse · Press Enter or Click to Begin${state.bestScore > 0 ? ` · Best: ${state.bestScore} PTS` : ''}`);
        return;
      }
      const modeLabels = { flight: 'ORBITAL FLIGHT', surface: 'SURFACE ROVER', starmap: 'ASTROLABE MAP' };
      setTxt(el.modePill, state.paused ? 'PAUSED [P]' : (modeLabels[mode] ?? 'ORBITAL FLIGHT'));
      el.modePill.style.color = state.paused ? '#ffd98e' : '';
      const fuelInt = Math.ceil(ship.fuel), hullInt = Math.ceil(ship.hull ?? 100), worldDiscCount = countWorldDiscoveries(system);
      setTxt(el.fuelValue, `${fuelInt} / ${ship.maxFuel}`);
      setBar(el.fuelFill, (ship.fuel / ship.maxFuel) * 100, 26);
      if (el.hullValue) { setTxt(el.hullValue, hullInt); setBar(el.hullFill, (hullInt / (ship.maxHull ?? 100)) * 100, 35); }
      setTxt(el.samplesValue, log.samples); setTxt(el.catalogValue, `${worldDiscCount} / ${log.totalTarget}`);
      setTxt(el.scoreValue, log.score); setTxt(el.cyclesValue, Math.floor(ship.cycles)); setTxt(el.logCountBadge, `${log.entries.length} LOGS`);
      if (log.score > lastScore) popEl(el.scoreValue);
      if (worldDiscCount > lastDisc) popEl(el.catalogValue);
      lastScore = log.score; lastDisc = worldDiscCount;
      setBar(el.logProgressFill, (worldDiscCount / (log.totalTarget || 18)) * 100);
      const upLabels = getUpgradeLabels(log), upKey = upLabels.join('|');
      if (upKey !== renderedUpgradesKey) { renderedUpgradesKey = upKey; el.upgradesStrip.innerHTML = upLabels.map((lbl) => `<span class="upgrade-chip">${lbl}</span>`).join(''); }
      if (renderedLogCount !== log.entries.length) { renderedLogCount = log.entries.length; renderLogEntries(log.entries); }

      const orbiting = ship.orbitingPlanetId ? getPlanetById(system, ship.orbitingPlanetId) : null, speed = Math.round(Math.hypot(ship.vx, ship.vy));
      el.btnScan.disabled = mode === 'starmap';
      setTxt(el.btnScan, mode === 'surface' ? 'PING [Space]' : 'SCAN [Space]');
      el.btnScan.classList.toggle('active', mode === 'flight' && Boolean(orbiting && getRevealedSiteCount(orbiting) === 0 && ship.fuel >= C.scanFuelCost));
      el.btnMap.classList.toggle('active', mode === 'starmap');
      el.btnMap.setAttribute('aria-pressed', String(mode === 'starmap'));
      el.btnAudio.setAttribute('aria-pressed', String(muted));
      setTxt(el.btnAudio, muted ? 'MUTED' : 'AUDIO');
      if (mode === 'starmap') {
        el.btnLand.disabled = true; el.btnLand.classList.remove('active'); setTxt(el.btnLand, 'IN MAP VIEW');
        if (state.hoveredPlanetId === '__dock__' && system.dock) {
          setTxt(el.targetName, 'Orrery Survey Dock (Home Base)');
          setTxt(el.targetMeta, `Est. Fuel: ${estimateRouteFuel(ship, system.dock)} · ${system.dock.resupplyUsed ? 'Supply bay spent' : `+${system.dock.resupplyAmount} Fuel & +${system.dock.resupplyAmount} Hull ready`}`);
        } else {
          const activePl = getPlanetById(system, state.hoveredPlanetId || ship.targetPlanetId) ?? system.planets[0];
          if (activePl) {
            setTxt(el.targetName, `${activePl.name} (Course Lock)`);
            setTxt(el.targetMeta, `${activePl.au.toFixed(1)} AU · Est. Fuel: ${estimateRouteFuel(ship, activePl)} · Logged: ${doneCount(activePl)}/${activePl.sites.length} · Hazard: ${activePl.hazardLabel}`);
          }
        }
        setTxt(el.controlsHint, 'Click World / [1-6] / [Q] Lock · Click Again or [Esc]/[M] Return');
      } else if (mode === 'surface') {
        el.btnLand.disabled = false; setTxt(el.btnLand, 'LIFT OFF [E]');
        const sw = getPlanetById(system, state.surfacePlanetId), done = sw ? doneCount(sw) : 0;
        el.btnLand.classList.toggle('active', Boolean(sw && done === sw.sites.length));
        setTxt(el.targetName, sw ? sw.name : 'Surface');
        setTxt(el.targetMeta, sw ? `Hazard: ${sw.hazardLabel} · Sites Logged: ${done}/${sw.sites.length}` : '');
        setTxt(el.controlsHint, 'WASD / Click Drive · Space Ground Ping · E Lift Off · M Star Map');
      } else {
        const target = getPlanetById(system, ship.targetPlanetId) ?? system.planets[0], hasFuel = ship.fuel >= C.landingFuelCost;
        const canLand = Boolean(orbiting && getRevealedSiteCount(orbiting) > 0 && hasFuel);
        const canDockRefuel = Boolean(!orbiting && ship.dockedAtOrrery && system.dock && !system.dock.resupplyUsed);
        const canDockConclude = Boolean(!orbiting && ship.dockedAtOrrery && system.dock?.resupplyUsed && worldDiscCount >= 6);
        el.btnLand.classList.toggle('active', Boolean(canLand || canDockRefuel || canDockConclude));
        if (orbiting) {
          const rev = getRevealedSiteCount(orbiting), done = doneCount(orbiting);
          el.btnLand.disabled = !canLand;
          setTxt(el.btnLand, canLand ? `LAND ${orbiting.name.toUpperCase()} [E]` : rev === 0 ? 'SCAN FIRST [Space]' : `LOW FUEL (<${C.landingFuelCost})`);
          setTxt(el.targetName, `${orbiting.name} (In Orbit)`);
          setTxt(el.targetMeta, `${orbiting.au.toFixed(1)} AU · Scanned: ${rev}/3 · Logged: ${done}/3 · VEL ${speed} m/s`);
        } else if (ship.dockedAtOrrery) {
          el.btnLand.disabled = !(canDockRefuel || canDockConclude);
          setTxt(el.btnLand, canDockRefuel ? 'REFUEL +35 [E]' : canDockConclude ? 'CONCLUDE [E]' : 'ORRERY DOCK');
          setTxt(el.targetName, 'Orrery Survey Dock');
          setTxt(el.targetMeta, canDockRefuel ? `One-time emergency resupply ready (+${system.dock.resupplyAmount} Fuel) · VEL ${speed} m/s` : canDockConclude ? `Catalog ready — press [E] to conclude early, or keep surveying · VEL ${speed} m/s` : `Supply bay spent · Lock a world on Map [M] · VEL ${speed} m/s`);
        } else {
          el.btnLand.disabled = true; setTxt(el.btnLand, 'LAND [E]');
          if (target) {
            const tag = ship.scooping ? ' · SOLAR SCOOP' : ship.gravityAssist ? ' · SLINGSHOT' : '';
            setTxt(el.targetName, `${target.name}${tag}`);
            setTxt(el.targetMeta, `${target.au.toFixed(1)} AU · Est. Fuel: ${estimateRouteFuel(ship, target)} · Logged: ${doneCount(target)}/${target.sites.length} · VEL ${speed} m/s`);
          }
        }
        setTxt(el.controlsHint, 'WASD Fly · F Align · Space Scan · E Land · Q Target · Z Zoom · M Map');
      }
      if (log.banner && log.banner.timer > 0) {
        el.discoveryBanner.classList.remove('hidden');
        const bKey = `${log.banner.planetName}|${log.banner.title}|${log.banner.points}`;
        if (bKey !== lastBannerKey) {
          lastBannerKey = bKey;
          setTxt(el.bannerPlanet, log.banner.planetName.toUpperCase()); setTxt(el.bannerTitle, log.banner.title);
          setTxt(el.bannerDesc, log.banner.desc); setTxt(el.bannerReward, log.banner.rewardBadge); setTxt(el.bannerPoints, `+${log.banner.points} PTS`);
        }
      } else { el.discoveryBanner.classList.add('hidden'); lastBannerKey = ''; }
      if (log.ended) {
        el.summaryOverlay.classList.remove('hidden');
        if (!renderedSummary) {
          renderedSummary = true;
          const recTag = state.isNewRecord ? ' · NEW BEST!' : state.bestScore > 0 ? ` · BEST ${state.bestScore}` : '';
          el.summaryKicker.textContent = `${log.victory ? 'FULL SYSTEM CATALOGUED' : 'EXPEDITION CONCLUDED'}${recTag}`;
          el.summaryHeading.textContent = rankTitle(worldDiscCount, log.victory); el.summarySub.textContent = `${log.endReason} · ${Math.round(ship.fuel)}F Reserve · ${Math.floor(ship.cycles)} Cycles`;
          el.summaryScore.textContent = String(log.score); el.summaryDiscoveries.textContent = `${worldDiscCount} / ${log.totalTarget}`;
          el.summarySamples.textContent = String(log.samples); el.summaryWorlds.textContent = `${log.completedWorldIds.size} / ${system.planets.length}`;
          if (el.summaryCommendations) el.summaryCommendations.innerHTML = computeCommendations(log, system, state.hazardField).map((m) => `<span class="commend-badge">${m}</span>`).join('');
          el.summaryLogList.innerHTML = log.entries.map((e) => `<div class="log-card${e.worldJustCompleted ? ' latest' : ''}"><div class="log-card-top"><span class="log-planet">${e.planetName}</span><span class="log-pts">+${e.points}</span></div><div class="log-title">${e.title}</div>${e.rewardBadge ? `<span class="log-reward">${e.rewardBadge}</span>` : ''}</div>`).join('');
        }
      } else { el.summaryOverlay.classList.add('hidden'); renderedSummary = false; }
    },
  };
}
