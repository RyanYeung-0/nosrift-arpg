export type SfxName =
  | 'slash'
  | 'bow'
  | 'fireball'
  | 'frost'
  | 'hit'
  | 'crit'
  | 'dash'
  | 'spTransform'
  | 'spRevert'
  | 'potion'
  | 'lootDrop'
  | 'lootRare'
  | 'gold'
  | 'levelUp'
  | 'bossWarn'
  | 'portal'
  | 'upgradeSuccess'
  | 'upgradeFail'
  | 'playerHurt'
  | 'uiClick';

class SfxManager {
  private ctx: AudioContext | null = null;
  private muted = false;
  private lastPlayed: Record<string, number> = {};

  unlock(): void {
    if (this.muted || typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  setMuted(m: boolean): void {
    this.muted = m;
  }

  play(name: SfxName): void {
    if (this.muted) return;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    const nowMs = performance.now();
    const minGap = name === 'hit' || name === 'gold' ? 45 : 25;
    if (nowMs - (this.lastPlayed[name] ?? 0) < minGap) return;
    this.lastPlayed[name] = nowMs;

    const ctx = this.ctx;
    const t = ctx.currentTime;

    switch (name) {
      case 'slash':
        this.tone(ctx, 'sawtooth', 420, 120, t, 0.11, 0.11);
        this.noise(ctx, t, 0.08, 0.07, 1800);
        break;
      case 'bow':
        this.tone(ctx, 'triangle', 680, 220, t, 0.09, 0.1);
        this.tone(ctx, 'sine', 960, 480, t + 0.02, 0.07, 0.06);
        break;
      case 'fireball':
        this.tone(ctx, 'sawtooth', 260, 75, t, 0.22, 0.13);
        this.noise(ctx, t, 0.2, 0.1, 600);
        break;
      case 'frost':
        this.tone(ctx, 'sine', 1250, 1850, t, 0.12, 0.09);
        this.tone(ctx, 'triangle', 920, 1480, t + 0.04, 0.14, 0.07);
        break;
      case 'hit':
        this.tone(ctx, 'square', 180, 70, t, 0.07, 0.08);
        break;
      case 'crit':
        this.tone(ctx, 'sawtooth', 520, 880, t, 0.1, 0.12);
        this.tone(ctx, 'triangle', 1040, 1560, t + 0.04, 0.12, 0.09);
        break;
      case 'dash':
        this.noise(ctx, t, 0.14, 0.09, 2400);
        this.tone(ctx, 'sine', 300, 620, t, 0.12, 0.07);
        break;
      case 'spTransform':
        this.chord(ctx, [523.25, 659.25, 783.99, 1046.5], t, 0.45, 0.11, 'triangle');
        this.tone(ctx, 'sine', 440, 1320, t, 0.35, 0.09);
        break;
      case 'spRevert':
        this.tone(ctx, 'triangle', 620, 260, t, 0.22, 0.09);
        break;
      case 'potion':
        this.tone(ctx, 'sine', 420, 740, t, 0.12, 0.1);
        this.tone(ctx, 'sine', 640, 980, t + 0.08, 0.15, 0.09);
        break;
      case 'gold':
        this.tone(ctx, 'sine', 1180, 1560, t, 0.08, 0.07);
        break;
      case 'lootDrop':
        this.tone(ctx, 'triangle', 740, 1110, t, 0.12, 0.08);
        break;
      case 'lootRare':
        this.chord(ctx, [659.25, 880, 1174.66, 1567.98], t, 0.48, 0.1, 'sine');
        break;
      case 'levelUp':
        this.arpeggio(ctx, [523.25, 659.25, 783.99, 1046.5, 1318.5], t, 0.075, 0.25, 0.12);
        break;
      case 'bossWarn':
        this.tone(ctx, 'sawtooth', 140, 95, t, 0.35, 0.14);
        this.tone(ctx, 'square', 210, 130, t + 0.1, 0.3, 0.1);
        break;
      case 'portal':
        this.tone(ctx, 'sine', 360, 880, t, 0.35, 0.11);
        this.tone(ctx, 'triangle', 540, 1120, t + 0.06, 0.32, 0.08);
        break;
      case 'upgradeSuccess':
        this.arpeggio(ctx, [587.33, 880, 1174.66], t, 0.07, 0.22, 0.12);
        break;
      case 'upgradeFail':
        this.tone(ctx, 'sawtooth', 240, 130, t, 0.22, 0.1);
        break;
      case 'playerHurt':
        this.tone(ctx, 'sawtooth', 160, 80, t, 0.12, 0.12);
        break;
      case 'uiClick':
        this.tone(ctx, 'sine', 640, 820, t, 0.045, 0.06);
        break;
    }
  }

  private tone(
    ctx: AudioContext,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    startTime: number,
    duration: number,
    volume: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private chord(
    ctx: AudioContext,
    freqs: number[],
    startTime: number,
    duration: number,
    volume: number,
    type: OscillatorType
  ): void {
    const perNote = volume / Math.max(1, freqs.length * 0.7);
    freqs.forEach((f) => this.tone(ctx, type, f, f * 1.01, startTime, duration, perNote));
  }

  private arpeggio(
    ctx: AudioContext,
    freqs: number[],
    startTime: number,
    step: number,
    noteDur: number,
    volume: number
  ): void {
    freqs.forEach((f, idx) => {
      this.tone(ctx, 'triangle', f, f, startTime + idx * step, noteDur, volume);
    });
  }

  private noise(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    volume: number,
    filterFreq: number
  ): void {
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start(startTime);
    source.stop(startTime + duration + 0.01);
  }
}

export const sfx = new SfxManager();
