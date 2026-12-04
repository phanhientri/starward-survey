import { GAME_CONFIG } from './config.js';
import { createShipState, updateOrbitalFlight } from './flight.js';
import { createSoundEngine } from './audio.js';
import {
  collectNearbySalvage,
  createHazardField,
  resolveAsteroidCollisions,
  sampleCometTail,
  updateAsteroidBelt,
  updateSolarCoronaScoop,
} from './hazards.js';
import { createHudController } from './hud.js';
import { createInputController } from './input.js';
import { countWorldDiscoveries, createSurveyLog, evaluateExpeditionStatus, recordCometSample, recordDiscovery, recordSalvage } from './log.js';
import { createGameRenderer } from './render.js';
import { createScanState, getRevealedSiteCount, triggerOrbitalScan, updateOrbitalScans } from './scan.js';
import { hitTestStarMap } from './starmap.js';
import { createSurfaceExpedition, generatePlanetTerrain, triggerSurfacePing, updateSurfaceRover } from './surface.js';
import { createSystemState, getPlanetById } from './system.js';

function readBestScore() {
  try { return Math.max(0, Number(localStorage.getItem('starward_best_score')) || 0); } catch { return 0; }
}
function saveBestScore(score) {
  try { localStorage.setItem('starward_best_score', String(score)); } catch {}
}

export class StarwardSurveyApp {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 1280;
    this.height = 800;
    this.dpr = 1;
    this.sound = createSoundEngine();
    this.resetWorld('title');

    this.renderer = createGameRenderer(this.canvas, this.state.system);
    this.hud = createHudController({
      onLaunch: () => this.launchExpedition(), onRestart: () => this.launchExpedition(),
      onScan: () => this.performScan(), onPrimaryAction: () => this.performPrimaryAction(),
      onToggleMap: () => this.toggleStarMap(), onSelectPlanet: (id) => this.selectTargetPlanet(id),
      onToggleAudio: () => { this.state.muted = this.sound.toggleMute(); this.hud.sync(this.state); },
    });

    this.input = createInputController(this.canvas, {
      onScan: () => {
        if (this.state.mode === 'title') this.launchExpedition();
        else if (!this.state.paused && (this.state.mode === 'flight' || this.state.mode === 'surface')) this.performScan();
      },
      onPrimaryAction: () => {
        if (this.state.mode === 'title' || this.state.log.ended) this.launchExpedition();
        else if (!this.state.paused) this.performPrimaryAction();
      },
      onToggleMap: () => this.toggleStarMap(), onTogglePause: () => this.togglePause(),
      onQuickTarget: (idx) => this.quickTargetPlanet(idx),
      onToggleAudio: () => { this.state.muted = this.sound.toggleMute(); },
      onEscape: () => { if (this.state.mode === 'starmap') this.toggleStarMap(); else if (this.state.paused) this.togglePause(); },
      onRestart: () => { if (this.state.log.ended) this.launchExpedition(); },
      onCanvasClick: (x, y) => this.handleCanvasClick(x, y), onCanvasHover: (x, y) => this.handleCanvasHover(x, y),
    });

