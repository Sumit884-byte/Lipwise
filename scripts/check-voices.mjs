// Checks every pre-rendered practice-word clip with the app's own phoneme model (wav2vec2 espeak):
// each clip should be heard as its word, not as its minimal-pair partner (think, not sink).
// Uses the same scoring and thresholds as the app (src/asr.ts). Needs ffmpeg and the model
// in public/models (npm install fetches it). Run: node scripts/check-voices.mjs
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { AutoModelForCTC, AutoProcessor, env } from "@huggingface/transformers";

const MODEL = "onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX";
const MARGIN_UNSURE = 2, OFFWORD_GAP = 0.3, PAD_S = 0.3; // as in src/asr.ts

const { logSoftmax, ctcLogLik, bestPath } = await import(pathToFileURL("src/ctc.ts").href);
const { LEXICON } = await import(pathToFileURL("src/lexicon.ts").href);

env.allowRemoteModels = false;
env.localModelPath = "public/models/asr/";
const vocab = JSON.parse(readFileSync(`public/models/asr/${MODEL}/vocab.json`, "utf8"));
const id2tok = Object.fromEntries(Object.entries(vocab).map(([k, v]) => [v, k]));
const processor = await AutoProcessor.from_pretrained(MODEL);
const model = await AutoModelForCTC.from_pretrained(MODEL, { dtype: "int8" });

function decode(file) {
  const raw = execFileSync("ffmpeg", ["-loglevel", "error", "-i", file, "-f", "f32le", "-ac", "1", "-ar", "16000", "-"], { maxBuffer: 1 << 26 });
  const x = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const padded = new Float32Array(x.length + PAD_S * 16000);
  padded.set(x);
  return padded;
}

const manifest = JSON.parse(readFileSync("public/audio/manifest.json", "utf8"));
const only = process.argv.slice(2); // optional: words to check
let bad = 0;
const rows = [];
for (const [accent, byGender] of Object.entries(manifest.clips))
  for (const [gender, clips] of Object.entries(byGender))
    for (const [word, clip] of Object.entries(clips)) {
      const info = LEXICON[word];
      if (!info || (only.length && !only.includes(word))) continue;
      const { logits } = await model(await processor(decode(`public/audio/${clip.file}`)));
      const [, T, V] = logits.dims;
      const lp = logSoftmax(logits.data, T, V);
      const ids = (pron) => pron.split(" ").map((p) => vocab[p]);
      const sT = ctcLogLik(lp, ids(info.pron)), sP = ctcLogLik(lp, ids(LEXICON[info.partner].pron));
      const bp = bestPath(lp);
      const margin = sT - sP, offWord = (bp.score - Math.max(sT, sP)) / T > OFFWORD_GAP;
      const heard = offWord || Math.abs(margin) < MARGIN_UNSURE ? "unsure" : margin > 0 ? "target" : "partner";
      if (heard !== "target") bad++;
      rows.push({ accent, gender, word, heard, margin: +margin.toFixed(1), transcript: bp.ids.map((i) => id2tok[i]).join(" ") });
    }
for (const r of rows) console.log(`${r.heard === "target" ? "ok  " : "FAIL"} ${r.accent}/${r.gender.padEnd(6)} ${r.word.padEnd(6)} margin ${String(r.margin).padStart(6)}  heard /${r.transcript}/`);
console.log(`\n${rows.length - bad}/${rows.length} clips heard as their own word.`);
process.exit(bad ? 1 : 0);
