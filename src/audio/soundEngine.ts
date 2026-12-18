export type SoundEffectType =
  | 'jump'
  | 'shoot'
  | 'special'
  | 'hit'
  | 'death'
  | 'mod'
  | 'bug'
  | 'cheat'
  | 'warning'
  | 'bossDefeat'
  | 'menu'
  | 'pickup'
  | 'dash'
  | 'reflect';

export type BgmTrack = 'NONE' | 'TITLE' | 'STAGE' | 'BOSS' | 'ANTICHEAT' | 'ENDING';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxVolume = 0.7;
  private bgmVolume = 0.45;
  private currentTrack: BgmTrack = 'NONE';
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setVolumes(bgm: number, sfx: number): void {
    this.bgmVolume = Math.max(0, Math.min(1, bgm));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    slideToFreq?: number,
    delay = 0
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || volume <= 0.001) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideToFreq), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public playSfx(effect: SoundEffectType): void {
    const v = this.sfxVolume * 0.28;
    if (v <= 0.001) return;

    switch (effect) {
      case 'jump':
        this.playTone(220, 0.12, 'square', v, 540);
        break;
      case 'dash':
        this.playTone(360, 0.09, 'sawtooth', v * 0.85, 130);
        break;
      case 'shoot':
        this.playTone(760, 0.07, 'square', v * 0.75, 240);
        break;
      case 'special':
        this.playTone(520, 0.18, 'sawtooth', v, 980);
        this.playTone(260, 0.18, 'square', v * 0.6, 700, 0.04);
        break;
      case 'hit':
        this.playTone(180, 0.08, 'triangle', v, 80);
        break;
      case 'reflect':
        this.playTone(900, 0.1, 'sine', v, 1450);
        break;
      case 'pickup':
        this.playTone(523, 0.08, 'square', v * 0.8);
        this.playTone(784, 0.12, 'square', v * 0.8, undefined, 0.07);
        break;
      case 'death':
        this.playTone(320, 0.14, 'sawtooth', v, 90);
        this.playTone(210, 0.22, 'square', v * 0.9, 45, 0.1);
        break;
      case 'mod':
        this.playTone(440, 0.1, 'triangle', v, 660);
        this.playTone(660, 0.14, 'sine', v, 880, 0.08);
        break;
      case 'bug':
        this.playTone(620, 0.06, 'sawtooth', v, 140);
        this.playTone(190, 0.07, 'square', v, 830, 0.05);
        this.playTone(740, 0.12, 'sawtooth', v, 310, 0.11);
        break;
      case 'cheat':
        this.playTone(330, 0.07, 'square', v * 0.85);
        this.playTone(494, 0.07, 'square', v * 0.85, undefined, 0.06);
        this.playTone(659, 0.15, 'square', v * 0.9, undefined, 0.12);
        break;
      case 'warning':
        this.playTone(880, 0.12, 'sawtooth', v);
        this.playTone(620, 0.12, 'sawtooth', v, undefined, 0.14);
        break;
      case 'bossDefeat':
        this.playTone(440, 0.18, 'sawtooth', v, 110);
        this.playTone(554, 0.16, 'square', v, undefined, 0.16);
        this.playTone(659, 0.16, 'square', v, undefined, 0.30);
        this.playTone(880, 0.36, 'square', v, undefined, 0.44);
        break;
      case 'menu':
        this.playTone(520, 0.045, 'square', v * 0.6, 620);
        break;
    }
  }

  public startBgm(track: BgmTrack): void {
    if (this.currentTrack === track && this.bgmTimer !== null) return;
    this.stopBgm();
    this.currentTrack = track;
    if (track === 'NONE') return;

    this.bgmStep = 0;
    const tempoMs =
      track === 'BOSS' || track === 'ANTICHEAT' ? 135 : track === 'STAGE' ? 165 : 220;

    this.bgmTimer = window.setInterval(() => {
      if (this.bgmVolume <= 0.005) return;
      const ctx = this.ctx;
      if (!ctx || ctx.state !== 'running') return;

      const v = this.bgmVolume * 0.1;
      const s = this.bgmStep++;

      if (this.currentTrack === 'TITLE') {
        const arp = [146.83, 220, 261.63, 293.66, 349.23, 293.66, 261.63, 196];
        const note = arp[s % arp.length];
        this.playTone(note, 0.18, 'triangle', v * 0.85);
        if (s % 4 === 0) {
          this.playTone(note / 2, 0.32, 'square', v * 0.45);
        }
      } else if (this.currentTrack === 'STAGE') {
        const bass = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
        const lead = [440, 0, 523.25, 493.88, 440, 587.33, 659.25, 523.25];
        this.playTone(bass[s % bass.length], 0.13, 'sawtooth', v * 0.65);
        const l = lead[s % lead.length];
        if (l > 0) {
          this.playTone(l, 0.11, 'square', v * 0.55);
        }
      } else if (this.currentTrack === 'BOSS' || this.currentTrack === 'ANTICHEAT') {
        const bass = [98, 98, 116.54, 130.81, 98, 146.83, 130.81, 116.54];
        const lead = [392, 466.16, 523.25, 466.16, 587.33, 523.25, 466.16, 622.25];
        this.playTone(bass[s % bass.length], 0.11, 'sawtooth', v * 0.85);
        if (s % 2 === 0 || this.currentTrack === 'ANTICHEAT') {
          this.playTone(lead[s % lead.length], 0.1, 'square', v * 0.7);
        }
      } else if (this.currentTrack === 'ENDING') {
        const notes = [261.63, 329.63, 392, 523.25, 493.88, 392, 329.63, 293.66];
        this.playTone(notes[s % notes.length], 0.22, 'sine', v * 0.9);
      }
    }, tempoMs);
  }

  public stopBgm(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.currentTrack = 'NONE';
  }
}

export const soundEngine = new SoundEngine();
