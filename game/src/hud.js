import { GAME_CONFIG, clamp, doneCount } from './config.js';
import { estimateRouteFuel } from './flight.js';
import { computeCommendations, countWorldDiscoveries, getUpgradeLabels } from './log.js';
import { getRevealedSiteCount } from './scan.js';
import { getPlanetById } from './system.js';

const C = GAME_CONFIG, $ = (id) => document.getElementById(id);

export function createHudController(callbacks) {
  const el = { launchHint: document.querySelector('.launch-hint'), targetTelemetry: document.querySelector('.target-telemetry'), worldsStrip: document.querySelector('.worlds-strip') };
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
  if (el.worldsStrip) {
    const preview = (e) => { const sp = e.target.closest('span[data-world]'); if (sp) callbacks.onPreviewWorld?.(sp.dataset.world); };
    el.worldsStrip.addEventListener('pointerover', preview);
    el.worldsStrip.addEventListener('click', preview);
  }

  let logN = -1, upKeyPrev = '', sumDone = false, bannerKey = '', lastScore = 0, lastDisc = 0;
  const txtCache = new Map(), barCache = new Map(), { ceil, floor, round, hypot } = Math;
  const popEl = (node) => { if (!node) return; node.classList.remove('stat-pop'); void node.offsetWidth; node.classList.add('stat-pop'); };
  const setTxt = (node, val) => { const s = String(val); if (txtCache.get(node) !== s) { txtCache.set(node, s); node.textContent = s; } };
  const setTgt = (name, meta, col = '') => { el.targetName.style.color = col; setTxt(el.targetName, name); setTxt(el.targetMeta, meta); };
  const setLand = (txt, dis, act) => { el.btnLand.disabled = dis; el.btnLand.classList.toggle('active', Boolean(act)); setTxt(el.btnLand, txt); };
  const setBar = (node, pct, lowThresh = -1) => {
    if (!node) return;
    const w = `${clamp(pct, 0, 100).toFixed(1)}%`;
    if (barCache.get(node) !== w) { barCache.set(node, w); node.style.width = w; }
    if (lowThresh >= 0) node.classList.toggle('low', pct < lowThresh);
  };
  const cardHtml = (e, latest, click) =>
    `<div class="log-card${latest ? ' latest' : ''}"${click && e.planetId && e.planetId !== 'deep-space' && e.planetId !== 'comet-halcyon' ? ` data-planet-id="${e.planetId}" title="Click to lock ${e.planetName}"` : ''}><div class="log-card-top"><span class="log-planet">${e.planetName}</span><span class="log-pts">+${e.points}${click ? ' PTS' : ''}</span></div><div class="log-title">${e.title}</div>${click ? `<div class="log-note">${e.note}</div>` : ''}${e.rewardBadge ? `<span class="log-reward">${e.rewardBadge}</span>` : ''}</div>`;
  const renderLogEntries = (entries) => {
    el.logEntries.innerHTML = entries.length ? entries.slice(0, 8).map((e, i) => cardHtml(e, i === 0, true)).join('') : '<div class="log-empty">Sweep a planet with orbital sonar [Space] and land [E] to log surface anomalies.</div>';
    el.logEntries.scrollTop = 0;
  };
  const rankTitle = (c, v) => (v ? 'Master Astrogator' : c >= 12 ? 'Senior Cartographer' : c >= 6 ? 'Sector Surveyor' : c >= 2 ? 'Frontier Scout' : 'Astrolabe Apprentice');

  return {
    reset() { logN = -1; upKeyPrev = ''; sumDone = false; bannerKey = ''; lastScore = 0; lastDisc = 0; txtCache.clear(); barCache.clear(); },
    sync(state) {
      const { mode, ship, system, log, muted } = state, showHud = mode !== 'title', { dock } = system;
      el.hudTop.classList.toggle('hidden', !showHud); el.hudBottom.classList.toggle('hidden', !showHud); el.surveyLogPanel.classList.toggle('hidden', !showHud); el.titleOverlay.classList.toggle('hidden', mode !== 'title');
      if (!showHud) {
        el.summaryOverlay.classList.add('hidden'); el.discoveryBanner.classList.add('hidden');
        if (el.worldsStrip) for (const sp of el.worldsStrip.children) sp.classList.toggle('active', sp.dataset.world === state.titleWorldId);
        if (el.launchHint) setTxt(el.launchHint, `Keyboard & Mouse · Press Enter or Click to Begin${state.bestScore > 0 ? ` · Best: ${state.bestScore} PTS` : ''}`);
        return;
      }
      setTxt(el.modePill, state.paused ? 'PAUSED [P]' : ({ flight: 'ORBITAL FLIGHT', surface: 'SURFACE ROVER', starmap: 'ASTROLABE MAP' }[mode] ?? 'ORBITAL FLIGHT'));
      el.modePill.style.color = state.paused ? '#ffd98e' : '';
      const disc = countWorldDiscoveries(system), hullInt = ceil(ship.hull ?? 100);
      setTxt(el.fuelValue, `${ceil(ship.fuel)} / ${ship.maxFuel}`); setBar(el.fuelFill, (ship.fuel / ship.maxFuel) * 100, 26);
      if (el.hullValue) { setTxt(el.hullValue, hullInt); setBar(el.hullFill, (hullInt / (ship.maxHull ?? 100)) * 100, 35); }
      setTxt(el.samplesValue, log.samples); setTxt(el.catalogValue, `${disc} / ${log.totalTarget}`);
      setTxt(el.scoreValue, log.score); setTxt(el.cyclesValue, floor(ship.cycles)); setTxt(el.logCountBadge, `${log.entries.length} LOGS`);
      if (log.score > lastScore) popEl(el.scoreValue);
      if (disc > lastDisc) popEl(el.catalogValue);
      lastScore = log.score; lastDisc = disc;
      setBar(el.logProgressFill, (disc / (log.totalTarget || 18)) * 100);
      const upLabels = getUpgradeLabels(log), upKey = upLabels.join('|');
      if (upKey !== upKeyPrev) { upKeyPrev = upKey; el.upgradesStrip.innerHTML = upLabels.map((lbl) => `<span class="upgrade-chip">${lbl}</span>`).join(''); }
      if (logN !== log.entries.length) { logN = log.entries.length; renderLogEntries(log.entries); }

      const orb = ship.orbitingPlanetId ? getPlanetById(system, ship.orbitingPlanetId) : null, speed = round(hypot(ship.vx, ship.vy));
      el.btnScan.disabled = mode === 'starmap'; setTxt(el.btnScan, mode === 'surface' ? 'PING [Space]' : 'SCAN [Space]');
      el.btnScan.classList.toggle('active', mode === 'flight' && Boolean(orb && getRevealedSiteCount(orb) === 0 && ship.fuel >= C.scanFuelCost));
      el.btnMap.classList.toggle('active', mode === 'starmap'); el.btnMap.setAttribute('aria-pressed', String(mode === 'starmap'));
      el.btnAudio.setAttribute('aria-pressed', String(muted)); setTxt(el.btnAudio, muted ? 'MUTED' : 'AUDIO');
      if (mode === 'starmap') {
        setLand('IN MAP VIEW', true, false);
        if (state.hoveredPlanetId === '__dock__' && dock) setTgt('Orrery Survey Dock (Home Base)', `Est. Fuel: ${estimateRouteFuel(ship, dock)} · ${dock.resupplyUsed ? 'Supply bay spent' : `+${dock.resupplyAmount} Fuel & +${dock.resupplyAmount} Hull ready`}`);
        else { const pl = getPlanetById(system, state.hoveredPlanetId || ship.targetPlanetId) ?? system.planets[0]; if (pl) setTgt(`${pl.name} (Course Lock)`, `${pl.au.toFixed(1)} AU · Est. Fuel: ${estimateRouteFuel(ship, pl)} · Logged: ${doneCount(pl)}/${pl.sites.length} · Hazard: ${pl.hazardLabel}`); }
        setTxt(el.controlsHint, 'Click World / [1-6] / [Q] Lock · Click Again or [Esc]/[M] Return');
      } else if (mode === 'surface') {
        const sw = getPlanetById(system, state.surfacePlanetId), done = sw ? doneCount(sw) : 0;
        setLand('LIFT OFF [E]', false, sw && done === sw.sites.length);
        setTgt(sw ? sw.name : 'Surface', sw ? `Hazard: ${sw.hazardLabel} · Sites Logged: ${done}/${sw.sites.length}` : '');
        setTxt(el.controlsHint, 'WASD / Click Drive · Space Ground Ping · E Lift Off · M Star Map');
      } else {
        const tgt = getPlanetById(system, ship.targetPlanetId) ?? system.planets[0], canLand = Boolean(orb && getRevealedSiteCount(orb) > 0 && ship.fuel >= C.landingFuelCost);
        const canRefuel = Boolean(!orb && ship.dockedAtOrrery && dock && !dock.resupplyUsed), canEnd = Boolean(!orb && ship.dockedAtOrrery && dock?.resupplyUsed && disc >= 6);
        if (orb) {
          const rev = getRevealedSiteCount(orb), done = doneCount(orb);
          setLand(canLand ? `LAND ${orb.name.toUpperCase()} [E]` : rev === 0 ? 'SCAN FIRST [Space]' : `LOW FUEL (<${C.landingFuelCost})`, !canLand, canLand);
          setTgt(`${orb.name} (In Orbit)`, `${orb.au.toFixed(1)} AU · Scanned: ${rev}/3 · Logged: ${done}/3 · VEL ${speed} m/s`);
        } else if (ship.dockedAtOrrery) {
          setLand(canRefuel ? 'REFUEL +35 [E]' : canEnd ? 'CONCLUDE [E]' : 'ORRERY DOCK', !(canRefuel || canEnd), canRefuel || canEnd);
          setTgt('Orrery Survey Dock', `${canRefuel ? `One-time emergency resupply ready (+${dock.resupplyAmount} Fuel)` : canEnd ? 'Catalog ready — press [E] to conclude early, or keep surveying' : 'Supply bay spent · Lock a world on Map [M]'} · VEL ${speed} m/s`);
        } else {
          setLand('LAND [E]', true, false);
          if (tgt) {
            const est = estimateRouteFuel(ship, tgt), tag = ship.scooping ? ' · SOLAR SCOOP' : ship.gravityAssist ? ' · SLINGSHOT' : ship.dockGuideTimer > 0 ? ' · DOCK GUIDE' : '';
            setTgt(`${tgt.name}${tag}`, `${tgt.au.toFixed(1)} AU · DIST ${round(hypot(tgt.x - ship.x, tgt.y - ship.y))}m · Est. Fuel: ${est} · Logged: ${doneCount(tgt)}/${tgt.sites.length} · VEL ${speed} m/s`, est > ship.fuel ? '#f25f5c' : '');
          }
        }
        setTxt(el.controlsHint, 'WASD Fly · F Align · Space Scan · E Land · Q Target · H Dock · M Map');
      }
      if (log.banner?.timer > 0) {
        el.discoveryBanner.classList.remove('hidden');
        const bKey = `${log.banner.planetName}|${log.banner.title}|${log.banner.points}`;
        if (bKey !== bannerKey) {
          bannerKey = bKey; setTxt(el.bannerPlanet, log.banner.planetName.toUpperCase()); setTxt(el.bannerTitle, log.banner.title);
          setTxt(el.bannerDesc, log.banner.desc); setTxt(el.bannerReward, log.banner.rewardBadge); setTxt(el.bannerPoints, `+${log.banner.points} PTS`);
        }
      } else { el.discoveryBanner.classList.add('hidden'); bannerKey = ''; }
      if (log.ended) {
        el.summaryOverlay.classList.remove('hidden');
        if (!sumDone) {
          sumDone = true;
          const rec = state.isNewRecord ? ' · NEW BEST!' : state.bestScore > 0 ? ` · BEST ${state.bestScore}` : '';
          setTxt(el.summaryKicker, `${log.victory ? 'FULL SYSTEM CATALOGUED' : 'EXPEDITION CONCLUDED'}${rec}`);
          setTxt(el.summaryHeading, rankTitle(disc, log.victory)); setTxt(el.summarySub, `${log.endReason} · ${round(ship.fuel)}F Reserve · ${floor(ship.cycles)} Cycles`);
          setTxt(el.summaryScore, log.score); setTxt(el.summaryDiscoveries, `${disc} / ${log.totalTarget}`);
          setTxt(el.summarySamples, log.samples); setTxt(el.summaryWorlds, `${log.completedWorldIds.size} / ${system.planets.length}`);
          if (el.summaryCommendations) el.summaryCommendations.innerHTML = computeCommendations(log, system, state.hazardField).map((m) => `<span class="commend-badge">${m}</span>`).join('');
          el.summaryLogList.innerHTML = log.entries.map((e) => cardHtml(e, e.worldJustCompleted, false)).join('');
        }
      } else { el.summaryOverlay.classList.add('hidden'); sumDone = false; }
    },
  };
}
