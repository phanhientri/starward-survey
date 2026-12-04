import { GAME_CONFIG, clamp, onIdle } from './config.js';
import { createShipState, spawnShipBurst, updateOrbitalFlight } from './flight.js';
import { createSoundEngine } from './audio.js';
import { collectNearbySalvage, createHazardField, resolveAsteroidCollisions, sampleCometTail, updateAsteroidBelt, updateSolarCoronaScoop } from './hazards.js';
import { createHudController } from './hud.js';
import { createInputController } from './input.js';
import { countWorldDiscoveries, createSurveyLog, evaluateExpeditionStatus, recordCometSample, recordDiscovery, recordSalvage } from './log.js';
import { createGameRenderer } from './render.js';
import { createScanState, getRevealedSiteCount, triggerOrbitalScan, updateOrbitalScans } from './scan.js';
import { hitTestStarMap, hitTestStarMapDock } from './starmap.js';
import { createSurfaceExpedition, findClickedSurfaceSite, prewarmPlanetTerrain, triggerSurfacePing, updateSurfaceRover } from './surface.js';
import { createSystemState, findNextSurveyTarget, getPlanetById } from './system.js';

const C = GAME_CONFIG, { max, min, hypot, sign, exp, floor, round } = Math;
const readBestScore = () => { try { return max(0, Number(localStorage.getItem('starward_best_score')) || 0); } catch { return 0; } };
const saveBestScore = (score) => { try { localStorage.setItem('starward_best_score', String(score)); } catch {} };

