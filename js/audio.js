(function (global) {
  "use strict";

  class BeatAudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.muted = false;
      this.lastStep = -1;
      this.noiseBuffer = null;

      // Distinct synth scales (MIDI note numbers) per level
      this.levelThemes = {
        1: {
          // Cyan synthwave training (C minor pentatonic)
          bass: [36, 36, 43, 39, 41, 41, 43, 46],
          lead: [60, 63, 67, 70, 72, 67, 63, 67],
          wave: "triangle",
        },
        2: {
          // Violet cyber drive (A minor)
          bass: [33, 33, 40, 36, 38, 38, 40, 43],
          lead: [57, 60, 64, 69, 67, 64, 60, 64],
          wave: "sawtooth",
        },
        3: {
          // Hot-pink rhythm rush (F# minor)
          bass: [30, 30, 37, 33, 35, 35, 37, 40],
          lead: [54, 57, 61, 66, 64, 61, 59, 61],
          wave: "sawtooth",
        },
        4: {
          // Crimson/Gold Boss Rush (D Phrygian dominant / intense)
          bass: [38, 38, 39, 45, 38, 44, 43, 41],
          lead: [62, 63, 66, 69, 70, 69, 66, 63],
          wave: "square",
        },
      };
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.42;
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuffer = this._createNoiseBuffer();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    _createNoiseBuffer() {
      const length = this.ctx.sampleRate * 0.25;
      const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    setMuted(muted) {
      this.muted = muted;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.02);
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    resetPattern() {
      this.lastStep = -1;
    }

    midiToFreq(midi) {
      return 440 * Math.pow(2, (midi - 69) / 12);
    }

    /**
     * Driven directly by the game's beat clock so audio and visuals never drift.
     * @param {number} beatFloat Current continuous beat index (0, 1, 2...)
     * @param {number} levelId 1..4
     * @param {boolean} isBossPhase True during Level 4 climax
     */
    updateMusic(beatFloat, levelId, isBossPhase) {
      if (this.muted || !this.ensureContext()) return;
      const step = Math.floor(beatFloat * 4); // 16th-note grid (4 steps per beat)
      if (step <= this.lastStep) return;
      this.lastStep = step;

      const sub = step % 16; // 1 bar = 4 beats = 16 steps
      const theme = this.levelThemes[levelId] || this.levelThemes[1];
      const now = this.ctx.currentTime;

      // Kick on every beat (0, 4, 8, 12) + extra syncopation in L3/L4
      if (sub % 4 === 0 || (levelId >= 3 && sub === 14) || (isBossPhase && sub === 6)) {
        this._playKick(now, isBossPhase ? 0.58 : 0.48);
      }

      // Snare / Clap on beats 2 and 4 (steps 4 and 12)
      if (sub === 4 || sub === 12) {
        this._playSnare(now, levelId >= 3 ? 0.24 : 0.18);
      }

      // Hi-hats
      if (levelId === 1) {
        if (sub % 4 === 2) this._playHat(now, 0.06);
      } else if (levelId === 2) {
        if (sub % 2 === 0) this._playHat(now, sub % 4 === 2 ? 0.09 : 0.04);
      } else {
        this._playHat(now, sub % 2 === 0 ? 0.08 : 0.04);
      }

      // Driving synth bass on 8th notes
      if (sub % 2 === 0) {
        const bassIdx = Math.floor(sub / 2) % theme.bass.length;
        const bassNote = theme.bass[bassIdx] + (isBossPhase && sub >= 8 ? 2 : 0);
        this._playBass(now, this.midiToFreq(bassNote), 0.16, levelId >= 3 ? 0.19 : 0.14);
      }

      // Neon lead arp
      if (levelId === 1 ? sub % 4 === 0 : sub % 2 === 0) {
        const leadIdx = (Math.floor(step / 2)) % theme.lead.length;
        const leadNote = theme.lead[leadIdx] + (isBossPhase ? 12 : 0);
        this._playLead(now, this.midiToFreq(leadNote), theme.wave, 0.13, 0.075);
      }
    }

    _playKick(time, gainVal) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(145, time);
      osc.frequency.exponentialRampToValueAtTime(38, time + 0.12);
      gain.gain.setValueAtTime(gainVal, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + 0.16);
    }

    _playSnare(time, gainVal) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 1100;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainVal, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(time);
      src.stop(time + 0.13);
    }

    _playHat(time, gainVal) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = "highpass";
      filter.frequency.value = 5500;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(gainVal, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(time);
      src.stop(time + 0.05);
    }

    _playBass(time, freq, duration, gainVal) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, time);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(620, time);
      filter.frequency.exponentialRampToValueAtTime(220, time + duration);
      gain.gain.setValueAtTime(gainVal, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + duration + 0.01);
    }

    _playLead(time, freq, wave, duration, gainVal) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, time);
      gain.gain.setValueAtTime(gainVal, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + duration);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(time);
      osc.stop(time + duration + 0.01);
    }

    playJump() {
      if (this.muted || !this.ensureContext()) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(280, t);
      osc.frequency.exponentialRampToValueAtTime(640, t + 0.11);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.13);
    }

    playSlide() {
      if (this.muted || !this.ensureContext()) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(420, t);
      osc.frequency.exponentialRampToValueAtTime(140, t + 0.13);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.15);
    }

    playPerfect() {
      if (this.muted || !this.ensureContext()) return;
      const t = this.ctx.currentTime;
      [880, 1318.5].forEach((freq, idx) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, t + idx * 0.045);
        gain.gain.setValueAtTime(0.14, t + idx * 0.045);
        gain.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.045 + 0.16);
        osc.connect(gain);
        gain.connect(this.masterGain);
        osc.start(t + idx * 0.045);
        osc.stop(t + idx * 0.045 + 0.17);
      });
    }

    playHit() {
      if (this.muted || !this.ensureContext()) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.24);
      gain.gain.setValueAtTime(0.32, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.26);
    }

    playTempoShift() {
      if (this.muted || !this.ensureContext()) return;
      const t = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
        this._playLead(t + i * 0.05, freq, "triangle", 0.12, 0.12);
      });
    }

    playVictory() {
      if (this.muted || !this.ensureContext()) return;
      const t = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, i) => {
        this._playLead(t + i * 0.08, freq, "triangle", 0.28, 0.15);
      });
    }

    playGameOver() {
      if (this.muted || !this.ensureContext()) return;
      const t = this.ctx.currentTime;
      [392, 349.23, 311.13, 261.63].forEach((freq, i) => {
        this._playLead(t + i * 0.12, freq, "sawtooth", 0.25, 0.12);
      });
    }
  }

  global.BeatAudioEngine = BeatAudioEngine;
})(window);
