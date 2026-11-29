// Skyfall Isles — synthesized WebAudio sounds.
// Every sound is made from oscillators and filtered noise at runtime, so the
// game ships no audio files and makes no network requests.

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.22;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  get ready() {
    return Boolean(this.ctx && this.master) && !this.muted;
  }

  tone({ freq = 440, to = null, dur = 0.16, type = 'sine', gain = 0.5, delay = 0 }) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    amp.gain.setValueAtTime(0.0001, t0);
    amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp);
    amp.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise({ dur = 0.14, gain = 0.35, cutoff = 900, delay = 0 }) {
    if (!this.ready) return;
    const t0 = this.ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.4), t0 + dur);
    const amp = this.ctx.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(amp);
    amp.connect(this.master);
    src.start(t0);
  }

  jump() {
    this.tone({ freq: 300, to: 520, dur: 0.14, type: 'triangle', gain: 0.18 });
  }

  mine() {
    this.noise({ dur: 0.12, gain: 0.3, cutoff: 1400 });
    this.tone({ freq: 190, to: 120, dur: 0.1, type: 'square', gain: 0.1 });
  }

  place() {
    this.noise({ dur: 0.09, gain: 0.2, cutoff: 700 });
    this.tone({ freq: 150, to: 90, dur: 0.1, type: 'triangle', gain: 0.16 });
  }

  flip() {
    this.tone({ freq: 210, to: 620, dur: 0.3, type: 'sawtooth', gain: 0.11 });
    this.tone({ freq: 420, to: 1240, dur: 0.32, type: 'sine', gain: 0.14, delay: 0.03 });
    this.noise({ dur: 0.26, gain: 0.12, cutoff: 600 });
  }

  crystal() {
    const notes = [660, 880, 1320];
    notes.forEach((freq, i) => {
      this.tone({ freq, dur: 0.24, type: 'sine', gain: 0.24, delay: i * 0.06 });
    });
  }

  hurt() {
    this.tone({ freq: 280, to: 70, dur: 0.5, type: 'sawtooth', gain: 0.2 });
    this.noise({ dur: 0.4, gain: 0.18, cutoff: 500 });
  }

  win() {
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((freq, i) => {
      this.tone({ freq, dur: 0.7, type: 'triangle', gain: 0.2, delay: i * 0.11 });
    });
  }

  lose() {
    const notes = [392, 330, 262, 196];
    notes.forEach((freq, i) => {
      this.tone({ freq, dur: 0.5, type: 'sine', gain: 0.18, delay: i * 0.14 });
    });
  }

  tick() {
    this.tone({ freq: 880, dur: 0.05, type: 'square', gain: 0.05 });
  }
}
