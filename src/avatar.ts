// A simple front-view SVG face. Only the mouth (and chin) moves; everything is
// driven by MouthParams so the lip shapes stay exact and easy to read.
import type { MouthParams } from "./visemes";

const NS = "http://www.w3.org/2000/svg";
const CX = 200;
const CY = 318;

function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number> = {}) {
  const e = document.createElementNS(NS, name);
  for (const [k, val] of Object.entries(attrs)) e.setAttribute(k, String(val));
  return e;
}

export class Avatar {
  readonly svg: SVGSVGElement;
  private face: SVGPathElement;
  private interior: SVGPathElement;
  private clip: SVGPathElement;
  private teethU: SVGRectElement;
  private teethL: SVGRectElement;
  private tongue: SVGEllipseElement;
  private tongueTip: SVGEllipseElement;
  private upper: SVGPathElement;
  private lower: SVGPathElement;
  private seam: SVGPathElement;

  private teethOver: SVGRectElement;
  private static count = 0;

  /** viewBox lets the same face be shown whole or as a lips close-up. */
  constructor(host: HTMLElement, viewBox = "30 60 340 400", label = "Avatar face showing mouth shapes") {
    this.svg = el("svg", { viewBox, role: "img", "aria-label": label });
    const clipId = `mouthClip${Avatar.count++}`;
    const defs = el("defs");
    const cp = el("clipPath", { id: clipId });
    this.clip = el("path");
    cp.appendChild(this.clip);
    defs.appendChild(cp);
    this.svg.appendChild(defs);

    this.face = el("path", { fill: "#e9b99a", stroke: "#c98f6e", "stroke-width": 2 });
    this.svg.append(
      el("ellipse", { cx: 200, cy: 210, rx: 160, ry: 150, fill: "#3b2a22" }), // hair
      this.face,
    );
    // Eyes, brows, nose.
    for (const x of [140, 260]) {
      this.svg.append(
        el("ellipse", { cx: x, cy: 200, rx: 22, ry: 12, fill: "#fff" }),
        el("circle", { cx: x, cy: 200, r: 8, fill: "#3a2b20" }),
        el("path", { d: `M${x - 26} 176 Q${x} 164 ${x + 26} 176`, stroke: "#3b2a22", "stroke-width": 5, fill: "none", "stroke-linecap": "round" }),
      );
    }
    this.svg.append(el("path", { d: "M200 215 L188 262 Q200 270 212 262", stroke: "#c98f6e", "stroke-width": 3, fill: "none", "stroke-linecap": "round" }));

    // Mouth: interior, then teeth/tongue clipped to the interior, then lips on top.
    this.interior = el("path", { fill: "#4a1a1f" });
    const inside = el("g", { "clip-path": `url(#${clipId})` });
    this.tongue = el("ellipse", { fill: "#c0545e" });
    this.teethU = el("rect", { fill: "#fbfaf5", rx: 3 });
    this.teethL = el("rect", { fill: "#f1efe6", rx: 3 });
    // th: the tongue tip shows between the teeth, in front of them.
    this.tongueTip = el("ellipse", { fill: "#d9707a", stroke: "#a8434e", "stroke-width": 1 });
    inside.append(this.tongue, this.teethU, this.teethL, this.tongueTip);
    this.upper = el("path", { fill: "#c4636a" });
    this.lower = el("path", { fill: "#cf7177" });
    this.seam = el("path", { stroke: "#7a2f36", "stroke-width": 2, fill: "none", "stroke-linecap": "round" });
    // For f/v the upper teeth sit on top of the lower lip, so draw them over it.
    this.teethOver = el("rect", { fill: "#fbfaf5", rx: 3, stroke: "#d8d2c4", "stroke-width": 1 });
    this.svg.append(this.interior, inside, this.upper, this.lower, this.teethOver, this.seam);

    host.appendChild(this.svg);
  }

