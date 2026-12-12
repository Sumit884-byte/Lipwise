// Runs the wav2vec2 phoneme recognizer off the main thread. Audio arrives as 16 kHz
// mono samples and never leaves the browser. The model files are served by this app, or, in
// the hosted build (VITE_MODELS_FROM_HF=1), downloaded from Hugging Face at a pinned revision.
import { AutoModelForCTC, AutoProcessor, env, type Tensor } from "@huggingface/transformers";
import { align, bestPath, ctcLogLik, logSoftmax } from "./ctc";

export const ASR_MODEL = "onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX";
const BASE = new URL(import.meta.env.BASE_URL, self.location.origin).href;

/** Hosted build: the model (about 490 MB) is too big for the host, so it comes from Hugging Face. */
const FROM_HF = import.meta.env.VITE_MODELS_FROM_HF === "1";
/** The exact model revision the app was tested with, so the files can't change under it. */
export const ASR_REVISION = "c69750f5043e5e1f8a71ab95dd3b98338c280c92";
const REV = FROM_HF ? { revision: ASR_REVISION } : {};

env.allowRemoteModels = FROM_HF;
env.allowLocalModels = !FROM_HF; // off by default in browsers
env.localModelPath = `${BASE}models/asr/`;
const onnx = env.backends.onnx as { wasm?: { wasmPaths?: unknown } };
if (onnx.wasm) {
  onnx.wasm.wasmPaths = {
    mjs: `${BASE}ort/ort-wasm-simd-threaded.asyncify.mjs`,
    wasm: `${BASE}ort/ort-wasm-simd-threaded.asyncify.wasm`,
  };
}

export type AsrRequest =
  | { type: "load" }
  | { type: "score"; id: number; audio: Float32Array; candidates: string[] };

export type AsrResponse =
  | { type: "progress"; loaded: number; total: number }
  | { type: "ready"; device: string; dtype: string; ms: number }
  | { type: "error"; id?: number; message: string }
  | {
      type: "scored";
      id: number;
      scores: number[]; // log-likelihood per candidate
      best: number; // best-path score, an upper bound
      frames: number; // number of 20 ms frames
      spans: { start: number; end: number }[]; // alignment of candidate 0, in frames
      heard: string; // free transcription, for display
      ms: number;
    };

let processor: Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>;
let model: Awaited<ReturnType<typeof AutoModelForCTC.from_pretrained>>;
let tok2id: Record<string, number> = {};
let id2tok: Record<number, string> = {};
const post = (m: AsrResponse) => (self as unknown as Worker).postMessage(m);

async function pickDevice(): Promise<{ device: "webgpu" | "wasm"; dtype: "q4f16" | "int8" }> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<{ features: Set<string> } | null> } }).gpu;
  try {
    const adapter = await gpu?.requestAdapter();
    if (adapter?.features.has("shader-f16")) return { device: "webgpu", dtype: "q4f16" };
  } catch {
    /* fall through to WASM */
  }
  return { device: "wasm", dtype: "int8" };
}

async function load() {
  const t0 = performance.now();
  const files = new Map<string, { loaded: number; total: number }>();
  const progress_callback = (p: { status: string; file?: string; loaded?: number; total?: number }) => {
    if (p.status !== "progress" || !p.file) return;
    files.set(p.file, { loaded: p.loaded ?? 0, total: p.total ?? 0 });
    let loaded = 0, total = 0;
    for (const f of files.values()) (loaded += f.loaded), (total += f.total);
    post({ type: "progress", loaded, total });
  };
  const vocabUrl = FROM_HF
    ? `${env.remoteHost}${ASR_MODEL}/resolve/${ASR_REVISION}/vocab.json`
    : `${env.localModelPath}${ASR_MODEL}/vocab.json`;
  tok2id = await (await fetch(vocabUrl)).json();
  id2tok = Object.fromEntries(Object.entries(tok2id).map(([k, v]) => [v, k]));
  processor = await AutoProcessor.from_pretrained(ASR_MODEL, REV);
  let { device, dtype } = await pickDevice();
  try {
    model = await AutoModelForCTC.from_pretrained(ASR_MODEL, { ...REV, device, dtype, progress_callback });
  } catch (e) {
    if (device === "wasm") throw e;
    console.warn("WebGPU model failed, falling back to WASM", e);
    ({ device, dtype } = { device: "wasm", dtype: "int8" });
    model = await AutoModelForCTC.from_pretrained(ASR_MODEL, { ...REV, device, dtype, progress_callback });
  }
  // Warm-up run so the first real attempt is not slow.
  await model(await processor(new Float32Array(16000)));
  post({ type: "ready", device, dtype, ms: performance.now() - t0 });
}

async function score(id: number, audio: Float32Array, candidates: string[]) {
  const t0 = performance.now();
  const inputs = await processor(audio);
  let { logits } = (await model(inputs)) as { logits: Tensor };
  if (logits.type !== "float32") logits = logits.to("float32");
  const [, T, V] = logits.dims;
  const lp = logSoftmax(logits.data as Float32Array, T, V);
  const ids = candidates.map((c) =>
    c.split(" ").map((ph) => {
      if (tok2id[ph] == null) throw new Error(`phoneme not in model vocabulary: ${ph}`);
      return tok2id[ph];
    }),
  );
  const bp = bestPath(lp);
  post({
    type: "scored",
    id,
    scores: ids.map((l) => ctcLogLik(lp, l)),
    best: bp.score,
    frames: T,
    spans: align(lp, ids[0]),
    heard: bp.ids.map((i) => id2tok[i]).join(" "),
    ms: performance.now() - t0,
  });
}

self.onmessage = async (e: MessageEvent<AsrRequest>) => {
  const m = e.data;
  try {
    if (m.type === "load") await load();
    else if (m.type === "score") await score(m.id, m.audio, m.candidates);
  } catch (err) {
    post({ type: "error", id: m.type === "score" ? m.id : undefined, message: (err as Error).message });
  }
};
