import { BASELINE_MS, WIN_AFTER, WIN_BEFORE, features, looAccuracy, separation, voiceOnset, type Take } from "./analysis";
import { FaceTracker, drawLips } from "./face";
import { stripPlot, tracePlot } from "./plot";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const CLASSES = ["vine", "wine"];
const PER_CLASS = 5;
const TAKE_MS = 2200;
const STORE = "lipwise.riskcheck.takes";

let takes: Take[] = JSON.parse(localStorage.getItem(STORE) ?? "[]");
const save = () => localStorage.setItem(STORE, JSON.stringify(takes));

// Shuffled plan: 5 of each word; after that, keep alternating whichever has fewer.
const plan = [...CLASSES.flatMap((c) => Array(PER_CLASS).fill(c))].sort(() => Math.random() - 0.5);
function nextLabel(): string {
  const n = takes.length;
  if (n < plan.length && takes.filter((t) => t.label === plan[n]).length < PER_CLASS) return plan[n];
  const counts = CLASSES.map((c) => takes.filter((t) => t.label === c).length);
  return CLASSES[counts.indexOf(Math.min(...counts))];
}

// ---------- capture ----------
const video = $<HTMLVideoElement>("video");
const overlay = $<HTMLCanvasElement>("overlay");
const octx = overlay.getContext("2d")!;
const tracker = new FaceTracker(video);
let analyser: AnalyserNode | null = null;
const buf = new Float32Array(1024);
let current: Take | null = null;
let takeStart = 0;

function rms(): number {
  if (!analyser) return 0;
  analyser.getFloatTimeDomainData(buf);
  let s = 0;
  for (const x of buf) s += x * x;
  return Math.sqrt(s / buf.length);
}

let lastUi = 0;
tracker.onFrame = (f) => {
  if (f.landmarks) drawLips(octx, f.landmarks, overlay.width, overlay.height);
  if (current && f.blendshapes) {
    if (!current.keys.length) current.keys = Object.keys(f.blendshapes);
    current.frames.push({ t: f.t - takeStart, v: current.keys.map((k) => f.blendshapes![k]) });
  }
  if (f.t - lastUi > 100) {
    lastUi = f.t;
    const fps = tracker.stats.fps;
    $("fps").textContent = f.blendshapes ? `${fps} fps · ${tracker.stats.delegate}` : `${fps} fps · no face`;
    $("fps").className = "badge " + (fps >= 20 ? "ok" : "bad");
  }
};

// Mic level at ~100 Hz, plus the live meter.
setInterval(() => {
  const r = rms();
  ($("meter").firstElementChild as HTMLElement).style.width = `${Math.min(100, r * 400)}%`;
  if (current) current.audio.push({ t: performance.now() - takeStart, rms: r });
}, 10);

$("start").onclick = async (e) => {
  const btn = e.currentTarget as HTMLButtonElement;
  btn.disabled = true;
  btn.textContent = "Loading…";
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Camera access needs a secure page (https:// or localhost).");
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const ac = new AudioContext();
    analyser = ac.createAnalyser();
    analyser.fftSize = 1024;
    ac.createMediaStreamSource(mic).connect(analyser);
    await tracker.start();
    overlay.width = video.videoWidth;
    overlay.height = video.videoHeight;
    btn.hidden = true;
    $("fps").hidden = false;
    $<HTMLButtonElement>("record").disabled = false;
  } catch (err) {
    btn.disabled = false;
    btn.textContent = "Start camera + mic";
    alert(`Could not start camera/mic: ${(err as Error).message}`);
  }
};

function record() {
  if (current || $<HTMLButtonElement>("record").disabled) return;
  const label = nextLabel();
  current = { id: crypto.randomUUID(), label, recordedAt: new Date().toISOString(), keys: [], frames: [], audio: [] };
  takeStart = performance.now();
  $<HTMLButtonElement>("record").disabled = true;
  const cue = $("cue");
  cue.className = "cue";
  cue.textContent = "get ready… (mouth relaxed)";
  setTimeout(() => {
    cue.className = "cue go";
    cue.textContent = `say it: "${label}"`;
  }, BASELINE_MS);
  setTimeout(() => {
    const t = current!;
    current = null;
    $<HTMLButtonElement>("record").disabled = false;
    if (t.frames.length < 10) {
      cue.className = "cue";
      cue.textContent = "No face found during that take. Try again.";
      return;
    }
    takes.push(t);
    save();
    const onset = voiceOnset(t);
    cue.className = "cue";
    cue.textContent = onset == null ? "Saved, but no voice was detected. Undo and speak a little louder?" : `Saved (${t.frames.length} frames, voice at ${Math.round(onset)} ms).`;
    refresh();
  }, TAKE_MS);
}
$("record").onclick = record;
window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && (e.target as HTMLElement).tagName !== "INPUT") {
    e.preventDefault();
    record();
  }
});

