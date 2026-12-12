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
  // The tongue, for the side view (coordinates in its 260 x 200 viewBox, facing left).
  // The lower jaw drops by `open * JAW` px; tongue points are absolute, so they already include it.
  tipX: number; // tongue tip
  tipY: number;
  blade: number; // height (y) of the front of the tongue, just behind the tip
  back: number; // height (y) of the back of the tongue
  tipTouch: number; // 0..1, the tip presses on something (ridge or teeth): highlighted
  backTouch: number; // 0..1, the back of the tongue presses on the soft palate (k/g)
  tongueOut: number; // 0..1, front view: the tip shows between the teeth (th)
}

/** How far the lower jaw drops per px of lip opening, in the side view. */
export const JAW = 0.65;

export type VisemeId = "rest" | "PP" | "FF" | "U" | "W" | "aa" | "ae" | "I" | "E" | "O" | "DD" | "SS" | "RR" | "kk" | "TH" | "LL" | "SH";

const R: MouthParams = {
  w: 48, open: 0, up: 9, lo: 11, round: 0, teethU: 0, teethL: 0, press: 0, tuck: 0,
  tipX: 60, tipY: 106, blade: 96, back: 84, tipTouch: 0, backTouch: 0, tongueOut: 0,
};
const v = (p: Partial<MouthParams>): MouthParams => ({ ...R, ...p });

export const VISEMES: Record<VisemeId, MouthParams> = {
  rest: R,
  PP: v({ w: 46, up: 6, lo: 7, press: 1 }),
  FF: v({ w: 50, open: 8, up: 9, lo: 7, teethU: 1, tuck: 1, tipY: 110, blade: 98, back: 86 }),
  U: v({ w: 27, open: 12, up: 12, lo: 13, round: 1, tipX: 62, tipY: 113, blade: 102, back: 66 }),
  W: v({ w: 24, open: 7, up: 12, lo: 13, round: 1, tipX: 62, tipY: 110, blade: 100, back: 66 }),
  aa: v({ w: 46, open: 34, up: 7, lo: 9, round: 0.35, teethU: 0.5, teethL: 0.3, tipX: 62, tipY: 126, blade: 118, back: 102 }),
  ae: v({ w: 50, open: 26, up: 7, lo: 9, round: 0.2, teethU: 0.6, teethL: 0.4, tipY: 122, blade: 108, back: 100 }),
  I: v({ w: 54, open: 10, up: 7, lo: 9, teethU: 1, teethL: 0.6, tipY: 111, blade: 64, back: 76 }),
  E: v({ w: 51, open: 18, up: 7, lo: 9, round: 0.2, teethU: 0.7, teethL: 0.4, tipY: 116, blade: 84, back: 88 }),
  O: v({ w: 32, open: 24, up: 11, lo: 12, round: 0.9, teethU: 0.2, tipX: 64, tipY: 120, blade: 112, back: 80 }),
  // t, d, n: the tip seals against the ridge behind the top teeth.
  DD: v({ w: 48, open: 8, up: 8, lo: 10, round: 0.1, teethU: 0.8, teethL: 0.5, tipX: 66, tipY: 71, blade: 80, back: 86, tipTouch: 1 }),
  // s, z: the tip comes close to the ridge, leaving a narrow gap for the hiss.
  SS: v({ w: 52, open: 4, up: 8, lo: 10, teethU: 1, teethL: 1, tipX: 64, tipY: 79, blade: 74, back: 84 }),
  // r: the tip curls up and back without touching; the lips round a little.
  RR: v({ w: 34, open: 10, up: 10, lo: 11, round: 0.7, teethU: 0.3, tipX: 84, tipY: 69, blade: 82, back: 82 }),
  kk: v({ w: 48, open: 14, up: 8, lo: 10, round: 0.2, teethU: 0.5, teethL: 0.2, tipY: 112, blade: 98, back: 52, backTouch: 1 }),
  // th: the tip rests lightly between the teeth and shows from the front.
  TH: v({ w: 50, open: 9, up: 8, lo: 10, teethU: 1, teethL: 0.6, tipX: 45, tipY: 100, blade: 92, back: 88, tipTouch: 0.6, tongueOut: 1 }),
  // l: the tip holds on the ridge; the voice flows around the sides.
  LL: v({ w: 48, open: 11, up: 8, lo: 10, teethU: 0.8, teethL: 0.5, tipX: 67, tipY: 71, blade: 90, back: 92, tipTouch: 1 }),
  // sh: the tongue is further back than for s, its middle raised; the lips push forward.
  SH: v({ w: 38, open: 6, up: 11, lo: 12, round: 0.55, teethU: 0.9, teethL: 0.8, tipX: 76, tipY: 80, blade: 60, back: 82 }),
};

