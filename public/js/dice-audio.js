(function () {
  class PorcelainAudio {
    constructor() {
      this.ctx = null;
      this.unlocked = false;
      this.muted = localStorage.getItem('tth_muted') === '1';
      this.lastClinkAt = 0;
      this.voiceDuck = 1.0;

      const onFirstGesture = () => this.unlock();
      ['touchstart', 'pointerdown', 'click'].forEach((ev) => {
        document.addEventListener(ev, onFirstGesture, { passive: true, capture: true });
      });
      document.addEventListener('WeixinJSBridgeReady', () => this.unlock(), false);
    }

    ensureCtx() {
      if (this.ctx) return this.ctx;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch (_) {
        return null;
      }
      return this.ctx;
    }

    unlock() {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      if (!this.unlocked) {
        try {
          // 1-sample silent buffer unlocks iOS WKWebView & WeChat audio
          const buf = ctx.createBuffer(1, 1, 22050);
          const src = ctx.createBufferSource();
          src.buffer = buf;
          src.connect(ctx.destination);
          src.start(0);
          this.unlocked = true;
        } catch (_) {}
      }
    }

    toggleMute() {
      this.muted = !this.muted;
      localStorage.setItem('tth_muted', this.muted ? '1' : '0');
      if (!this.muted) {
        this.unlock();
        this.tick();
      }
      return this.muted;
    }

    setVoiceActive(active) {
      // Duck dice SFX by 40% during active voice chat so speech stays crystal clear
      this.voiceDuck = active ? 0.6 : 1.0;
    }

    ceramicClink(intensity = 1, delay = 0) {
      if (this.muted) return;
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime + delay;
      const vol = Math.min(1.4, Math.max(0.2, intensity)) * this.voiceDuck;
      const jitter = 0.88 + Math.random() * 0.26;

      // Soft, warm porcelain impact noise burst (zero harsh hiss)
      const dur = 0.026 + Math.random() * 0.014;
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.28));
      }
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = buf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime((1850 + Math.random() * 1100) * jitter, now);
      bp.Q.setValueAtTime(2.4, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.0001, now);
      nGain.gain.linearRampToValueAtTime(0.075 * vol, now + 0.0032);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      nSrc.connect(bp);
      bp.connect(nGain);
      nGain.connect(ctx.destination);
      nSrc.start(now);
      nSrc.stop(now + dur + 0.01);

      // Rounded bone-china / jade-like partials
      const partials = [
        { f: 1680 * jitter, g: 0.05 * vol, d: 0.052 },
        { f: 2780 * jitter, g: 0.03 * vol, d: 0.038 },
        { f: 3920 * (0.94 + Math.random() * 0.12), g: 0.014 * vol, d: 0.028 }
      ];
      partials.forEach((p) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.f, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(p.g, now + 0.0032);
        g.gain.exponentialRampToValueAtTime(0.0001, now + p.d);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + p.d + 0.01);
      });
    }

    rattleTick(strength = 1) {
      if (this.muted) return;
      const nowMs = performance.now();
      if (nowMs - this.lastClinkAt < 46) return;
      this.lastClinkAt = nowMs;

      this.ceramicClink(0.7 + Math.random() * 0.45 * strength, 0);
      if (Math.random() > 0.32) {
        this.ceramicClink(0.45 + Math.random() * 0.4 * strength, 0.026 + Math.random() * 0.028);
      }
    }

    feltThud(intensity = 1) {
      if (this.muted) return;
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const vol = Math.min(1.2, Math.max(0.3, intensity)) * this.voiceDuck;

      // Deep, plush velvet table landing (110Hz -> 48Hz smooth glide)
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.145);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.24 * vol, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.175);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.19);

      // Warm low-passed velvet cushion brush
      const dur = 0.095;
      const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.36));
      }
      const nSrc = ctx.createBufferSource();
      nSrc.buffer = buf;

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(220, now);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.15 * vol, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      nSrc.connect(lp);
      lp.connect(nGain);
      nGain.connect(ctx.destination);
      nSrc.start(now);
      nSrc.stop(now + dur + 0.01);

      // Tiny settling clink right after drop
      this.ceramicClink(0.32 * vol, 0.032);
    }

    tick() {
      if (this.muted) return;
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1480, now);
      osc.frequency.exponentialRampToValueAtTime(860, now + 0.016);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(0.075, now + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.025);
    }

    revealChime() {
      if (this.muted) return;
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      [
        { f: 520, d: 0.16, g: 0.055, delay: 0 },
        { f: 780, d: 0.22, g: 0.048, delay: 0.055 }
      ].forEach((n) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.f, now + n.delay);
        g.gain.setValueAtTime(0.0001, now + n.delay);
        g.gain.linearRampToValueAtTime(n.g, now + n.delay + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, now + n.delay + n.d);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + n.delay);
        osc.stop(now + n.delay + n.d + 0.02);
      });
    }

    victoryChord() {
      if (this.muted) return;
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Warm lounge champagne major-9th arpeggio (C5 E5 G5 B5 D6)
      const notes = [
        { f: 523.25, delay: 0.00, dur: 0.42, gain: 0.065 },
        { f: 659.25, delay: 0.06, dur: 0.44, gain: 0.058 },
        { f: 783.99, delay: 0.12, dur: 0.48, gain: 0.056 },
        { f: 987.77, delay: 0.18, dur: 0.54, gain: 0.044 },
        { f: 1174.66, delay: 0.24, dur: 0.62, gain: 0.036 }
      ];
      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const over = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        over.type = 'triangle';
        osc.frequency.setValueAtTime(n.f, now + n.delay);
        over.frequency.setValueAtTime(n.f * 2, now + n.delay);
        g.gain.setValueAtTime(0.0001, now + n.delay);
        g.gain.linearRampToValueAtTime(n.gain, now + n.delay + 0.016);
        g.gain.exponentialRampToValueAtTime(0.0001, now + n.delay + n.dur);

        const og = ctx.createGain();
        og.gain.setValueAtTime(0.18, now + n.delay);

        osc.connect(g);
        over.connect(og);
        og.connect(g);
        g.connect(ctx.destination);

        osc.start(now + n.delay);
        over.start(now + n.delay);
        osc.stop(now + n.delay + n.dur + 0.03);
        over.stop(now + n.delay + n.dur + 0.03);
      });
    }

    lockSound(locked) {
      if (this.muted) return;
      const ctx = this.ensureCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const freqs = locked ? [880, 620] : [620, 960];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f, now + idx * 0.055);
        g.gain.setValueAtTime(0.0001, now + idx * 0.055);
        g.gain.linearRampToValueAtTime(0.065, now + idx * 0.055 + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.065);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.075);
      });
    }
  }

  window.DiceAudio = new PorcelainAudio();
})();
