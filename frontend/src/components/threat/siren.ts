// Small Web Audio siren: no audio files needed. Browsers only allow sound
// after the user has interacted with the page, so the context is unlocked on
// the first click / key press.

let ctx: AudioContext | null = null;

export function unlockAudio() {
  if (typeof window === "undefined") return;
  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume();
}

const tone = (freq: number, start: number, dur: number, gain = 0.15) => {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = "square";
  osc.frequency.setValueAtTime(freq, ctx.currentTime + start);
  g.gain.setValueAtTime(gain, ctx.currentTime + start);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(ctx.currentTime + start);
  osc.stop(ctx.currentTime + start + dur);
};

/** Two-tone siren for critical/high, a double beep for medium/low. */
export function playSiren(urgent: boolean) {
  if (!ctx || ctx.state !== "running") return false;
  if (urgent) {
    for (let i = 0; i < 6; i++) tone(i % 2 ? 660 : 880, i * 0.35, 0.33);
  } else {
    tone(740, 0, 0.15, 0.1);
    tone(740, 0.25, 0.15, 0.1);
  }
  return true;
}
