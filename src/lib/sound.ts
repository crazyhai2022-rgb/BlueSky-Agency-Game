let ctx: AudioContext | null = null;
const KEY = 'bsg-muted';
export const isMuted = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
export const setMuted = (m: boolean) => { try { localStorage.setItem(KEY, m ? '1' : '0'); } catch { /* private mode */ } };
/** Must be called from a tap/click at least once, otherwise the browser blocks audio. */
export async function enableAudio() {
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') await ctx.resume();
  return ctx.state === 'running';
}
export const audioReady = () => ctx?.state === 'running';
export function beep(freq = 660, ms = 90, delay = 0, type: OscillatorType = 'triangle') {
  if (!ctx || ctx.state !== 'running') return;
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + delay / 1000;
  o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + ms / 1000);
}
export const chime = () => { beep(784, 140); beep(1047, 220, 130); };
export function gameSound(kind: 'tap' | 'win' | 'lose' | 'tick' | 'spin') {
  if (isMuted()) return;
  void enableAudio().then(() => {
    if (kind === 'tap') beep(520, 60);
    if (kind === 'tick') beep(880, 40);
    if (kind === 'win') [523, 659, 784, 1047].forEach((f, i) => beep(f, 140, i * 110));
    if (kind === 'lose') [330, 247].forEach((f, i) => beep(f, 200, i * 160, 'sine'));
    if (kind === 'spin') for (let i = 0; i < 18; i++) beep(700, 25, i * i * 11);
  }).catch(() => undefined);
}
