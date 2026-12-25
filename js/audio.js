/**
 * Procedural Web Audio synthesizer for Alpine Descent.
 * Zero external sound files required.
 */
export class SkiAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.muted = false;
    this.unlocked = false;

    // Continuous loop nodes
    this.windGain = null;
    this.windFilter = null;
    this.carveGain = null;
    this.carveFilter = null;
    this.grindGain = null;
    this.grindOsc = null;
  }

  /**
   * Initialize and resume AudioContext on first user gesture.
   */
  unlock() {
    if (this.unlocked && this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.7;
    this.masterGain.connect(this.ctx.destination);

    this._initContinuousLoops();
    this.unlocked = true;

    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _createNoiseBuffer(seconds = 2) {
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * seconds;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  _initContinuousLoops() {
    const noiseBuffer = this._createNoiseBuffer(2.5);

    // Wind rush (bandpass-filtered noise scaled by speed)
    const windSource = this.ctx.createBufferSource();
    windSource.buffer = noiseBuffer;
    windSource.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 320;
    this.windFilter.Q.value = 0.7;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    windSource.start();

    // Snow carving hiss (highpass-filtered noise when turning on ground)
    const carveSource = this.ctx.createBufferSource();
    carveSource.buffer = noiseBuffer;
    carveSource.loop = true;

    this.carveFilter = this.ctx.createBiquadFilter();
    this.carveFilter.type = 'highpass';
    this.carveFilter.frequency.value = 1800;

    this.carveGain = this.ctx.createGain();
    this.carveGain.gain.value = 0;

    carveSource.connect(this.carveFilter);
    this.carveFilter.connect(this.carveGain);
    this.carveGain.connect(this.masterGain);
    carveSource.start();

    // Rail grind metallic buzz
    this.grindOsc = this.ctx.createOscillator();
    this.grindOsc.type = 'sawtooth';
    this.grindOsc.frequency.value = 195;

    const grindFilter = this.ctx.createBiquadFilter();
    grindFilter.type = 'bandpass';
    grindFilter.frequency.value = 950;
    grindFilter.Q.value = 3.5;

    this.grindGain = this.ctx.createGain();
    this.grindGain.gain.value = 0;

    this.grindOsc.connect(grindFilter);
    grindFilter.connect(this.grindGain);
    this.grindGain.connect(this.masterGain);
    this.grindOsc.start();
  }

  /**
   * Update continuous soundscapes from skier state.
   * @param {number} dt
   * @param {object} state { speed, isGrounded, isGrinding, isCrashed, isTurning, surfaceType }
   */
  update(dt, state) {
    if (!this.unlocked || !this.ctx || this.muted || !state) return;

    const now = this.ctx.currentTime;
    const smooth = Math.max(0.03, Math.min(0.18, dt * 6));
    const speed = Math.max(0, state.speed || 0);
    const speedNorm = Math.min(1, speed / 42);

    // Wind rush
    const targetWind = state.isCrashed ? 0.02 : speedNorm * 0.24;
    this.windGain.gain.setTargetAtTime(targetWind, now, smooth);
    this.windFilter.frequency.setTargetAtTime(220 + speedNorm * 950, now, smooth);

    // Snow carving hiss
    let targetCarve = 0;
    if (state.isGrounded && !state.isGrinding && !state.isCrashed && speed > 2) {
      const turnFactor = state.isTurning ? 1.0 : 0.35;
      const surfaceFactor =
        state.surfaceType === 'ice' ? 1.25 :
        state.surfaceType === 'powder' ? 0.75 :
        state.surfaceType === 'rock' ? 0.9 : 1.0;
      targetCarve = speedNorm * 0.14 * turnFactor * surfaceFactor;
    }
    this.carveGain.gain.setTargetAtTime(targetCarve, now, smooth);
    this.carveFilter.frequency.setTargetAtTime(
      state.surfaceType === 'ice' ? 2800 : state.surfaceType === 'powder' ? 1100 : 1850,
      now,
      smooth
    );

    // Rail grind buzz
    const targetGrind = state.isGrinding ? 0.14 : 0;
    this.grindGain.gain.setTargetAtTime(targetGrind, now, 0.04);
    if (state.isGrinding) {
      this.grindOsc.frequency.setTargetAtTime(175 + speedNorm * 110, now, 0.05);
    }
  }

  /**
   * Trigger one-shot procedural sound effects.
   * @param {'jump'|'land'|'trick'|'gate'|'crash'|'finish'|'click'} type
   */
  playEvent(type) {
    if (this.muted) return;
    if (!this.unlocked) this.unlock();
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;

    switch (type) {
      case 'jump': {
        this._playTone(170, 380, 0.16, 'triangle', 0.18, now);
        break;
      }
      case 'land': {
        this._playNoiseBurst(0.14, 480, 'lowpass', 0.28, now);
        this._playTone(110, 48, 0.12, 'sine', 0.22, now);
        break;
      }
      case 'trick': {
        this._playTone(523.25, 783.99, 0.14, 'triangle', 0.14, now);
        this._playTone(783.99, 1046.5, 0.16, 'sine', 0.12, now + 0.06);
        break;
      }
      case 'gate': {
        this._playTone(660, 880, 0.12, 'sine', 0.16, now);
        this._playTone(990, 1175, 0.14, 'triangle', 0.1, now + 0.05);
        break;
      }
      case 'crash': {
        this._playNoiseBurst(0.32, 700, 'lowpass', 0.4, now);
        this._playTone(140, 36, 0.28, 'sawtooth', 0.22, now);
        break;
      }
      case 'finish': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((freq, i) => {
          this._playTone(freq, freq * 1.02, 0.24, 'triangle', 0.16, now + i * 0.09);
        });
        break;
      }
      case 'click': {
        this._playTone(620, 460, 0.05, 'sine', 0.09, now);
        break;
      }
      default:
        break;
    }
  }

  _playTone(startFreq, endFreq, duration, type, volume, startTime) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);

    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  _playNoiseBurst(duration, freq, filterType, volume, startTime) {
    const buffer = this._createNoiseBuffer(Math.max(0.2, duration));
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start(startTime);
    source.stop(startTime + duration + 0.02);
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.03);
    }
  }

  isMuted() {
    return this.muted;
  }
}
