/**
 * Procedural Synthwave Electronic Beat Sequencer & Laser SFX Engine.
 * Drives beat-synced kick, hat, bass arp, synth laser hits,
 * glitch tear slice audio, and perfect-sync dash chimes.
 */
(function (global) {
  'use strict';

  class NeonAudio {
    constructor() {
      this.ctx = null;
      this.noiseBuf = null;
      this.muted = false;
      this.master = null;
      this.bassNotes = [55, 55, 65.41, 55, 73.42, 65.41, 55, 49.0]; // A minor synth bassline
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return;
      }
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.72;
      this.master.connect(this.ctx.destination);
      this.noiseBuf = this._makeNoise(1.0);
    }

    _makeNoise(sec) {
      const sr = this.ctx.sampleRate;
      const buf = this.ctx.createBuffer(1, Math.floor(sr * sec), sr);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      return buf;
    }

    toggleMute() {
      this.muted = !this.muted;
      if (this.master) this.master.gain.value = this.muted ? 0 : 0.72;
      return this.muted;
    }

    playBeatStep(beatIndex, phaseIndex) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;

      // Kick drum every beat
      const kick = this.ctx.createOscillator();
      const kg = this.ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(145, now);
      kick.frequency.exponentialRampToValueAtTime(42, now + 0.11);
      kg.gain.setValueAtTime(0.38, now);
      kg.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      kick.connect(kg);
      kg.connect(this.master);
      kick.start(now);
      kick.stop(now + 0.21);

      // Driving bass sawtooth
      const bf = this.bassNotes[beatIndex % this.bassNotes.length] * (phaseIndex >= 4 ? 1.122 : 1);
      const bass = this.ctx.createOscillator();
      const bfilt = this.ctx.createBiquadFilter();
      const bg = this.ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.setValueAtTime(bf, now);
      bfilt.type = 'lowpass';
      bfilt.frequency.setValueAtTime(340 + phaseIndex * 110, now);
      bfilt.frequency.exponentialRampToValueAtTime(140, now + 0.18);
      bg.gain.setValueAtTime(0.16, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      bass.connect(bfilt);
      bfilt.connect(bg);
      bg.connect(this.master);
      bass.start(now);
      bass.stop(now + 0.24);

      // Crisp offbeat hi-hat on higher phases
      if (this.noiseBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6500;
        const hg = this.ctx.createGain();
        hg.gain.setValueAtTime(beatIndex % 2 === 1 ? 0.08 : 0.04, now);
        hg.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        src.connect(hp);
        hp.connect(hg);
        hg.connect(this.master);
        src.start(now);
        src.stop(now + 0.065);
      }
    }

    playSubTick(beatIndex, phaseIndex) {
      if (this.muted || !this.ctx || phaseIndex < 2) return;
      const now = this.ctx.currentTime;
      const arpNotes = [220, 261.63, 329.63, 392, 440, 523.25];
      const f = arpNotes[(beatIndex + phaseIndex) % arpNotes.length] * (phaseIndex >= 5 ? 1.5 : 1);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.032, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.09);
    }

    playLaserCharge() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(1480, now + 0.12);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.05, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    playLaserFire(heavy = false) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(heavy ? 920 : 1240, now);
      osc.frequency.exponentialRampToValueAtTime(heavy ? 110 : 210, now + (heavy ? 0.18 : 0.11));
      g.gain.setValueAtTime(heavy ? 0.18 : 0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.2 : 0.13));
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.22);
    }

    playSliceHit() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      if (this.noiseBuf) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2200, now);
        bp.frequency.exponentialRampToValueAtTime(420, now + 0.2);
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.35, now);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        src.connect(bp);
        bp.connect(ng);
        ng.connect(this.master);
        src.start(now);
        src.stop(now + 0.24);
      }
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.24);
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.26);
    }

    playDash(perfect = false) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = perfect ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(perfect ? 520 : 340, now);
      osc.frequency.exponentialRampToValueAtTime(perfect ? 1560 : 880, now + 0.14);
      g.gain.setValueAtTime(perfect ? 0.18 : 0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.2);
    }

    playGraze(combo = 1) {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const f = Math.min(2000, 660 * Math.pow(1.06, Math.min(combo, 18)));
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.15);
    }

    playInvert() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      [180, 260, 520].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.linearRampToValueAtTime(f * 0.55, now + 0.48);
        g.gain.setValueAtTime(0.08 / (i + 1), now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
        osc.connect(g);
        g.connect(this.master);
        osc.start(now);
        osc.stop(now + 0.55);
      });
    }

    playVictory() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      [440, 554.37, 659.25, 880, 1108.73].forEach((f, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        const t = now + i * 0.05;
        osc.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.11, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        osc.connect(g);
        g.connect(this.master);
        osc.start(t);
        osc.stop(t + 0.95);
      });
    }

    playDefeat() {
      if (this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.65);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(g);
      g.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.75);
    }
  }

  global.NeonAudio = NeonAudio;
})(window);
