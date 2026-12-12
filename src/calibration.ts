// Per-user calibration: what this person's face looks like (in blendshapes) for six
// reference mouth shapes. Everything downstream compares against these, not fixed thresholds.
import { MOUTH_KEYS } from "./blendshapes";
import type { MouthParams } from "./visemes";

export type PoseId = "rest" | "aa" | "ee" | "oo" | "ff" | "mm";

export const POSES: { id: PoseId; say: string; how: string }[] = [
  { id: "rest", say: "Relax", how: "Relax your face, lips gently closed." },
  { id: "aa", say: "“aaah”", how: "Open your mouth wide, like at the doctor." },
  { id: "ee", say: "“eeee”", how: "Smile wide, teeth showing." },
  { id: "oo", say: "“oooo”", how: "Push your lips forward into a small circle." },
  { id: "ff", say: "“ffff”", how: "Rest your upper teeth on your lower lip." },
  { id: "mm", say: "“mmmm”", how: "Press your lips together." },
];

export const FEATURE_KEYS = MOUTH_KEYS;

export interface Calibration {
  keys: string[];
  poses: Record<PoseId, number[]>;
  scale: number[]; // per-feature spread across the poses, to weight features fairly
  d0: number; // typical distance between two different poses: the unit for "how far off"
  at: string;
}

const STORE = "lipwise.calibration.v1";

export function loadCalibration(): Calibration | null {
  try {
    const c = JSON.parse(localStorage.getItem(STORE) ?? "null") as Calibration | null;
    return c && c.keys.join() === FEATURE_KEYS.join() ? c : null;
  } catch {
    return null;
  }
}

export function saveCalibration(c: Calibration) {
  localStorage.setItem(STORE, JSON.stringify(c));
}

export function buildCalibration(poses: Record<PoseId, number[]>): Calibration {
  const n = FEATURE_KEYS.length;
  const all = Object.values(poses);
  const scale = Array.from({ length: n }, (_, k) => {
    const vals = all.map((p) => p[k]);
    return Math.max(Math.max(...vals) - Math.min(...vals), 0.05);
  });
  const partial: Calibration = { keys: FEATURE_KEYS, poses, scale, d0: 1, at: new Date().toISOString() };
  const ds: number[] = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) ds.push(dist(partial, all[i], all[j]));
  ds.sort((a, b) => a - b);
  partial.d0 = Math.max(ds[ds.length >> 1], 0.05);
  return partial;
}

/** Scaled RMS distance between two feature vectors. */
export function dist(c: Calibration, a: number[], b: number[]): number {
  let s = 0;
  for (let k = 0; k < a.length; k++) s += ((a[k] - b[k]) / c.scale[k]) ** 2;
  return Math.sqrt(s / a.length);
}

/** Pick the calibrated feature keys out of a blendshape record. */
export function project(bs: Record<string, number>): number[] {
  return FEATURE_KEYS.map((k) => bs[k] ?? 0);
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/**
 * What this user's blendshapes should look like for an avatar mouth shape: the rest pose
 * plus weighted offsets toward the calibrated poses. This is how avatar and user are compared.
 */
export function expectedFeatures(c: Calibration, p: MouthParams): number[] {
  const rest = c.poses.rest;
  const w: [PoseId, number][] = [
    ["oo", clamp01((p.round - 0.5) / 0.5)],
    ["aa", clamp01(p.open / 34) * (1 - clamp01((p.round - 0.5) / 0.5))],
    ["ee", clamp01((p.w - 48) / 6)],
    ["ff", clamp01(p.tuck)],
    ["mm", clamp01(p.press)],
  ];
  return rest.map((r, k) => clamp01(w.reduce((s, [id, wt]) => s + wt * (c.poses[id][k] - r), r)));
}

export function median(a: number[]) {
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
