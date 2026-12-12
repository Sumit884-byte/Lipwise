import { useEffect, useRef } from "react";
import { RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { LottieIcon, type IconName } from "@/components/lottie-icon";
import { Avatar } from "@/avatar";
import { engine, type Analysis } from "@/engine";
import { LIPS_OUTER } from "@/face";
import { LEXICON, SOUND_LABEL, SOUND_VISEME } from "@/lexicon";
import { SideThumb } from "@/components/side-thumb";
import { VISEMES } from "@/visemes";
import { cn } from "@/lib/utils";

const q = (s: string) => `“${s}”`;
const VERDICT: Record<Analysis["fb"]["verdict"], { label: string; icon: IconName; tone: string }> = {
  right: { label: "Right", icon: "party", tone: "border-l-success" },
  wrong: { label: "Not quite", icon: "thinking", tone: "border-l-destructive" },
  unsure: { label: "Not sure", icon: "confused", tone: "border-l-muted-foreground" },
};

function drawUserLips(canvas: HTMLCanvasElement, pts: [number, number][]) {
  const ctx = canvas.getContext("2d")!;
  const W = (canvas.width = 320), H = (canvas.height = 220);
  ctx.fillStyle = "#262b33";
  ctx.fillRect(0, 0, W, H);
  const outer = pts.slice(0, LIPS_OUTER.length), inner = pts.slice(LIPS_OUTER.length);
  const xs = outer.map((p) => p[0]), ys = outer.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const s = (W * 0.6) / Math.max(1, Math.max(...xs) - Math.min(...xs));
  const tr = (p: [number, number]) => [W / 2 - (p[0] - cx) * s, H / 2 + (p[1] - cy) * s] as const; // mirrored, like the video
  const path = (ps: [number, number][]) => {
    ctx.beginPath();
    ps.forEach((p, i) => (i ? ctx.lineTo(...tr(p)) : ctx.moveTo(...tr(p))));
    ctx.closePath();
  };
  path(outer);
  ctx.fillStyle = "#c4636a";
  ctx.fill();
  path(inner);
  ctx.fillStyle = "#4a1a1f";
  ctx.fill();
}

function Meter({ name, value }: { name: string; value: number }) {
  return (
    <div className="grid grid-cols-[7.5rem_1fr_3rem] items-center gap-3 text-sm">
      <span className="text-muted-foreground">{name}</span>
      <Progress value={Math.round(value * 100)} className="h-2 [&>*]:bg-brand" />
      <span className="text-right tabular-nums">{Math.round(value * 100)}%</span>
    </div>
  );
}

export function ResultCard({ a }: { a: Analysis }) {
  const info = LEXICON[a.word];
  const S = q(SOUND_LABEL[info.sound]);
  const v = VERDICT[a.fb.verdict];
  const mine = useRef<HTMLCanvasElement>(null);
  const target = useRef<HTMLDivElement>(null);
  const lips = a.shape?.frame?.lips;
  useEffect(() => {
    if (lips && mine.current) drawUserLips(mine.current, lips);
    if (lips && target.current) new Avatar(target.current, "128 268 144 100", `Target lip shape for ${info.sound}`).render(VISEMES[SOUND_VISEME[info.sound]]);
  }, [a, lips, info.sound]);
  const tech = a.audio
    ? `Heard /${a.audio.transcript || "…"}/ · ${S} vs ${q(SOUND_LABEL[info.partnerSound])} score ${a.audio.margin >= 0 ? "+" : ""}${a.audio.margin.toFixed(1)}${a.audio.offWord ? " · off-word" : ""} · ${Math.round(a.audio.ms)} ms`
    : "";
  return (
    <div id="result" className={cn("animate-in fade-in slide-in-from-bottom-2 space-y-3 rounded-xl border-l-4 bg-muted/50 p-4 ring-1 ring-border", v.tone)}>
      <div className="flex items-center gap-3">
        <LottieIcon key={a.at} name={v.icon} size={44} play="once" />
        <div>
          <p className="text-lg font-semibold leading-tight">{v.label}</p>
          {a.fb.basis && <Badge variant="secondary" className="mt-1">judged by {a.fb.basis}</Badge>}
        </div>
      </div>
      <p className="font-medium">{a.fb.headline}</p>
      {a.fb.detail && <p className="text-sm text-muted-foreground">{a.fb.detail}</p>}
      {a.match && (
        <div className="space-y-1.5">
          <Meter name="Lip match" value={a.match.overall} />
          <Meter name="First sound" value={a.match.firstSound} />
        </div>
      )}
      {lips && (
        <div className="flex gap-3">
          <figure className="text-center text-xs text-muted-foreground">
            <canvas ref={mine} className="h-[110px] w-40 rounded-lg" />
            <figcaption className="mt-1">Your lips at the {S}</figcaption>
          </figure>
          <figure className="text-center text-xs text-muted-foreground">
            <div ref={target} className="avatar h-[110px] w-40 overflow-hidden rounded-lg bg-stage" />
            <figcaption className="mt-1">Target {S}</figcaption>
          </figure>
        </div>
      )}
      {info.kind === "tongue" && a.fb.verdict !== "right" && (
        <figure className="text-xs text-muted-foreground">
          <SideThumb id={SOUND_VISEME[info.sound]} className="h-[110px] w-[150px] rounded-lg bg-stage" />
          <figcaption className="mt-1">Where your tongue goes for {S}</figcaption>
        </figure>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => engine.replayViseme(SOUND_VISEME[info.sound])}>
          <RotateCcw /> Replay the {S} sound
        </Button>
        <span className="text-xs text-muted-foreground">at the speed set on the left</span>
      </div>
      {tech && <p className="text-xs text-muted-foreground">{tech}</p>}
    </div>
  );
}
