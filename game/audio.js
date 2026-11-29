// audio.js — all sound is synthesized with WebAudio. No audio files, no network.
// Thuds, snaps, booms and a little win fanfare, all from oscillators + filtered noise.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this._noiseBuf = null;
  }

  ensure() {
    if (!this.ctx) {
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      } catch { this.ctx = null; }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  _noise() {
    if (!this._noiseBuf) {
      const len = this.ctx.sampleRate * 0.5;
      this._noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this._noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    return this._noiseBuf;
  }

  _burst(dur, filterFreq, gain, type = 'lowpass') {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noise();
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f); f.connect(g); g.connect(this.ctx.destination);
    src.start(t); src.stop(t + dur);
  }

  _tone(freq, dur, gain, type = 'sine', slideTo = null) {
    if (this.muted || !this.ensure()) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.ctx.destination);
    o.start(t); o.stop(t + dur);
  }

  thud(strength = 1) {
    const s = Math.min(1, strength / 10);
    this._burst(0.12, 300, 0.25 * s + 0.05);
    this._tone(90, 0.12, 0.2 * s + 0.03, 'sine', 45);
  }

  snap() {
    this._burst(0.06, 2400, 0.22, 'bandpass');
    this._tone(1400, 0.05, 0.08, 'square', 700);
  }

  boom() {
    this._burst(0.6, 220, 0.6);
    this._tone(70, 0.55, 0.5, 'sine', 28);
    this._burst(0.25, 3000, 0.15, 'highpass');
  }

  pluck() {
    this._tone(520, 0.09, 0.12, 'triangle', 380);
  }

  click() {
    this._tone(900, 0.04, 0.08, 'square', 700);
  }

  launch() {
    this._tone(300, 0.18, 0.14, 'sine', 620);
  }

  win() {
    if (this.muted || !this.ensure()) return;
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => {
      setTimeout(() => this._tone(f, 0.28, 0.16, 'triangle'), i * 110);
    });
  }
}
