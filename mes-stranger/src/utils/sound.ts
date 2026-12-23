import type { SoundPreferences } from '../types/veylora';

export type SoundEffect =
  | 'incoming'
  | 'sent'
  | 'matched'
  | 'ended'
  | 'notification';

export const DEFAULT_SOUND_PREFS: SoundPreferences = {
  enabled: true,
  volume: 0.45,
};

/**
 * Clamps volume to a safe, non-harsh range [0, 1].
 */
export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SOUND_PREFS.volume;
  return Math.max(0, Math.min(1, Math.round(value * 100) / 100));
}

/**
 * Safely parses persisted sound preferences from JSON string.
 */
export function parseSoundPreferences(raw: string | null): SoundPreferences {
  if (!raw) return DEFAULT_SOUND_PREFS;
  try {
    const parsed = JSON.parse(raw) as Partial<SoundPreferences>;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      volume: typeof parsed.volume === 'number' ? clampVolume(parsed.volume) : DEFAULT_SOUND_PREFS.volume,
    };
  } catch {
    return DEFAULT_SOUND_PREFS;
  }
}

class VeyloraSoundEngine {
  private ctx: AudioContext | null = null;
  private unlocked = false;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtor) return;
      this.ctx = new AudioCtor();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Respect autoplay restrictions silently.
      });
    }
    this.unlocked = true;
  }

  private playTone(
    freq: number,
    durationSec: number,
    gainPeak: number,
    delaySec: number = 0,
    type: OscillatorType = 'sine',
    endFreq?: number,
  ): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq > 0) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.03);
  }

  public play(effect: SoundEffect, prefs: SoundPreferences): void {
    if (!prefs.enabled || prefs.volume <= 0.01) return;
    if (!this.unlocked) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return;

    // Gentle ceiling so sounds never feel loud or jarring.
    const v = clampVolume(prefs.volume) * 0.14;

    switch (effect) {
      case 'sent':
        this.playTone(540, 0.085, v * 0.75, 0, 'sine', 680);
        break;
      case 'incoming':
        this.playTone(620, 0.14, v, 0, 'sine');
        this.playTone(830, 0.18, v * 0.7, 0.065, 'sine');
        break;
      case 'matched':
        this.playTone(440, 0.22, v * 0.8, 0, 'sine');
        this.playTone(554.37, 0.24, v * 0.85, 0.09, 'sine');
        this.playTone(659.25, 0.34, v * 0.95, 0.18, 'sine');
        break;
      case 'ended':
        this.playTone(480, 0.18, v * 0.75, 0, 'triangle');
        this.playTone(340, 0.26, v * 0.65, 0.11, 'sine');
        break;
      case 'notification':
        this.playTone(740, 0.16, v * 0.75, 0, 'sine');
        this.playTone(987.77, 0.2, v * 0.55, 0.075, 'sine');
        break;
    }
  }
}

export const soundEngine = new VeyloraSoundEngine();