$("undo").onclick = () => {
  takes.pop();
  save();
  refresh();
};
$("clear").onclick = () => {
  if (!confirm("Delete all recorded takes?")) return;
  takes = [];
  save();
  refresh();
};
$("export").onclick = () => {
  const blob = new Blob([JSON.stringify({ version: 1, kind: "lipwise-riskcheck", takes }, null, 1)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `lipwise-riskcheck-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`;
  a.click();
};
$<HTMLInputElement>("import").onchange = async (e) => {
  const file = (e.target as HTMLInputElement).files?.[0];
  if (!file) return;
  const data = JSON.parse(await file.text());
  takes = data.takes ?? [];
  save();
  refresh();
};

// ---------- analysis ----------
function refresh() {
  $("prompt").textContent = nextLabel();
  const counts = CLASSES.map((c) => takes.filter((t) => t.label === c).length);
  $("counts").textContent = CLASSES.map((c, i) => `${c}: ${counts[i]}/${PER_CLASS}`).join(" · ");
  $<HTMLButtonElement>("undo").disabled = !takes.length;
  for (const id of ["strips", "traces", "table"]) $(id).innerHTML = "";
  const verdict = $("verdict");

  if (Math.min(...counts) < 3) {
    verdict.className = "verdict muted";
    verdict.textContent = "Record at least 3 takes of each word to see results.";
    return;
  }

  const keys = takes[0].keys;
  const feats = takes.map((t) => ({ t, ...features(t) }));
  const A = feats.filter((x) => x.t.label === CLASSES[0]).map((x) => x.f);
  const B = feats.filter((x) => x.t.label === CLASSES[1]).map((x) => x.f);
  const seps = separation(keys, A, B);
  const acc = looAccuracy(keys, A, B, 3);
  const noOnset = feats.filter((x) => x.onset == null).length;
  const best = seps[0];
  const perfect = seps.filter((s) => s.separable);

  let cls = "bad", head = "Not separating clearly.";
  if (best.separable && Math.abs(best.d) >= 2 && acc >= 0.9) [cls, head] = ["good", "Clear separation."];
  else if (acc >= 0.7) [cls, head] = ["warn", "Partial separation."];
  verdict.className = `verdict ${cls}`;
  verdict.innerHTML =
    `<strong>${head}</strong> Leave-one-out accuracy on the top 3 features: <strong>${Math.round(acc * 100)}%</strong> (${A.length + B.length} takes, chance is 50%). ` +
    `Best feature: <strong>${best.key}</strong> (higher for ${best.d > 0 ? CLASSES[1] : CLASSES[0]}, effect size d = ${Math.abs(best.d).toFixed(1)}). ` +
    `${perfect.length} blendshape${perfect.length === 1 ? "" : "s"} put every take of one word above every take of the other. ` +
    `<span class="muted">With 52 blendshapes and few takes, one can split the takes by luck, so the leave-one-out accuracy is the number to trust.</span>` +
    (noOnset ? ` <br>⚠ ${noOnset} take${noOnset === 1 ? "" : "s"} had no voice detected, so the whole take was used for ${noOnset === 1 ? "it" : "them"}.` : "");

  for (const s of seps.slice(0, 6)) {
    const note = `d = ${Math.abs(s.d).toFixed(1)}${s.separable ? " · no overlap" : ""}`;
    $("strips").appendChild(stripPlot(s.key, CLASSES, [A.map((r) => r[s.index]), B.map((r) => r[s.index])], note));
  }

  for (const s of seps.slice(0, 3)) {
    const traces = feats
      .filter((x) => x.onset != null)
      .map((x, i) => ({
        cls: CLASSES.indexOf(x.t.label),
        name: `${x.t.label} take ${i + 1}`,
        pts: x.t.frames.map((fr) => [fr.t - x.onset!, fr.v[s.index]] as [number, number]),
      }));
    $("traces").appendChild(tracePlot(s.key, CLASSES, traces, [-500, 500], [-WIN_BEFORE, WIN_AFTER]));
  }

  const rows = seps
    .map(
      (s) =>
        `<tr><td>${s.key}</td><td>${s.meanA.toFixed(3)} ± ${s.sdA.toFixed(3)}</td><td>${s.meanB.toFixed(3)} ± ${s.sdB.toFixed(3)}</td><td>${s.d.toFixed(2)}</td><td>${s.separable ? '<span class="tag">yes</span>' : ""}</td></tr>`,
    )
    .join("");
  $("table").innerHTML = `<table><thead><tr><th>Blendshape</th><th>${CLASSES[0]} mean ± sd</th><th>${CLASSES[1]} mean ± sd</th><th>d (${CLASSES[1]} − ${CLASSES[0]})</th><th>No overlap</th></tr></thead><tbody>${rows}</tbody></table>`;
}

refresh();
