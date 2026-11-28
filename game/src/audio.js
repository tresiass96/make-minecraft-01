// Small synthesised sounds: no audio files, just short WebAudio bleeps.

let context = null;
let master = null;

function audio() {
  if (!context) {
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
    master = context.createGain();
    master.gain.value = 0.18;
    master.connect(context.destination);
  }
  if (context.state === 'suspended') context.resume();
  return context;
}

function tone(freq, duration, { type = 'triangle', slide = 0, gain = 0.6, delay = 0 } = {}) {
  const ctx = audio();
  if (!ctx) return;
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), start + duration);
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp).connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function chord(notes, duration, options = {}) {
  notes.forEach((freq, index) => tone(freq, duration, { ...options, delay: (options.delay ?? 0) + index * 0.07 }));
}

export function unlockAudio() {
  audio();
}

// Browsers start audio only after a gesture; the first click or key press does it.
window.addEventListener('pointerdown', unlockAudio, { once: true });
window.addEventListener('keydown', unlockAudio, { once: true });

export const sfx = {
  jump() {
    tone(240, 0.12, { type: 'sine', slide: 180 });
  },
  mine(kind) {
    tone(kind === 'stone' ? 120 : 180, 0.09, { type: 'square', slide: -40, gain: 0.35 });
    tone(90, 0.12, { type: 'triangle', gain: 0.3, slide: -20 });
  },
  build() {
    tone(320, 0.08, { type: 'triangle', slide: 120, gain: 0.45 });
  },
  flip() {
    tone(200, 0.35, { type: 'sawtooth', slide: 520, gain: 0.22 });
    tone(140, 0.4, { type: 'sine', slide: 300, gain: 0.25, delay: 0.03 });
  },
  crystal() {
    chord([880, 1174, 1568], 0.32, { type: 'sine', gain: 0.4 });
  },
  hurt() {
    tone(180, 0.4, { type: 'sawtooth', slide: -120, gain: 0.35 });
  },
  win() {
    chord([523, 659, 784, 1046], 0.5, { type: 'triangle', gain: 0.4 });
  },
  lose() {
    chord([330, 262, 196], 0.55, { type: 'sine', gain: 0.35 });
  },
};
