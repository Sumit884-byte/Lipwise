// The practice coach: reads the attempt history (kept on this device) and turns it into one
// piece of advice — what pattern it sees, what to practise next, and how. Pure function, no model.
import type { IconName } from "@/components/lottie-icon";
import { LEXICON, SOUNDS, SOUND_LABEL, type Sound } from "./lexicon";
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

const ORDER: Sound[] = SOUNDS;
const FIRST_WORD: Record<Sound, string> = { v: "vine", w: "wine", f: "fan", p: "pan", th: "think", s: "sip", dh: "then", d: "den", l: "light", r: "right", sh: "ship" };

/** What a miss on each sound usually means, and the fix. */
const MIX: Record<Sound, string> = {
  v: "Your v is turning into a w. Many languages, Hindi among them, don't separate these two sounds, so this is one of the most common mix-ups. The fix is in the lips: upper teeth on the lower lip, lips relaxed, and let it buzz.",
  w: "Your w is turning into a v, so your teeth are probably touching your lip. Start it like “oo” and keep your teeth out of the way.",
  f: "Your f is closing into a p. Leave a small gap between teeth and lip so the air can hiss: “fff”.",
  p: "Your p is leaking air like an f. Press both lips fully together first, then pop them open.",
  th: "Your th is coming out as an s. In many languages, Hindi, Japanese and Arabic among them, this sound doesn't exist, so the tongue stays behind the teeth. Let the tip peek out between your teeth and blow.",
  dh: "Your voiced th is coming out as a d: the tongue taps the ridge and stops the air. Rest the tip between your teeth instead, and keep humming through it.",
  s: "Your s is drifting into another sound. Keep the tip of your tongue just behind your top teeth, not between them and not pulled back, and hiss through a narrow gap.",
  d: "Your d is turning into a th, so your tongue is going between your teeth. Tap the ridge just behind your top teeth instead.",
  l: "Your l is turning into an r: the tip of your tongue isn't reaching the roof of your mouth. Press it on the ridge behind your top teeth and hold it there.",
  r: "Your r is turning into an l, so your tongue tip is touching the roof of your mouth. Curl it back so it touches nothing, and round your lips a little. Japanese and Korean speakers often find this pair the hardest.",
  sh: "Your sh is coming out as an s: your tongue is too far forward. Pull it back a little and push your lips forward, like asking someone to be quiet.",
};
const EXTRA: Partial<Record<Sound, string>> = {
  w: "Trick: say “oo-ine”, faster and faster, until it becomes “wine”.",
  v: "Trick: hold “vvv” for two seconds before the vowel, then shorten it.",
  th: "Trick: in a mirror, check you can see the tip of your tongue as you say “thhh”.",
  dh: "Trick: hum “ððð” with your tongue between your teeth until you feel it tickle, then add “en”.",
  r: "Trick: say “errr” and hold it, then slide into the word without letting the tip touch anything.",
  l: "Trick: say “la-la-la” and feel the tip tap the ridge each time.",
  sh: "Trick: go from “sss” to “shhh” in one breath and feel your tongue slide back.",
};

const q = (s: string) => `“${s}”`;

function stats(all: Attempt[], s: Sound) {
  const decided = all.filter((a) => a.sound === s && a.verdict !== "unsure").slice(-10);
  const ok = decided.filter((a) => a.verdict === "right").length;
  return { decided, ok, n: decided.length, acc: decided.length ? ok / decided.length : 0 };
}

function drill(word: string): string[] {
  const info = LEXICON[word];
  const tongue = info.kind === "tongue";
  const steps = [
    tongue ? `Watch ${q(word)} at slow speed and follow the tongue in the side view.` : `Watch ${q(word)} at slow speed and copy the shape.`,
    `Say ${q(word)}, ${q(info.partner)}, ${q(word)}, ${q(info.partner)} slowly, and feel the change in your ${tongue ? "tongue" : "lips"}.`,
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
      mood: "stuck", icon: "turtle", title: `Let's slow down on ${SOUND_LABEL[last.sound]}`,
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
    const names = tried.map((x) => SOUND_LABEL[x.s]).join(", ");
    return next
      ? { mood: "solid", icon: "trophy", title: `${names} ${tried.length > 1 ? "are" : "is"} solid`,
          message: `You get ${names} right at least 8 times in 10. Time for a new sound: ${SOUND_LABEL[next]}.`,
          steps: drill(FIRST_WORD[next]), cheer, word: FIRST_WORD[next] }
      : { mood: "solid", icon: "trophy", title: "Every sound is solid",
          message: "You get every sound right at least 8 times in 10. Now mix them up: pick words at random, or try the phrases.",
          steps: ["Try each word once, in a random order.", "Say a whole phrase from the Phrases tab, watching your lips."], cheer, word: last.word };
  }

  const s = weakest.s, name = SOUND_LABEL[s];
  const word = [...all].reverse().find((a) => a.sound === s)?.word ?? FIRST_WORD[s];
  const hasMiss = weakest.decided.some((a) => a.verdict === "wrong");
  // Trend over the last 10 decided tries on this sound: second half vs first half.
  let improving = false, trend = "";
  if (weakest.n >= 6) {
    const h = Math.floor(weakest.n / 2);
    const a = weakest.decided.slice(0, h).filter((x) => x.verdict === "right").length;
    const b = weakest.decided.slice(-h).filter((x) => x.verdict === "right").length;
    if (b > a) { improving = true; trend = `Your ${name} went from ${a}/${h} to ${b}/${h} right.`; }
  }
  return {
    mood: improving ? "improving" : "focus",
    icon: improving ? "rocket" : "target",
    title: improving ? `${name} is getting better` : `Next focus: ${name}`,
    message: `${weakest.ok} of your last ${weakest.n} ${name} tries ${weakest.ok === 1 ? "was" : "were"} right. ${hasMiss ? MIX[s] : "Keep practising until it feels automatic."}`,
    steps: drill(word),
    cheer: trend || cheer,
    word,
  };
}
