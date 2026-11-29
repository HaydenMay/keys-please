// Sound effects, synthesized with Web Audio: no audio files, nothing to license.
// Each sound has its own volume in config (cfg.audio.sounds) so the mix is tunable.

import type { Config } from './config';

export type SoundName =
  | 'tap' | 'queue' | 'cancel' | 'invalid'
  | 'keys' | 'wrongKeys' | 'tip' | 'noTip'
  | 'ticket' | 'arrival' | 'honk' | 'angry'
  | 'closing' | 'shiftEnd' | 'purchase';

const MUTE_KEY = 'keys-please.muted.v1';

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private last = new Map<SoundName, number>();
  muted = false;

  constructor(private cfg: Config) {
    try { this.muted = localStorage.getItem(MUTE_KEY) === '1'; } catch { /* ignore */ }
    // Browsers only allow audio after a user gesture: unlock on the first touch/click/key.
    const unlock = () => {
      this.ensure();
      this.ctx?.resume().catch(() => undefined);
    };
    for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, unlock, { capture: true, passive: true });
  }

  setMuted(m: boolean) {
    this.muted = m;
    try { localStorage.setItem(MUTE_KEY, m ? '1' : '0'); } catch { /* ignore */ }
  }

  private ensure(): boolean {
    if (this.ctx) return true;
    const AC = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!AC) return false;
    try {
      // iPhone: 'playback' keeps sounds on even with the ringer switch on silent (opt-in).
      const nav = navigator as any;
      if (this.cfg.audio.ignoreSilentSwitch && nav.audioSession) nav.audioSession.type = 'playback';
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      const len = Math.floor(this.ctx.sampleRate * 0.6);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return true;
    } catch {
      this.ctx = null;
      return false;
    }
  }

  play(name: SoundName) {
    const A = this.cfg.audio;
    if (this.muted || !A.enabled) return;
    const vol = (A.sounds as Record<string, number>)[name] ?? 1;
    if (vol <= 0 || !this.ensure() || !this.ctx || !this.master) return;
    if (this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const prev = this.last.get(name) ?? -1;
    if (now - prev < 0.06) return; // don't stack the same sound
    this.last.set(name, now);
    this.master.gain.value = A.volume;
    const g = vol;
    switch (name) {
      case 'tap': this.tone(now, 900, 0.05, 'sine', 0.18 * g); break;
      case 'queue': this.tone(now, 660, 0.06, 'triangle', 0.2 * g); this.tone(now + 0.05, 990, 0.08, 'triangle', 0.2 * g); break;
      case 'cancel': this.tone(now, 620, 0.06, 'triangle', 0.18 * g); this.tone(now + 0.05, 400, 0.09, 'triangle', 0.18 * g); break;
      case 'invalid': this.tone(now, 150, 0.14, 'square', 0.08 * g, 110); break;
      case 'keys': // key ring jingle: bright metallic ticks
        for (let i = 0; i < 5; i++) {
          const t = now + i * 0.045 + Math.random() * 0.015;
          this.noise(t, 0.035, 0.22 * g, 7000 + Math.random() * 2500, 'bandpass');
          this.tone(t, 2400 + Math.random() * 1600, 0.06, 'triangle', 0.05 * g);
        }
        break;
      case 'wrongKeys':
        this.tone(now, 185, 0.26, 'square', 0.08 * g);
        this.tone(now, 139, 0.26, 'square', 0.08 * g);
        break;
      case 'tip': // cha-ching: register drawer thunk, then two bells
        this.noise(now, 0.07, 0.25 * g, 1800, 'lowpass');
        this.bell(now + 0.06, 1318, 0.5, 0.22 * g);
        this.bell(now + 0.16, 1760, 0.7, 0.22 * g);
        break;
      case 'noTip': this.tone(now, 392, 0.16, 'sine', 0.16 * g); this.tone(now + 0.14, 262, 0.28, 'sine', 0.16 * g); break;
      case 'ticket': this.bell(now, 1568, 0.9, 0.2 * g); break; // desk bell: a customer is back
      case 'arrival': this.noise(now, 0.35, 0.12 * g, 260, 'lowpass'); break; // car pulling up
      case 'honk': {
        const t = now;
        for (const f of [349, 440]) this.tone(t, f, 0.32, 'square', 0.07 * g, undefined, 1400);
        break;
      }
      case 'angry': this.tone(now, 220, 0.18, 'sawtooth', 0.07 * g, 180, 900); this.tone(now + 0.16, 196, 0.24, 'sawtooth', 0.07 * g, 150, 900); break;
      case 'closing': [784, 659, 523].forEach((f, i) => this.bell(now + i * 0.18, f, 0.7, 0.16 * g)); break;
      case 'shiftEnd': [523, 659, 784, 1047].forEach((f, i) => this.bell(now + i * 0.11, f, 0.6, 0.18 * g)); break;
      case 'purchase': this.bell(now, 1175, 0.3, 0.18 * g); this.bell(now + 0.07, 1568, 0.45, 0.18 * g); break;
    }
  }

  private tone(t: number, freq: number, dur: number, type: OscillatorType, gain: number, freqEnd?: number, lowpass?: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = o;
    if (lowpass) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lowpass;
      o.connect(f);
      node = f;
    }
    node.connect(env).connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /** A struck bell: sine plus a quieter overtone, long decay. */
  private bell(t: number, freq: number, dur: number, gain: number) {
    this.tone(t, freq, dur, 'sine', gain);
    this.tone(t, freq * 2.76, dur * 0.5, 'sine', gain * 0.25);
  }

  private noise(t: number, dur: number, gain: number, freq: number, type: BiquadFilterType) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = type === 'bandpass' ? 6 : 0.7;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(gain, t + 0.005);
    env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(env).connect(this.master!);
    src.start(t, Math.random() * 0.2);
    src.stop(t + dur + 0.02);
  }
}
