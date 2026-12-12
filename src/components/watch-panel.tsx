import { useEffect, useRef } from "react";
import { Bot, Shapes, UserRound, Volume2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LottieIcon, type IconName } from "@/components/lottie-icon";
import { engine, type AvatarId, type Tab } from "@/engine";
import { useEngine } from "@/hooks/use-engine";
import { CULTURES, NATIVE_LANG, PHRASES, type CultureId } from "@/phrases";
import { MIN_AUDIO_RATE, ACCENT_LABEL, type Accent, type Gender } from "@/voice";
import { GROUPS } from "@/lexicon";
import { SideThumb } from "@/components/side-thumb";
import { type VisemeId } from "@/visemes";
import { cn } from "@/lib/utils";

// Stable callback refs: the engine draws into these elements directly.
const face2dRef = (el: HTMLDivElement | null) => engine.attachFace2D(el);
const closeupRef = (el: HTMLDivElement | null) => engine.attachCloseup(el);
const sideRef = (el: HTMLDivElement | null) => engine.attachSide(el);
const host3dRef = (el: HTMLDivElement | null) => engine.attach3D(el);

const CULTURE_ICON: Record<CultureId, IconName> = { india: "pray", usuk: "wave", japan: "blossom", arab: "heart" };
const PHRASE_ICON: Record<string, IconName> = { hello: "wave", thanks: "pray", yes: "thumbsUp", no: "cross", sorry: "pleading", come: "palmUp", great: "clap" };
const SHAPES: { id: VisemeId; label: string; icon: IconName; hint: string }[] = [
  { id: "FF", label: "F / V", icon: "lips", hint: "Top teeth rest on the lower lip" },
  { id: "PP", label: "P / B / M", icon: "zipper", hint: "Lips pressed together, then released" },
  { id: "U", label: "U / OO", icon: "kissing", hint: "Lips rounded and pushed forward" },
  { id: "W", label: "W", icon: "kissingSmile", hint: "Small tight circle that opens into the vowel" },
];
const TONGUE_SHAPES: { id: VisemeId; label: string; hint: string }[] = [
  { id: "TH", label: "TH", hint: "Tip between the teeth" },
  { id: "SS", label: "S / Z", hint: "Tip just behind the top teeth, not touching" },
  { id: "SH", label: "SH", hint: "Pulled back, middle raised, lips forward" },
  { id: "DD", label: "T / D / N", hint: "Tip presses on the ridge, then lets go" },
  { id: "LL", label: "L", hint: "Tip holds on the ridge, voice flows round the sides" },
  { id: "RR", label: "R", hint: "Tip curled back, touching nothing" },
];


