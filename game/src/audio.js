export function createSoundEngine() {
  let ctx = null, muted = false, lastThrustTick = 0, lastBrakeTick = 0, lastExtractTick = 0, lastWarningTick = 0, lastScoopTick = 0, lastSlingTick = 0, lastHazardTick = 0;
  try { muted = localStorage.getItem('starward_muted') === '1'; } catch {}

  function ensureContext() {
    if (muted) return null;
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return ctx; }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try { ctx = new AudioCtx(); } catch { return null; }
    return ctx;
  }

  function tone(freq, duration, type = 'sine', gainVal = 0.08, delay = 0) {
    const audio = ensureContext(); if (!audio) return;
    const now = audio.currentTime + delay, osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now); gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.02); gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain); gain.connect(audio.destination); osc.start(now); osc.stop(now + duration + 0.03);
  }

  return {
    unlock() { ensureContext(); }, isMuted() { return muted; }, toggleMute() { muted = !muted; try { localStorage.setItem('starward_muted', muted ? '1' : '0'); } catch {} return muted; },
    playScan() { tone(420, 0.28, 'sine', 0.09, 0); tone(640, 0.34, 'triangle', 0.06, 0.08); },
    playScanEcho(count) { for (let i = 0; i < Math.min(3, count); i++) tone(760 + i * 110, 0.22, 'sine', 0.06, 0.14 + i * 0.1); },
    playDiscovery() { tone(392, 0.26, 'triangle', 0.09, 0); tone(493.88, 0.28, 'triangle', 0.09, 0.08); tone(587.33, 0.34, 'sine', 0.1, 0.16); tone(783.99, 0.45, 'sine', 0.08, 0.25); },
    playWorldComplete() { [392, 493.88, 587.33, 783.99, 880].forEach((f, i) => tone(f, 0.34, i < 2 ? 'triangle' : 'sine', 0.085, i * 0.075)); },
    playVictory() { [392, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((f, i) => tone(f, 0.42, i < 2 ? 'triangle' : 'sine', 0.09, i * 0.08)); },
    playLand() { tone(220, 0.25, 'sawtooth', 0.05, 0); tone(165, 0.32, 'triangle', 0.07, 0.12); },
    playLiftoff() { tone(190, 0.18, 'triangle', 0.06, 0); tone(310, 0.24, 'sine', 0.07, 0.08); },
    playUi() { tone(540, 0.07, 'sine', 0.04, 0); },
    playThrustPulse(nowMs) { if (nowMs - lastThrustTick < 140) return; lastThrustTick = nowMs; tone(95 + Math.random() * 18, 0.12, 'sawtooth', 0.022, 0); },
    playBrakePulse(nowMs) { if (nowMs - lastBrakeTick < 130) return; lastBrakeTick = nowMs; tone(260 + Math.random() * 35, 0.08, 'triangle', 0.02, 0); },
    playResupply() { tone(330, 0.2, 'sine', 0.07, 0); tone(440, 0.22, 'sine', 0.07, 0.09); tone(660, 0.3, 'triangle', 0.08, 0.18); },
    playImpact() { tone(110, 0.22, 'square', 0.06, 0); tone(72, 0.28, 'sawtooth', 0.05, 0.04); },
    playExtractTick(progress, nowMs) { if (nowMs - lastExtractTick < 180) return; lastExtractTick = nowMs; tone(360 + Math.min(1, progress) * 320, 0.09, 'sine', 0.035, 0); },
    playScoopPulse(nowMs) { if (nowMs - lastScoopTick < 220) return; lastScoopTick = nowMs; tone(520 + Math.random() * 40, 0.14, 'sine', 0.025, 0); tone(780, 0.14, 'triangle', 0.02, 0.04); },
    playSlingshot(nowMs) { if (nowMs - lastSlingTick < 900) return; lastSlingTick = nowMs; tone(340, 0.14, 'sine', 0.04, 0); tone(510, 0.22, 'triangle', 0.04, 0.07); },
    playOrbitLock() { tone(587.33, 0.11, 'sine', 0.035, 0); tone(783.99, 0.16, 'triangle', 0.035, 0.06); },
    playHazardTick(nowMs) { if (nowMs - lastHazardTick < 380) return; lastHazardTick = nowMs; tone(145 + Math.random() * 45, 0.09, 'sawtooth', 0.028, 0); },
    playWarning(nowMs) { if (nowMs - lastWarningTick < 3600) return; lastWarningTick = nowMs; tone(280, 0.11, 'triangle', 0.045, 0); tone(220, 0.14, 'triangle', 0.04, 0.14); },
  };
}
