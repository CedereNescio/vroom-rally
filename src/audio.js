/**
 * Minimal Web Audio synthesizer for navigator chirps and finish chime.
 * No external audio files required (zero 404 risk on GitHub Pages).
 */
export class RallyAudio {
  constructor() {
    this.ctx = null;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  playChirp(severity = 'warn') {
    this.unlock();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    if (severity === 'danger') {
      // Double sharp rally pace-note beep
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.setValueAtTime(1180, now + 0.075);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      gain.gain.setValueAtTime(0.15, now + 0.078);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (severity === 'finish') {
      // Crisp upbeat checkered-flag chord chirp
      const freqs = [587.33, 880, 1174.66];
      freqs.forEach((f, i) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, now + i * 0.06);
        g.gain.setValueAtTime(0.001, now + i * 0.06);
        g.gain.linearRampToValueAtTime(0.12, now + i * 0.06 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.42);
        o.connect(g).connect(this.ctx.destination);
        o.start(now + i * 0.06);
        o.stop(now + i * 0.06 + 0.45);
      });
    } else {
      // Clean single co-driver chirp
      osc.type = 'sine';
      osc.frequency.setValueAtTime(740, now);
      osc.frequency.exponentialRampToValueAtTime(1040, now + 0.085);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.11, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      osc.connect(gain).connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    }
  }
}