export class StarwardSurveyApp {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.width = 1280; this.height = 800; this.dpr = 1;
    this.sound = createSoundEngine(); this.resetWorld('title');
    this.renderer = createGameRenderer(this.canvas, this.state.system);
    this.hud = createHudController({
      onLaunch: () => this.launchExpedition(), onRestart: () => this.launchExpedition(),
      onScan: () => this.performScan(), onPrimaryAction: () => this.performPrimaryAction(),
      onToggleMap: () => this.toggleStarMap(), onSelectPlanet: (id) => this.selectTargetPlanet(id),
      onDismissBanner: () => { if (this.state.log.banner) { this.state.log.banner.timer = 0; this.hud.sync(this.state); } },
      onToggleAudio: () => { this.state.muted = this.sound.toggleMute(); this.hud.sync(this.state); },
      onPreviewWorld: (id) => { if (this.state.mode === 'title' && this.state.titleWorldId !== id) { this.state.titleWorldId = id; this.sound.playUi(); this.hud.sync(this.state); } },
    });
    this.input = createInputController(this.canvas, {
      onScan: () => { if (this.state.mode === 'title') this.launchExpedition(); else if (!this.state.paused && (this.state.mode === 'flight' || this.state.mode === 'surface')) this.performScan(); },
      onPrimaryAction: () => { if (this.state.mode === 'title' || this.state.log.ended) this.launchExpedition(); else if (!this.state.paused) this.performPrimaryAction(); },
      onToggleMap: () => this.toggleStarMap(), onTogglePause: () => this.togglePause(),
      onQuickTarget: (idx) => this.quickTargetPlanet(idx), onCycleTarget: () => this.cycleNextTarget(), onHomeBeacon: () => this.activateDockBeacon(), onToggleAudio: () => { this.state.muted = this.sound.toggleMute(); },
      onToggleZoom: () => { if (this.state.mode === 'flight') { this.state.targetZoom = this.state.targetZoom < 0.9 ? 1 : 0.76; this.sound.playUi(); } },
      onWheel: (dy) => { if (this.state.mode !== 'flight') return false; this.state.targetZoom = clamp(this.state.targetZoom - sign(dy) * 0.08, 0.72, 1.18); return true; },
      onEscape: () => { if (this.state.mode === 'starmap') this.toggleStarMap(); else if (this.state.paused) this.togglePause(); },
      onRestart: () => { if (this.state.log.ended) this.launchExpedition(); },
      onCanvasClick: (x, y) => this.handleCanvasClick(x, y), onCanvasHover: (x, y) => this.handleCanvasHover(x, y),
    });
    this.lastFrameTime = performance.now(); this.rafId = 0; this.handleResize();
    window.addEventListener('resize', () => this.handleResize()); this.hud.sync(this.state);
  }

  resetWorld(mode = 'flight') {
    const system = createSystemState();
    this.state = { mode, previousMode: 'flight', system, ship: createShipState(), hazardField: createHazardField(system), scanState: createScanState(), log: createSurveyLog(system), expedition: null, surfacePlanetId: null, titleWorldId: 'ochre-crown', hoveredPlanetId: null, hoveredSiteId: null, hoveredPad: false, hoveredRadar: false, muted: this.sound.isMuted(), paused: false, bestScore: readBestScore(), isNewRecord: false, clock: 0, camX: 370, camY: -120, camZoom: 1, targetZoom: 1, transitionAlpha: 0 };
  }

  selectTargetPlanet(id) {
    const st = this.state, pl = !st.log.ended && st.mode !== 'title' ? getPlanetById(st.system, id) : null;
    if (!pl?.signalVisible) return;
    if (st.mode === 'starmap' && st.ship.targetPlanetId === pl.id) { this.toggleStarMap(); return; }
    st.ship.targetPlanetId = pl.id; this.sound.playUi(); this.hud.sync(st);
  }
  quickTargetPlanet(idx) { const st = this.state; if (st.mode === 'flight' || st.mode === 'starmap') { const pl = st.system.planets[idx]; if (pl?.signalVisible) this.selectTargetPlanet(pl.id); } }
  cycleNextTarget() {
    const st = this.state;
    if (st.log.ended || (st.mode !== 'flight' && st.mode !== 'starmap')) return;
    const next = findNextSurveyTarget(st.ship, st.system, st.ship.targetPlanetId) ?? findNextSurveyTarget(st.ship, st.system);
    if (!next) return;
    this.selectTargetPlanet(next.id);
    if (st.mode === 'flight') spawnShipBurst(st.ship, st.ship.x, st.ship.y, `LOCK · ${next.name.toUpperCase()}`, '#ffd98e', 0);
  }

  activateDockBeacon() {
    const st = this.state;
    if (st.log.ended || (st.mode !== 'flight' && st.mode !== 'starmap') || !st.system.dock) return;
    st.ship.dockGuideTimer = 14;
    if (st.mode === 'starmap') this.toggleStarMap(); else this.sound.playUi();
    spawnShipBurst(st.ship, st.ship.x, st.ship.y, 'COURSE · ORRERY DOCK', '#4fd1c5', 0);
  }
  togglePause() { const st = this.state; if (!st.log.ended && (st.mode === 'flight' || st.mode === 'surface')) { st.paused = !st.paused; this.sound.playUi(); this.hud.sync(st); } }
  triggerTransition(alpha = 0.72) { this.state.transitionAlpha = max(this.state.transitionAlpha ?? 0, alpha); }

  launchExpedition() {
    this.sound.unlock(); this.resetWorld('flight'); this.triggerTransition(0.75); this.hud.reset(); this.hud.sync(this.state);
    onIdle(() => { const st = this.state, p = getPlanetById(st.system, st.ship.targetPlanetId); if (p) { p._warmed = true; prewarmPlanetTerrain(p); } }, 140);
  }

  performScan() {
    const { state: st, sound, hud } = this, sh = st.ship;
    if (st.log.ended) return;
    sound.unlock();
    if (st.mode === 'flight') {
      if (triggerOrbitalScan(sh, st.system, st.scanState).ok) sound.playScan();
      else { spawnShipBurst(sh, sh.x, sh.y, 'LOW FUEL TO SCAN', '#f25f5c', 0); sound.playUi(); }
    } else if (st.mode === 'surface' && st.expedition) {
      if (triggerSurfacePing(st.expedition, sh).ok) sound.playScan();
      else { st.expedition.floatingTexts.push({ x: st.expedition.rover.x, y: st.expedition.rover.y - 26, text: 'LOW FUEL TO PING', life: 1.1, maxLife: 1.1, color: '#f25f5c' }); sound.playUi(); }
    }
    hud.sync(st);
  }

  performPrimaryAction() {
    const { state: st, sound, hud } = this, sh = st.ship, sys = st.system;
    if (st.log.ended) return;
    sound.unlock();
    if (st.mode === 'flight') {
      if (sh.orbitingPlanetId) {
        const pl = getPlanetById(sys, sh.orbitingPlanetId);
        if (!pl) return;
        const rev = getRevealedSiteCount(pl);
        if (rev === 0 || sh.fuel < C.landingFuelCost) { spawnShipBurst(sh, sh.x, sh.y, rev === 0 ? 'SCAN FIRST [SPACE]' : 'LOW FUEL TO LAND', '#f25f5c', 0); sound.playUi(); return; }
        sh.fuel = max(0, sh.fuel - C.landingFuelCost); sh.vx = 0; sh.vy = 0; sh.hitImpulse = 0.4;
        st.surfacePlanetId = pl.id; st.expedition = createSurfaceExpedition(pl);
        st.mode = 'surface'; this.triggerTransition(0.82); sound.playLand(); hud.sync(st); return;
      }
      const dock = sh.dockedAtOrrery && sys.dock;
      if (dock) {
        if (!dock.resupplyUsed) {
          dock.resupplyUsed = true; sh.fuel = min(sh.maxFuel, sh.fuel + dock.resupplyAmount); sh.hull = min(sh.maxHull, sh.hull + dock.resupplyAmount);
          spawnShipBurst(sh, sh.x, sh.y, `+${dock.resupplyAmount}F · +${dock.resupplyAmount}H`, '#ffd98e', 16);
          st.log.banner = { planetName: 'ORRERY DOCK', title: 'Emergency Fuel & Hull Repair', desc: 'Survey carrier pumped reserve hydrazine and patched hull plating.', rewardBadge: `+${dock.resupplyAmount} FUEL · +${dock.resupplyAmount} HULL`, points: 0, timer: 3.5 };
          sound.playResupply(); hud.sync(st);
        } else {
          const wc = countWorldDiscoveries(sys);
          if (wc >= 6) {
            st.log.score += round(sh.fuel * C.remainingFuelScoreFactor); st.log.ended = true; st.log.victory = wc >= st.log.totalTarget;
            st.log.endReason = 'Safely docked at Orrery Carrier with survey catalog secured.'; sound.playResupply(); hud.sync(st);
          }
        }
      }
    } else if (st.mode === 'surface') {
      const donePl = getPlanetById(sys, st.surfacePlanetId), next = donePl?.sites.every((s) => s.collected) && findNextSurveyTarget(sh, sys, donePl.id);
      if (next) { sh.targetPlanetId = next.id; spawnShipBurst(sh, sh.x, sh.y, `NEXT · ${next.name.toUpperCase()}`, '#ffd98e', 0); }
      sh.fuel = max(0, sh.fuel - C.liftoffFuelCost); st.expedition = null; st.surfacePlanetId = null; st.mode = 'flight';
      this.triggerTransition(0.78); sound.playLiftoff(); hud.sync(st);
    }
  }

  toggleStarMap() {
    const st = this.state;
    if (st.mode === 'title' || st.log.ended) return;
    st.paused = false;
    if (st.mode === 'starmap') st.mode = st.previousMode || 'flight'; else { st.previousMode = st.mode; st.mode = 'starmap'; }
    this.triggerTransition(0.42); this.sound.playUi(); this.hud.sync(st);
  }

  toWorld(x, y) { const st = this.state, z = st.camZoom || 1; return [(x - this.width * 0.5) / z + (st.camX ?? st.ship.x + 115), (y - this.height * 0.5) / z + (st.camY ?? st.ship.y)]; }
  onPad(x, y) {
    const exp = this.state.expedition, vp = this.renderer.getSurfaceViewport(this.width, this.height, exp), sx = (x - vp.ox) / vp.scale, sy = (y - vp.oy) / vp.scale;
    return { exp, sx, sy, hitPad: hypot(sx - exp.padX, sy - exp.padY) <= 38 && hypot(exp.rover.x - exp.padX, exp.rover.y - exp.padY) <= 72 };
  }
  inRadar(x, y) { return hypot(x - 86, y - (this.height - 134)) <= 62; }
  inDock(wx, wy) { const st = this.state, d = st.system.dock; return Boolean(st.ship.dockedAtOrrery && d && hypot(wx - d.x, wy - d.y) <= d.dockRadius); }
  handleCanvasHover(x, y) {
    const st = this.state; st.hoveredSiteId = null; st.hoveredPad = false; st.hoveredRadar = false;
    if (st.paused) { this.canvas.style.cursor = 'pointer'; return; }
    if (st.mode === 'title') { this.canvas.style.cursor = hypot(x - this.width * 0.34, y - this.height * 0.52) <= 135 ? 'pointer' : 'crosshair'; return; }
    if (st.mode === 'starmap') {
      const hit = hitTestStarMap(x, y, this.width, this.height, st.system);
      st.hoveredPlanetId = hit ? hit.id : hitTestStarMapDock(x, y, this.width, this.height, st.system) ? '__dock__' : null;
      this.canvas.style.cursor = st.hoveredPlanetId ? 'pointer' : 'crosshair'; return;
    }
    st.hoveredPlanetId = null;
    if (st.mode === 'flight') {
      if (this.inRadar(x, y)) { st.hoveredRadar = true; this.canvas.style.cursor = 'pointer'; return; }
      const [wx, wy] = this.toWorld(x, y), hp = st.system.planets.find((p) => p.signalVisible && hypot(wx - p.x, wy - p.y) <= p.radius + 45);
      st.hoveredPlanetId = hp ? hp.id : this.inDock(wx, wy) ? '__dock__' : null;
      this.canvas.style.cursor = st.hoveredPlanetId ? 'pointer' : 'crosshair';
    } else if (st.mode === 'surface' && st.expedition) {
      const { sx, sy, hitPad } = this.onPad(x, y), snap = findClickedSurfaceSite(getPlanetById(st.system, st.surfacePlanetId), sx, sy);
      st.hoveredPad = hitPad; st.hoveredSiteId = snap ? snap.site.id : null; this.canvas.style.cursor = hitPad || Boolean(snap) ? 'pointer' : 'crosshair';
    } else this.canvas.style.cursor = 'crosshair';
  }
  handleCanvasClick(x, y) {
    const st = this.state;
    if (st.paused) { this.togglePause(); return; }
    if (st.mode === 'title' && hypot(x - this.width * 0.34, y - this.height * 0.52) <= 135) {
      const i = st.system.planets.findIndex((p) => p.id === st.titleWorldId);
      st.titleWorldId = st.system.planets[(i + 1) % st.system.planets.length].id; this.sound.playUi(); this.hud.sync(st); return;
    }
    if (st.mode === 'starmap') {
      const hit = hitTestStarMap(x, y, this.width, this.height, st.system);
      if (hit) { if (st.ship.targetPlanetId === hit.id) this.toggleStarMap(); else this.selectTargetPlanet(hit.id); }
      else if (hitTestStarMapDock(x, y, this.width, this.height, st.system)) this.activateDockBeacon();
      return;
    }
    if (st.mode === 'surface' && st.expedition) {
      const { exp, sx, sy, hitPad } = this.onPad(x, y);
      if (hitPad) { this.performPrimaryAction(); return; }
      const snapped = findClickedSurfaceSite(getPlanetById(st.system, st.surfacePlanetId), sx, sy), tx = snapped ? snapped.x : sx, ty = snapped ? snapped.y : sy;
      if (tx >= 0 && tx <= exp.terrain.width && ty >= 0 && ty <= exp.terrain.height) {
        exp.rover.waypoint = { x: tx, y: ty }; exp.pings.push({ x: tx, y: ty, radius: 4, maxRadius: 24, age: 0, duration: 0.35 }); this.sound.playUi();
      }
      return;
    }
    if (st.mode === 'flight') {
      if (this.inRadar(x, y)) { this.toggleStarMap(); return; }
      const [wx, wy] = this.toWorld(x, y);
      if (this.inDock(wx, wy)) { this.performPrimaryAction(); return; }
      for (const p of st.system.planets) if (p.signalVisible && hypot(wx - p.x, wy - p.y) <= p.radius + 45) {
        if (p.id === st.ship.orbitingPlanetId) { if (!p.scanned) this.performScan(); else this.performPrimaryAction(); }
        else this.selectTargetPlanet(p.id);
        break;
      }
    }
  }
  handleResize() {
    const r = this.canvas.parentElement.getBoundingClientRect();
    this.width = max(640, floor(r.width)); this.height = max(480, floor(r.height)); this.dpr = min(2, window.devicePixelRatio || 1);
    this.canvas.width = floor(this.width * this.dpr); this.canvas.height = floor(this.height * this.dpr); this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }
  step(dt) {
    const cdt = clamp(dt, 0.001, 0.05), st = this.state, sh = st.ship, now = performance.now(), snd = this.sound;
    st.clock += cdt;
    const spd = st.mode === 'flight' ? hypot(sh.vx, sh.vy) : 0, effZoom = (st.targetZoom ?? 1) - (spd > 180 ? min(0.045, (spd - 180) / 5000) : 0);
    st.camZoom = (st.camZoom ?? 1) + (effZoom - (st.camZoom ?? 1)) * (1 - exp(-8 * cdt));
    if (st.transitionAlpha > 0) st.transitionAlpha = max(0, st.transitionAlpha - cdt * 3.4);
    if (st.log.banner?.timer > 0) st.log.banner.timer = max(0, st.log.banner.timer - cdt);
    if (!st.log.ended && !st.paused) {
      const moveInput = this.input.getMovementState();
      updateAsteroidBelt(st.hazardField, cdt);
      if (st.mode === 'flight') {
        const prevOrbit = sh.orbitingPlanetId, prevSling = sh.gravityAssist;
        updateOrbitalFlight(sh, moveInput, st.system, cdt);
        if (sh.orbitingPlanetId && sh.orbitingPlanetId !== prevOrbit) snd.playOrbitLock();
        if (sh.gravityAssist && !prevSling) spawnShipBurst(sh, sh.x, sh.y, '+VEL SURGE', '#4fd1c5', 8);
        if (resolveAsteroidCollisions(sh, st.hazardField)) { spawnShipBurst(sh, sh.x, sh.y, `-${C.asteroidImpactHullLoss} HULL`, '#f25f5c', 0); snd.playImpact(); }
        collectNearbySalvage(sh, st.hazardField, (b) => { recordSalvage(st.log, sh, b); spawnShipBurst(sh, b.x, b.y, `+${C.salvagePoints} PTS · +${C.salvageFuelReward}F`, '#4fd1c5', 16); snd.playDiscovery(); });
        sampleCometTail(sh, st.hazardField, (c) => { recordCometSample(st.log, sh, c); spawnShipBurst(sh, sh.x, sh.y, '+150 PTS · +12F', '#a6fff4', 18); snd.playDiscovery(); });
        updateSolarCoronaScoop(sh, st.system, cdt);
        if (sh.scooping) snd.playScoopPulse(now);
        if (sh.gravityAssist) snd.playSlingshot(now);
        if (sh.thrusting) snd.playThrustPulse(now); else if (sh.braking) snd.playBrakePulse(now);
        updateOrbitalScans(st.scanState, st.system, cdt, (pl, newly, deep = 0) => {
          if (newly > 0) { spawnShipBurst(sh, pl.x, pl.y - pl.radius, `+${newly} SITES`, '#ffd98e', 10); snd.playScanEcho(newly); }
          else if (deep > 0) snd.playScanEcho(deep);
        }, st.hazardField);
        if (sh.orbitingPlanetId) { const orb = getPlanetById(st.system, sh.orbitingPlanetId); if (orb && !orb._warmed) { orb._warmed = true; onIdle(() => prewarmPlanetTerrain(orb), 60); } }
        const tx = sh.x + 115 + clamp(sh.vx * 0.22, -46, 46), ty = sh.y + clamp(sh.vy * 0.22, -34, 34);
        if (hypot(tx - st.camX, ty - st.camY) > 380) { st.camX = tx; st.camY = ty; }
        else { const lerp = 1 - exp(-7 * cdt); st.camX += (tx - st.camX) * lerp; st.camY += (ty - st.camY) * lerp; }
      } else if (st.mode === 'surface' && st.expedition) {
        const pl = getPlanetById(st.system, st.surfacePlanetId);
        if (pl) updateSurfaceRover(st.expedition, pl, sh, moveInput, cdt, (site) => { sh.hitImpulse = 0.35; const res = recordDiscovery(st.log, sh, st.system, pl, site); if (st.log.victory) snd.playVictory(); else if (res?.worldJustCompleted) snd.playWorldComplete(); else snd.playDiscovery(); });
        if (sh.hitImpulse > 0) sh.hitImpulse = max(0, sh.hitImpulse - cdt * 2.5);
        if (st.expedition.rover.hazardExposure > 0.25) snd.playHazardTick(now);
        if (hypot(st.expedition.rover.vx, st.expedition.rover.vy) > 35) snd.playRoverTick(now);
        if (st.expedition.rover.extractingSiteId) snd.playExtractTick(st.expedition.rover.extractProgress, now);
      }
      if ((st.mode === 'flight' || st.mode === 'surface') && (sh.fuel / sh.maxFuel < 0.22 || sh.hull / sh.maxHull < 0.3)) snd.playWarning(now);
      evaluateExpeditionStatus(st.log, sh, st.mode);
      if (st.log.ended && st.log.score > st.bestScore) { st.bestScore = st.log.score; st.isNewRecord = true; saveBestScore(st.bestScore); }
    }
    this.hud.sync(st);
    this.renderer.render(this.width, this.height, st);
  }

  start() { const tick = (now) => { const dt = (now - this.lastFrameTime) / 1000; this.lastFrameTime = now; this.step(dt); this.rafId = requestAnimationFrame(tick); }; this.rafId = requestAnimationFrame(tick); }
}

const canvas = document.getElementById('viewport');
const app = new StarwardSurveyApp(canvas);
app.start();
window.__STARWARD__ = app;
