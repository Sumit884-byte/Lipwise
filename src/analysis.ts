// Take segmentation and separation statistics for the vine/wine risk check.

export interface Take {
  id: string;
  label: string; // e.g. "vine" | "wine"
  recordedAt: string;
  keys: string[]; // blendshape names, same order as each frame's values
  frames: { t: number; v: number[] }[]; // t = ms from take start
  audio: { t: number; rms: number }[]; // mic level only, no audio is stored
}

export const BASELINE_MS = 400; // the "get ready" part of a take, mouth at rest
export const WIN_BEFORE = 250; // lips move before voicing starts
export const WIN_AFTER = 150;

/** Time (ms from take start) when the voice starts, or null if the mic shows nothing. */
export function voiceOnset(take: Take): number | null {
  const a = take.audio;
  if (a.length < 10) return null;
  const base = a.filter((x) => x.t < BASELINE_MS).map((x) => x.rms);
  const floor = median(base.length ? base : a.map((x) => x.rms));
  const peak = Math.max(...a.map((x) => x.rms));
  if (peak < floor * 3 || peak < 0.01) return null;
  const thr = floor + 0.2 * (peak - floor);
  // Require 3 consecutive samples above threshold to ignore clicks.
  for (let i = 0; i + 2 < a.length; i++) {
    if (a[i].t < BASELINE_MS) continue;
    if (a[i].rms > thr && a[i + 1].rms > thr && a[i + 2].rms > thr) return a[i].t;
  }
  return null;
}

/** Per-blendshape feature: peak rise above the resting baseline inside the onset window. */
export function features(take: Take): { onset: number | null; f: number[] } {
  const onset = voiceOnset(take);
  const n = take.keys.length;
  const baseFrames = take.frames.filter((x) => x.t < BASELINE_MS);
  const lo = onset != null ? onset - WIN_BEFORE : BASELINE_MS;
  const hi = onset != null ? onset + WIN_AFTER : Infinity;
  const win = take.frames.filter((x) => x.t >= lo && x.t <= hi);
  const f: number[] = [];
  for (let k = 0; k < n; k++) {
    const base = baseFrames.length ? median(baseFrames.map((x) => x.v[k])) : 0;
    const peak = win.length ? Math.max(...win.map((x) => x.v[k])) : 0;
    f.push(peak - base);
  }
  return { onset, f };
}

export interface Separation {
  key: string;
  index: number;
  meanA: number;
  meanB: number;
  sdA: number;
  sdB: number;
  d: number; // Cohen's d, (B - A) / pooled sd
  separable: boolean; // every A value on one side of every B value
  gap: number; // distance between the closest A and B values when separable (else negative overlap)
}

export function separation(keys: string[], A: number[][], B: number[][]): Separation[] {
  return keys
    .map((key, index) => {
      const a = A.map((r) => r[index]);
      const b = B.map((r) => r[index]);
      const ma = mean(a), mb = mean(b), sa = sd(a), sb = sd(b);
      const pooled = Math.sqrt(((a.length - 1) * sa * sa + (b.length - 1) * sb * sb) / Math.max(1, a.length + b.length - 2));
      const d = (mb - ma) / Math.max(pooled, 1e-4);
      const gap = mb >= ma ? Math.min(...b) - Math.max(...a) : Math.min(...a) - Math.max(...b);
      return { key, index, meanA: ma, meanB: mb, sdA: sa, sdB: sb, d, separable: gap > 0, gap };
    })
    .sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
}

/**
 * Leave-one-out accuracy of a nearest-centroid classifier on the top-k features.
 * Features are re-ranked inside every fold so the held-out take never picks them.
 */
export function looAccuracy(keys: string[], A: number[][], B: number[][], k = 3): number {
  const all = [...A.map((f) => ({ f, y: 0 })), ...B.map((f) => ({ f, y: 1 }))];
  let correct = 0;
  all.forEach((test, i) => {
    const train = all.filter((_, j) => j !== i);
    const tA = train.filter((x) => x.y === 0).map((x) => x.f);
    const tB = train.filter((x) => x.y === 1).map((x) => x.f);
    if (tA.length < 2 || tB.length < 2) return;
    const top = separation(keys, tA, tB).slice(0, k);
    const dist = (rows: number[][]) =>
      top.reduce((s, sep) => {
        const scale = Math.max((sep.sdA + sep.sdB) / 2, 1e-3);
        return s + ((test.f[sep.index] - mean(rows.map((r) => r[sep.index]))) / scale) ** 2;
      }, 0);
    const pred = dist(tA) <= dist(tB) ? 0 : 1;
    if (pred === test.y) correct++;
  });
  return correct / all.length;
}

export const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
export const sd = (a: number[]) => {
  if (a.length < 2) return 0;
  const m = mean(a);
  return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
};
export function median(a: number[]) {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
