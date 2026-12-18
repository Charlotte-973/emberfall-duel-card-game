// audio.js — every sound is synthesised with WebAudio; no audio files.
// Card snaps, ember chimes, thumps, a fanfare for victory, a fall for defeat.

let ctx = null;
let muted = false;

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.16, slide = 0, delay = 0 } = {}) {
  const a = ac(); if (!a || muted) return;
  const t0 = a.currentTime + delay;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, { gain = 0.12, freq = 1200, delay = 0 } = {}) {
  const a = ac(); if (!a || muted) return;
  const t0 = a.currentTime + delay;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(); src.buffer = buf;
  const filter = a.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const g = a.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(a.destination);
  src.start(t0);
}

export const sfx = {
  draw()    { noiseBurst(0.12, { gain: 0.05, freq: 2400 }); },
  select()  { tone(660, 0.07, { type: 'triangle', gain: 0.07 }); },
  play()    { noiseBurst(0.09, { gain: 0.14, freq: 900 }); tone(180, 0.14, { type: 'triangle', gain: 0.14, slide: -60 }); },
  kindle()  { tone(880, 0.16, { type: 'triangle', gain: 0.12 }); tone(1320, 0.22, { type: 'triangle', gain: 0.1, delay: 0.07 }); },
  attack()  { noiseBurst(0.16, { gain: 0.16, freq: 500 }); tone(120, 0.2, { type: 'sawtooth', gain: 0.08, slide: -50 }); },
  hurt()    { tone(220, 0.18, { type: 'square', gain: 0.07, slide: -110 }); },
  heal()    { tone(523, 0.25, { type: 'sine', gain: 0.1 }); tone(784, 0.35, { type: 'sine', gain: 0.09, delay: 0.1 }); },
  death()   { noiseBurst(0.3, { gain: 0.12, freq: 300 }); tone(90, 0.35, { type: 'triangle', gain: 0.14, slide: -40 }); },
  turn()    { tone(440, 0.12, { type: 'triangle', gain: 0.08 }); tone(587, 0.16, { type: 'triangle', gain: 0.08, delay: 0.09 }); },
  error()   { tone(160, 0.12, { type: 'square', gain: 0.05 }); },
  win()     { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.14, delay: i * 0.14 })); },
  lose()    { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.13, delay: i * 0.2 })); },
};
