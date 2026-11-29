import { Injectable } from '@angular/core';

export type SoundType =
  | 'scan' | 'success' | 'error' | 'levelUp' | 'achievement'
  | 'coin' | 'click' | 'purchase';

/**
 * Small synthesized sound effects (Web Audio API) - no audio files to load,
 * so nothing 404s and it works offline.
 */
@Injectable({
  providedIn: 'root'
})
export class SoundService {
  private readonly ENABLED_KEY = 'kids_sound_enabled';
  private enabled = true;
  private audioContext: AudioContext | null = null;

  constructor() {
    try {
      this.enabled = localStorage.getItem(this.ENABLED_KEY) !== 'false';
    } catch {
      this.enabled = true;
    }

    // Browsers keep audio suspended until the user interacts with the page.
    const unlock = () => {
      this.ensureContext();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    try {
      localStorage.setItem(this.ENABLED_KEY, String(enabled));
    } catch {
      /* ignore */
    }
    if (enabled) {
      this.ensureContext();
    }
  }

  playSound(type: SoundType): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    switch (type) {
      case 'scan':
        this.beep(880, 0.08, 'sine', now);
        break;
      case 'success':
        this.beep(523.25, 0.1, 'triangle', now);
        this.beep(659.25, 0.1, 'triangle', now + 0.1);
        this.beep(783.99, 0.2, 'triangle', now + 0.2);
        break;
      case 'error':
        this.beep(180, 0.22, 'sawtooth', now);
        this.beep(140, 0.25, 'sawtooth', now + 0.12);
        break;
      case 'levelUp':
        this.playMelody(ctx, [
          { freq: 523.25, dur: 0.1, time: 0 },
          { freq: 659.25, dur: 0.1, time: 0.1 },
          { freq: 783.99, dur: 0.1, time: 0.2 },
          { freq: 1046.5, dur: 0.4, time: 0.3 }
        ]);
        break;
      case 'achievement':
        this.playMelody(ctx, [
          { freq: 987.77, dur: 0.1, time: 0 },
          { freq: 1318.51, dur: 0.1, time: 0.1 },
          { freq: 1567.98, dur: 0.25, time: 0.2 }
        ]);
        break;
      case 'coin':
        this.beep(1200, 0.05, 'sine', now);
        this.beep(1600, 0.1, 'sine', now + 0.05);
        break;
      case 'click':
        this.beep(420, 0.04, 'sine', now);
        break;
      case 'purchase':
        // Cash register "cha-ching"
        this.beep(2000, 0.08, 'square', now);
        this.beep(2000, 0.08, 'square', now + 0.1);
        this.beep(3200, 0.35, 'sine', now + 0.2);
        break;
    }
  }

  playSuccessJingle(): void {
    this.playSound('success');
  }

  playErrorSound(): void {
    this.playSound('error');
  }

  playCoinSound(): void {
    this.playSound('coin');
  }

  private ensureContext(): AudioContext | null {
    if (!this.audioContext) {
      try {
        const Ctor = window.AudioContext || (window as any).webkitAudioContext;
        if (!Ctor) return null;
        this.audioContext = new Ctor();
      } catch {
        return null;
      }
    }
    if (this.audioContext.state === 'suspended') {
      this.audioContext.resume().catch(() => undefined);
    }
    return this.audioContext;
  }

  private beep(freq: number, duration: number, type: OscillatorType, start: number): void {
    const ctx = this.audioContext;
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.08, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + duration);
  }

  private playMelody(ctx: AudioContext, notes: { freq: number; dur: number; time: number }[]): void {
    const now = ctx.currentTime;
    notes.forEach(n => this.beep(n.freq, n.dur, 'square', now + n.time));
  }
}
