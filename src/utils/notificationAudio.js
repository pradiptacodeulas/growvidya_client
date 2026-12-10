let sharedAudioContext = null;

/**
 * Synthesizes a soft, pleasant notification chime using a single reused Web Audio API context.
 * Reusing one AudioContext prevents hitting browser hardware limits (~6 contexts per tab).
 */
export const playNotificationChime = () => {
  if (typeof window === 'undefined') return;

  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
      sharedAudioContext = new AudioContextClass();
    }

    const ctx = sharedAudioContext;

    // Browser autoplay policy check: resume if suspended
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    // Two-tone bell harmonics (880Hz A5 -> 1320Hz E6)
    const now = ctx.currentTime;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1320, now + 0.1);

    // Smooth envelope attack and decay
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.35);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch (_) {}
    };
  } catch (_) {
    // Graceful fallback if audio is restricted
  }
};
