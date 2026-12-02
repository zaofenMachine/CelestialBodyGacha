import type { Rarity } from '../types/celestial';

class ProceduralAudioSynth {
  private ctx: AudioContext | null = null;
  private muted = false;
  private tearOsc: OscillatorNode | null = null;
  private tearGain: GainNode | null = null;
  private tearNoise: AudioBufferSourceNode | null = null;
  private tearFilter: BiquadFilterNode | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.stopTearSound();
  }

  isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    delay = 0,
    freqEnd?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + Math.min(0.02, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playHoverTick(): void {
    this.playTone(920, 0.045, 'triangle', 0.032, 0, 1280);
  }

  startTearSound(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stopTearSound();

    const now = ctx.currentTime;
    // Low telescope focus resonance hum
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(95, now);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(280, now);
    filter.Q.setValueAtTime(4, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.08);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);

    // Foil crinkle filtered noise
    const bufferSize = ctx.sampleRate * 1.5;
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * 0.4;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(2600, now);
    hp.Q.setValueAtTime(2.2, now);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.022, now);

    noise.connect(hp);
    hp.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);

    this.tearOsc = osc;
    this.tearGain = gain;
    this.tearFilter = filter;
    this.tearNoise = noise;
  }

  updateTearSound(progress01: number): void {
    if (!this.ctx || !this.tearOsc || !this.tearFilter || !this.tearGain) return;
    const p = Math.max(0, Math.min(1, progress01));
    const now = this.ctx.currentTime;
    this.tearOsc.frequency.setTargetAtTime(95 + p * 310, now, 0.03);
    this.tearFilter.frequency.setTargetAtTime(280 + p * 1600, now, 0.03);
    this.tearGain.gain.setTargetAtTime(0.025 + p * 0.05, now, 0.03);
  }

  stopTearSound(): void {
    try {
      this.tearOsc?.stop();
      this.tearNoise?.stop();
    } catch {
      // Ignore already-stopped nodes
    }
    this.tearOsc = null;
    this.tearGain = null;
    this.tearFilter = null;
    this.tearNoise = null;
  }

  playPackBurst(highestRarity: Rarity): void {
    // Resonant warp release
    this.playTone(180, 0.28, 'sine', 0.11, 0, 54);
    this.playTone(340, 0.22, 'triangle', 0.06, 0.02, 760);
    if (highestRarity === 'SSR' || highestRarity === 'UR') {
      this.playTone(110, 0.65, 'sawtooth', 0.07, 0.03, 55);
      this.playTone(523.25, 0.55, 'sine', 0.08, 0.08, 1046.5);
    }
    if (highestRarity === 'UR') {
      [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
        this.playTone(f, 0.9, 'sine', 0.055, 0.12 + i * 0.07);
      });
    }
  }

  playRarityReveal(rarity: Rarity): void {
    if (rarity === 'N') {
      this.playTone(587.33, 0.16, 'sine', 0.05, 0, 659.25);
    } else if (rarity === 'R') {
      this.playTone(523.25, 0.22, 'triangle', 0.065, 0);
      this.playTone(783.99, 0.28, 'sine', 0.065, 0.07);
    } else if (rarity === 'SR') {
      [440, 554.37, 659.25, 880].forEach((f, i) => {
        this.playTone(f, 0.42, 'triangle', 0.06, i * 0.065);
      });
    } else if (rarity === 'SSR') {
      this.playTone(146.83, 0.75, 'triangle', 0.08, 0);
      [587.33, 739.99, 880, 1174.66, 1479.98].forEach((f, i) => {
        this.playTone(f, 0.7, 'sine', 0.065, 0.05 + i * 0.075);
      });
    } else {
      // UR Prismatic Singularity Chord
      this.playTone(65.41, 1.2, 'sine', 0.11, 0);
      [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98, 2093.0].forEach((f, i) => {
        this.playTone(f, 1.1, i % 2 === 0 ? 'sine' : 'triangle', 0.06, 0.04 + i * 0.065);
      });
    }
  }

  playCardSwipe(): void {
    this.playTone(460, 0.11, 'sine', 0.045, 0, 190);
  }

  playRecordBreak(): void {
    [659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this.playTone(f, 0.32, 'triangle', 0.06, i * 0.06);
    });
  }

  playChestOpen(): void {
    this.playTone(320, 0.12, 'triangle', 0.08, 0, 640);
    [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
      this.playTone(f, 0.38, 'sine', 0.055, 0.08 + i * 0.055);
    });
  }

  playLevelUp(): void {
    [392.0, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => {
      this.playTone(f, 0.55, 'triangle', 0.065, i * 0.07);
    });
  }
}

export const audioSynth = new ProceduralAudioSynth();
