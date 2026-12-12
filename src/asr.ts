// Main-thread wrapper around the speech worker, plus the rules that turn scores into a verdict.
import type { AsrRequest, AsrResponse } from "./asr.worker";
import { LEXICON } from "./lexicon";

export const FRAME_MS = 20; // wav2vec2 output stride
export const PAD_S = 0.3; // silence added at the end so the last sound isn't cut

/** |margin| below this (in log-likelihood) is "not sure". Measured on synthetic voices; revisit in M3. */
export const MARGIN_UNSURE = 2;
/** Per-frame gap to the best path above this means "that wasn't the word at all". */
export const OFFWORD_GAP = 0.3;

export interface AudioJudgement {
  status: "ok" | "unavailable";
  heard: "target" | "partner" | "unsure";
  offWord: boolean;
  margin: number; // target minus partner log-likelihood
  transcript: string;
  firstSound: { start: number; end: number } | null; // ms from start of the audio
  wordSpan: { start: number; end: number } | null;
  ms: number;
}

type Scored = Extract<AsrResponse, { type: "scored" }>;

export class SpeechJudge {
  private worker = new Worker(new URL("./asr.worker.ts", import.meta.url), { type: "module" });
  private pending = new Map<number, { res: (r: Scored) => void; rej: (e: Error) => void }>();
  private nextId = 1;
  ready = false;
  device = "";
  onProgress: (loaded: number, total: number) => void = () => {};
  private loading: Promise<void> | null = null;

  constructor() {
    this.worker.onmessage = (e: MessageEvent<AsrResponse>) => {
      const m = e.data;
      if (m.type === "scored") this.pending.get(m.id)?.res(m), this.pending.delete(m.id);
      else if (m.type === "error" && m.id != null) this.pending.get(m.id)?.rej(new Error(m.message)), this.pending.delete(m.id);
      else if (m.type === "progress") this.onProgress(m.loaded, m.total);
    };
  }

  load(): Promise<void> {
    this.loading ??= new Promise((resolve, reject) => {
      const h = (e: MessageEvent<AsrResponse>) => {
        if (e.data.type === "ready") {
          this.ready = true;
          this.device = `${e.data.device === "webgpu" ? "WebGPU" : "CPU"} · ${e.data.dtype}`;
          this.worker.removeEventListener("message", h);
          resolve();
        } else if (e.data.type === "error" && e.data.id == null) {
          this.worker.removeEventListener("message", h);
          reject(new Error(e.data.message));
        }
      };
      this.worker.addEventListener("message", h);
      this.worker.postMessage({ type: "load" } satisfies AsrRequest);
    });
    return this.loading;
  }

  private score(audio: Float32Array, candidates: string[]): Promise<Scored> {
    const id = this.nextId++;
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      this.worker.postMessage({ type: "score", id, audio, candidates } satisfies AsrRequest);
    });
  }

  /** Judge whether `audio` (16 kHz mono) sounds like `word` or like its minimal-pair partner. */
  async judge(audio: Float32Array, word: string): Promise<AudioJudgement> {
    const info = LEXICON[word];
    const padded = new Float32Array(audio.length + PAD_S * 16000);
    padded.set(audio);
    const r = await this.score(padded, [info.pron, LEXICON[info.partner].pron]);
    const [sT, sP] = r.scores;
    const margin = sT - sP;
    const offWord = (r.best - Math.max(sT, sP)) / r.frames > OFFWORD_GAP;
    const heard = offWord || Math.abs(margin) < MARGIN_UNSURE ? "unsure" : margin > 0 ? "target" : "partner";
    const ms = (f: number) => f * FRAME_MS;
    const first = r.spans[0], last = r.spans[r.spans.length - 1];
    return {
      status: "ok",
      heard,
      offWord,
      margin,
      transcript: r.heard,
      firstSound: first.start >= 0 ? { start: ms(first.start), end: ms(first.end + 1) } : null,
      wordSpan: first.start >= 0 && last.end >= 0 ? { start: ms(first.start), end: ms(last.end + 1) } : null,
      ms: r.ms,
    };
  }
}
