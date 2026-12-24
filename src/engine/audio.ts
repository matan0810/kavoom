// Tiny synthesized sound effects.
//
// Browsers (iPhones most strictly) let a page make sound only after the person
// has touched or pressed something, and only if the audio is switched on during
// that very touch. unlock() is called on every touch, click and key press for
// that reason (see engine/index.ts), and only there: switching audio on at any
// other moment is refused and makes the browser complain. Until the first touch
// the game is silent, which matters for a page that opens straight into a match.

interface Tone {
  type?: OscillatorType;
  vol?: number;
  to?: number; // the pitch slides there
  delay?: number;
}

export class Sfx {
  enabled = true;
  volume = 1;
  private ctx: AudioContext | null = null;

  unlock(): void {
    if (!this.enabled) return;
    try {
      this.ctx ??= new (window.AudioContext ?? window.webkitAudioContext)();
      if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    } catch {
      this.enabled = false; // no audio on this device: stay silent
    }
  }

  private tone(
    freq: number,
    dur: number,
    { type = 'square', vol = 0.06, to = freq, delay = 0 }: Tone = {},
  ): void {
    if (!this.enabled || this.volume <= 0) return;
    if (this.ctx?.state !== 'running') return; // not switched on by a touch yet
    try {
      const t = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
      gain.gain.setValueAtTime(Math.max(0.0002, vol * this.volume), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch {
      this.enabled = false;
    }
  }

  tick(): void {
    this.tone(440, 0.09);
  }
  go(): void {
    this.tone(880, 0.18);
  }
  death(): void {
    this.tone(220, 0.35, { type: 'sawtooth', vol: 0.09, to: 50 });
  }
  pickup(): void {
    this.tone(520, 0.12, { type: 'triangle', vol: 0.1, to: 1040 });
  }
  clear(): void {
    this.tone(900, 0.3, { type: 'sine', vol: 0.09, to: 200 });
  }
  round(): void {
    [523, 659].forEach((f, i) =>
      this.tone(f, 0.14, { type: 'triangle', vol: 0.09, delay: i * 0.12 }),
    );
  }
  win(): void {
    [523, 659, 784, 1047].forEach((f, i) =>
      this.tone(f, 0.2, { type: 'triangle', vol: 0.1, delay: i * 0.13 }),
    );
  }
}
