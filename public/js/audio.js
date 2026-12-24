(function () {
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.muted = localStorage.getItem('tth_muted') === '1';
    }

    ensureCtx() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      localStorage.setItem('tth_muted', this.muted ? '1' : '0');
      return this.muted;
    }

    tone(freq, duration = 0.12, type = 'sine', gainVal = 0.12, delay = 0) {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    }

    noiseBurst(duration = 0.035, delay = 0, bandFreq = 2200, gainVal = 0.14) {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const sampleRate = ctx.sampleRate;
      const len = Math.max(1, Math.floor(sampleRate * duration));
      const buffer = ctx.createBuffer(1, len, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.35));
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = bandFreq;
      filter.Q.value = 1.8;

      const gain = ctx.createGain();
      const start = ctx.currentTime + delay;
      gain.gain.setValueAtTime(gainVal, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(start);
    }

    play(name) {
      if (this.muted || !name) return;
      switch (name) {
        case 'shake':
          // Realistic dice cup rattle (6 crisp ceramic/wood clicks)
          [0, 0.065, 0.135, 0.21, 0.285, 0.365].forEach((d, idx) => {
            this.noiseBurst(0.04, d, 1900 + idx * 240, 0.14);
            this.tone(720 + (idx % 3) * 190, 0.045, 'triangle', 0.07, d);
          });
          // Cup slam onto felt table
          this.tone(130, 0.12, 'sine', 0.16, 0.44);
          break;
        case 'bid':
          this.tone(880, 0.06, 'sine', 0.09);
          this.tone(1180, 0.09, 'triangle', 0.08, 0.045);
          break;
        case 'reveal':
          this.tone(196, 0.18, 'triangle', 0.15, 0);
          this.tone(294, 0.22, 'triangle', 0.13, 0.09);
          this.tone(440, 0.32, 'sine', 0.14, 0.18);
          break;
        case 'card':
          this.tone(420, 0.08, 'triangle', 0.11);
          this.tone(580, 0.07, 'sine', 0.08, 0.04);
          break;
        case 'draw':
          this.tone(280, 0.09, 'sine', 0.09);
          break;
        case 'pass':
          this.tone(240, 0.1, 'sine', 0.07);
          break;
        case 'special':
          this.tone(523, 0.1, 'triangle', 0.12);
          this.tone(659, 0.12, 'triangle', 0.12, 0.07);
          break;
        case 'uno':
          this.tone(587, 0.1, 'sawtooth', 0.1);
          this.tone(880, 0.22, 'triangle', 0.14, 0.08);
          break;
        case 'penalty':
          this.tone(240, 0.14, 'sawtooth', 0.1);
          this.tone(180, 0.2, 'sawtooth', 0.11, 0.1);
          break;
        case 'gem':
          this.tone(740, 0.08, 'sine', 0.1);
          this.tone(987, 0.1, 'sine', 0.08, 0.05);
          break;
        case 'buy':
          this.tone(523, 0.09, 'triangle', 0.12);
          this.tone(659, 0.09, 'triangle', 0.12, 0.06);
          this.tone(784, 0.14, 'triangle', 0.12, 0.12);
          break;
        case 'noble':
          this.tone(523, 0.12, 'triangle', 0.13);
          this.tone(659, 0.12, 'triangle', 0.13, 0.09);
          this.tone(784, 0.14, 'triangle', 0.13, 0.18);
          this.tone(1046, 0.28, 'sine', 0.15, 0.28);
          break;
        case 'win':
          [523, 659, 784, 1046, 1318].forEach((f, idx) => {
            this.tone(f, 0.24, 'triangle', 0.13, idx * 0.09);
          });
          break;
        case 'notify':
          this.tone(660, 0.08, 'sine', 0.08);
          this.tone(880, 0.12, 'sine', 0.08, 0.06);
          break;
        default:
          this.tone(520, 0.05, 'sine', 0.06);
      }
    }
  }

  window.Sound = new SoundEngine();
})();
