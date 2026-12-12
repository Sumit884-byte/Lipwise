// Pre-renders every practice word and phrase with Kokoro-82M (Apache-2.0) into small MP3s
// under public/audio/, plus a manifest with where the speech starts and ends in each clip.
//   - English in three accents: US, UK and Indian English, each with a female and a male voice.
//   - The native word for each phrase (Hindi, Japanese, Arabic), from hand-checked IPA, because
//     kokoro-js only ships an English phonemizer.
// Run with `npm run voices` whenever the word or phrase lists change. It needs ffmpeg.
// Nothing here ships to users: the app only plays the MP3s.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

// lang: which English phonemes kokoro-js uses ("a" US, "b" UK).
// ipa: words whose default phonemes don't come out clearly in that voice. The Indian-English
// voices merge W into V (the very thing Lipwise teaches), so W words start with a short "u" glide.
export const ACCENTS = {
  us: { label: "US", lang: "a", female: "af_heart", male: "am_fenrir" },
  uk: { label: "UK", lang: "b", female: "bf_emma", male: "bm_george" },
  in: { label: "Indian", lang: "a", female: "hf_alpha", male: "hm_omega", ipa: { wine: "uˈaɪn", west: "uˈɛst" } },
};
export const NATIVE_VOICES = {
  india: { female: "hf_beta", male: "hm_psi" },
  japan: { female: "jf_nezumi", male: "jm_kumo" },
  arab: { female: "af_heart", male: "am_fenrir" }, // Kokoro has no Arabic voice
};
// [ipa, speed] per culture/phrase, optionally per gender. Each was checked with the app's phoneme
// recogniser (wav2vec2 espeak) and the clearest spelling kept. Kokoro has no ħ or ʕ, so Arabic
// uses h and a vowel break instead.
const NATIVE_IPA = {
  india: {
    hello: ["nəmˈəsteː", 0.9],
    thanks: { female: ["dʰˈənjəʋaːd.", 0.9], male: ["dʰˈanjaʋaːd.", 0.9] },
    yes: { female: ["hˈaːn ʤˈiː.", 0.9], male: ["hˈãː ʤiː.", 0.9] },
    no: ["nəhˈĩː", 0.9],
    sorry: ["mˈaːf kˈiːʤijeː", 0.9],
    come: { female: ["ˈaːije.", 0.9], male: ["ˈaːijeː", 0.9] },
    great: { female: ["bəhˈut bˈəɽʰija.", 0.9], male: ["bəhˈʊt bˈəɽʰijaː.", 0.9] },
  },
  japan: {
    hello: ["koɲɲiʨiwa", 0.9],
    thanks: { female: ["aɾiɡatoːɡozaimasɯ.", 0.9], male: ["aɾiɡˈatoː ɡozaimˈasɯ.", 0.75] },
    yes: { female: ["hai.", 0.9], male: ["hˈai.", 0.9] },
    no: { female: ["iːe ʨiɡaimasɯ.", 0.9], male: ["ˈiːe, ʨiɡaimˈasɯ.", 0.9] },
    sorry: { female: ["sɯmimaseɴ", 0.9], male: ["sɯmimaseɴ.", 0.85] },
    come: { female: ["koʨˈiɾa e dˈoːzo.", 0.9], male: ["koʨˈiɾa e dˈoːzo.", 0.75] },
    great: { female: ["sɯɡoi desɯ ne.", 0.9], male: ["sɯɡˈoi desɯ ne.", 0.75] },
  },
  arab: {
    hello: ["mˈaɾhaba.", 0.9],
    thanks: ["ʃˈukɾan", 0.9],
    yes: ["nˈa am.", 0.9],
    no: ["lˈaː", 0.9],
    sorry: { female: ["ˈaːsfa.", 0.9], male: ["ˈaːsif.", 0.9] },
    come: ["ta ˈaːl.", 0.9],
    great: ["mumtˈaːz", 0.9],
  },
};
const MODEL = "onnx-community/Kokoro-82M-v1.0-ONNX";
const CACHE = "scripts/.cache/models";
const OUT = "public/audio";
const ALL_VOICES = [...new Set([...Object.values(ACCENTS).flatMap((a) => [a.female, a.male]), ...Object.values(NATIVE_VOICES).flatMap((v) => [v.female, v.male])])];

// curl honours HTTPS_PROXY; Node's fetch does not, so fetch the model files ourselves.
function download(url, path) {
  if (existsSync(path)) return;
  mkdirSync(dirname(path), { recursive: true });
  console.log("download", path);
  execFileSync("curl", ["-fL", "--retry", "2", "-o", path, url], { stdio: "inherit" });
}
for (const f of ["config.json", "tokenizer.json", "tokenizer_config.json", "onnx/model.onnx", ...ALL_VOICES.map((v) => `voices/${v}.bin`)]) {
  download(`https://huggingface.co/${MODEL}/resolve/main/${f}`, join(CACHE, MODEL, f));
}

