import { useEffect } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { LottieIcon, type IconName } from "@/components/lottie-icon";
import { ProgressStrip } from "@/components/progress-strip";
import { CoachCard } from "@/components/coach-card";
import { ResultCard } from "@/components/result-card";
import { engine } from "@/engine";
import { useEngine } from "@/hooks/use-engine";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

let video: HTMLVideoElement | null = null;
let overlay: HTMLCanvasElement | null = null;
const videoRef = (el: HTMLVideoElement | null) => ((video = el), engine.attachCamera(video, overlay));
const overlayRef = (el: HTMLCanvasElement | null) => ((overlay = el), engine.attachCamera(video, overlay));
const readoutRef = (el: HTMLDivElement | null) => engine.attachReadout(el);

function Camera() {
  const { cam, fps, cue } = useEngine((s) => ({ cam: s.cam, fps: s.fps, cue: s.cue }));
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-xl bg-black ring-1 ring-border">
      <video ref={videoRef} playsInline muted className="absolute inset-0 size-full -scale-x-100 object-cover" />
      <canvas ref={overlayRef} width={640} height={480} className="absolute inset-0 size-full object-cover" />
      {cam !== "on" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[radial-gradient(circle_at_50%_40%,oklch(0.25_0.02_260),black)] p-6 text-center">
          <LottieIcon name="camera" size={72} play="auto" />
          <Button size="lg" onClick={() => engine.startCamera()} disabled={cam === "starting"} id="startCam">
            {cam === "starting" ? "Starting…" : "Start camera + mic"}
          </Button>
          <p className="max-w-xs text-xs text-muted-foreground">Video and audio stay on this device. Nothing is uploaded.</p>
        </div>
      )}
      {fps && cam === "on" && (
        <Badge variant="secondary" className={cn("absolute left-2 top-2 bg-black/60 tabular-nums", fps.ok ? "text-success" : "text-destructive")}>{fps.text}</Badge>
      )}
      {cue && (
        <div key={cue.title + String(cue.go)} className={cn("animate-in fade-in absolute inset-x-0 bottom-0 flex items-center gap-3 bg-black/70 p-3 backdrop-blur", cue.go && "text-success")}>
          {cue.icon && <LottieIcon name={cue.icon as IconName} size={48} play="auto" />}
          <div className="flex-1">
            <p className="text-xl font-bold leading-tight">{cue.title}</p>
            {cue.sub && <p className="text-sm text-muted-foreground">{cue.sub}</p>}
            {cue.bar && (
              <div className="mt-2 h-1 overflow-hidden rounded bg-white/20">
                <div className="h-full w-0 animate-[fill_1.3s_linear_forwards] bg-brand" />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Status() {
  const { cam, asr, calibratedAt, busy } = useEngine((s) => ({ cam: s.cam, asr: s.asr, calibratedAt: s.calibratedAt, busy: s.busy }));
  const asrIcon: IconName = asr.state === "ready" ? "brain" : asr.state === "error" ? "cross" : "hourglass";
  return (
    <div className="grid gap-2 text-sm sm:grid-cols-2">
      <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2" id="asrStatus">
        <LottieIcon name={asrIcon} size={24} play={asr.state === "loading" ? "auto" : "hover"} />
        <span><span className="text-muted-foreground">Speech model:</span> {asr.text}</span>
      </div>
      <div className="flex items-center gap-2 rounded-lg bg-muted/40 px-3 py-2">
        <LottieIcon name="target" size={24} />
        <span className="flex-1">
          <span className="text-muted-foreground">Lips:</span> {calibratedAt ? `calibrated ${new Date(calibratedAt).toLocaleDateString()}` : "not calibrated"}
        </span>
        <Button size="sm" variant="outline" disabled={cam !== "on" || busy} onClick={() => engine.calibrate()} id="calibrate">
          {calibratedAt ? "Recalibrate" : "Calibrate"}
        </Button>
      </div>
    </div>
  );
}

export function YouPanel() {
  const { cam, busy, word, result, camError, allBlendshapes } = useEngine((s) => ({ cam: s.cam, busy: s.busy, word: s.word, result: s.result, camError: s.camError, allBlendshapes: s.allBlendshapes }));
  useEffect(() => void (camError && toast.error(camError)), [camError]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.target instanceof HTMLInputElement || (e.target as HTMLElement)?.closest?.("[role=slider],button")) return;
      e.preventDefault();
      engine.tryIt();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <LottieIcon name="ear" size={22} play="once" /> You
        </CardTitle>
        <CardDescription>Your sound is checked by a speech model and your lips by the camera, both on this device.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Camera />
        <Status />
        <div className="flex flex-wrap items-center gap-3">
          <Button size="lg" disabled={cam !== "on" || busy} onClick={(e) => (e.currentTarget.blur(), engine.tryIt())} className="gap-2 bg-brand text-white hover:bg-brand/90" id="try">
            <LottieIcon name="speaking" size={22} /> Try it <kbd className="rounded border border-white/40 px-1 text-[10px]">Space</kbd>
          </Button>
          <span className="text-sm text-muted-foreground">
            Say <strong className="text-foreground">{word}</strong> when the cue turns green.
          </span>
        </div>
        {result && <ResultCard key={result.at} a={result} />}
        <Separator />
        <div className="space-y-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <LottieIcon name="muscle" size={20} /> Progress
          </h3>
          <ProgressStrip />
        </div>
        <CoachCard />
        <Collapsible>
          <CollapsibleTrigger className="group flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" /> Live blendshapes
          </CollapsibleTrigger>
          <CollapsibleContent forceMount className="space-y-2 pt-3 data-[state=closed]:hidden">
            <div className="flex items-center gap-2">
              <Switch id="allBs" checked={allBlendshapes} onCheckedChange={(v) => engine.setAllBlendshapes(v)} />
              <Label htmlFor="allBs">Show all 52</Label>
            </div>
            <div ref={readoutRef} className="readout" />
          </CollapsibleContent>
        </Collapsible>
      </CardContent>
    </Card>
  );
}
