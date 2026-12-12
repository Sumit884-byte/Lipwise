// Small SVG chart helpers. Text uses text tokens; colour only marks identity.
const NS = "http://www.w3.org/2000/svg";

export const SERIES = ["var(--series-1)", "var(--series-2)"];

function el(name: string, attrs: Record<string, string | number> = {}, text?: string) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text != null) e.textContent = text;
  return e;
}
function tip(e: Element, text: string) {
  e.appendChild(el("title", {}, text));
  return e;
}
const fmt = (x: number) => x.toFixed(3);

/** Dot strip for one feature: one column per class, one dot per take, a tick at the mean. */
export function stripPlot(title: string, classes: string[], values: number[][], note: string): SVGSVGElement {
  const W = 220, H = 200, padL = 38, padB = 26, padT = 42;
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart" }) as SVGSVGElement;
  const all = values.flat();
  const lo = Math.min(0, ...all), hi = Math.max(0.05, ...all);
  const y = (v: number) => padT + (H - padT - padB) * (1 - (v - lo) / (hi - lo || 1));
  svg.append(el("text", { x: 4, y: 14, class: "ct" }, title), el("text", { x: 4, y: 26, class: "cs" }, note));
  for (const v of [lo, (lo + hi) / 2, hi]) {
    svg.append(
      el("line", { x1: padL, x2: W - 6, y1: y(v), y2: y(v), class: "grid" }),
      el("text", { x: padL - 4, y: y(v) + 4, class: "ax", "text-anchor": "end" }, v.toFixed(2)),
    );
  }
  const colW = (W - padL - 6) / classes.length;
  classes.forEach((c, ci) => {
    const cx = padL + colW * (ci + 0.5);
    svg.append(el("text", { x: cx, y: H - 8, class: "ax", "text-anchor": "middle" }, c));
    const vals = values[ci];
    vals.forEach((v, i) => {
      const jitter = (i - (vals.length - 1) / 2) * 5;
      svg.append(tip(el("circle", { cx: cx + jitter, cy: y(v), r: 5, fill: SERIES[ci], stroke: "var(--surface-1)", "stroke-width": 2 }), `${c} take ${i + 1}: ${fmt(v)}`));
    });
    if (vals.length) {
      const m = vals.reduce((s, x) => s + x, 0) / vals.length;
      svg.append(tip(el("line", { x1: cx - 22, x2: cx + 22, y1: y(m), y2: y(m), stroke: "var(--text-primary)", "stroke-width": 2 }), `${c} mean: ${fmt(m)}`));
    }
  });
  return svg;
}

/** Onset-aligned traces of one blendshape, one line per take, coloured by class. */
export function tracePlot(
  title: string,
  classes: string[],
  traces: { cls: number; pts: [number, number][]; name: string }[],
  xr: [number, number],
  win: [number, number],
): SVGSVGElement {
  const W = 340, H = 200, padL = 38, padB = 26, padT = 24, padR = 8;
  const svg = el("svg", { viewBox: `0 0 ${W} ${H}`, class: "chart" }) as SVGSVGElement;
  const hi = Math.max(0.05, ...traces.flatMap((t) => t.pts.map((p) => p[1])));
  const x = (t: number) => padL + ((t - xr[0]) / (xr[1] - xr[0])) * (W - padL - padR);
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / hi);
  svg.append(el("text", { x: 4, y: 14, class: "ct" }, title));
  svg.append(el("rect", { x: x(win[0]), width: x(win[1]) - x(win[0]), y: padT, height: H - padT - padB, class: "win" }));
  for (const v of [0, hi / 2, hi]) {
    svg.append(el("line", { x1: padL, x2: W - padR, y1: y(v), y2: y(v), class: "grid" }), el("text", { x: padL - 4, y: y(v) + 4, class: "ax", "text-anchor": "end" }, v.toFixed(2)));
  }
  for (const t of [xr[0], 0, xr[1]]) {
    const anchor = t === xr[0] ? "start" : t === xr[1] ? "end" : "middle";
    svg.append(el("text", { x: x(t), y: H - 8, class: "ax", "text-anchor": anchor }, t === 0 ? "voice onset" : `${t > 0 ? "+" : ""}${t} ms`));
  }
  svg.append(el("line", { x1: x(0), x2: x(0), y1: padT, y2: H - padB, class: "onset" }));
  for (const tr of traces) {
    const d = tr.pts.filter((p) => p[0] >= xr[0] && p[0] <= xr[1]).map((p, i) => `${i ? "L" : "M"}${x(p[0]).toFixed(1)} ${y(p[1]).toFixed(1)}`).join(" ");
    if (d) svg.append(tip(el("path", { d, fill: "none", stroke: SERIES[tr.cls], "stroke-width": 2, "stroke-opacity": 0.85 }), tr.name));
  }
  // Legend.
  classes.forEach((c, i) => {
    const lx = W - padR - 120 + i * 60;
    svg.append(el("line", { x1: lx, x2: lx + 14, y1: 10, y2: 10, stroke: SERIES[i], "stroke-width": 3 }), el("text", { x: lx + 18, y: 14, class: "ax" }, c));
  });
  return svg;
}
