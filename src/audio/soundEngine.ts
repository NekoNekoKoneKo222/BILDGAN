import { SoundEvent } from '../game/types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private seGain: GainNode | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmMode: 'NONE' | 'TITLE' | 'BATTLE' = 'NONE';
  private bgmVol = 0.35;
  private seVol = 0.65;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.bgmGain = this.ctx.createGain();
      this.seGain = this.ctx.createGain();
      this.bgmGain.gain.value = this.bgmVol * 0.22;
      this.seGain.gain.value = this.seVol * 0.4;
      this.bgmGain.connect(this.ctx.destination);
      this.seGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public setVolumes(bgmPct: number, sePct: number): void {
    this.bgmVol = Math.max(0, Math.min(1, bgmPct / 100));
    this.seVol = Math.max(0, Math.min(1, sePct / 100));
    if (this.bgmGain) this.bgmGain.gain.value = this.bgmVol * 0.22;
    if (this.seGain) this.seGain.gain.value = this.seVol * 0.4;
  }

  public startBgm(mode: 'NONE' | 'TITLE' | 'BATTLE'): void {
    if (this.bgmMode === mode) return;
    this.bgmMode = mode;
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    if (mode === 'NONE' || typeof window === 'undefined') return;

    this.bgmStep = 0;
    const tempoMs = mode === 'BATTLE' ? 135 : 195;
    const titleNotes = [523.25, 0, 659.25, 783.99, 659.25, 0, 587.33, 659.25, 523.25, 0, 392.0, 440.0, 493.88, 0, 523.25, 0];
    const battleNotes = [329.63, 329.63, 392.0, 440.0, 493.88, 440.0, 392.0, 329.63, 293.66, 329.63, 392.0, 493.88, 523.25, 493.88, 440.0, 392.0];
    const bassNotes = [130.81, 0, 130.81, 164.81, 146.83, 0, 146.83, 196.0];

    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || !this.bgmGain || this.bgmVol <= 0.01 || this.ctx.state !== 'running') return;
      const notes = this.bgmMode === 'BATTLE' ? battleNotes : titleNotes;
      const lead = notes[this.bgmStep % notes.length];
      const bass = bassNotes[this.bgmStep % bassNotes.length];

      if (lead > 0) {
        this.playToneOnNode(lead, 0.09, 'square', this.bgmGain, 0.35);
      }
      if (bass > 0) {
        this.playToneOnNode(bass, 0.11, 'triangle', this.bgmGain, 0.5);
      }
      this.bgmStep++;
    }, tempoMs);
  }

  public stopAll(): void {
    this.startBgm('NONE');
  }

  public playBootChime(): void {
    this.unlock();
    if (!this.ctx || !this.seGain || this.seVol <= 0.01) return;
    const now = this.ctx.currentTime;
    this.playToneAt(987.77, now, 0.09, 'square', this.seGain, 0.5);
    this.playToneAt(1975.53, now + 0.08, 0.32, 'square', this.seGain, 0.45);
  }

  public playFusionComplete(): void {
    this.unlock();
    if (!this.ctx || !this.seGain || this.seVol <= 0.01) return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this.playToneAt(freq, now + i * 0.065, 0.14, 'square', this.seGain!, 0.45);
    });
  }

  public playEvent(ev: SoundEvent['type']): void {
    this.unlock();
    if (!this.ctx || !this.seGain || this.seVol <= 0.01) return;
    const now = this.ctx.currentTime;

    switch (ev) {
      case 'select':
        this.playToneAt(660, now, 0.04, 'square', this.seGain, 0.35);
        break;
      case 'jump':
        this.playSweep(240, 520, 0.09, 'square');
        break;
      case 'shoot':
        this.playSweep(880, 220, 0.08, 'square');
        break;
      case 'sword':
        this.playNoise(0.08, 0.35);
        this.playSweep(600, 320, 0.07, 'sawtooth');
        break;
      case 'deflect':
        this.playToneAt(1200, now, 0.05, 'square', this.seGain, 0.5);
        break;
      case 'bomb_place':
        this.playToneAt(220, now, 0.06, 'triangle', this.seGain, 0.5);
        break;
      case 'explode':
        this.playNoise(0.24, 0.7);
        this.playSweep(140, 45, 0.22, 'sawtooth');
        break;
      case 'build':
        this.playToneAt(340, now, 0.05, 'square', this.seGain, 0.4);
        break;
      case 'break':
        this.playNoise(0.11, 0.45);
        break;
      case 'portal':
        this.playSweep(320, 920, 0.14, 'triangle');
        break;
      case 'gravity':
        this.playSweep(480, 160, 0.14, 'square');
        break;
      case 'clone':
        this.playToneAt(440, now, 0.05, 'triangle', this.seGain, 0.4);
        this.playToneAt(660, now + 0.05, 0.07, 'triangle', this.seGain, 0.4);
        break;
      case 'tackle':
        this.playSweep(200, 95, 0.09, 'sawtooth');
        break;
      case 'hit':
        this.playNoise(0.12, 0.55);
        this.playSweep(280, 90, 0.11, 'square');
        break;
      case 'heal':
        this.playToneAt(523, now, 0.06, 'triangle', this.seGain, 0.4);
        this.playToneAt(784, now + 0.06, 0.08, 'triangle', this.seGain, 0.4);
        break;
      case 'coin':
        this.playToneAt(987, now, 0.05, 'square', this.seGain, 0.45);
        this.playToneAt(1318, now + 0.05, 0.1, 'square', this.seGain, 0.45);
        break;
      case 'swap':
        this.playSweep(400, 800, 0.08, 'square');
        break;
      case 'random_rom':
        this.playToneAt(587, now, 0.06, 'square', this.seGain, 0.45);
        this.playToneAt(880, now + 0.06, 0.12, 'square', this.seGain, 0.45);
        break;
      case 'boost':
        this.playSweep(320, 960, 0.12, 'square');
        break;
      case 'trap':
        this.playToneAt(280, now, 0.04, 'triangle', this.seGain, 0.45);
        this.playToneAt(190, now + 0.04, 0.05, 'triangle', this.seGain, 0.45);
        break;
      case 'freeze':
        this.playSweep(1100, 320, 0.16, 'triangle');
        break;
      case 'score':
        this.playToneAt(659.25, now, 0.06, 'square', this.seGain, 0.45);
        this.playToneAt(880, now + 0.06, 0.06, 'square', this.seGain, 0.45);
        this.playToneAt(1318.5, now + 0.12, 0.14, 'square', this.seGain, 0.45);
        break;
      case 'heartbeat':
        this.playToneAt(72, now, 0.06, 'triangle', this.seGain, 0.65);
        this.playToneAt(60, now + 0.09, 0.08, 'triangle', this.seGain, 0.45);
        break;
      case 'monster_spot':
        this.playSweep(180, 740, 0.18, 'sawtooth');
        break;
      case 'turn_move':
        this.playToneAt(440, now, 0.035, 'triangle', this.seGain, 0.35);
        break;
      case 'escape':
        this.playToneAt(523.25, now, 0.07, 'square', this.seGain, 0.45);
        this.playToneAt(659.25, now + 0.07, 0.07, 'square', this.seGain, 0.45);
        this.playToneAt(1046.5, now + 0.14, 0.2, 'square', this.seGain, 0.5);
        break;
    }
  }

  private playToneOnNode(
    freq: number,
    dur: number,
    type: OscillatorType,
    target: AudioNode,
    amp: number
  ): void {
    if (!this.ctx) return;
    this.playToneAt(freq, this.ctx.currentTime, dur, type, target, amp);
  }

  private playToneAt(
    freq: number,
    startTime: number,
    dur: number,
    type: OscillatorType,
    target: AudioNode,
    amp: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    g.gain.setValueAtTime(amp, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    osc.connect(g);
    g.connect(target);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.01);
  }

  private playSweep(f1: number, f2: number, dur: number, type: OscillatorType): void {
    if (!this.ctx || !this.seGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f1, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, f2), now + dur);
    g.gain.setValueAtTime(0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.seGain);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  private playNoise(dur: number, amp: number): void {
    if (!this.ctx || !this.seGain) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const g = this.ctx.createGain();
    const now = this.ctx.currentTime;
    g.gain.setValueAtTime(amp, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    noise.connect(g);
    g.connect(this.seGain);
    noise.start(now);
  }
}

export const soundEngine = new SoundEngine();