export const VISEME_INFO: Partial<Record<VisemeId, { label: string; tip: string }>> = {
  FF: { label: "F / V", tip: "Upper teeth rest lightly on the lower lip. Air flows between them." },
  PP: { label: "P / B / M", tip: "Both lips press together, then pop open." },
  U: { label: "U / OO", tip: "Lips push forward into a small round opening." },
  W: { label: "W", tip: "Lips start tightly rounded and pushed forward, like a small 'oo'." },
  TH: { label: "TH", tip: "Tongue tip rests lightly between the top and bottom teeth. Air flows over it." },
  SS: { label: "S / Z", tip: "Tongue tip just behind the top teeth, close to the ridge but not touching. Teeth almost closed." },
  SH: { label: "SH", tip: "Tongue pulled back from s, its middle raised. Lips pushed forward." },
  DD: { label: "T / D / N", tip: "Tongue tip presses on the ridge just behind the top teeth, then lets go." },
  LL: { label: "L", tip: "Tongue tip holds on the ridge behind the top teeth. Voice flows around the sides." },
  RR: { label: "R", tip: "Tongue tip curls up and back without touching anything. Lips a little rounded." },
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
  fool: [S("FF", 130, "f"), S("U", 200, "oo"), S("LL", 140, "l")],
  pool: [S("PP", 130, "p"), S("U", 200, "oo"), S("LL", 140, "l")],
  think: [S("TH", 150, "th"), S("I", 120, "i"), S("kk", 90, "ng"), S("kk", 90, "k")],
  sink: [S("SS", 150, "s"), S("I", 120, "i"), S("kk", 90, "ng"), S("kk", 90, "k")],
  then: [S("TH", 150, "th"), S("E", 160, "e"), S("DD", 130, "n")],
  den: [S("DD", 120, "d"), S("E", 160, "e"), S("DD", 130, "n")],
  light: [S("LL", 140, "l"), S("aa", 130, "a"), S("I", 110, "i"), S("DD", 100, "t")],
  right: [S("RR", 150, "r"), S("aa", 130, "a"), S("I", 110, "i"), S("DD", 100, "t")],
  sip: [S("SS", 150, "s"), S("I", 140, "i"), S("PP", 120, "p")],
  ship: [S("SH", 160, "sh"), S("I", 140, "i"), S("PP", 120, "p")],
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
  const DIGRAPHS: [string, VisemeId, number][] = [["th", "TH", 90], ["sh", "SH", 110], ["ch", "SS", 110], ["oo", "U", 160], ["ee", "I", 150], ["ou", "O", 150], ["ow", "O", 150], ["ng", "kk", 90], ["ph", "FF", 100], ["wh", "W", 110]];
  const LETTER: Record<string, [VisemeId, number]> = {
    a: ["aa", 130], e: ["E", 110], i: ["I", 110], o: ["O", 140], u: ["U", 120], y: ["I", 90],
    b: ["PP", 90], m: ["PP", 100], p: ["PP", 90], f: ["FF", 100], v: ["FF", 100], w: ["W", 110],
    s: ["SS", 100], z: ["SS", 100], c: ["kk", 90], k: ["kk", 90], g: ["kk", 90], q: ["kk", 90], x: ["SS", 110],
    t: ["DD", 80], d: ["DD", 80], n: ["DD", 80], l: ["LL", 90], r: ["RR", 100], j: ["SS", 100], h: ["E", 60],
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
