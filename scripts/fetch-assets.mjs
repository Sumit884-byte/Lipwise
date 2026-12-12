// Puts every runtime asset under public/, so the app never loads code or models from a
// third-party CDN at runtime: MediaPipe WASM + face model, ONNX Runtime WASM, and the
// wav2vec2 phoneme model (4-bit for WebGPU, int8 for the CPU fallback).
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { dirname } from "node:path";

// curl honours HTTPS_PROXY; Node's fetch does not.
function download(url, path) {
  if (existsSync(path)) return console.log("present  ", path);
  mkdirSync(dirname(path), { recursive: true });
  console.log("download ", path);
  execFileSync("curl", ["-fL", "--retry", "2", "-o", path, url], { stdio: "inherit" });
}

mkdirSync("public/mediapipe", { recursive: true });
cpSync("node_modules/@mediapipe/tasks-vision/wasm", "public/mediapipe", { recursive: true });
console.log("copied    MediaPipe wasm -> public/mediapipe");

mkdirSync("public/ort", { recursive: true });
for (const f of readdirSync("node_modules/onnxruntime-web/dist")) {
  if (/^ort-wasm-simd-threaded\.asyncify\.(mjs|wasm)$/.test(f)) cpSync(`node_modules/onnxruntime-web/dist/${f}`, `public/ort/${f}`);
}
console.log("copied    ONNX Runtime wasm -> public/ort");

download(
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",
  "public/models/face_landmarker.task",
);

const ASR = "onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX";
for (const f of ["config.json", "preprocessor_config.json", "tokenizer_config.json", "vocab.json", "special_tokens_map.json", "onnx/model_q4f16.onnx", "onnx/model_int8.onnx"]) {
  download(`https://huggingface.co/${ASR}/resolve/main/${f}`, `public/models/asr/${ASR}/${f}`);
}

// Anime avatars: official VRM samples, VRM Public License 1.0 (redistribution and modification allowed).
const VRM = "https://raw.githubusercontent.com/vrm-c/vrm-specification/master/samples";
download(`${VRM}/VRM1_Constraint_Twist_Sample/vrm/VRM1_Constraint_Twist_Sample.vrm`, "public/models/avatars/girl.vrm");
download(`${VRM}/Seed-san/vrm/Seed-san.vrm`, "public/models/avatars/boy.vrm");
