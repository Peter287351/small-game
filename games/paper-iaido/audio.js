/**
 * Procedural Japanese Wafuu Web Audio Engine:
 * Taiko drums, katana unsheathe glint, blade slashes, paper tear,
 * bamboo chime graze, mirror curse bell, victory/defeat stingers.
 */
(function (global) {
  'use strict';

  class IaidoAudio {
    constructor() {
      this.ctx = null;
      this.noiseBuf = null;
      this.muted = false;
      this.unlocked = false;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.noiseBuf = this._makeNoiseBuffer(1.2);
      this.unlocked = true;
    }

    _makeNoiseBuffer(seconds) {
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, Math.floor(sr * seconds), sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    playTaiko(intensity = 0.7) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const base = 66 + intensity * 14;
      osc.frequency.setValueAtTime(base * 2.05, now);
      osc.frequency.exponentialRampToValueAtTime(base, now + 0.08);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.34);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.32 * intensity, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.45);

      // Skin slap noise
      if (this.noiseBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(280 + intensity * 200, now);
        filt.Q.value = 1.6;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.11 * intensity, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        src.connect(filt);
        filt.connect(ng);
        ng.connect(this.ctx.destination);
        src.start(now);
        src.stop(now + 0.09);
      }
    }

    playTelegraph(isDanger = false) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const startF = isDanger ? 2200 : 1550;
      const endF = isDanger ? 4200 : 2850;
      osc.frequency.setValueAtTime(startF, now);
      osc.frequency.exponentialRampToValueAtTime(endF, now + 0.14);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(isDanger ? 0.095 : 0.055, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    }

    playFeint() {
      if (this.muted || !this.ctx || !this.noiseBuf) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(900, now);
      filt.frequency.exponentialRampToValueAtTime(220, now + 0.16);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      src.connect(filt);
      filt.connect(g);
      g.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.2);
    }

    playSlash(heavy = false) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;

      if (this.noiseBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'bandpass';
        filt.frequency.setValueAtTime(heavy ? 3600 : 2800, now);
        filt.frequency.exponentialRampToValueAtTime(520, now + (heavy ? 0.2 : 0.13));
        filt.Q.value = 1.4;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(heavy ? 0.26 : 0.17, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.22 : 0.15));
        src.connect(filt);
        filt.connect(g);
        g.connect(this.ctx.destination);
        src.start(now);
        src.stop(now + 0.24);
      }

      // Metallic ring
      const ring = this.ctx.createOscillator();
      const rg = this.ctx.createGain();
      ring.type = 'sine';
      ring.frequency.setValueAtTime(heavy ? 1850 : 2300, now);
      ring.frequency.exponentialRampToValueAtTime(980, now + 0.12);
      rg.gain.setValueAtTime(heavy ? 0.08 : 0.045, now);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      ring.connect(rg);
      rg.connect(this.ctx.destination);
      ring.start(now);
      ring.stop(now + 0.16);
    }

    playHit() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      // Paper rip burst
      if (this.noiseBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const filt = this.ctx.createBiquadFilter();
        filt.type = 'highpass';
        filt.frequency.setValueAtTime(1100, now);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.32, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        src.connect(filt);
        filt.connect(g);
        g.connect(this.ctx.destination);
        src.start(now);
        src.stop(now + 0.25);
      }
      // Sub punch
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.22);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    }

    playDash() {
      if (this.muted || !this.ctx || !this.noiseBuf) return;
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'bandpass';
      filt.frequency.setValueAtTime(650, now);
      filt.frequency.exponentialRampToValueAtTime(1900, now + 0.11);
      filt.Q.value = 1.1;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      src.connect(filt);
      filt.connect(g);
      g.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.17);
    }

    playGraze(combo = 1) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const scale = [587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
      const f = scale[Math.min(combo - 1, scale.length - 1)];
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 1.015, now + 0.2);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.3);
    }

    playCurse() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      [220, 233, 415].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = idx === 2 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 0.9);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.11 / (idx + 1), now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(now);
        osc.stop(now + 1.1);
      });
    }

    playVictory() {
      if (this.muted || !this.ctx) return;
      this.playTaiko(1.1);
      const now = this.ctx.currentTime;
      const notes = [293.66, 440, 587.33, 659.25, 880]; // Japanese pentatonic-ish chord
      notes.forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.055;
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.1, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
        osc.connect(g);
        g.connect(this.ctx.destination);
        osc.start(t);
        osc.stop(t + 1.15);
      });
    }

    playDefeat() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      const filt = this.ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.value = 540;
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.7);
      g.gain.setValueAtTime(0.14, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(filt);
      filt.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.9);
    }
  }

  global.IaidoAudio = IaidoAudio;
})(window);
