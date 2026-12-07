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

  }
  global.BeatAudioEngine = BeatAudioEngine;
})(window);