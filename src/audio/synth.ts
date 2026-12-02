/**
 * A small Web Audio synth with several instrument voices. Plays live notes from
 * the MIDI keyboard (for keyboards with no sound of their own), previews and
 * playback.
 */
import { VOICES, type VoiceDef, type VoiceId } from './voices';

interface Voice {
  oscs: OscillatorNode[];
  env: GainNode;
  filter: BiquadFilterNode;
  /** Release time of the instrument that started this note. */
  release: number;
}

function freq(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

export class Synth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** Live notes, keyed by MIDI note number. */
  private live = new Map<number, Voice>();
  /** Scheduled notes from previews and playback, so they can be cancelled. */
  private scheduled = new Set<Voice>();
  private volume = 0.7;
  private voice: VoiceDef = VOICES.epiano;
  private listeners = new Set<() => void>();

  /** True until the browser allows audio (needs a click or key press on the page). */
  get suspended(): boolean {
    return !this.ctx || this.ctx.state !== 'running';
  }

  onStateChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Create or resume the audio context. Call from a user gesture to unlock audio. */
  unlock(): void {
    const ctx = this.context();
    if (ctx.state !== 'running') void ctx.resume();
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v * 0.5, this.ctx.currentTime, 0.02);
  }

  /** Switch instrument. Notes already sounding keep their old sound. */
  setVoice(id: VoiceId): void {
    this.voice = VOICES[id];
  }

  now(): number {
    return this.context().currentTime;
  }

  noteOn(midi: number, velocity = 100): void {
    if (this.suspended) return;
    this.noteOff(midi, 0.02);
    this.live.set(midi, this.startVoice(midi, velocity, this.context().currentTime));
  }

  noteOff(midi: number, release?: number): void {
    const v = this.live.get(midi);
    if (!v || !this.ctx) return;
    this.live.delete(midi);
    this.stopVoice(v, this.ctx.currentTime, release ?? v.release);
  }

  allNotesOff(): void {
    for (const midi of [...this.live.keys()]) this.noteOff(midi);
  }

  /** Play a chord at `when` (audio time) for `duration` seconds. */
  playChord(notes: readonly number[], duration = 1.2, when?: number, velocity = 80): void {
    if (this.suspended) return;
    const ctx = this.context();
    const t = when ?? ctx.currentTime + 0.01;
    notes.forEach((n, i) => {
      // A slight strum makes previews easier to hear as a chord.
      const v = this.startVoice(n, velocity, t + i * 0.012);
      this.scheduled.add(v);
      this.stopVoice(v, t + duration, v.release, () => this.scheduled.delete(v));
    });
  }

  /** A short single note, for clicks on the on-screen keys. */
  pluck(midi: number, velocity = 90): void {
    this.playChord([midi], 0.6, undefined, velocity);
  }

  /** A short metronome click; accented on the first beat of the bar. */
  click(accent = false): void {
    if (this.suspended) return;
    const ctx = this.context();
    const t = ctx.currentTime + 0.005;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = accent ? 1760 : 1320;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(accent ? 0.35 : 0.2, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + 0.08);
  }

  /** Stop previews and playback (not live notes). */
  stopScheduled(): void {
    if (!this.ctx) return;
    for (const v of this.scheduled) this.stopVoice(v, this.ctx.currentTime, 0.08);
    this.scheduled.clear();
  }

  private context(): AudioContext {
    if (!this.ctx) {
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 4;
      const master = ctx.createGain();
      master.gain.value = this.volume * 0.5;
      master.connect(comp).connect(ctx.destination);
      ctx.addEventListener('statechange', () => this.listeners.forEach((fn) => fn()));
      this.ctx = ctx;
      this.master = master;
    }
    return this.ctx;
  }

  private startVoice(midi: number, velocity: number, t: number): Voice {
    const ctx = this.context();
    const def = this.voice;
    const f = freq(midi);
    const vel = Math.max(0.05, velocity / 127);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = def.filter.q;
    const bright = Math.min(18000, def.filter.base + def.filter.vel * vel);
    filter.frequency.setValueAtTime(bright, t);
    if (def.filter.end !== 1) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(200, bright * def.filter.end), t + def.filter.time);
    }

    const env = ctx.createGain();
    // Quieter per voice as notes go up, so chords don't get harsh.
    const level = def.level * vel * (1 - Math.min(0.5, Math.max(0, (midi - 60) / 80)));
    const sustain = Math.max(0.0001, level * def.sustain);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + def.attack);
    env.gain.exponentialRampToValueAtTime(sustain, t + def.attack + def.decay);
    if (def.fade) {
      env.gain.exponentialRampToValueAtTime(
        Math.max(0.0001, sustain * def.fade.to),
        t + def.attack + def.decay + def.fade.time,
      );
    }

    const oscs = def.partials.map((p) => {
      const o = ctx.createOscillator();
      o.type = p.type;
      o.frequency.value = f * p.mult;
      if (p.detune) o.detune.value = p.detune;
      const g = ctx.createGain();
      g.gain.value = p.gain;
      o.connect(g).connect(filter);
      o.start(t);
      return o;
    });
    filter.connect(env).connect(this.master!);
    return { oscs, env, filter, release: def.release };
  }

  private stopVoice(v: Voice, t: number, release: number, onEnded?: () => void): void {
    // Hold the level reached at t (no click), then fade out.
    if (typeof v.env.gain.cancelAndHoldAtTime === 'function') v.env.gain.cancelAndHoldAtTime(t);
    else v.env.gain.cancelScheduledValues(t);
    v.env.gain.setTargetAtTime(0, t, release / 4);
    const end = t + release * 1.5;
    v.oscs.forEach((o, i) => {
      try {
        o.stop(end);
      } catch {
        /* already stopped */
      }
      if (i === 0)
        o.onended = () => {
          v.env.disconnect();
          onEnded?.();
        };
    });
  }
}

/** One synth for the whole app. */
export const synth = new Synth();
