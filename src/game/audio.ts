/**
 * Procedural Web Audio synthesizer inspired by Persian Dastgah Hijaz / Esfahan modes.
 * Unlocks strictly after user gesture. Zero external audio files.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private muted = false;
  private musicVol = 0.45;
  private sfxVol = 0.72;
  private ambientTimer: number | null = null;
  private windNode: AudioBufferSourceNode | null = null;
  private droneOscs: OscillatorNode[] = [];
  private activeLevel = 1;
  private isPlayingAmbient = false;

  // D Hijaz / Humayun-inspired frequency scale (in Hz)
  private readonly scaleNotes = [
    146.83, // D3
    155.56, // Eb3
    185.0,  // F#3
    196.0,  // G3
    220.0,  // A3
    233.08, // Bb3
    261.63, // C4
    293.66, // D4
    311.13, // Eb4
    369.99, // F#4
    392.0,  // G4
    440.0,  // A4
  ];

  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.applyVolumes();
    } catch {
      this.ctx = null;
    }
  }

  setVolumes(musicVolume: number, sfxVolume: number): void {
    this.musicVol = Math.max(0, Math.min(1, musicVolume));
    this.sfxVol = Math.max(0, Math.min(1, sfxVolume));
    this.applyVolumes();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  isMuted(): boolean {
    return this.muted;
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.04);
    this.musicGain.gain.setTargetAtTime(this.musicVol * 0.45, now, 0.06);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol * 0.85, now, 0.03);
  }

  startAmbient(levelId: number): void {
    this.activeLevel = levelId;
    if (!this.ctx || !this.musicGain || this.isPlayingAmbient) return;
    if (this.ctx.state !== 'running') return;
    this.isPlayingAmbient = true;

    // Subtle ney/tanbur drone
    const freqs = levelId === 2 ? [146.83, 220.0] : levelId === 3 ? [110.0, 164.81] : [130.81, 196.0];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      filter.type = 'lowpass';
      filter.frequency.value = levelId === 2 ? 420 : 280;
      gain.gain.value = 0.06;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start();
      this.droneOscs.push(osc);
    }

    // Filtered noise bed (wind / underground cavern / water stream)
    const bufLen = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = levelId === 2 ? 680 : 220;
    filter.Q.value = levelId === 2 ? 0.9 : 2.2;
    const gain = this.ctx.createGain();
    gain.gain.value = levelId === 2 ? 0.09 : 0.06;
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicGain);
    noise.start();
    this.windNode = noise;

    // Gentle plucked modal motif
    const playPluck = () => {
      if (!this.ctx || !this.musicGain || !this.isPlayingAmbient) return;
      if (this.ctx.state === 'running' && !this.muted) {
        const idx = Math.floor(Math.random() * this.scaleNotes.length);
        const shift = this.activeLevel === 3 ? 0.85 : this.activeLevel === 2 ? 1.12 : 1.0;
        const freq = this.scaleNotes[idx] * shift;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const f = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        f.type = 'lowpass';
        f.frequency.setValueAtTime(1600, now);
        f.frequency.exponentialRampToValueAtTime(240, now + 1.8);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.14, now + 0.025);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 2.1);
        osc.connect(f);
        f.connect(g);
        g.connect(this.musicGain);
        osc.start(now);
        osc.stop(now + 2.2);
      }
      this.ambientTimer = window.setTimeout(playPluck, 1700 + Math.random() * 2400);
    };
    this.ambientTimer = window.setTimeout(playPluck, 900);
  }

  stopAmbient(): void {
    this.isPlayingAmbient = false;
    if (this.ambientTimer !== null) {
      window.clearTimeout(this.ambientTimer);
      this.ambientTimer = null;
    }
    for (const osc of this.droneOscs) {
      try {
        osc.stop();
      } catch {
        // Ignore already stopped
      }
    }
    this.droneOscs = [];
    if (this.windNode) {
      try {
        this.windNode.stop();
      } catch {
        // Ignore
      }
      this.windNode = null;
    }
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(volume, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private playNoiseBurst(duration: number, filterFreq: number, volume: number): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * duration));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.1;
    const g = this.ctx.createGain();
    const now = this.ctx.currentTime;
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
  }

  playFootstep(sprint = false): void {
    const jitter = 0.9 + Math.random() * 0.2;
    this.playNoiseBurst(0.065, 290 * jitter, sprint ? 0.14 : 0.08);
    this.playTone(95 * jitter, 52, 0.07, 'sine', sprint ? 0.11 : 0.06);
  }

  playJump(): void {
    this.playTone(170, 290, 0.14, 'triangle', 0.12);
  }

  playLand(): void {
    this.playNoiseBurst(0.11, 220, 0.18);
    this.playTone(110, 48, 0.12, 'sine', 0.16);
  }

  playSwing(heavy = false): void {
    this.playNoiseBurst(heavy ? 0.22 : 0.14, heavy ? 520 : 880, heavy ? 0.22 : 0.14);
    this.playTone(heavy ? 240 : 380, heavy ? 90 : 160, heavy ? 0.2 : 0.12, 'triangle', 0.1);
  }

  playHit(heavy = false, blocked = false): void {
    if (blocked) {
      this.playTone(980, 620, 0.14, 'square', 0.16);
      this.playTone(1440, 1100, 0.11, 'triangle', 0.12);
      return;
    }
    this.playNoiseBurst(heavy ? 0.18 : 0.11, heavy ? 620 : 1100, heavy ? 0.28 : 0.18);
    this.playTone(heavy ? 180 : 240, 58, heavy ? 0.22 : 0.12, 'sawtooth', heavy ? 0.22 : 0.14);
  }

  playHurt(): void {
    this.playTone(165, 72, 0.22, 'sawtooth', 0.2);
    this.playNoiseBurst(0.14, 400, 0.16);
  }

  playAncientLight(): void {
    this.playTone(293.66, 587.33, 0.85, 'sine', 0.22);
    this.playTone(440, 880, 0.95, 'triangle', 0.15);
    this.playTone(587.33, 1174.66, 1.1, 'sine', 0.1);
  }

  playPickup(isSeal = false): void {
    this.playTone(isSeal ? 392 : 440, isSeal ? 587.33 : 554.37, 0.26, 'triangle', 0.2);
    window.setTimeout(() => {
      this.playTone(isSeal ? 587.33 : 659.25, isSeal ? 880 : 783.99, 0.42, 'sine', 0.2);
    }, 90);
  }

  playStoneMechanism(): void {
    this.playNoiseBurst(0.45, 190, 0.22);
    this.playTone(86, 58, 0.45, 'sawtooth', 0.14);
  }

  playEnemyTelegraph(): void {
    this.playTone(210, 440, 0.28, 'sawtooth', 0.11);
  }

  playGateUnlock(): void {
    const notes = [293.66, 369.99, 440, 587.33];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n * 1.01, 0.65, 'triangle', 0.18), i * 110);
    });
  }

  playVictory(): void {
    const notes = [293.66, 369.99, 440, 587.33, 739.99];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n, 0.9, 'triangle', 0.2), i * 120);
    });
  }

  playDefeat(): void {
    const notes = [220, 196, 155.56, 146.83];
    notes.forEach((n, i) => {
      window.setTimeout(() => this.playTone(n, n * 0.96, 0.7, 'sawtooth', 0.14), i * 170);
    });
  }

  dispose(): void {
    this.stopAmbient();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
