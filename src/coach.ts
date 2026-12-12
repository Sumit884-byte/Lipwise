// The practice coach: reads the attempt history (kept on this device) and turns it into one
// piece of advice — what pattern it sees, what to practise next, and how. Pure function, no model.
import type { IconName } from "@/components/lottie-icon";
import { LEXICON, type Sound } from "./lexicon";
import type { Attempt } from "./progress";

export type Mood = "start" | "unclear" | "stuck" | "focus" | "improving" | "solid";

export interface Advice {
  mood: Mood;
  icon: IconName;
  title: string;
  /** What the coach noticed. */
  message: string;
  /** Short practice plan, in order. */
  steps: string[];
  /** Encouragement drawn from the history, if any. */
  cheer?: string;
  /** Word the "practise" button opens. */
  word: string;
}

const ORDER: Sound[] = ["v", "w", "f", "p"];
const FIRST_WORD: Record<Sound, string> = { v: "vine", w: "wine", f: "fan", p: "pan" };

/** What a miss on each sound usually means, and the fix. */
const MIX: Record<Sound, string> = {
  v: "Your v is turning into a w. Many languages, Hindi among them, don't separate these two sounds, so this is one of the most common mix-ups. The fix is in the lips: upper teeth on the lower lip, lips relaxed, and let it buzz.",
  w: "Your w is turning into a v, so your teeth are probably touching your lip. Start it like “oo” and keep your teeth out of the way.",
  f: "Your f is closing into a p. Leave a small gap between teeth and lip so the air can hiss: “fff”.",
  p: "Your p is leaking air like an f. Press both lips fully together first, then pop them open.",
};
const EXTRA: Partial<Record<Sound, string>> = {
  w: "Trick: say “oo-ine”, faster and faster, until it becomes “wine”.",
  v: "Trick: hold “vvv” for two seconds before the vowel, then shorten it.",
};

const q = (s: string) => `“${s}”`;

function stats(all: Attempt[], s: Sound) {
  const decided = all.filter((a) => a.sound === s && a.verdict !== "unsure").slice(-10);
  const ok = decided.filter((a) => a.verdict === "right").length;
  return { decided, ok, n: decided.length, acc: decided.length ? ok / decided.length : 0 };
}

function drill(word: string): string[] {
  const info = LEXICON[word];
  const steps = [
    `Watch ${q(word)} at slow speed and copy the shape.`,
    `Say ${q(word)}, ${q(info.partner)}, ${q(word)}, ${q(info.partner)} slowly, and feel the change in your lips.`,
    `Press Try it on ${q(word)} three times.`,
  ];
  const extra = EXTRA[info.sound];
  if (extra) steps.splice(2, 0, extra);
  return steps;
}

export function coach(all: Attempt[]): Advice {
  if (!all.length)
    return {
      mood: "start", icon: "wave", title: "Let's start with v",
      message: "Watch the teacher once in slow motion, then press Try it. After a few tries I'll tell you what to work on.",
      steps: drill("vine"), word: "vine",
    };

  const last = all[all.length - 1];
  let streak = 0;
  for (let i = all.length - 1; i >= 0 && all[i].verdict === "right"; i--) streak++;
  const cheer =
    streak >= 3 ? `${streak} right in a row. Keep going.` :
    last.verdict === "right" ? "Your last try was right. Remember how that felt and repeat it." :
    undefined;

  // Mostly "not sure": the problem is the recording, not the mouth.
  const recent = all.slice(-6);
  if (recent.length >= 3 && recent.filter((a) => a.verdict === "unsure").length / recent.length >= 0.5)
    return {
      mood: "unclear", icon: "ear", title: "I couldn't hear you clearly",
      message: "Most of your last tries couldn't be judged. That's about the recording, not your pronunciation.",
      steps: ["Find a quieter spot, or move closer to the microphone.", "Wait for the cue to turn green, then say just the word, once.", "Say it a little slower than feels natural."],
      cheer, word: last.word,
    };

  // Three misses in a row on one sound: slow everything down.
  const tail = all.slice(-3);
  if (tail.length === 3 && tail.every((a) => a.verdict === "wrong" && a.sound === last.sound))
    return {
      mood: "stuck", icon: "turtle", title: `Let's slow down on ${last.sound}`,
      message: `Three misses in a row is normal here: it means you're working on the hard one. ${MIX[last.sound]}`,
      steps: drill(last.word), word: last.word,
    };

  // Pick the weakest sound that has been practised.
  const tried = ORDER.map((s) => ({ s, ...stats(all, s) })).filter((x) => x.n > 0);
  if (!tried.length)
    return { mood: "unclear", icon: "ear", title: "Keep going", message: "None of your tries could be judged yet.", steps: drill(last.word), cheer, word: last.word };
  const weakest = [...tried].sort((a, b) => a.acc - b.acc || b.n - a.n)[0];

  if (weakest.acc >= 0.8 && tried.every((x) => x.n >= 5)) {
    const next = ORDER.find((s) => stats(all, s).n < 5);
    const names = tried.map((x) => x.s).join(" and ");
    return next
      ? { mood: "solid", icon: "trophy", title: `${names} ${tried.length > 1 ? "are" : "is"} solid`,
          message: `You get ${names} right at least 8 times in 10. Time for a new sound: ${next}.`,
          steps: drill(FIRST_WORD[next]), cheer, word: FIRST_WORD[next] }
      : { mood: "solid", icon: "trophy", title: "All four sounds are solid",
          message: "You get v, w, f and p right at least 8 times in 10. Now mix them up: pick words at random, or try the phrases.",
          steps: ["Try each word once, in a random order.", "Say a whole phrase from the Phrases tab, watching your lips."], cheer, word: last.word };
  }

  const s = weakest.s;
  const word = [...all].reverse().find((a) => a.sound === s)?.word ?? FIRST_WORD[s];
  const hasMiss = weakest.decided.some((a) => a.verdict === "wrong");
  // Trend over the last 10 decided tries on this sound: second half vs first half.
  let improving = false, trend = "";
  if (weakest.n >= 6) {
    const h = Math.floor(weakest.n / 2);
    const a = weakest.decided.slice(0, h).filter((x) => x.verdict === "right").length;
    const b = weakest.decided.slice(-h).filter((x) => x.verdict === "right").length;
    if (b > a) { improving = true; trend = `Your ${s} went from ${a}/${h} to ${b}/${h} right.`; }
  }
  return {
    mood: improving ? "improving" : "focus",
    icon: improving ? "rocket" : "target",
    title: improving ? `${s} is getting better` : `Next focus: ${s}`,
    message: `${weakest.ok} of your last ${weakest.n} ${s} tries ${weakest.ok === 1 ? "was" : "were"} right. ${hasMiss ? MIX[s] : "Keep practising until it feels automatic."}`,
    steps: drill(word),
    cheer: trend || cheer,
    word,
  };
}
