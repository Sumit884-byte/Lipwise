// CTC scoring helpers for a phoneme recognizer (wav2vec2 espeak). Pure maths, no DOM,
// so the same code runs in the browser worker and in Node tests.

export interface LogProbs {
  data: Float32Array; // T x V, row-major, log-softmaxed
  T: number;
  V: number;
}

export function logSoftmax(raw: ArrayLike<number>, T: number, V: number): LogProbs {
  const data = new Float32Array(T * V);
  for (let t = 0; t < T; t++) {
    let m = -Infinity;
    for (let v = 0; v < V; v++) m = Math.max(m, raw[t * V + v]);
    let s = 0;
    for (let v = 0; v < V; v++) s += Math.exp(raw[t * V + v] - m);
    const lse = m + Math.log(s);
    for (let v = 0; v < V; v++) data[t * V + v] = raw[t * V + v] - lse;
  }
  return { data, T, V };
}

const lse2 = (a: number, b: number) => {
  if (a === -Infinity) return b;
  if (b === -Infinity) return a;
  const m = Math.max(a, b);
  return m + Math.log(Math.exp(a - m) + Math.exp(b - m));
};

/** log P(labels | audio), summed over all CTC alignments. */
export function ctcLogLik(lp: LogProbs, labels: number[], blank = 0): number {
  const ext = [blank];
  for (const l of labels) ext.push(l, blank);
  const S = ext.length;
  let a = new Float64Array(S).fill(-Infinity);
  a[0] = lp.data[ext[0]];
  a[1] = lp.data[ext[1]];
  for (let t = 1; t < lp.T; t++) {
    const b = new Float64Array(S).fill(-Infinity);
    const row = t * lp.V;
    for (let s = 0; s < S; s++) {
      let v = a[s];
      if (s > 0) v = lse2(v, a[s - 1]);
      if (s > 1 && ext[s] !== blank && ext[s] !== ext[s - 2]) v = lse2(v, a[s - 2]);
      b[s] = v + lp.data[row + ext[s]];
    }
    a = b;
  }
  return lse2(a[S - 1], a[S - 2]);
}

/** Score of the single best frame-by-frame path: an upper bound for any label sequence. */
export function bestPath(lp: LogProbs, blank = 0): { score: number; ids: number[] } {
  let score = 0, prev = -1;
  const ids: number[] = [];
  for (let t = 0; t < lp.T; t++) {
    let k = 0, m = -Infinity;
    for (let v = 0; v < lp.V; v++) if (lp.data[t * lp.V + v] > m) (m = lp.data[t * lp.V + v]), (k = v);
    score += m;
    if (k !== prev && k !== blank) ids.push(k);
    prev = k;
  }
  return { score, ids };
}

/** Viterbi forced alignment: first and last frame of each label. */
export function align(lp: LogProbs, labels: number[], blank = 0): { start: number; end: number }[] {
  const ext = [blank];
  for (const l of labels) ext.push(l, blank);
  const S = ext.length, T = lp.T;
  const score = new Float64Array(S).fill(-Infinity);
  const back = new Int16Array(T * S);
  score[0] = lp.data[ext[0]];
  score[1] = lp.data[ext[1]];
  for (let t = 1; t < T; t++) {
    const prev = Float64Array.from(score);
    for (let s = 0; s < S; s++) {
      let best = prev[s], from = s;
      if (s > 0 && prev[s - 1] > best) (best = prev[s - 1]), (from = s - 1);
      if (s > 1 && ext[s] !== blank && ext[s] !== ext[s - 2] && prev[s - 2] > best) (best = prev[s - 2]), (from = s - 2);
      score[s] = best + lp.data[t * lp.V + ext[s]];
      back[t * S + s] = from;
    }
  }
  let s = score[S - 1] >= score[S - 2] ? S - 1 : S - 2;
  const spans = labels.map(() => ({ start: -1, end: -1 }));
  for (let t = T - 1; t >= 0; t--) {
    if (s % 2 === 1) {
      const li = (s - 1) / 2;
      if (spans[li].end < 0) spans[li].end = t;
      spans[li].start = t;
    }
    if (t > 0) s = back[t * S + s];
  }
  return spans;
}