// kokoro-js reads voices from its own package folder when running in Node.
const require = createRequire(import.meta.url);
const kokoroDir = dirname(dirname(require.resolve("kokoro-js")));
mkdirSync(join(kokoroDir, "voices"), { recursive: true });
for (const v of ALL_VOICES) copyFileSync(join(CACHE, MODEL, "voices", `${v}.bin`), join(kokoroDir, "voices", `${v}.bin`));

// Use the transformers.js copy that kokoro-js itself imports, and point it at the local model.
// (require.resolve finds the CommonJS build; kokoro-js imports the ES module build next to it.)
const tfPath = join(dirname(require.resolve("@huggingface/transformers", { paths: [kokoroDir] })), "transformers.node.mjs");
const { env } = await import(pathToFileURL(tfPath).href);
env.localModelPath = `${CACHE}/`;
env.allowRemoteModels = false;
const { KokoroTTS } = await import("kokoro-js");
const tts = await KokoroTTS.from_pretrained(MODEL, { dtype: "fp32" });

/** English text in any voice: kokoro-js only allows its English voice list, so pick the phoneme set ourselves. */
async function sayEnglish(text, voice, lang) {
  const check = tts._validate_voice;
  tts._validate_voice = () => lang;
  try { return await tts.generate(text, { voice }); } finally { tts._validate_voice = check; }
}
async function sayIpa(ipa, voice, speed = 1) {
  const { input_ids } = tts.tokenizer(ipa, { truncation: true });
  return tts.generate_from_ids(input_ids, { voice, speed });
}

// Texts come from the app's own source, so audio and app can't drift apart.
const { WORDS } = await import(pathToFileURL("src/visemes.ts").href);
const { PHRASES } = await import(pathToFileURL("src/phrases.ts").href);
const english = [...Object.keys(WORDS).map((w) => ({ key: w, text: w })), ...PHRASES.map((p) => ({ key: `phrase-${p.id}`, text: p.text }))];

/** Find the speech inside the clip (10 ms RMS frames) so we can trim it and sync the lips. */
function speechSpan(x, rate) {
  const step = rate / 100, rms = [];
  for (let i = 0; i + step <= x.length; i += step) {
    let s = 0;
    for (let k = i; k < i + step; k++) s += x[k] * x[k];
    rms.push(Math.sqrt(s / step));
  }
  const thr = Math.max(...rms) * 0.04;
  const a = rms.findIndex((r) => r > thr), b = rms.length - 1 - [...rms].reverse().findIndex((r) => r > thr);
  return { start: a * step, end: (b + 1) * step };
}

function writeWav(path, x, rate) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(x.length * 2, 40);
  x.forEach((v, i) => b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), 44 + i * 2));
  writeFileSync(path, b);
}

const tmp = "scripts/.cache/tmp.wav";
/** Trim, encode and describe one clip. */
function save(audio, file, text) {
  const rate = audio.sampling_rate, x = audio.audio;
  // Keep 60 ms of silence on each side, so playback starts promptly and nothing is clipped.
  const sp = speechSpan(x, rate), margin = Math.round(0.06 * rate);
  const from = Math.max(0, sp.start - margin), to = Math.min(x.length, sp.end + margin);
  writeWav(tmp, x.subarray(from, to), rate);
  mkdirSync(dirname(join(OUT, file)), { recursive: true });
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", tmp, "-ac", "1", "-c:a", "libmp3lame", "-b:a", "64k", join(OUT, file)]);
  const ms = (n) => Math.round((n / rate) * 1000);
  console.log(file.padEnd(34), `${ms(to - from)} ms`);
  return { file, text, ms: ms(to - from), speech: [ms(sp.start - from), ms(sp.end - from)] };
}

for (const d of ["us", "uk", "in", "native", "female", "male"]) rmSync(join(OUT, d), { recursive: true, force: true });
const manifest = { generator: `Kokoro-82M (${MODEL}), Apache-2.0`, accents: {}, clips: {}, native: {} };
for (const [accent, a] of Object.entries(ACCENTS)) {
  manifest.accents[accent] = { label: a.label, female: a.female, male: a.male };
  manifest.clips[accent] = {};
  for (const gender of ["female", "male"]) {
    manifest.clips[accent][gender] = {};
    for (const { key, text } of english) {
      const audio = a.ipa?.[key] ? await sayIpa(a.ipa[key], a[gender]) : await sayEnglish(text, a[gender], a.lang);
      manifest.clips[accent][gender][key] = save(audio, `${accent}/${gender}/${key}.mp3`, text);
    }
  }
}
for (const [culture, byPhrase] of Object.entries(NATIVE_IPA)) {
  manifest.native[culture] = {};
  for (const gender of ["female", "male"]) {
    manifest.native[culture][gender] = {};
    for (const [id, spec] of Object.entries(byPhrase)) {
      const [ipa, speed] = Array.isArray(spec) ? spec : spec[gender];
      const w = PHRASES.find((p) => p.id === id).by[culture].native;
      const text = gender === "female" && w.female ? w.female.roman : w.roman;
      manifest.native[culture][gender][id] = save(await sayIpa(ipa, NATIVE_VOICES[culture][gender], speed), `native/${culture}/${gender}/${id}.mp3`, text);
    }
  }
}
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 1));
console.log("wrote", join(OUT, "manifest.json"));