    this.lastFrameTime = performance.now();
    this.rafId = 0;
    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());
    this.hud.sync(this.state);
  }

  resetWorld(mode = 'flight') {
    const system = createSystemState();
    this.state = {
      mode,
      previousMode: 'flight',
      system,
      ship: createShipState(),
      hazardField: createHazardField(system),
      scanState: createScanState(),
      log: createSurveyLog(system),
      expedition: null,
      surfacePlanetId: null,
      hoveredPlanetId: null,
      muted: this.sound.isMuted(),
      paused: false,
      bestScore: readBestScore(),
      isNewRecord: false,
      clock: 0,
      camX: 370,
      camY: -120,
      transitionAlpha: 0,
    };
  }

  selectTargetPlanet(id) {
    if (this.state.log.ended || this.state.mode === 'title') return;
    const pl = getPlanetById(this.state.system, id);
    if (!pl?.signalVisible) return;
    this.state.ship.targetPlanetId = pl.id;
    this.sound.playUi();
    this.hud.sync(this.state);
  }

  quickTargetPlanet(idx) {
    if (this.state.mode === 'flight' || this.state.mode === 'starmap') {
      const pl = this.state.system.planets[idx];
      if (pl?.signalVisible) this.selectTargetPlanet(pl.id);
    }
  }

  togglePause() { if (!this.state.log.ended && (this.state.mode === 'flight' || this.state.mode === 'surface')) { this.state.paused = !this.state.paused; this.sound.playUi(); this.hud.sync(this.state); } }
  triggerTransition(alpha = 0.72) { this.state.transitionAlpha = Math.max(this.state.transitionAlpha ?? 0, alpha); }

  launchExpedition() {
    this.sound.unlock(); this.resetWorld('flight'); this.triggerTransition(0.75); this.hud.reset(); this.hud.sync(this.state);
    const idle = window.requestIdleCallback ?? ((fn) => setTimeout(fn, 140));
    idle(() => { const p = getPlanetById(this.state.system, this.state.ship.targetPlanetId); if (p) generatePlanetTerrain(p); });
  }

  performScan() {
    if (this.state.log.ended) return;
    this.sound.unlock();

    if (this.state.mode === 'flight') {
      const res = triggerOrbitalScan(this.state.ship, this.state.system, this.state.scanState);
      if (res.ok) this.sound.playScan();
    } else if (this.state.mode === 'surface' && this.state.expedition) {
      const res = triggerSurfacePing(this.state.expedition, this.state.ship);
      if (res.ok) this.sound.playScan();
    }
    this.hud.sync(this.state);
  }

  performPrimaryAction() {
    if (this.state.log.ended) return;
    this.sound.unlock();

    if (this.state.mode === 'flight') {
      const orbitId = this.state.ship.orbitingPlanetId;
      if (orbitId) {
        const planet = getPlanetById(this.state.system, orbitId);
        if (!planet || getRevealedSiteCount(planet) === 0) return;
        if (this.state.ship.fuel < GAME_CONFIG.landingFuelCost) return;

        this.state.ship.fuel = Math.max(0, this.state.ship.fuel - GAME_CONFIG.landingFuelCost);
        this.state.ship.vx = 0; this.state.ship.vy = 0; this.state.ship.hitImpulse = 0.4;
        this.state.surfacePlanetId = planet.id; this.state.expedition = createSurfaceExpedition(planet);
        this.state.mode = 'surface'; this.triggerTransition(0.82); this.sound.playLand(); this.hud.sync(this.state);
        return;
      }
      if (this.state.ship.dockedAtOrrery && this.state.system.dock) {
        const dock = this.state.system.dock;
        if (!dock.resupplyUsed) {
          dock.resupplyUsed = true;
          this.state.ship.fuel = Math.min(this.state.ship.maxFuel, this.state.ship.fuel + dock.resupplyAmount);
          this.state.ship.hull = Math.min(this.state.ship.maxHull, this.state.ship.hull + dock.resupplyAmount);
          this.state.log.banner = { planetName: 'ORRERY DOCK', title: 'Emergency Fuel & Hull Repair', desc: 'Survey carrier pumped reserve hydrazine and patched hull plating.', rewardBadge: `+${dock.resupplyAmount} FUEL · +${dock.resupplyAmount} HULL`, points: 0, timer: 3.5 };
          this.sound.playResupply(); this.hud.sync(this.state);
        } else {
          const worldCount = countWorldDiscoveries(this.state.system);
          if (worldCount >= 6) {
            this.state.log.score += Math.round(this.state.ship.fuel * GAME_CONFIG.remainingFuelScoreFactor);
            this.state.log.ended = true; this.state.log.victory = worldCount >= this.state.log.totalTarget;
            this.state.log.endReason = 'Safely docked at Orrery Carrier with survey catalog secured.';
            this.sound.playResupply(); this.hud.sync(this.state);
          }
        }
      }
    } else if (this.state.mode === 'surface') {
      this.state.ship.fuel = Math.max(0, this.state.ship.fuel - GAME_CONFIG.liftoffFuelCost);
      this.state.expedition = null; this.state.surfacePlanetId = null; this.state.mode = 'flight';
      this.triggerTransition(0.78); this.sound.playLiftoff(); this.hud.sync(this.state);
    }
  }

  toggleStarMap() {
    if (this.state.mode === 'title' || this.state.log.ended) return;
    this.state.paused = false;
    if (this.state.mode === 'starmap') this.state.mode = this.state.previousMode || 'flight';
    else { this.state.previousMode = this.state.mode; this.state.mode = 'starmap'; }
    this.triggerTransition(0.42); this.sound.playUi(); this.hud.sync(this.state);
  }

  handleCanvasHover(x, y) {
    if (this.state.paused) { this.canvas.style.cursor = 'pointer'; return; }
    if (this.state.mode === 'starmap') {
      const hit = hitTestStarMap(x, y, this.width, this.height, this.state.system);
      this.state.hoveredPlanetId = hit ? hit.id : null;
      this.canvas.style.cursor = hit ? 'pointer' : 'crosshair';
      return;
    }
    this.state.hoveredPlanetId = null;
    if (this.state.mode === 'flight') {
      if (Math.hypot(x - 86, y - (this.height - 134)) <= 62) { this.canvas.style.cursor = 'pointer'; return; }
      const camX = this.state.camX ?? (this.state.ship.x + 115), camY = this.state.camY ?? this.state.ship.y;
      const wx = x - this.width * 0.5 + camX, wy = y - this.height * 0.5 + camY;
      this.canvas.style.cursor = this.state.system.planets.some((p) => p.signalVisible && Math.hypot(wx - p.x, wy - p.y) <= p.radius + 45) ? 'pointer' : 'crosshair';
    } else if (this.state.mode === 'surface' && this.state.expedition) {
      const vp = this.renderer.getSurfaceViewport(this.width, this.height, this.state.expedition), exp = this.state.expedition;
      const sx = (x - vp.ox) / vp.scale, sy = (y - vp.oy) / vp.scale;
      this.canvas.style.cursor = Math.hypot(sx - exp.padX, sy - exp.padY) <= 38 && Math.hypot(exp.rover.x - exp.padX, exp.rover.y - exp.padY) <= 72 ? 'pointer' : 'crosshair';
    } else {
      this.canvas.style.cursor = 'crosshair';
    }
  }

  handleCanvasClick(x, y) {
    if (this.state.paused) { this.togglePause(); return; }
    if (this.state.mode === 'starmap') {
      const hit = hitTestStarMap(x, y, this.width, this.height, this.state.system);
      if (hit) {
        if (this.state.ship.targetPlanetId === hit.id) this.toggleStarMap();
        else this.selectTargetPlanet(hit.id);
      }
      return;
    }

    if (this.state.mode === 'surface' && this.state.expedition) {
      const vp = this.renderer.getSurfaceViewport(this.width, this.height, this.state.expedition), exp = this.state.expedition;
      const sx = (x - vp.ox) / vp.scale, sy = (y - vp.oy) / vp.scale;
      if (Math.hypot(sx - exp.padX, sy - exp.padY) <= 38 && Math.hypot(exp.rover.x - exp.padX, exp.rover.y - exp.padY) <= 72) {
        this.performPrimaryAction(); return;
      }
      if (sx >= 0 && sx <= exp.terrain.width && sy >= 0 && sy <= exp.terrain.height) exp.rover.waypoint = { x: sx, y: sy };
      return;
    }

    if (this.state.mode === 'flight') {
      if (Math.hypot(x - 86, y - (this.height - 134)) <= 62) { this.toggleStarMap(); return; }
      const camX = this.state.camX ?? (this.state.ship.x + 115), camY = this.state.camY ?? this.state.ship.y;
      const wx = x - this.width * 0.5 + camX, wy = y - this.height * 0.5 + camY;
      for (const planet of this.state.system.planets) {
        if (planet.signalVisible && Math.hypot(wx - planet.x, wy - planet.y) <= planet.radius + 45) {
          this.selectTargetPlanet(planet.id); break;
        }
      }
    }
  }

  handleResize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.width = Math.max(640, Math.floor(rect.width)); this.height = Math.max(480, Math.floor(rect.height));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.floor(this.width * this.dpr); this.canvas.height = Math.floor(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  step(dt) {
    const clampedDt = Math.min(0.05, Math.max(0.001, dt)), st = this.state;
    st.clock += clampedDt;
    if (st.transitionAlpha > 0) st.transitionAlpha = Math.max(0, st.transitionAlpha - clampedDt * 3.4);
    if (st.log.banner && st.log.banner.timer > 0) st.log.banner.timer = Math.max(0, st.log.banner.timer - clampedDt);
    if (!st.log.ended && !st.paused) {
      const moveInput = this.input.getMovementState();
      updateAsteroidBelt(st.hazardField, clampedDt);
      if (st.mode === 'flight') {
        updateOrbitalFlight(st.ship, moveInput, st.system, clampedDt);
        if (resolveAsteroidCollisions(st.ship, st.hazardField)) this.sound.playImpact();
        collectNearbySalvage(st.ship, st.hazardField, (b) => { recordSalvage(st.log, st.ship, b); this.sound.playDiscovery(); });
        sampleCometTail(st.ship, st.hazardField, (c) => { recordCometSample(st.log, st.ship, c); this.sound.playDiscovery(); });
        updateSolarCoronaScoop(st.ship, st.system, clampedDt);
        if (st.ship.thrusting) this.sound.playThrustPulse(performance.now());
        updateOrbitalScans(st.scanState, st.system, clampedDt, (_pl, newly) => { if (newly > 0) this.sound.playScanEcho(newly); }, st.hazardField);
        const tx = st.ship.x + 115 + Math.max(-46, Math.min(46, st.ship.vx * 0.22)), ty = st.ship.y + Math.max(-34, Math.min(34, st.ship.vy * 0.22));
        if (Math.hypot(tx - st.camX, ty - st.camY) > 380) { st.camX = tx; st.camY = ty; }
        else { const lerp = 1 - Math.exp(-7 * clampedDt); st.camX += (tx - st.camX) * lerp; st.camY += (ty - st.camY) * lerp; }
      } else if (st.mode === 'surface' && st.expedition) {
        const planet = getPlanetById(st.system, st.surfacePlanetId);
        if (planet) updateSurfaceRover(st.expedition, planet, st.ship, moveInput, clampedDt, (site) => { st.ship.hitImpulse = 0.35; const res = recordDiscovery(st.log, st.ship, st.system, planet, site); if (res?.worldJustCompleted) this.sound.playWorldComplete(); else this.sound.playDiscovery(); });
        if (st.ship.hitImpulse > 0) st.ship.hitImpulse = Math.max(0, st.ship.hitImpulse - clampedDt * 2.5);
        if (st.expedition.rover.extractingSiteId) this.sound.playExtractTick(st.expedition.rover.extractProgress, performance.now());
      }
      if ((st.mode === 'flight' || st.mode === 'surface') && (st.ship.fuel / st.ship.maxFuel < 0.22 || st.ship.hull / st.ship.maxHull < 0.3)) this.sound.playWarning(performance.now());
      evaluateExpeditionStatus(st.log, st.ship, st.mode);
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
