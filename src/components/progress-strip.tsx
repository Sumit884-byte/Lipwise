import { Check, HelpCircle, X } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LottieIcon } from "@/components/lottie-icon";
import { useEngine } from "@/hooks/use-engine";
import type { Sound } from "@/lexicon";
import { cn } from "@/lib/utils";

const LABEL = { right: "right", wrong: "not quite", unsure: "not sure" } as const;

export function ProgressStrip() {
  const all = useEngine((s) => s.attempts);
  if (!all.length)
    return (
      <div className="flex items-center gap-3 rounded-xl bg-muted/40 p-3 text-sm text-muted-foreground">
        <LottieIcon name="sparkles" size={28} play="auto" /> Your attempts will show up here.
      </div>
    );
  let streak = 0;
  for (let i = all.length - 1; i >= 0 && all[i].verdict === "right"; i--) streak++;
  const sounds: Sound[] = ["v", "w", "f", "p"];
  return (
    <div className="space-y-3">
      {streak >= 2 && (
        <div className="flex items-center gap-2 text-sm font-medium">
          <LottieIcon name="fire" size={26} play="auto" /> {streak} right in a row
        </div>
      )}
      <div className="flex flex-wrap gap-1.5">
        {all.slice(-24).map((a, i) => (
          <Tooltip key={i}>
            <TooltipTrigger asChild>
              <span
                className={cn(
                  "inline-flex h-11 w-12 flex-col items-center justify-center rounded-md border-b-[3px] bg-muted text-xs",
                  a.verdict === "right" && "border-success text-success",
                  a.verdict === "wrong" && "border-destructive text-destructive",
                  a.verdict === "unsure" && "border-muted-foreground text-muted-foreground",
                )}
              >
                {a.verdict === "right" ? <Check className="size-4" /> : a.verdict === "wrong" ? <X className="size-4" /> : <HelpCircle className="size-4" />}
                <small className="text-[10px] text-muted-foreground">{a.word}</small>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {a.word}: {LABEL[a.verdict]}
              {a.match != null && ` · lip match ${Math.round(a.match * 100)}%`}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        {sounds.map((s) => {
          const last = all.filter((a) => a.sound === s && a.verdict !== "unsure").slice(-10);
          if (!last.length) return null;
          const ok = last.filter((a) => a.verdict === "right").length;
          return (
            <span key={s} className="flex items-center gap-1.5">
              {last.length >= 5 && ok / last.length >= 0.8 && <LottieIcon name="trophy" size={20} />}
              <strong>{s}</strong> {ok}/{last.length} right <span className="text-muted-foreground">(last {last.length})</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
