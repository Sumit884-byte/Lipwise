import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LottieIcon } from "@/components/lottie-icon";
import { useEngine } from "@/hooks/use-engine";
import { coach } from "@/coach";
import { engine } from "@/engine";

/** Practice coach: one piece of advice from the attempt history, worked out on this device. */
export function CoachCard() {
  const attempts = useEngine((s) => s.attempts);
  const a = coach(attempts);
  const practise = () => {
    engine.setTab("words");
    engine.setWord(a.word);
    engine.setSpeed(0.4);
    void engine.sayWord(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  return (
    <section id="coach" data-mood={a.mood} className="space-y-3 rounded-xl border border-brand/30 bg-brand/5 p-4">
      <div className="flex items-start gap-3">
        <LottieIcon key={a.icon} name={a.icon} size={40} play="once" />
        <div className="space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand">Coach</p>
          <h3 className="text-base font-semibold leading-tight">{a.title}</h3>
        </div>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">{a.message}</p>
      {a.cheer && <p className="text-sm font-medium text-success">{a.cheer}</p>}
      <ol className="list-decimal space-y-1 pl-5 text-sm">
        {a.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={practise} className="gap-1.5" data-coach="practise">
          <Play className="size-3.5" /> Practise “{a.word}” slowly
        </Button>
        <span className="text-xs text-muted-foreground">The aim is to be understood, not to lose your accent.</span>
      </div>
    </section>
  );
}
