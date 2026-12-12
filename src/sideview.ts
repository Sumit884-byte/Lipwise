// A side view (cut-away) of the mouth, facing left, showing where the tongue goes. It is
// driven by the same MouthParams as the front-view faces, so it moves with every word.
// `sideView()` is pure (no DOM), so its shapes can be checked outside the browser too.
import { JAW, type MouthParams } from "./visemes";

export const SIDE_VIEWBOX = "-8 12 232 170";
/** Close crop on the front of the mouth, where the tongue sounds differ, for small thumbnails. */
export const SIDE_VIEWBOX_FRONT = "14 36 126 92";

type Pt = [number, number];
const f = (n: number) => n.toFixed(1);
const pt = (p: Pt) => `${f(p[0])} ${f(p[1])}`;

/** Smooth curve through points (Catmull-Rom as cubic Béziers), without the initial M. */
function spline(ps: Pt[]): string {
  let d = "";
  for (let i = 0; i < ps.length - 1; i++) {
    const p0 = ps[i - 1] ?? ps[i], p1 = ps[i], p2 = ps[i + 1], p3 = ps[i + 2] ?? p2;
    const c1: Pt = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Pt = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${pt(c1)} ${pt(c2)} ${pt(p2)}`;
  }
  return d;
}

export interface SideShapes {
  cavity: string; // the inside of the mouth and throat
  head: string; // upper face, palate and the back of the throat
  jaw: string; // lower lip, chin and floor of the mouth
  upperTooth: string;
  lowerTooth: string;
  tongue: string;
  upperLip: string;
  lowerLip: string;
  tipTouch: { x: number; y: number; o: number };
  backTouch: { x: number; y: number; o: number };
}

export function sideView(p: MouthParams): SideShapes {
  const jd = p.open * JAW; // lower jaw drop
  const yU = 98 - p.open * 0.35 + p.press; // bottom of the upper lip
  const yL = 98 + jd - p.press; // top of the lower lip
  const fx = 25 - 7 * p.round; // front of the upper lip; rounding pushes it forward
  // f/v: the lower lip rises and tucks back under the upper teeth.
  const t = p.tuck;
  const li: Pt = [46 + 6 * t, yL + (96.5 - yL) * t]; // inner top of the lower lip
  const lf = 27 - 6 * p.round + 12 * t; // front of the lower lip

  // Head: forehead, nose, upper lip, then back along the palate to the throat.
  const head =
    `M0 0 L260 0 L260 200 L216 200 L216 52 Q214 47 206 49 L203 60 Q201 75 196 71 Q191 60 186 52` +
    ` C170 43 150 40 128 41 C108 42 96 46 88 52 C82 57 78 61 74 63 C70 64 67 66 65 70 L63 74 L50 72` +
    ` L48 ${f(yU - 4)} L46 ${f(yU)} Q${f(fx + 2)} ${f(yU + 1)} ${f(fx)} ${f(yU - 9)} Q${f(fx - 1)} 68 30 60` +
    ` L34 56 Q20 52 8 44 L20 22 L14 0 Z`;

  // Inside of the mouth: from the lips, under the palate, down the throat, and back along the floor.
  const cavity = `M${f(fx + 3)} ${f(yU - 1)} L46 ${f(yU - 2)} L60 70 L120 38 L200 44 L220 50 L220 205 L150 205 L64 ${f(128 + jd)} L${f(li[0])} ${f(li[1] + 2)} L${f(lf + 3)} ${f(li[1] + 1)} Z`;

  // Lower jaw: lower lip, chin, under the jaw, then back along the floor of the mouth.
  const jaw =
    `M${f(li[0] + 4)} ${f(li[1] + 4)} L${f(li[0])} ${f(li[1])} Q${f(lf + 4)} ${f(li[1] - 1)} ${f(lf)} ${f(li[1] + 9)}` +
    ` Q${f(lf + 2)} ${f(li[1] + 22)} ${f(34)} ${f(126 + jd)} C26 ${f(140 + jd)} 26 ${f(160 + jd)} 40 ${f(170 + jd)}` +
    ` C70 ${f(188 + jd)} 140 ${f(196 + jd)} 216 205 L216 210 L170 210 C150 ${f(166 + jd)} 100 ${f(140 + jd)} 64 ${f(128 + jd)} L52 ${f(128 + jd)} Z`;

  const upperTooth = `M50 72 L62 74 C61 84 57 92 54 97 L51 97 C50 90 49 80 50 72 Z`;
  const lowerTooth = `M52 ${f(101 + jd)} L55 ${f(101 + jd)} C58 ${f(110 + jd)} 62 ${f(118 + jd)} 64 ${f(126 + jd)} L54 ${f(128 + jd)} C52 ${f(118 + jd)} 51 ${f(108 + jd)} 52 ${f(101 + jd)} Z`;

  // Tongue: up from the root, over the back (dorsum) and the blade to the tip, round the tip,
  // then along the underside to the floor of the mouth and back to the root.
  const T: Pt = [p.tipX, p.tipY];
  const B: Pt = [Math.max(p.tipX + 22, 98), p.blade];
  let dx = T[0] - B[0], dy = T[1] - B[1];
  const len = Math.hypot(dx, dy) || 1;
  (dx /= len), (dy /= len); // direction the tip points
  const nx = dy, ny = -dx; // perpendicular, toward the underside
  const M: Pt = [(B[0] + T[0]) / 2 - nx * 3, (B[1] + T[1]) / 2 - ny * 3]; // keeps the front convex
  const U: Pt = [T[0] - dx * 7 + nx * 11, T[1] - dy * 7 + ny * 11]; // under the tip
  const upper: Pt[] = [[196, 205], [205, 158], [198, p.back + 20], [172, p.back], [B[0] + 30, (p.blade + p.back) / 2 - 3], B, M, T];
  const floor: Pt = [70, 130 + jd];
  const tongue =
    `M${pt(upper[0])}${spline(upper)}` +
    ` C${f(T[0] + dx * 5)} ${f(T[1] + dy * 5)} ${f(U[0] + dx * 7)} ${f(U[1] + dy * 7)} ${pt(U)}` +
    ` Q${f((U[0] + floor[0]) / 2 + 2)} ${f(Math.max(U[1], floor[1]) - 2)} ${pt(floor)}` +
    ` C100 ${f(140 + jd)} 150 ${f(160 + jd)} 196 205 Z`;

  // Lips, drawn over the face so they read as lips.
  const upperLip = `M46 ${f(yU)} L${f(fx + 4)} ${f(yU)} Q${f(fx - 1)} ${f(yU - 1)} ${f(fx)} ${f(yU - 7)} Q${f(fx + 1)} ${f(yU - 12)} ${f(fx + 6)} ${f(yU - 13)} L44 ${f(yU - 10)} Z`;
  const lowerLip = `M${pt(li)} L${f(lf + 4)} ${f(li[1])} Q${f(lf - 1)} ${f(li[1] + 1)} ${f(lf)} ${f(li[1] + 7)} Q${f(lf + 1)} ${f(li[1] + 13)} ${f(lf + 7)} ${f(li[1] + 14)} L${f(li[0] - 2)} ${f(li[1] + 12)} Z`;

  return {
    cavity, head, jaw, upperTooth, lowerTooth, tongue, upperLip, lowerLip,
    tipTouch: { x: p.tipX + 1, y: p.tipY - 4, o: p.tipTouch },
    backTouch: { x: 168, y: p.back - 5, o: p.backTouch },
  };
}

const COLORS = {
  skin: "#e9b99a", skinEdge: "#c98f6e", cavity: "#4a1a1f", tongue: "#d9707a", tongueEdge: "#a8434e",
  lip: "#c4636a", lipEdge: "#9e434b", tooth: "#fbfaf5", toothEdge: "#cfc8b8", touch: "#ffd166", label: "#5b3a2a",
};

/** Static labels for the parts the tips talk about. */
const LABELS: { text: string; x: number; y: number; to: Pt }[] = [
  { text: "ridge", x: 56, y: 26, to: [71, 63] },
  { text: "roof of mouth", x: 150, y: 26, to: [140, 40] },
];

const NS = "http://www.w3.org/2000/svg";
function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number> = {}) {
  const e = document.createElementNS(NS, name);
  for (const [k, val] of Object.entries(attrs)) e.setAttribute(k, String(val));
  return e;
}

export class SideView {
  readonly svg: SVGSVGElement;
  private parts: Record<"cavity" | "tongue" | "upperTooth" | "lowerTooth" | "jaw" | "head" | "upperLip" | "lowerLip", SVGPathElement>;
  private tip: SVGCircleElement;
  private back: SVGCircleElement;

  constructor(host: HTMLElement, label = "Side view inside the mouth, showing where the tongue goes", labels = true, viewBox = SIDE_VIEWBOX) {
    this.svg = el("svg", { viewBox, role: "img", "aria-label": label });
    const C = COLORS;
    this.parts = {
      cavity: el("path", { fill: C.cavity }),
      tongue: el("path", { fill: C.tongue, stroke: C.tongueEdge, "stroke-width": 1.5 }),
      upperTooth: el("path", { fill: C.tooth, stroke: C.toothEdge }),
      lowerTooth: el("path", { fill: C.tooth, stroke: C.toothEdge }),
      jaw: el("path", { fill: C.skin, stroke: C.skinEdge, "stroke-width": 1.5 }),
      head: el("path", { fill: C.skin, stroke: C.skinEdge, "stroke-width": 1.5 }),
      upperLip: el("path", { fill: C.lip, stroke: C.lipEdge }),
      lowerLip: el("path", { fill: C.lip, stroke: C.lipEdge }),
    };
    this.tip = el("circle", { r: 6, fill: "none", stroke: C.touch, "stroke-width": 3 });
    this.back = el("circle", { r: 6, fill: "none", stroke: C.touch, "stroke-width": 3 });
    const P = this.parts;
    this.svg.append(P.cavity, P.tongue, P.jaw, P.lowerTooth, P.head, P.upperTooth, P.lowerLip, P.upperLip, this.tip, this.back);
    if (labels)
      for (const l of LABELS) {
        this.svg.append(
          el("line", { x1: l.x, y1: l.y + 3, x2: l.to[0], y2: l.to[1], stroke: C.label, "stroke-width": 0.8, opacity: 0.6 }),
          Object.assign(el("text", { x: l.x, y: l.y, "font-size": 11, fill: C.label, "text-anchor": "middle", "font-family": "system-ui, sans-serif" }), { textContent: l.text }),
        );
      }
    host.appendChild(this.svg);
  }

  render(p: MouthParams) {
    const s = sideView(p);
    for (const k of Object.keys(this.parts) as (keyof typeof this.parts)[]) this.parts[k].setAttribute("d", s[k]);
    for (const [c, t] of [[this.tip, s.tipTouch], [this.back, s.backTouch]] as const) {
      c.setAttribute("cx", String(t.x));
      c.setAttribute("cy", String(t.y));
      c.setAttribute("opacity", String(Math.min(1, t.o)));
    }
  }
}

/** The whole picture as an SVG string, for previews outside the browser. */
export function sideViewMarkup(p: MouthParams): string {
  const s = sideView(p), C = COLORS;
  const path = (d: string, a: string) => `<path d="${d}" ${a}/>`;
  const ring = (t: { x: number; y: number; o: number }) => `<circle cx="${t.x}" cy="${t.y}" r="6" fill="none" stroke="${C.touch}" stroke-width="3" opacity="${Math.min(1, t.o)}"/>`;
  return (
    `<svg xmlns="${NS}" viewBox="${SIDE_VIEWBOX}" width="544" height="400" style="background:#262b33">` +
    path(s.cavity, `fill="${C.cavity}"`) +
    path(s.tongue, `fill="${C.tongue}" stroke="${C.tongueEdge}" stroke-width="1.5"`) +
    path(s.jaw, `fill="${C.skin}" stroke="${C.skinEdge}" stroke-width="1.5"`) +
    path(s.lowerTooth, `fill="${C.tooth}" stroke="${C.toothEdge}"`) +
    path(s.head, `fill="${C.skin}" stroke="${C.skinEdge}" stroke-width="1.5"`) +
    path(s.upperTooth, `fill="${C.tooth}" stroke="${C.toothEdge}"`) +
    path(s.lowerLip, `fill="${C.lip}" stroke="${C.lipEdge}"`) +
    path(s.upperLip, `fill="${C.lip}" stroke="${C.lipEdge}"`) +
    ring(s.tipTouch) + ring(s.backTouch) +
    LABELS.map((l) => `<line x1="${l.x}" y1="${l.y + 3}" x2="${l.to[0]}" y2="${l.to[1]}" stroke="${C.label}" stroke-width="0.8" opacity="0.6"/><text x="${l.x}" y="${l.y}" font-size="11" fill="${C.label}" text-anchor="middle" font-family="sans-serif">${l.text}</text>`).join("") +
    `</svg>`
  );
}
