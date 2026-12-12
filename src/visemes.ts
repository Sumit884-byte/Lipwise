// Mouth shapes (visemes) and per-word timelines for the avatar.

export interface MouthParams {
  w: number; // half-width of the mouth, px
  open: number; // gap between the lips at the centre, px
  up: number; // upper-lip thickness, px
  lo: number; // lower-lip thickness, px
  round: number; // 0..1, how round the opening is
  teethU: number; // 0..1, how much upper teeth show
  teethL: number; // 0..1, how much lower teeth show
  press: number; // 0..1, lips pressed together
  tuck: number; // 0..1, lower lip drawn up under the upper teeth (f/v)
}

export type VisemeId = "rest" | "PP" | "FF" | "U" | "W" | "aa" | "ae" | "I" | "E" | "O" | "DD" | "SS" | "RR" | "kk";

const R: MouthParams = { w: 48, open: 0, up: 9, lo: 11, round: 0, teethU: 0, teethL: 0, press: 0, tuck: 0 };
const v = (p: Partial<MouthParams>): MouthParams => ({ ...R, ...p });

export const VISEMES: Record<VisemeId, MouthParams> = {
  rest: R,
  PP: v({ w: 46, up: 6, lo: 7, press: 1 }),
  FF: v({ w: 50, open: 8, up: 9, lo: 7, teethU: 1, tuck: 1 }),
  U: v({ w: 27, open: 12, up: 12, lo: 13, round: 1 }),
  W: v({ w: 24, open: 7, up: 12, lo: 13, round: 1 }),
  aa: v({ w: 46, open: 34, up: 7, lo: 9, round: 0.35, teethU: 0.5, teethL: 0.3 }),
  ae: v({ w: 50, open: 26, up: 7, lo: 9, round: 0.2, teethU: 0.6, teethL: 0.4 }),
  I: v({ w: 54, open: 10, up: 7, lo: 9, teethU: 1, teethL: 0.6 }),
  E: v({ w: 51, open: 18, up: 7, lo: 9, round: 0.2, teethU: 0.7, teethL: 0.4 }),
  O: v({ w: 32, open: 24, up: 11, lo: 12, round: 0.9, teethU: 0.2 }),
  DD: v({ w: 48, open: 8, up: 8, lo: 10, round: 0.1, teethU: 0.8, teethL: 0.5 }),
  SS: v({ w: 52, open: 4, up: 8, lo: 10, teethU: 1, teethL: 1 }),
  RR: v({ w: 34, open: 10, up: 10, lo: 11, round: 0.7, teethU: 0.3 }),
  kk: v({ w: 48, open: 14, up: 8, lo: 10, round: 0.2, teethU: 0.5, teethL: 0.2 }),
};

export const VISEME_INFO: Partial<Record<VisemeId, { label: string; tip: string }>> = {
  FF: { label: "F / V", tip: "Upper teeth rest lightly on the lower lip. Air flows between them." },
  PP: { label: "P / B / M", tip: "Both lips press together, then pop open." },
  U: { label: "U / OO", tip: "Lips push forward into a small round opening." },
  W: { label: "W", tip: "Lips start tightly rounded and pushed forward, like a small 'oo'." },
};

export interface Segment {
  viseme: VisemeId;
  ms: number; // duration at normal speed
  phone: string; // what is said, for the label
}

const S = (viseme: VisemeId, ms: number, phone: string): Segment => ({ viseme, ms, phone });

export const WORDS: Record<string, Segment[]> = {
  vine: [S("FF", 120, "v"), S("aa", 130, "a"), S("I", 110, "i"), S("DD", 130, "n")],
  wine: [S("W", 140, "w"), S("aa", 130, "a"), S("I", 110, "i"), S("DD", 130, "n")],
  vest: [S("FF", 120, "v"), S("E", 160, "e"), S("SS", 120, "s"), S("DD", 100, "t")],
  west: [S("W", 140, "w"), S("E", 160, "e"), S("SS", 120, "s"), S("DD", 100, "t")],
  fan: [S("FF", 130, "f"), S("ae", 180, "a"), S("DD", 130, "n")],
  pan: [S("PP", 130, "p"), S("ae", 180, "a"), S("DD", 130, "n")],
  fig: [S("FF", 130, "f"), S("I", 140, "i"), S("kk", 130, "g")],
  pig: [S("PP", 130, "p"), S("I", 140, "i"), S("kk", 130, "g")],
  fool: [S("FF", 130, "f"), S("U", 200, "oo"), S("DD", 140, "l")],
  pool: [S("PP", 130, "p"), S("U", 200, "oo"), S("DD", 140, "l")],
};

