// Offline Web Audio synthesizer for subtle, crisp tactile feedback (no external audio files)

let audioCtx = null;

function getCtx() {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx) {
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, startOffset, duration, gainPeak = 0.08, type = 'sine') {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playTap(enabled) {
  if (!enabled) return;
  try {
    playTone(540, 0, 0.06, 0.045, 'triangle');
  } catch {
    // Ignore audio context errors
  }
}

export function playComplete(enabled) {
  if (!enabled) return;
  try {
    playTone(523.25, 0, 0.14, 0.065, 'sine');     // C5
    playTone(659.25, 0.08, 0.18, 0.07, 'sine');   // E5
    playTone(783.99, 0.16, 0.28, 0.075, 'sine');  // G5
  } catch {
    // Ignore
  }
}

export function playLevelUp(enabled) {
  if (!enabled) return;
  try {
    playTone(523.25, 0, 0.13, 0.07, 'triangle');     // C5
    playTone(659.25, 0.09, 0.13, 0.075, 'triangle'); // E5
    playTone(783.99, 0.18, 0.14, 0.08, 'triangle');  // G5
    playTone(1046.5, 0.28, 0.42, 0.085, 'sine');     // C6
  } catch {
    // Ignore
  }
}

export function playTimerDone(enabled) {
  if (!enabled) return;
  try {
    playTone(880, 0, 0.16, 0.09, 'sine');
    playTone(880, 0.22, 0.16, 0.09, 'sine');
    playTone(1174.66, 0.44, 0.38, 0.1, 'sine');
  } catch {
    // Ignore
  }
}