  render(p: MouthParams) {
    const { w, open, up, lo, round, teethU, teethL, press, tuck, tongueOut } = p;
    const jaw = open * 0.55; // chin drops as the mouth opens

    // Face outline with a chin that follows the jaw.
    const chinY = 420 + jaw;
    this.face.setAttribute(
      "d",
      `M60 210 C60 110 130 70 200 70 C270 70 340 110 340 210 C340 310 290 ${chinY} 200 ${chinY} C110 ${chinY} 60 310 60 210 Z`,
    );

    const L = CX - w;
    const Rx = CX + w;
    const yTop = CY - open / 2; // inner edge of the upper lip at the centre
    const yBot = CY + open / 2; // inner edge of the lower lip at the centre
    const a = 0.55 + 0.45 * round; // control-point spread: higher = rounder opening
    const k = 4 / 3; // cubic Bezier midpoint factor

    const innerUp = `C${CX - w * a} ${CY - (open / 2) * k} ${CX + w * a} ${CY - (open / 2) * k} ${Rx} ${CY}`;
    const innerUpRev = `C${CX + w * a} ${CY - (open / 2) * k} ${CX - w * a} ${CY - (open / 2) * k} ${L} ${CY}`;
    // With f/v the lower lip is drawn up and flattened against the teeth.
    const loCurve = (open / 2) * k * (1 - 0.6 * tuck);
    const innerLoRev = `C${CX + w * a} ${CY + loCurve} ${CX - w * a} ${CY + loCurve} ${L} ${CY}`;

    const interiorD = `M${L} ${CY} ${innerUp} ${innerLoRev} Z`;
    this.interior.setAttribute("d", interiorD);
    this.clip.setAttribute("d", interiorD);

    // Upper lip outer edge with a cupid's bow.
    const top = yTop - up * (1 - 0.35 * press);
    const dip = up * 0.3;
    const pk = 0.3 + 0.2 * round;
    const upperD =
      `M${L - 2} ${CY} ` +
      `C${L + w * 0.25} ${CY - up * 0.6} ${CX - w * pk - 8} ${top} ${CX - w * pk} ${top} ` +
      `Q${CX} ${top + dip * 0.2} ${CX} ${top + dip} Q${CX} ${top + dip * 0.2} ${CX + w * pk} ${top} ` +
      `C${CX + w * pk + 8} ${top} ${Rx - w * 0.25} ${CY - up * 0.6} ${Rx + 2} ${CY} ` +
      `L${Rx} ${CY} ${innerUpRev} Z`;
    this.upper.setAttribute("d", upperD);

    // Lower lip outer edge. Tuck makes it thinner (rolled in under the teeth).
    const loT = lo * (1 - 0.35 * press) * (1 - 0.3 * tuck);
    const bot = CY + loCurve * 0.75 + loT;
    const lowerD =
      `M${L - 2} ${CY} ` +
      `C${L + w * 0.2} ${bot + 2} ${Rx - w * 0.2} ${bot + 2} ${Rx + 2} ${CY} ` +
      `L${Rx} ${CY} ${innerLoRev} Z`;
    this.lower.setAttribute("d", lowerD);

    // Seam line when the lips are (nearly) closed; heavier when pressed.
    const closed = Math.max(0, 1 - open / 4);
    this.seam.setAttribute("d", `M${L} ${CY} ${innerUp}`);
    this.seam.setAttribute("stroke-width", String(1 + 2 * press));
    this.seam.setAttribute("opacity", String(closed));

    // Teeth: upper teeth hang from the upper lip, lower teeth rise from the lower lip.
    const tw = w * 0.72;
    const hU = Math.max(0, teethU * Math.max(open, 1) * 0.95 + (teethU > 0 ? 3 : 0));
    this.teethU.setAttribute("x", String(CX - tw));
    this.teethU.setAttribute("width", String(tw * 2));
    this.teethU.setAttribute("y", String(yTop - 4));
    this.teethU.setAttribute("height", String(hU));
    const hL = teethL * Math.min(open * 0.35, 10);
    this.teethL.setAttribute("x", String(CX - tw * 0.9));
    this.teethL.setAttribute("width", String(tw * 1.8));
    this.teethL.setAttribute("y", String(yBot - hL));
    this.teethL.setAttribute("height", String(hL + 4));

    // Upper-teeth edge resting on the lower lip (f/v only).
    const overH = (open / 2) * (1 + 0.6 * tuck) + 4;
    this.teethOver.setAttribute("x", String(CX - tw * 0.8));
    this.teethOver.setAttribute("width", String(tw * 1.6));
    this.teethOver.setAttribute("y", String(yTop - 3));
    this.teethOver.setAttribute("height", String(overH));
    this.teethOver.setAttribute("opacity", String(Math.min(1, tuck * 1.5)));

    this.tongue.setAttribute("cx", String(CX));
    this.tongue.setAttribute("cy", String(yBot + 6));
    this.tongue.setAttribute("rx", String(w * 0.6));
    this.tongue.setAttribute("ry", String(Math.max(0, open * 0.35)));

    this.tongueTip.setAttribute("cx", String(CX));
    this.tongueTip.setAttribute("cy", String(CY + 1));
    this.tongueTip.setAttribute("rx", String(w * 0.42));
    this.tongueTip.setAttribute("ry", String(Math.max(0, open * 0.42)));
    this.tongueTip.setAttribute("opacity", String(Math.min(1, tongueOut)));
  }
}
