// Compare the user's lip movement with the avatar's, and recognise the shape used
// for the target sound. All comparisons are in this user's calibrated feature space.
import { type Calibration, dist, expectedFeatures, type PoseId } from "./calibration";
import { WORDS, buildTimeline, sample, type VisemeId } from "./visemes";

export interface TakeFrame {
  t: number; // ms from take start
  f: number[] | null; // calibrated features; null when no face was found
  lips: [number, number][] | null; // lip contour points, for the snapshot
}

const VISEME_POSE: Partial<Record<VisemeId, PoseId>> = { FF: "ff", W: "oo", U: "oo", PP: "mm" };

/** Map a distance (in units of the calibration's typical pose-to-pose distance) to a 0..1 match. */
const toMatch = (avg: number, d0: number) => Math.exp(-2 * (avg / d0) ** 2);

export interface MatchResult {
  overall: number; // 0..1
  firstSound: number; // 0..1, match over the first sound only
}

/**
 * Dynamic time warping between the avatar's expected features and the user's frames,
 * so speaking faster or slower than the avatar is not penalised.
 */
export function lipMatch(c: Calibration, word: string, frames: TakeFrame[], span: { start: number; end: number }): MatchResult | null {
  const user = frames.filter((x) => x.f && x.t >= span.start - 250 && x.t <= span.end + 150).map((x) => x.f!);
  if (user.length < 6) return null;
  const tl = buildTimeline(WORDS[word]);
  const first = tl.spans[0];
  const from = first.start - 100, to = tl.spans[tl.spans.length - 1].end + 100;
  const ref: number[][] = [], isFirst: boolean[] = [];
  for (let t = from; t <= to; t += 33) {
    ref.push(expectedFeatures(c, sample(tl, t)));
    isFirst.push(t >= first.start && t < first.end);
  }
  const n = ref.length, m = user.length;
  const cost = (i: number, j: number) => dist(c, ref[i], user[j]);
  const D = Array.from({ length: n }, () => new Float64Array(m).fill(Infinity));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const best = i === 0 && j === 0 ? 0 : Math.min(i > 0 ? D[i - 1][j] : Infinity, j > 0 ? D[i][j - 1] : Infinity, i > 0 && j > 0 ? D[i - 1][j - 1] : Infinity);
      D[i][j] = best + cost(i, j);
    }
  // Walk back along the cheapest path.
  let i = n - 1, j = m - 1, total = 0, count = 0, fTotal = 0, fCount = 0;
  for (;;) {
    const cij = cost(i, j);
    total += cij, count++;
    if (isFirst[i]) (fTotal += cij), fCount++;
    if (i === 0 && j === 0) break;
    const opts: [number, number, number][] = [];
    if (i > 0 && j > 0) opts.push([D[i - 1][j - 1], i - 1, j - 1]);
    if (i > 0) opts.push([D[i - 1][j], i - 1, j]);
    if (j > 0) opts.push([D[i][j - 1], i, j - 1]);
    opts.sort((a, b) => a[0] - b[0]);
    [, i, j] = opts[0];
  }
  return { overall: toMatch(total / count, c.d0), firstSound: fCount ? toMatch(fTotal / fCount, c.d0) : toMatch(total / count, c.d0) };
}

export interface ShapeResult {
  shape: "target" | "partner" | "unclear";
  reached: boolean; // false when neither shape was really made
  /** Strong evidence for the shape used: close to it, and clearly away from the resting mouth. */
  clear: boolean;
  dTarget: number;
  dPartner: number;
  frame: TakeFrame | null; // the frame that looked most like the shape used
}

/**
 * Rule for the first sound: within the window, how close did the lips get to the target
 * shape and to the partner shape (e.g. v = teeth on lip vs w = rounded)?
 */
export function classifyShape(
  c: Calibration,
  frames: TakeFrame[],
  win: { start: number; end: number },
  target: VisemeId,
  partner: VisemeId,
): ShapeResult {
  const pt = c.poses[VISEME_POSE[target]!], pp = c.poses[VISEME_POSE[partner]!];
  const inWin = frames.filter((x) => x.f && x.t >= win.start && x.t <= win.end);
  if (inWin.length < 3) return { shape: "unclear", reached: false, clear: false, dTarget: NaN, dPartner: NaN, frame: null };
  let dT = Infinity, dP = Infinity, fT: TakeFrame | null = null, fP: TakeFrame | null = null;
  for (const x of inWin) {
    const a = dist(c, x.f!, pt), b = dist(c, x.f!, pp);
    if (a < dT) (dT = a), (fT = x);
    if (b < dP) (dP = b), (fP = x);
  }
  // A mouth at rest is flat, so it sits nearer the teeth-on-lip shape than the rounded one.
  // Only count a shape the lips actually moved to: nearer to it than the user's own rest pose
  // was, comparing the same frame (otherwise a silent, still mouth reads as a clear "v").
  const rest = c.poses.rest;
  const fromRest = (x: TakeFrame | null) => (x ? dist(c, x.f!, rest) : 0);
  const reached = Math.min(dT, dP) < 0.8 * c.d0;
  let shape: ShapeResult["shape"] = "unclear";
  if (reached && dT < dP * 0.8 && dT < fromRest(fT) * 0.8) shape = "target";
  else if (reached && dP < dT * 0.8 && dP < fromRest(fP) * 0.8) shape = "partner";
  const d = shape === "partner" ? dP : dT, f = shape === "partner" ? fP : fT;
  const clear = shape !== "unclear" && d < 0.6 * c.d0 && d < fromRest(f) * 0.6;
  return { shape, reached, clear, dTarget: dT, dPartner: dP, frame: f };
}
