(function (global) {
  'use strict';

  const Luthier = (global.Luthier = global.Luthier || {});

  /**
   * Lightweight procedural Web Audio synthesizer for warm acoustic plucks,
   * tuning forks, brass clicks, and wood taps — zero external files required.
   */
  class AcousticAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.masterGain = null;
      this.noteCursor = 0;
    }

    unlock() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) return false;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.enabled ? 0.36 : 0;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return true;
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this.enabled ? 0.36 : 0, this.ctx.currentTime, 0.03);
      }
    }

    toggle() {
      this.setEnabled(!this.enabled);
      return this.enabled;
    }

    /**
     * Warm acoustic string pluck using filtered harmonics + wooden body decay.
     */
    playPluck(freq, duration = 1.65, brightness = 1.0) {
      if (!this.enabled || !this.unlock() || !this.ctx) return;
      const now = this.ctx.currentTime;

      const bodyFilter = this.ctx.createBiquadFilter();
      bodyFilter.type = 'lowpass';
      bodyFilter.frequency.setValueAtTime(Math.min(4800, freq * 6.5 * brightness), now);
      bodyFilter.frequency.exponentialRampToValueAtTime(Math.max(260, freq * 1.4), now + duration * 0.65);
      bodyFilter.Q.value = 1.6;

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(0.55, now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0008, now + duration);

      // Blend fundamental triangle + warm overtone sawtooth
      const osc1 = this.ctx.createOscillator();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(freq, now);

      const osc2 = this.ctx.createOscillator();
      osc2.type = 'sawtooth';
      osc2.frequency.setValueAtTime(freq * 1.002, now);

      const overtoneGain = this.ctx.createGain();
      overtoneGain.gain.value = 0.22;

      osc1.connect(bodyFilter);
      osc2.connect(overtoneGain);
      overtoneGain.connect(bodyFilter);
      bodyFilter.connect(env);
      env.connect(this.masterGain);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + duration + 0.05);
      osc2.stop(now + duration + 0.05);
    }

    /**
     * Pure crystalline ring for tuning fork A440.
     */
    playTuningFork(freq = 440) {
      if (!this.enabled || !this.unlock() || !this.ctx) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      const oscOver = this.ctx.createOscillator();
      oscOver.type = 'sine';
      oscOver.frequency.setValueAtTime(freq * 2.756, now); // classic fork overtone

      const gMain = this.ctx.createGain();
      gMain.gain.setValueAtTime(0.0001, now);
      gMain.gain.linearRampToValueAtTime(0.42, now + 0.008);
      gMain.gain.exponentialRampToValueAtTime(0.0008, now + 2.4);

      const gOver = this.ctx.createGain();
      gOver.gain.setValueAtTime(0.0001, now);
      gOver.gain.linearRampToValueAtTime(0.12, now + 0.006);
      gOver.gain.exponentialRampToValueAtTime(0.0005, now + 0.45);

      osc.connect(gMain);
      oscOver.connect(gOver);
      gMain.connect(this.masterGain);
      gOver.connect(this.masterGain);

      osc.start(now);
      oscOver.start(now);
      osc.stop(now + 2.5);
      oscOver.stop(now + 0.5);
    }

    /**
     * Crisp brass toggle click (for periscope lens & buttons).
     */
    playBrassClick(high = true) {
      if (!this.enabled || !this.unlock() || !this.ctx) return;
      const now = this.ctx.currentTime;

      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(high ? 980 : 620, now);
      osc.frequency.exponentialRampToValueAtTime(high ? 460 : 290, now + 0.075);

      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(0.28, now + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0008, now + 0.085);

      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.09);
    }

    /**
     * Gentle warm welcome chord when entering the workshop.
     */
    playEnterChord() {
      if (!this.enabled || !this.unlock() || !this.ctx) return;
      const chord = [196.0, 293.66, 392.0, 493.88]; // warm open G chord
      chord.forEach((f, idx) => {
        global.setTimeout(() => this.playPluck(f, 2.0, 0.85), idx * 55);
      });
    }

    /**
     * Play the next musical note associated with a hotspot.
     */
    playHotspot(hotspot) {
      if (!hotspot) return;
      if (hotspot.id === 'tool_wall') {
        this.playTuningFork(440);
        return 'A4 · 440 Hz';
      }
      if (hotspot.kind === 'tool') {
        this.playBrassClick(true);
        return hotspot.noteLabel;
      }
      if (hotspot.kind === 'info') {
        this.playBrassClick(false);
        return 'BLUEPRINT';
      }
      const notes = hotspot.notes || [220];
      const freq = notes[this.noteCursor % notes.length];
      this.noteCursor++;
      this.playPluck(freq, hotspot.id === 'cello' ? 2.2 : 1.6, 1.0);
      return `${Math.round(freq)} Hz`;
    }
  }

  Luthier.AcousticAudio = AcousticAudio;
})(window);