/** A single viseme shown on its own: rest, hold, rest. */
export function isolatedViseme(id: VisemeId): Segment[] {
  return [S("rest", 250, ""), S(id, 600, VISEME_INFO[id]?.label ?? id), S("rest", 250, "")];
}

interface Key {
  t: number;
  p: MouthParams;
}

export interface Timeline {
  duration: number; // ms at speed 1
  keys: Key[];
  spans: { start: number; end: number; seg: Segment }[];
}

export const LEAD_IN = 180;
const TAIL = 250;

/** Build a timeline; with `fitMs`, segment lengths are scaled so the speech lasts exactly that long. */
export function buildTimeline(segs: Segment[], fitMs?: number): Timeline {
  if (fitMs) {
    const total = segs.reduce((s, x) => s + x.ms, 0);
    segs = segs.map((x) => ({ ...x, ms: (x.ms * fitMs) / total }));
  }
  const keys: Key[] = [{ t: 0, p: VISEMES.rest }];
  const spans: Timeline["spans"] = [];
  let t = LEAD_IN;
  for (const seg of segs) {
    const p = VISEMES[seg.viseme];
    // Hold the target through the middle half of the segment.
    keys.push({ t: t + seg.ms * 0.25, p }, { t: t + seg.ms * 0.75, p });
    spans.push({ start: t, end: t + seg.ms, seg });
    t += seg.ms;
  }
  keys.push({ t: t + TAIL, p: VISEMES.rest });
  return { duration: t + TAIL, keys, spans };
}

const smooth = (x: number) => x * x * (3 - 2 * x);

export function sample(tl: Timeline, t: number): MouthParams {
  const k = tl.keys;
  if (t <= k[0].t) return k[0].p;
  for (let i = 1; i < k.length; i++) {
    if (t <= k[i].t) {
      const a = k[i - 1];
      const b = k[i];
      const x = smooth((t - a.t) / Math.max(1, b.t - a.t));
      const out = {} as MouthParams;
      for (const key of Object.keys(a.p) as (keyof MouthParams)[]) out[key] = a.p[key] + (b.p[key] - a.p[key]) * x;
      return out;
    }
  }
  return k[k.length - 1].p;
}

export function spanAt(tl: Timeline, t: number) {
  return tl.spans.find((s) => t >= s.start && t < s.end) ?? null;
}

/**
 * Rough letter-to-mouth-shape timeline for any short phrase. It is only for showing the
 * avatar talking naturally; the practice words above use hand-made timelines.
 */
export function textToSegments(text: string): Segment[] {
  const t = text.toLowerCase().replace(/[^a-z' ]/g, "");
  const segs: Segment[] = [];
  const DIGRAPHS: [string, VisemeId, number][] = [["th", "DD", 90], ["sh", "SS", 110], ["ch", "SS", 110], ["oo", "U", 160], ["ee", "I", 150], ["ou", "O", 150], ["ow", "O", 150], ["ng", "kk", 90], ["ph", "FF", 100], ["wh", "W", 110]];
  const LETTER: Record<string, [VisemeId, number]> = {
    a: ["aa", 130], e: ["E", 110], i: ["I", 110], o: ["O", 140], u: ["U", 120], y: ["I", 90],
    b: ["PP", 90], m: ["PP", 100], p: ["PP", 90], f: ["FF", 100], v: ["FF", 100], w: ["W", 110],
    s: ["SS", 100], z: ["SS", 100], c: ["kk", 90], k: ["kk", 90], g: ["kk", 90], q: ["kk", 90], x: ["SS", 110],
    t: ["DD", 80], d: ["DD", 80], n: ["DD", 80], l: ["DD", 90], r: ["RR", 100], j: ["SS", 100], h: ["E", 60],
  };
  for (let i = 0; i < t.length; ) {
    if (t[i] === " ") {
      segs.push({ viseme: "rest", ms: 70, phone: "" });
      i++;
      continue;
    }
    const d = DIGRAPHS.find(([g]) => t.startsWith(g, i));
    if (d) {
      segs.push({ viseme: d[1], ms: d[2], phone: d[0] });
      i += 2;
      continue;
    }
    const l = LETTER[t[i]];
    if (l && !(segs.length && segs[segs.length - 1].phone === t[i])) segs.push({ viseme: l[0], ms: l[1], phone: t[i] });
    i++;
  }
  return segs;
}
