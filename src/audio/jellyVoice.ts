export type JellySoundMood =
  | 'welcome'
  | 'surprise'
  | 'curious'
  | 'happy'
  | 'annoyed'
  | 'angry'
  | 'laugh'
  | 'touch'
  | 'drag'
  | 'bounce'
  | 'idle'
  | 'squeeze'
  | 'stretch'
  | 'snapback'
  | 'dizzy'
  | 'sleepy'
  | 'shy'
  | 'ignored'
  | 'busy'
  | 'throw';

interface SyllableBeat {
  delayMs: number;
  durationMs: number;
}

type VoiceGainListener = (unlocked: boolean) => void;

class JellyVoiceEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private unlocked = false;
  private lastDragSoundAt = 0;
  private lastStretchSoundAt = 0;
  private lastSqueezeSoundAt = 0;
  private listeners = new Set<VoiceGainListener>();
  private unlockBound = false;

  constructor() {
    this.bindAutoUnlock();
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.36;
        this.masterGain.connect(this.ctx.destination);
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  public unlockFromUserGesture(): boolean {
    const ctx = this.ensureContext();
    if (!ctx) return false;

    if (ctx.state === 'suspended') {
      ctx.resume().then(
        () => {
          this.unlocked = true;
          this.notify();
        },
        () => {
          // Wait quietly for browser-allowed gesture
        },
      );
    } else if (ctx.state === 'running') {
      this.unlocked = true;
      this.notify();
    }
    return this.unlocked;
  }

  private bindAutoUnlock(): void {
    if (typeof window === 'undefined' || this.unlockBound) return;
    this.unlockBound = true;

    const handleFirstGesture = () => {
      const ctx = this.ensureContext();
      if (!ctx) return;
      ctx.resume().then(
        () => {
          this.unlocked = true;
          this.notify();
          window.removeEventListener('pointerdown', handleFirstGesture, true);
          window.removeEventListener('touchstart', handleFirstGesture, true);
          window.removeEventListener('keydown', handleFirstGesture, true);
        },
        () => {
          // Wait for interactive gesture
        },
      );
    };

    window.addEventListener('pointerdown', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('touchstart', handleFirstGesture, { capture: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { capture: true, passive: true });
  }

  public onUnlockChange(fn: VoiceGainListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn(this.unlocked);
  }

  public isAudioReady(): boolean {
    return this.unlocked && this.ctx?.state === 'running';
  }

  /**
   * Procedural Loony-inspired Helium-Rubber Syllable & Formant Babble Synthesizer.
   * Zero TTS, zero external URLs, zero copied game audio.
   */
  private scheduleSyllable(
    startTime: number,
    durationSec: number,
    startFreq: number,
    endFreq: number,
    formantStart: number,
    formantEnd: number,
    wave: OscillatorType = 'triangle',
    gainPeak = 0.4,
    vibratoRate = 24,
    vibratoDepth = 30,
  ): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master || ctx.state !== 'running') return;

    const osc = ctx.createOscillator();
    const vibOsc = ctx.createOscillator();
    const vibGain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(Math.max(95, startFreq), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(95, endFreq), startTime + durationSec);

    vibOsc.type = 'sine';
    vibOsc.frequency.setValueAtTime(vibratoRate, startTime);
    vibGain.gain.setValueAtTime(vibratoDepth, startTime);
    vibOsc.connect(vibGain);
    vibGain.connect(osc.frequency);

    filter.type = 'bandpass';
    filter.Q.setValueAtTime(4.1, startTime);
    filter.frequency.setValueAtTime(Math.max(300, formantStart), startTime);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(320, formantEnd),
      startTime + durationSec,
    );

    env.gain.setValueAtTime(0.001, startTime);
    env.gain.linearRampToValueAtTime(gainPeak, startTime + Math.min(0.014, durationSec * 0.24));
    env.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    osc.connect(filter);
    filter.connect(env);
    env.connect(master);

    osc.start(startTime);
    vibOsc.start(startTime);
    osc.stop(startTime + durationSec + 0.016);
    vibOsc.stop(startTime + durationSec + 0.016);
  }

  private scheduleBalloonSqueak(
    startTime: number,
    baseFreq = 480,
    peakFreq = 1280,
    durationSec = 0.08,
    gainPeak = 0.28,
  ): void {
    const ctx = this.ctx;
    const master = this.masterGain;
    if (!ctx || !master || ctx.state !== 'running') return;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.max(120, baseFreq), startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(140, peakFreq), startTime + durationSec * 0.65);
    osc.frequency.exponentialRampToValueAtTime(Math.max(120, baseFreq * 1.12), startTime + durationSec);

    env.gain.setValueAtTime(0.001, startTime);
    env.gain.linearRampToValueAtTime(gainPeak, startTime + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, startTime + durationSec);

    osc.connect(env);
    env.connect(master);

    osc.start(startTime);
    osc.stop(startTime + durationSec + 0.012);
  }

  private rand(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }

  private pick<T>(arr: T[]): T {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  public playMood(mood: JellySoundMood, intensity = 1): SyllableBeat[] {
    const ctx = this.ensureContext();
    if (!ctx) return [];
    if (ctx.state !== 'running') {
      const ready = this.unlockFromUserGesture();
      if (!ready) return [];
    }

    const now = ctx.currentTime + 0.01;
    const beats: SyllableBeat[] = [];
    let cursor = 0;

    if (mood === 'touch') {
      const pitchShift = clampRange(intensity, 0.82, 1.55);
      const base = this.rand(410, 650) * pitchShift;
      const dur = this.rand(0.065, 0.115);
      this.scheduleBalloonSqueak(now, base, base * this.rand(1.75, 2.55), dur, 0.34);
      this.scheduleSyllable(
        now + 0.012,
        dur * 1.15,
        base * this.rand(0.95, 1.28),
        base * this.rand(0.76, 1.68),
        this.rand(1050, 1450),
        this.rand(1650, 2350),
        this.pick(['triangle', 'sine']),
        0.35,
        this.rand(22, 34),
        this.rand(24, 38),
      );
      beats.push({ delayMs: 0, durationMs: Math.round(dur * 1150) });
      return beats;
    }

    if (mood === 'drag') {
      const ts = performance.now();
      if (ts - this.lastDragSoundAt < 135) return [];
      this.lastDragSoundAt = ts;
      const rubPitch = this.rand(500, 740) * clampRange(intensity, 0.85, 1.4);
      this.scheduleBalloonSqueak(now, rubPitch, rubPitch * 1.36, 0.072, 0.17);
      beats.push({ delayMs: 0, durationMs: 75 });
      return beats;
    }

    if (mood === 'stretch') {
      const ts = performance.now();
      if (ts - this.lastStretchSoundAt < 120) return [];
      this.lastStretchSoundAt = ts;
      const t = clampRange(intensity, 0.15, 1.0);
      const f1 = 360 + t * 540;
      const f2 = f1 * (1.2 + t * 0.45);
      this.scheduleSyllable(
        now,
        0.105,
        f1,
        f2,
        1100 + t * 900,
        1400 + t * 1100,
        t > 0.72 ? 'sawtooth' : 'triangle',
        t > 0.72 ? 0.24 : 0.3,
        30 + t * 24,
        24 + t * 32,
      );
      if (t > 0.75) {
        this.scheduleBalloonSqueak(now + 0.02, f2 * 0.9, f2 * 1.35, 0.055, 0.2);
      }
      beats.push({ delayMs: 0, durationMs: 110 });
      return beats;
    }

    if (mood === 'squeeze') {
      const ts = performance.now();
      if (ts - this.lastSqueezeSoundAt < 180) return [];
      this.lastSqueezeSoundAt = ts;
      const t = clampRange(intensity, 0.1, 1.0);
      const fStart = 520 + t * 380;
      this.scheduleSyllable(
        now,
        0.13,
        fStart,
        fStart * 0.78,
        1650 - t * 400,
        850,
        'triangle',
        0.28,
        36,
        38,
      );
      beats.push({ delayMs: 0, durationMs: 130 });
      return beats;
    }

    if (mood === 'snapback') {
      // Classic rubber boioioing-pwep!
      const swings = [
        [340, 1180, 0.11],
        [980, 480, 0.09],
        [520, 920, 0.08],
      ];
      for (let i = 0; i < swings.length; i++) {
        const [f1, f2, d] = swings[i];
        this.scheduleSyllable(now + cursor, d, f1, f2, 950, 2300, 'triangle', 0.42 - i * 0.06, 34, 48);
        beats.push({ delayMs: Math.round(cursor * 1000), durationMs: Math.round(d * 1000) });
        cursor += d * 0.85;
      }
      this.scheduleBalloonSqueak(now + 0.04, 620, 1680, 0.08, 0.28);
      return beats;
    }

    if (mood === 'throw') {
      this.scheduleBalloonSqueak(now, 380, 1340, 0.14, 0.3);
      this.scheduleSyllable(now + 0.02, 0.15, 440, 1080, 1100, 2400, 'sine', 0.34, 24, 28);
      beats.push({ delayMs: 0, durationMs: 170 });
      return beats;
    }

    if (mood === 'bounce') {
      const power = clampRange(intensity, 0.65, 1.85);
      const startF = this.rand(230, 315) * power;
      const peakF = startF * this.rand(2.3, 3.1);
      this.scheduleSyllable(now, 0.165, startF, peakF, 720, 2200, 'triangle', 0.44, 34, 44);
      this.scheduleBalloonSqueak(now + 0.028, startF * 1.45, peakF * 1.25, 0.085, 0.32);
      beats.push({ delayMs: 0, durationMs: 170 });
      return beats;
    }

    if (mood === 'dizzy') {
      const warbles = 5;
      for (let i = 0; i < warbles; i++) {
        const d = 0.085;
        const f1 = i % 2 === 0 ? 590 : 380;
        const f2 = i % 2 === 0 ? 350 : 640;
        this.scheduleSyllable(now + cursor, d, f1, f2, 1350, 920, 'triangle', 0.34, 42, 54);
        beats.push({ delayMs: Math.round(cursor * 1000), durationMs: Math.round(d * 1000) });
        cursor += 0.095;
      }
      return beats;
    }

    if (mood === 'angry') {
      const bursts = 6;
      for (let i = 0; i < bursts; i++) {
        const d = this.rand(0.048, 0.072);
        const f1 = this.rand(360, 520);
        const f2 = f1 * this.rand(0.62, 0.85);
        this.scheduleSyllable(now + cursor, d, f1, f2, 1050, 680, 'sawtooth', 0.28, 44, 46);
        beats.push({ delayMs: Math.round(cursor * 1000), durationMs: Math.round(d * 1000) });
        cursor += d + this.rand(0.018, 0.032);
      }
      return beats;
    }

    if (mood === 'annoyed') {
      const count = 4;
      for (let i = 0; i < count; i++) {
        const d = this.rand(0.058, 0.088);
        const f1 = this.rand(320, 430);
        const f2 = this.rand(235, 310);
        this.scheduleSyllable(now + cursor, d, f1, f2, 920, 620, 'sawtooth', 0.23, 38, 40);
        beats.push({ delayMs: Math.round(cursor * 1000), durationMs: Math.round(d * 1000) });
        cursor += d + this.rand(0.025, 0.045);
      }
      return beats;
    }

    if (mood === 'sleepy') {
      // Soft yawny descending sigh
      this.scheduleSyllable(now, 0.28, 480, 260, 1250, 640, 'sine', 0.26, 10, 14);
      beats.push({ delayMs: 0, durationMs: 280 });
      this.scheduleSyllable(now + 0.34, 0.2, 340, 240, 900, 580, 'sine', 0.2, 8, 10);
      beats.push({ delayMs: 340, durationMs: 200 });
      return beats;
    }

    if (mood === 'shy') {
      const pairs = [
        [520, 740, 0.07],
        [680, 890, 0.09],
      ];
      for (const [f1, f2, d] of pairs) {
        this.scheduleSyllable(now + cursor, d, f1, f2, 1300, 1950, 'sine', 0.28, 18, 18);
        beats.push({ delayMs: Math.round(cursor * 1000), durationMs: Math.round(d * 1000) });
        cursor += d + 0.045;
      }
      return beats;
    }

    if (mood === 'ignored' || mood === 'busy') {
      // Hmph! Pouty mutter
      const count = mood === 'ignored' ? 2 : 5;
      for (let i = 0; i < count; i++) {
        const d = mood === 'ignored' ? 0.095 : 0.055;
        const f1 = this.rand(360, 480);
        this.scheduleSyllable(now + cursor, d, f1, f1 * 0.78, 980, 720, 'triangle', 0.28, 22, 20);
        beats.push({ delayMs: Math.round(cursor * 1000), durationMs: Math.round(d * 1000) });
        cursor += d + 0.035;
      }
      return beats;
    }

    if (mood === 'surprise') {
      const patterns = [
        [480, 980, 0.09],
        [880, 1220, 0.11],
        [1050, 610, 0.09],
      ];
      const shift = this.rand(0.92, 1.15);
      for (let i = 0; i < patterns.length; i++) {
        const [f1, f2, d] = patterns[i];
        this.scheduleSyllable(
          now + cursor,
          d,
          f1 * shift,
          f2 * shift,
          this.rand(1200, 1800),
          this.rand(1750, 2550),
          i === 1 ? 'sawtooth' : 'triangle',
          i === 1 ? 0.24 : 0.38,
          26,
          36,
        );
        if (i === 1) this.scheduleBalloonSqueak(now + cursor, 620, 1450, 0.065, 0.24);
        beats.push({ delayMs: Math.round(cursor * 1000), durationMs: Math.round(d * 1000) });
        cursor += d + 0.03;
      }
      return beats;
    }

    if (mood === 'laugh') {
      const hops = 6;
      const base = this.rand(500, 650);
      for (let i = 0; i < hops; i++) {
        const d = this.rand(0.05, 0.072);
        const fStart = base + (i % 2 === 0 ? 115 : -25) + i * 26;
        const fEnd = fStart * this.rand(1.24, 1.48);
        this.scheduleSyllable(now + cursor, d, fStart, fEnd, 1300, 2350, 'triangle', 0.34, 22, 26);
        if (i % 2 === 0) this.scheduleBalloonSqueak(now + cursor, 640, 1320, 0.045, 0.2);
        beats.push({ delayMs: Math.round(cursor * 1000), durationMs: Math.round(d * 1000) });
        cursor += d + this.rand(0.028, 0.045);
      }
      return beats;
    }

    if (mood === 'curious') {
      const count = Math.floor(this.rand(3, 5));
      for (let i = 0; i < count; i++) {
        const isLast = i === count - 1;
        const d = isLast ? this.rand(0.12, 0.16) : this.rand(0.06, 0.088);
        const f1 = this.rand(420, 580);
        const f2 = isLast ? f1 * this.rand(1.55, 1.9) : f1 * this.rand(0.84, 1.24);
        this.scheduleSyllable(
          now + cursor,
          d,
          f1,
          f2,
          this.rand(1050, 1500),
          isLast ? 2450 : this.rand(1200, 1850),
          'triangle',
          0.37,
          20,
          26,
        );
        beats.push({ delayMs: Math.round(cursor * 1000), durationMs: Math.round(d * 1000) });
        cursor += d + 0.032;
      }
      return beats;
    }

    if (mood === 'welcome' || mood === 'happy') {
      const count = mood === 'welcome' ? 6 : Math.floor(this.rand(4, 6));
      const notes = [440, 523, 587, 659, 784, 880];
      for (let i = 0; i < count; i++) {
        const d = this.rand(0.065, 0.11);
        const root = this.pick(notes) * this.rand(0.95, 1.09);
        const end = root * this.rand(i === count - 1 ? 1.28 : 0.86, 1.46);
        this.scheduleSyllable(
          now + cursor,
          d,
          root,
          end,
          this.rand(1150, 1650),
          this.rand(1600, 2500),
          this.pick(['triangle', 'sine']),
          0.39,
          this.rand(20, 30),
          this.rand(22, 34),
        );
        if (i === 0 || i === count - 1) {
          this.scheduleBalloonSqueak(now + cursor, root * 0.95, root * 2.0, 0.06, 0.24);
        }
        beats.push({ delayMs: Math.round(cursor * 1000), durationMs: Math.round(d * 1000) });
        cursor += d + this.rand(0.025, 0.052);
      }
      return beats;
    }

    // Idle varied balloon babble
    const count = Math.floor(this.rand(4, 8));
    for (let i = 0; i < count; i++) {
      const d = this.rand(0.048, 0.112);
      const base = this.rand(380, 760);
      const leap = this.pick([0.66, 0.84, 1.22, 1.5, 1.82]);
      const wave = this.pick<OscillatorType>(['triangle', 'sine', 'sawtooth']);
      const gain = wave === 'sawtooth' ? 0.22 : 0.36;
      this.scheduleSyllable(
        now + cursor,
        d,
        base,
        base * leap,
        this.rand(1050, 1750),
        this.rand(1150, 2500),
        wave,
        gain,
        this.rand(18, 36),
        this.rand(18, 38),
      );
      if (Math.random() < 0.42) {
        this.scheduleBalloonSqueak(now + cursor + d * 0.35, base * 0.95, base * 2.1, 0.05, 0.2);
      }
      beats.push({ delayMs: Math.round(cursor * 1000), durationMs: Math.round(d * 1000) });
      cursor += d + this.rand(0.022, 0.058);
    }
    return beats;
  }
}

function clampRange(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export const jellyVoice = new JellyVoiceEngine();
