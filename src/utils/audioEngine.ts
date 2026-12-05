/**
 * Zero-asset Web Audio API synthesizer for Noel Lumina.
 * - Gentle music-box / celesta arpeggio loop + winter chime SFX on ornament hang / pairing.
 * - Muted by default until user gesture.
 */
class NoelAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private treeBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;

  private isMuted = true;
  private treeIntervalId: number | null = null;
  private celestaStep = 0;

  private readonly celestaSequence = [
    523.25, 659.25, 783.99, 1046.5, 987.77, 783.99, 659.25, 587.33,
    440.0, 523.25, 659.25, 880.0, 783.99, 659.25, 523.25, 493.88,
    349.23, 440.0, 523.25, 698.46, 659.25, 523.25, 440.0, 392.0,
    392.0, 493.88, 587.33, 783.99, 659.25, 587.33, 523.25, 0,
  ];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(ctx.destination);

      const treeBus = ctx.createGain();
      treeBus.gain.value = 1;
      treeBus.connect(master);

      const sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.9;
      sfxBus.connect(master);

      this.ctx = ctx;
      this.masterGain = master;
      this.treeBus = treeBus;
      this.sfxBus = sfxBus;

      this.startLoop();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  private startLoop(): void {
    if (this.treeIntervalId === null) {
      this.treeIntervalId = window.setInterval(() => {
        if (!this.isMuted) {
          this.triggerCelestaStep();
        }
      }, 620);
    }
  }

  private triggerCelestaStep(): void {
    if (!this.ctx || !this.treeBus) return;
    const freq = this.celestaSequence[this.celestaStep % this.celestaSequence.length];
    this.celestaStep++;

    if (!freq) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(freq * 2, now);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.14, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(this.treeBus);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 1.9);
    overtone.stop(now + 1.9);
  }

  public setMuted(muted: boolean): boolean {
    this.isMuted = muted;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return this.isMuted;

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);

    if (muted) {
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    } else {
      this.masterGain.gain.linearRampToValueAtTime(0.65, now + 0.8);
    }
    return this.isMuted;
  }

  public playOrnamentChime(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const notes = [783.99, 987.77, 1174.66, 1567.98];
    const baseTime = ctx.currentTime;

    notes.forEach((freq, idx) => {
      const t = baseTime + idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);

      osc.connect(gain);
      gain.connect(this.sfxBus!);
      osc.start(t);
      osc.stop(t + 1.55);
    });
  }

  /**
   * Soft festive firework pop & crackle SFX (pure Web Audio noise burst + low thump).
   */
  public playFireworkBurst(): void {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;

    // Warm distant low boom
    const osc = ctx.createOscillator();
    const boomGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.35);

    boomGain.gain.setValueAtTime(0.0001, now);
    boomGain.gain.linearRampToValueAtTime(0.09, now + 0.012);
    boomGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    osc.connect(boomGain);
    boomGain.connect(this.sfxBus);
    osc.start(now);
    osc.stop(now + 0.45);

    // Filtered sparkle crackle burst
    const bufferSize = Math.floor(ctx.sampleRate * 0.45);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / bufferSize, 2.2);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.setValueAtTime(1800, now);
    bandpass.Q.setValueAtTime(0.9, now);

    const crackleGain = ctx.createGain();
    crackleGain.gain.setValueAtTime(0.065, now);
    crackleGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

    noise.connect(bandpass);
    bandpass.connect(crackleGain);
    crackleGain.connect(this.sfxBus);
    noise.start(now);
  }
}

export const audioEngine = new NoelAudioEngine();
