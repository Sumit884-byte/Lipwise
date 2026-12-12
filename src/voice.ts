// Plays the pre-rendered Kokoro voice clips (see scripts/make-voices.mjs). Same voice on every
// device, works offline once loaded, and can slow down without the pitch dropping.
export type Gender = "female" | "male";
export type Accent = "us" | "uk" | "in";

export const ACCENT_LABEL: Record<Accent, string> = { us: "US", uk: "UK", in: "Indian" };

export interface Clip {
  file: string;
  text: string;
  ms: number; // clip length
  speech: [number, number]; // where the speech starts and ends inside the clip, ms
}

interface Manifest {
  clips: Record<Accent, Record<Gender, Record<string, Clip>>>;
  native: Record<string, Record<Gender, Record<string, Clip>>>;
}

const BASE = import.meta.env.BASE_URL;
/** Below this speed the browser mutes or garbles audio, so slow motion goes silent. */
export const MIN_AUDIO_RATE = 0.25;

export class VoicePlayer {
  private manifest: Promise<Manifest | null>;
  private audio = new Audio();

  constructor() {
    this.manifest = fetch(`${BASE}audio/manifest.json`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
    this.audio.preload = "auto";
    this.audio.preservesPitch = true;
  }

  async clip(accent: Accent, gender: Gender, key: string): Promise<Clip | null> {
    const m = await this.manifest;
    return m?.clips[accent]?.[gender]?.[key] ?? m?.clips.us?.[gender]?.[key] ?? null;
  }

  /** Whether this accent has its own clip (otherwise `clip` falls back to US English). */
  async hasOwnClip(accent: Accent, gender: Gender, key: string): Promise<boolean> {
    return !!(await this.manifest)?.clips[accent]?.[gender]?.[key];
  }

  async nativeClip(culture: string, gender: Gender, phrase: string): Promise<Clip | null> {
    return (await this.manifest)?.native[culture]?.[gender]?.[phrase] ?? null;
  }

  /** Start a clip; resolves true once sound is actually playing, false if it can't play. */
  async playClip(c: Clip, rate = 1): Promise<boolean> {
    if (rate < MIN_AUDIO_RATE) return false;
    this.stop();
    this.audio.src = `${BASE}audio/${c.file}`;
    this.audio.playbackRate = rate;
    this.audio.preservesPitch = true;
    const started = new Promise<void>((res) => this.audio.addEventListener("playing", () => res(), { once: true }));
    try {
      await this.audio.play();
      await started;
      return true;
    } catch {
      return false; // e.g. autoplay blocked; caller falls back
    }
  }

  setRate(rate: number) {
    if (rate < MIN_AUDIO_RATE) this.audio.pause();
    else this.audio.playbackRate = rate;
  }

  stop() {
    this.audio.pause();
    this.audio.currentTime = 0;
  }
}
