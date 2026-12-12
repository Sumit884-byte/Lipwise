// Practice words, their pronunciations (espeak IPA, as the phoneme model writes them)
// and the rules for which sound is being practised and what it gets confused with.
import type { VisemeId } from "./visemes";

export type Sound = "v" | "w" | "f" | "p";

export interface WordInfo {
  word: string;
  pron: string; // space-separated phonemes from the model's vocabulary
  partner: string; // the minimal-pair word you get if the target sound goes wrong
  sound: Sound; // the sound being practised (always the first sound here)
  partnerSound: Sound;
}

const PAIRS: [string, string, string, string, Sound, Sound][] = [
  ["vine", "v aɪ n", "wine", "w aɪ n", "v", "w"],
  ["vest", "v ɛ s t", "west", "w ɛ s t", "v", "w"],
  ["fan", "f æ n", "pan", "p æ n", "f", "p"],
  ["fig", "f ɪ ɡ", "pig", "p ɪ ɡ", "f", "p"],
  ["fool", "f uː l", "pool", "p uː l", "f", "p"],
];

export const LEXICON: Record<string, WordInfo> = {};
for (const [a, pa, b, pb, sa, sb] of PAIRS) {
  LEXICON[a] = { word: a, pron: pa, partner: b, sound: sa, partnerSound: sb };
  LEXICON[b] = { word: b, pron: pb, partner: a, sound: sb, partnerSound: sa };
}

/** The mouth shape each practised sound needs. */
export const SOUND_VISEME: Record<Sound, VisemeId> = { v: "FF", f: "FF", w: "W", p: "PP" };

export const LIP_TIP: Record<Sound, string> = {
  v: "rest your upper teeth lightly on your lower lip, and keep your lips relaxed, not rounded.",
  f: "rest your upper teeth lightly on your lower lip, then blow air out between them.",
  w: "push your lips forward into a small circle, and keep your teeth off your lower lip.",
  p: "press both lips together, then pop them open.",
};

export const SOUND_TIP: Record<Sound, string> = {
  v: "Let your voice buzz while your teeth touch your lip: “vvv”.",
  w: "Start with your lips rounded like “oo”, then open into the vowel: “oo-ine”.",
  f: "Blow a steady stream of air between your teeth and lip: “fff”.",
  p: "Build a little air behind closed lips, then let it go with a small puff.",
};

/** What the lips did, in words, for each shape we can recognise. */
export const SHAPE_DESC: Record<"FF" | "W" | "PP", string> = {
  FF: "your upper teeth touched your lower lip",
  W: "your lips rounded forward",
  PP: "your lips closed fully",
};
