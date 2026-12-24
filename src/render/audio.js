// Procedural Web Audio ambience and interface cues. No external sound files.
const stored = (key, fallback) => {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
};
const remember = (key, value) => {
  try { localStorage.setItem(key, value); } catch { /* private browsing */ }
};

export class Sound {
  constructor() {
    this.muted = stored('mmudzi-muted', '0') === '1';
    this.ctx = null;
    this.master = null;
    this.rainGain = null;
    this.windGain = null;
    this.millGain = null;
    this.birdAt = 4;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.75;
      this.master.connect(this.ctx.destination);

      // Two seconds of white noise, looped through filters for rain and wind.
      const len = this.ctx.sampleRate * 2;
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      noise.loop = true;

      const rainFilter = this.ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1400;
      rainFilter.Q.value = 0.5;
      this.rainGain = this.ctx.createGain();
      this.rainGain.gain.value = 0;
      noise.connect(rainFilter).connect(this.rainGain).connect(this.master);

      const windFilter = this.ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 320;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0;
      noise.connect(windFilter).connect(this.windGain).connect(this.master);
      noise.start();

      // Low diesel hum when a mill is running.
      const mill = this.ctx.createOscillator();
      mill.type = 'sawtooth';
      mill.frequency.value = 54;
      const millFilter = this.ctx.createBiquadFilter();
      millFilter.type = 'lowpass';
      millFilter.frequency.value = 180;
      this.millGain = this.ctx.createGain();
      this.millGain.gain.value = 0;
      mill.connect(millFilter).connect(this.millGain).connect(this.master);
      mill.start();
    } catch {
      this.ctx = null;
    }
  }

  toggle() {
    this.muted = !this.muted;
    remember('mmudzi-muted', this.muted ? '1' : '0');
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.75;
    if (!this.muted) this.unlock();
    return this.muted;
  }

  // Short pitched tones for clicks, construction, trade, alerts and progress.
  cue(kind) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const notes = {
      click: [[440, 0.045]],
      coin: [[660, 0.07], [880, 0.09]],
      build: [[220, 0.08], [330, 0.08]],
      error: [[180, 0.14]],
      star: [[523, 0.09], [659, 0.09], [784, 0.16]],
    }[kind] || [[440, 0.045]];
    const now = this.ctx.currentTime;
    let t = now;
    for (const [freq, dur] of notes) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = kind === 'error' ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(kind === 'click' ? 0.035 : 0.075, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
      t += dur * 0.8;
    }
  }

  chirp() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1900 + Math.random() * 700, now);
    osc.frequency.exponentialRampToValueAtTime(2800, now + 0.07);
    osc.frequency.exponentialRampToValueAtTime(1700, now + 0.16);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.018, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  update(dt, { hour, pouring, rainy, mills, paused }) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const k = 1 - Math.exp(-dt * 1.6);
    const day = hour >= 5 && hour < 19;
    const rain = !paused && pouring ? 0.055 : rainy ? 0.008 : 0;
    const wind = paused ? 0.002 : rainy ? 0.012 : 0.018;
    this.rainGain.gain.value += (rain - this.rainGain.gain.value) * k;
    this.windGain.gain.value += (wind - this.windGain.gain.value) * k;
    this.millGain.gain.value += ((!paused && mills ? 0.012 : 0) - this.millGain.gain.value) * k;
    this.birdAt -= dt;
    if (this.birdAt <= 0) {
      this.birdAt = 3 + Math.random() * 7;
      if (!paused && !pouring && day) this.chirp();
    }
  }
}
