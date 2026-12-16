export class SoundManager {
  private ctx: AudioContext | null = null;
  private muted = false;

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const jitter = 0.92 + Math.random() * 0.16;
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(30, freqEnd * jitter),
      now + duration
    );

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playSlash(): void {
    this.playTone(340, 140, 0.09, 'triangle', 0.08);
  }

  playHit(): void {
    this.playTone(190, 75, 0.08, 'square', 0.09);
  }

  playKill(): void {
    this.playTone(320, 640, 0.16, 'triangle', 0.1);
  }

  playHurt(): void {
    this.playTone(150, 58, 0.14, 'sawtooth', 0.11);
  }

  playSkill(): void {
    this.playTone(240, 95, 0.18, 'sawtooth', 0.09);
  }

  playTeleport(): void {
    this.playTone(540, 210, 0.13, 'sine', 0.08);
  }

  playHeal(): void {
    this.playTone(420, 680, 0.16, 'triangle', 0.07);
  }

  playLevelUp(): void {
    this.playTone(440, 880, 0.24, 'triangle', 0.11);
    this.playTone(660, 1100, 0.22, 'sine', 0.09);
  }

  playSkillCast(
    season: 'spring' | 'summer' | 'autumn' | 'winter' | 'storm'
  ): void {
    switch (season) {
      case 'spring':
        this.playTone(460, 720, 0.14, 'sine', 0.08);
        break;
      case 'summer':
        this.playTone(280, 110, 0.18, 'sawtooth', 0.09);
        break;
      case 'autumn':
        this.playTone(360, 210, 0.15, 'triangle', 0.08);
        break;
      case 'winter':
        this.playTone(680, 380, 0.16, 'sine', 0.08);
        break;
      case 'storm':
        this.playTone(520, 95, 0.2, 'sawtooth', 0.1);
        break;
    }
  }
}
