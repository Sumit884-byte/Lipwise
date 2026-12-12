// Builds the hosted version into dist/ for Vercel: the same app, but the speech model is
// downloaded from Hugging Face (pinned revision, see src/asr.worker.ts) instead of being served
// from this site, because Vercel's free plan caps one deployment at 100 MB.
// Run: node scripts/build-vercel.mjs && vercel deploy dist --prod
import { execFileSync } from "node:child_process";
import { readdirSync, rmSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";

execFileSync("npx", ["vite", "build"], { stdio: "inherit", env: { ...process.env, VITE_MODELS_FROM_HF: "1" } });
rmSync("dist/models/asr", { recursive: true, force: true });
// The worker loads ONNX Runtime from /ort (wasmPaths), so Vite's hashed copy of the same 26 MB file is unused.
for (const f of readdirSync("dist/assets")) if (/^ort-wasm-simd-threaded\.asyncify-.*\.wasm$/.test(f)) rmSync(join("dist/assets", f));

// Cross-origin isolation (SharedArrayBuffer for multi-threaded ONNX Runtime), as in vite.config.ts.
// The model download from Hugging Face is a CORS request, which require-corp allows.
const isolation = [
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
];
const longCache = { key: "Cache-Control", value: "public, max-age=31536000, immutable" };
writeFileSync("dist/vercel.json", JSON.stringify({
  headers: [
    { source: "/(.*)", headers: isolation },
    { source: "/assets/(.*)", headers: [longCache] },
  ],
}, null, 2));

let total = 0;
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); const s = statSync(p); s.isDirectory() ? walk(p) : (total += s.size); } };
walk("dist");
console.log(`dist: ${(total / 1048576).toFixed(1)} MB (Vercel Hobby limit: 100 MB)`);
