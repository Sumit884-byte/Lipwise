// Helper for make-voices.mjs: scores clips with the app's phoneme model, as a separate process
// (kokoro-js and this model each bundle an ONNX runtime, and the two crash in one process).
// Reads lines "path<TAB>word" on stdin; writes one JSON line per clip:
// { margin, offWord, heard } where margin > 0 means the word won over its minimal-pair partner.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { AutoModelForCTC, AutoProcessor, env } from "@huggingface/transformers";

const MODEL = "onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX";
export const OFFWORD_GAP = 0.3, PAD_S = 0.3; // as in src/asr.ts

const { logSoftmax, ctcLogLik, bestPath } = await import(pathToFileURL("src/ctc.ts").href);
const { LEXICON } = await import(pathToFileURL("src/lexicon.ts").href);

env.allowRemoteModels = false;
env.localModelPath = "public/models/asr/";
const vocab = JSON.parse(readFileSync(`public/models/asr/${MODEL}/vocab.json`, "utf8"));
const id2tok = Object.fromEntries(Object.entries(vocab).map(([k, v]) => [v, k]));
const processor = await AutoProcessor.from_pretrained(MODEL);
const model = await AutoModelForCTC.from_pretrained(MODEL, { dtype: "int8" });

async function score(file, word) {
  const raw = execFileSync("ffmpeg", ["-loglevel", "error", "-i", file, "-f", "f32le", "-ac", "1", "-ar", "16000", "-"], { maxBuffer: 1 << 26 });
  const x = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const audio = new Float32Array(x.length + PAD_S * 16000);
  audio.set(x);
  const { logits } = await model(await processor(audio));
  const [, T, V] = logits.dims;
  const lp = logSoftmax(logits.data, T, V);
  const ids = (pron) => pron.split(" ").map((p) => vocab[p]);
  const info = LEXICON[word];
  const sT = ctcLogLik(lp, ids(info.pron)), sP = ctcLogLik(lp, ids(LEXICON[info.partner].pron));
  const bp = bestPath(lp);
  return { margin: sT - sP, offWord: (bp.score - Math.max(sT, sP)) / T > OFFWORD_GAP, heard: bp.ids.map((i) => id2tok[i]).join(" ") };
}

for await (const line of createInterface({ input: process.stdin })) {
  const [file, word] = line.split("\t");
  try {
    process.stdout.write(JSON.stringify(await score(file, word)) + "\n");
  } catch (e) {
    process.stdout.write(JSON.stringify({ error: e.message }) + "\n");
  }
}
