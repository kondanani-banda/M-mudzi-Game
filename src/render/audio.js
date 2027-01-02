// Procedural Web Audio ambience and interface cues. No external sound files.
const stored = (key, fallback) => {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
};
const remember = (key, value) => {
  try { localStorage.setItem(key, value); } catch { /* private browsing */ }
};

const VALID_RADIO = ['off', 'mbira', 'guitar', 'rain_roof'];

export class Sound {
  constructor() {
    this.muted = stored('mmudzi-muted', '0') === '1';
    const r = stored('mmudzi-radio', 'off');
    this.radioMode = VALID_RADIO.includes(r) ? r : 'off';
    this.ctx = null;
    this.master = null;
    this.rainGain = null;
    this.windGain = null;
    this.millGain = null;
    this.birdAt = 4;
    this.cricketAt = 2;
    this.roosterAt = 6;
    this.radioAt = 0.4;
    this.radioStep = 0;
    this.marketGain = null;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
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

      // Soft warm market murmur near stalls/market during the day.
      const mktFilter = this.ctx.createBiquadFilter();
      mktFilter.type = 'bandpass';
      mktFilter.frequency.value = 520;
      mktFilter.Q.value = 1.4;
      this.marketGain = this.ctx.createGain();
      this.marketGain.gain.value = 0;
      noise.connect(mktFilter).connect(this.marketGain).connect(this.master);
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

  setRadio(mode) {
    this.radioMode = VALID_RADIO.includes(mode) ? mode : 'off';
    remember('mmudzi-radio', this.radioMode);
    this.radioAt = 0.08;
    if (this.radioMode !== 'off' && !this.muted) this.unlock();
    return this.radioMode;
  }

  cycleRadio() {
    const idx = VALID_RADIO.indexOf(this.radioMode);
    return this.setRadio(VALID_RADIO[(idx + 1) % VALID_RADIO.length]);
  }

  // Warm D-major pentatonic thumb piano (mbira / kalimba) pluck.
  mbiraNote(step) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const scale = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99];
    const pattern = [0, 3, 5, 4, 2, 5, 6, 4, 1, 4, 7, 5, 3, 2, 0, 4];
    const freq = scale[pattern[step % pattern.length]];
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    harm.type = 'triangle';
    osc.frequency.value = freq;
    harm.frequency.value = freq * 2.0;
    const hg = this.ctx.createGain();
    hg.gain.value = 0.14;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.58);
    osc.connect(gain);
    harm.connect(hg).connect(gain);
    gain.connect(this.master);
    osc.start(now);
    harm.start(now);
    osc.stop(now + 0.62);
    harm.stop(now + 0.62);
  }

  // Gentle fingerstyle Malawi acoustic guitar warmth.
  guitarPluck(step) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const bass = [146.83, 196.0, 220.0, 146.83];
    const treble = [293.66, 369.99, 440.0, 493.88, 587.33];
    const bar = Math.floor(step / 4) % bass.length;
    const freq = (step % 4 === 0) ? bass[bar] : treble[(bar + step) % treble.length];
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filt = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(1600, now);
    filt.frequency.exponentialRampToValueAtTime(420, now + 0.65);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(step % 4 === 0 ? 0.042 : 0.028, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    osc.connect(filt).connect(gain).connect(this.master);
    osc.start(now);
    osc.stop(now + 0.76);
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
      harvest: [[440, 0.07], [554, 0.07], [659, 0.12]],
      fanfare: [[523, 0.09], [659, 0.09], [784, 0.1], [1047, 0.22]],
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

  cricket() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const pulses = 2 + Math.floor(Math.random() * 2);
    for (let i = 0; i < pulses; i++) {
      const t = now + i * 0.11;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 3900 + Math.random() * 500;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.006, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
      osc.connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + 0.085);
    }
  }

  thunder() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 1.4);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(160, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 1.3);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(now);
    src.stop(now + 1.4);
  }

  rooster() {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [[680, 760, 0.09, 0], [820, 720, 0.08, 0.1], [940, 1020, 0.11, 0.2], [960, 620, 0.32, 0.32]];
    for (const [f0, f1, dur, offset] of notes) {
      const t = now + offset;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1100;
      filter.Q.value = 2;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.014, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(filter).connect(gain).connect(this.master);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    }
  }

  update(dt, { hour, pouring, rainy, mills, nearMarket = false, paused }) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const k = 1 - Math.exp(-dt * 1.6);
    const day = hour >= 5 && hour < 19;
    const morning = hour >= 5.5 && hour < 7.8;
    const evening = hour >= 18.5 || hour < 5.5;
    const rainRoof = this.radioMode === 'rain_roof';
    const rain = rainRoof ? 0.045 : (!paused && pouring ? 0.055 : rainy ? 0.008 : 0);
    const wind = paused && !rainRoof ? 0.002 : rainy ? 0.012 : 0.018;
    const mkt = !paused && !pouring && day && nearMarket ? 0.016 : 0;
    this.rainGain.gain.value += (rain - this.rainGain.gain.value) * k;
    this.windGain.gain.value += (wind - this.windGain.gain.value) * k;
    this.millGain.gain.value += ((!paused && mills ? 0.012 : 0) - this.millGain.gain.value) * k;
    if (this.marketGain) this.marketGain.gain.value += (mkt - this.marketGain.gain.value) * k;
    this.birdAt -= dt;
    if (this.birdAt <= 0) {
      this.birdAt = 3 + Math.random() * 7;
      if (!paused && !pouring && day) this.chirp();
    }
    this.roosterAt -= dt;
    if (this.roosterAt <= 0) {
      this.roosterAt = 9 + Math.random() * 14;
      if (!paused && !pouring && morning) this.rooster();
    }
    this.cricketAt -= dt;
    if (this.cricketAt <= 0) {
      this.cricketAt = 1.8 + Math.random() * 3.4;
      if (!paused && !pouring && evening) this.cricket();
    }
    if (this.radioMode === 'mbira' || this.radioMode === 'guitar') {
      this.radioAt -= dt;
      if (this.radioAt <= 0) {
        if (this.radioMode === 'mbira') {
          this.mbiraNote(this.radioStep++);
          this.radioAt = 0.36;
        } else {
          this.guitarPluck(this.radioStep++);
          this.radioAt = 0.48;
        }
      }
    }
  }
}
