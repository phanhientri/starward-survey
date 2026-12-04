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

  const seq = (arr) => arr.forEach((n) => tone(...n));
  const chord = (fs, dur, g, step) => fs.forEach((f, i) => tone(f, dur, i < 2 ? 'triangle' : 'sine', g, i * step));

  return {
    unlock() { ensureContext(); }, isMuted() { return muted; }, toggleMute() { muted = !muted; try { localStorage.setItem('starward_muted', muted ? '1' : '0'); } catch {} return muted; },
    playScan() { seq([[420, 0.28, 'sine', 0.09, 0], [640, 0.34, 'triangle', 0.06, 0.08]]); },
    playScanEcho(c) { for (let i = 0; i < Math.min(3, c); i++) tone(760 + i * 110, 0.22, 'sine', 0.06, 0.14 + i * 0.1); },
    playDiscovery() { seq([[392, 0.26, 'triangle', 0.09, 0], [493.88, 0.28, 'triangle', 0.09, 0.08], [587.33, 0.34, 'sine', 0.1, 0.16], [783.99, 0.45, 'sine', 0.08, 0.25]]); },
    playWorldComplete() { chord([392, 493.88, 587.33, 783.99, 880], 0.34, 0.085, 0.075); },
    playVictory() { chord([392, 493.88, 587.33, 783.99, 987.77, 1174.66], 0.42, 0.09, 0.08); },
    playLand() { seq([[220, 0.25, 'sawtooth', 0.05, 0], [165, 0.32, 'triangle', 0.07, 0.12]]); },
    playLiftoff() { seq([[190, 0.18, 'triangle', 0.06, 0], [310, 0.24, 'sine', 0.07, 0.08]]); },
    playUi() { tone(540, 0.07, 'sine', 0.04, 0); },
    playThrustPulse(t) { if (t - lastThrustTick >= 140) { lastThrustTick = t; tone(95 + Math.random() * 18, 0.12, 'sawtooth', 0.022, 0); } },
    playBrakePulse(t) { if (t - lastBrakeTick >= 130) { lastBrakeTick = t; tone(260 + Math.random() * 35, 0.08, 'triangle', 0.02, 0); } },
    playResupply() { seq([[330, 0.2, 'sine', 0.07, 0], [440, 0.22, 'sine', 0.07, 0.09], [660, 0.3, 'triangle', 0.08, 0.18]]); },
    playImpact() { seq([[110, 0.22, 'square', 0.06, 0], [72, 0.28, 'sawtooth', 0.05, 0.04]]); },
    playExtractTick(p, t) { if (t - lastExtractTick >= 180) { lastExtractTick = t; tone(360 + Math.min(1, p) * 320, 0.09, 'sine', 0.035, 0); } },
    playScoopPulse(t) { if (t - lastScoopTick >= 220) { lastScoopTick = t; seq([[520 + Math.random() * 40, 0.14, 'sine', 0.025, 0], [780, 0.14, 'triangle', 0.02, 0.04]]); } },
    playSlingshot(t) { if (t - lastSlingTick >= 900) { lastSlingTick = t; seq([[340, 0.14, 'sine', 0.04, 0], [510, 0.22, 'triangle', 0.04, 0.07]]); } },
    playOrbitLock() { seq([[587.33, 0.11, 'sine', 0.035, 0], [783.99, 0.16, 'triangle', 0.035, 0.06]]); },
    playHazardTick(t) { if (t - lastHazardTick >= 380) { lastHazardTick = t; tone(145 + Math.random() * 45, 0.09, 'sawtooth', 0.028, 0); } },
    playWarning(t) { if (t - lastWarningTick >= 3600) { lastWarningTick = t; seq([[280, 0.11, 'triangle', 0.045, 0], [220, 0.14, 'triangle', 0.04, 0.14]]); } },
  };
}
