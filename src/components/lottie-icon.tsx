import { LottieLight as Lottie, type LottieHandle } from "lottie-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

// Animated Noto emoji (Google, CC BY 4.0), served from public/lottie and fetched on first use.
// LottieLight has no expression engine (no eval); the bundled files have their expressions removed.
export type IconName =
  | "lips" | "wave" | "pray" | "thumbsUp" | "clap" | "party" | "partyFace" | "thinking" | "check" | "cross" | "fire"
  | "turtle" | "speaking" | "eyes" | "ear" | "camera" | "globe" | "heart" | "smile" | "wow" | "glowingStar"
  | "hourglass" | "hundred" | "brain" | "target" | "grin" | "confused" | "neutral" | "sparkles"
  | "speech" | "trophy" | "kissing" | "kissingSmile" | "zipper" | "pleading" | "palmUp" | "blossom" | "muscle"
  | "rocket" | "bulb" | "starStruck" | "salute";

const cache = new Map<string, Promise<object>>();
const load = (name: string) => {
  if (!cache.has(name)) cache.set(name, fetch(`${import.meta.env.BASE_URL}lottie/${name}.json`).then((r) => r.json()));
  return cache.get(name)!;
};
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

interface Props {
  name: IconName;
  size?: number;
  /** auto: loop · hover: play once on mount, again whenever the parent button is hovered · once: play once on mount */
  play?: "auto" | "hover" | "once";
  className?: string;
}

export function LottieIcon({ name, size = 24, play = "hover", className }: Props) {
  const [data, setData] = useState<object | null>(null);
  const ref = useRef<LottieHandle>(null);
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let live = true;
    load(name).then((d) => live && setData(d)).catch(() => {});
    return () => void (live = false);
  }, [name]);

  // Hover mode: the whole button reacts, not just the icon.
  useEffect(() => {
    if (play !== "hover" || !data || reducedMotion()) return;
    const target = box.current?.closest("button, a, [data-lottie-hover]") ?? box.current;
    if (!target) return;
    // Replay from the start on hover; let it finish (it rests on its last frame, a whole emoji).
    const on = () => (ref.current?.stop(), ref.current?.play());
    target.addEventListener("pointerenter", on);
    return () => target.removeEventListener("pointerenter", on);
  }, [play, data]);

  const still = reducedMotion();
  return (
    <span ref={box} aria-hidden className={cn("inline-block shrink-0", className)} style={{ width: size, height: size }}>
      {data && (
        <Lottie
          lottieRef={ref}
          src={data}
          loop={play === "auto"}
          autoplay={!still}
          style={{ width: size, height: size }}
          rendererSettings={{ preserveAspectRatio: "xMidYMid meet" }}
        />
      )}
    </span>
  );
}