/** Single-select toggle group that never deselects. */
function Pick<T extends string>({ value, onChange, items, label, size = "sm" }: { value: T; onChange: (v: T) => void; items: { value: T; label: React.ReactNode; title?: string }[]; label: string; size?: "sm" | "default" }) {
  return (
    <ToggleGroup type="single" variant="outline" size={size} value={value} onValueChange={(v) => v && onChange(v as T)} aria-label={label}>
      {items.map((i) => (
        <ToggleGroupItem key={i.value} value={i.value} title={i.title} {...{ [`data-${label.toLowerCase()}`]: i.value }} className="gap-1.5 px-3 data-[state=on]:bg-brand/15 data-[state=on]:text-brand">
          {i.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function AvatarStage() {
  const { avatar, avatarStatus, tab } = useEngine((s) => ({ avatar: s.avatar, avatarStatus: s.avatarStatus, tab: s.tab }));
  const is3d = avatar !== "diagram";
  return (
    <div className="grid grid-cols-[3fr_2fr] gap-3">
      <div className="relative min-h-[300px] overflow-hidden rounded-xl bg-stage ring-1 ring-border">
        <div ref={face2dRef} className={cn("avatar absolute inset-0", is3d && "hidden")} />
        <div ref={host3dRef} className={cn("avatar3d absolute inset-0 bg-[radial-gradient(circle_at_50%_35%,oklch(0.36_0.03_250),oklch(0.2_0.015_250))]", !is3d && "hidden")} />
        {is3d && avatarStatus && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
            <Skeleton className="size-24 rounded-full" />
            {avatarStatus}
          </div>
        )}
        {tab === "phrases" && !is3d && (
          <div className="absolute inset-x-3 bottom-3 rounded-lg bg-background/80 p-2 text-center text-xs text-muted-foreground backdrop-blur">Gestures need a 3D avatar: pick Girl or Boy.</div>
        )}
      </div>
      <div className="flex flex-col justify-center gap-2">
        <figure>
          <div ref={closeupRef} className="avatar closeup aspect-[144/100] overflow-hidden rounded-xl bg-stage ring-1 ring-border" />
          <figcaption className="mt-1 text-center text-xs text-muted-foreground">Lips close-up</figcaption>
        </figure>
        <figure>
          <div ref={sideRef} className="avatar sideview aspect-[232/170] overflow-hidden rounded-xl bg-stage ring-1 ring-border" />
          <figcaption className="mt-1 text-center text-xs text-muted-foreground">Inside the mouth: the tongue</figcaption>
        </figure>
      </div>
    </div>
  );
}

function Timeline() {
  const spans = useEngine((s) => s.spans);
  const head = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => engine.onTick((t, d) => head.current && (head.current.style.left = `${(t / d) * 100}%`)), []);
  const scrub = (e: React.PointerEvent) => {
    const r = bar.current!.getBoundingClientRect();
    engine.scrub((e.clientX - r.left) / r.width);
  };
  return (
    <div
      ref={bar}
      title="Click or drag to scrub"
      className="relative h-9 cursor-pointer touch-none select-none rounded-lg bg-muted"
      onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), scrub(e))}
      onPointerMove={(e) => e.buttons && scrub(e)}
    >
      {spans.map((s, i) => (
        <div
          key={i}
          className={cn("absolute inset-y-1 flex items-center justify-center border-l border-border text-xs text-muted-foreground", s.key && "rounded-md border-0 bg-brand/25 font-semibold text-foreground")}
          style={{ left: `${s.left}%`, width: `${s.width}%` }}
        >
          {s.phone}
        </div>
      ))}
      <div ref={head} className="absolute inset-y-0 z-10 w-0.5 rounded bg-foreground shadow-[0_0_8px_var(--brand)]" />
    </div>
  );
}

function WordChips() {
  const word = useEngine((s) => s.word);
  return (
    <div className="space-y-2">
      {GROUPS.map((g) => (
        <div key={g.kind} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <span className="w-14 text-xs font-medium uppercase tracking-wide text-muted-foreground">{g.label}</span>
          <ToggleGroup type="single" variant="outline" value={word} onValueChange={(v) => v && engine.setWord(v)} className="flex-1 flex-wrap justify-start gap-1.5" aria-label={`${g.label} words`}>
            {g.pairs.map((pair) => (
              <span key={pair[0]} className="mr-1.5 inline-flex gap-1">
                {pair.map((w) => (
                  <ToggleGroupItem key={w} value={w} className="rounded-md! border px-3 font-medium data-[state=on]:border-brand data-[state=on]:bg-brand/15 data-[state=on]:text-brand">
                    {w}
                  </ToggleGroupItem>
                ))}
              </span>
            ))}
          </ToggleGroup>
        </div>
      ))}
    </div>
  );
}

function WordControls() {
  const { speed, label, tip, voiceNote } = useEngine((s) => ({ speed: s.speed, label: s.label, tip: s.tip, voiceNote: s.voiceNote }));
  return (
    <div className="space-y-4">
      <p className="min-h-10 text-sm">
        <span className="font-semibold">{label}</span> <span className="text-muted-foreground">{tip}</span>
      </p>
      <Timeline />
      {voiceNote && <p className="text-xs text-muted-foreground">{voiceNote}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <Button id="say" onClick={() => engine.sayWord(false)} className="gap-2">
          <LottieIcon name="speaking" size={20} /> Say it
        </Button>
        <Button id="slow" variant="secondary" onClick={() => engine.sayWord(true)} className="gap-2">
          <LottieIcon name="turtle" size={20} /> Slow motion
        </Button>
        <div className="flex min-w-48 flex-1 items-center gap-3">
          <Label htmlFor="speed" className="text-muted-foreground">Speed</Label>
          <Slider id="speed" min={0.05} max={1} step={0.05} value={[speed]} onValueChange={([v]) => engine.setSpeed(v)} className="flex-1" />
          <span className="w-12 text-right text-sm tabular-nums">{speed.toFixed(2)}×</span>
        </div>
      </div>
      <div className="space-y-2">
        <p className="text-sm text-muted-foreground">Just the mouth shape</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SHAPES.map((s) => (
            <Tooltip key={s.id}>
              <TooltipTrigger asChild>
                <Button variant="outline" className="h-auto flex-col gap-1 py-2.5" onClick={() => engine.replayViseme(s.id)} data-viseme={s.id}>
                  <LottieIcon name={s.icon} size={34} />
                  <span className="text-xs font-semibold">{s.label}</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>{s.hint}</TooltipContent>
            </Tooltip>
          ))}
        </div>
        <p className="pt-1 text-sm text-muted-foreground">Just the tongue</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
          {TONGUE_SHAPES.map((s) => (
            <Tooltip key={s.id}>
              <TooltipTrigger asChild>
                <Button variant="outline" className="h-auto flex-col gap-1 px-1.5 py-1.5" onClick={() => engine.replayViseme(s.id)} data-viseme={s.id}>
                  <SideThumb id={s.id} className="aspect-[126/92] w-full rounded-md bg-stage" />
                  <span className="text-xs font-semibold">{s.label}</span>
                </Button>
              </TooltipTrigger>
              <TooltipContent>{s.hint}</TooltipContent>
            </Tooltip>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Slow motion plays the sound too, down to {MIN_AUDIO_RATE}×; slower than that is silent.</p>
      </div>
    </div>
  );
}

function PhrasePicker() {
  const { culture, phrase } = useEngine((s) => ({ culture: s.culture, phrase: s.phrase }));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Culture">
        {CULTURES.map((x) => (
          <Button key={x.id} variant="outline" data-culture={x.id} aria-pressed={x.id === culture} onClick={() => engine.setCulture(x.id)} className={cn("h-auto gap-2 py-2", x.id === culture && "border-brand bg-brand/15 text-brand")}>
            <LottieIcon name={CULTURE_ICON[x.id]} size={26} /> <span>{x.label}</span>
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Phrase">
        {PHRASES.map((p) => (
          <Button key={p.id} variant="secondary" size="sm" data-phrase={p.id} aria-pressed={p.id === phrase} onClick={() => engine.playPhrase(p.id)} className={cn("gap-1.5", p.id === phrase && "ring-2 ring-brand")}>
            <LottieIcon name={PHRASE_ICON[p.id]} size={20} /> {p.text}
          </Button>
        ))}
      </div>
    </div>
  );
}

function PhraseCard() {
  const { culture, phrase, gender } = useEngine((s) => ({ culture: s.culture, phrase: s.phrase, gender: s.gender }));
  const c = CULTURES.find((x) => x.id === culture)!;
  const ph = PHRASES.find((p) => p.id === phrase);
  const g = ph?.by[culture];
  const native = g?.native && (gender === "female" && g.native.female ? { ...g.native, ...g.native.female } : g.native);
  const lang = NATIVE_LANG[culture];
  return ph && g ? (
        <div className="space-y-3 rounded-xl bg-muted/50 p-4 ring-1 ring-border">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-lg font-semibold">{ph.text}</p>
            <Button size="sm" variant="outline" onClick={() => engine.playPhrase(ph.id)} className="gap-1.5">
              <Volume2 /> English
            </Button>
          </div>
          {native && lang && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-background/60 p-3">
              <div>
                <p className="text-xs uppercase tracking-wide text-muted-foreground">In {lang.name}</p>
                <p className="text-2xl font-semibold leading-tight" lang={{ india: "hi", japan: "ja", arab: "ar", usuk: "en" }[culture]}>{native.text}</p>
                <p className="text-sm text-brand">{native.roman}</p>
              </div>
              <Button size="sm" onClick={() => engine.playNative(ph.id)} className="gap-1.5" data-native={ph.id}>
                <LottieIcon name="globe" size={20} /> Hear it in {lang.name}
              </Button>
              {lang.caveat && <p className="basis-full text-xs text-muted-foreground">{lang.caveat}</p>}
            </div>
          )}
          <p className="text-sm leading-relaxed"><span className="font-semibold">{c.label}:</span> {g.note}</p>
          <p className="text-xs text-muted-foreground">Gestures vary by region, age, setting and person. These are common patterns, not rules.</p>
        </div>
      ) : (
        <p className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground ring-1 ring-border">Pick a phrase to see how people commonly say it, with the gesture, in {c.label}.</p>
      );
}

export function WatchPanel() {
  const { avatar, gender, accent, tab } = useEngine((s) => ({ avatar: s.avatar, gender: s.gender, accent: s.accent, tab: s.tab }));
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <LottieIcon name="eyes" size={22} play="once" /> Watch
        </CardTitle>
        <CardDescription>See the lip shape, hear the sound, then try it yourself.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <Pick<AvatarId>
            label="Avatar"
            value={avatar}
            onChange={(v) => engine.setAvatar(v)}
            items={[
              { value: "girl", label: <><UserRound /> Girl</> },
              { value: "boy", label: <><Bot /> Boy</> },
              { value: "diagram", label: <><Shapes /> Diagram</> },
            ]}
          />
          <Pick<Gender> label="Voice" value={gender} onChange={(v) => engine.setGender(v)} items={[{ value: "female", label: "Female" }, { value: "male", label: "Male" }]} />
          <Pick<Accent> label="Accent" value={accent} onChange={(v) => engine.setAccent(v)} items={(Object.keys(ACCENT_LABEL) as Accent[]).map((a) => ({ value: a, label: ACCENT_LABEL[a], title: `${ACCENT_LABEL[a]} English` }))} />
        </div>
        <Tabs value={tab} onValueChange={(v) => engine.setTab(v as Tab)}>
          <TabsList className="w-full">
            <TabsTrigger value="words" className="gap-1.5" data-tab="words">
              <LottieIcon name="speech" size={18} /> Words
            </TabsTrigger>
            <TabsTrigger value="phrases" className="gap-1.5" data-tab="phrases">
              <LottieIcon name="wave" size={18} /> Phrases & gestures <Badge variant="secondary" className="ml-1 hidden sm:inline-flex">+ native</Badge>
            </TabsTrigger>
          </TabsList>
          <TabsContent value="words" className="pt-3"><WordChips /></TabsContent>
          <TabsContent value="phrases" className="pt-3"><PhrasePicker /></TabsContent>
        </Tabs>
        <AvatarStage />
        {tab === "words" ? <WordControls /> : <PhraseCard />}
        <p className="text-[11px] text-muted-foreground">{engine.avatarCredit() && `${engine.avatarCredit()}. The 3D face can't show teeth on lip or the tongue, so use the close-up and the side view.`}</p>
      </CardContent>
    </Card>
  );
}
