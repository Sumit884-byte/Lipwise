// Practice words, their pronunciations (espeak IPA, as the phoneme model writes them)
// and the rules for which sound is being practised and what it gets confused with.
import type { VisemeId } from "./visemes";

/** Sounds practised. "dh" is the voiced th of "then"; "th" is the voiceless th of "think". */
export type Sound = "v" | "w" | "f" | "p" | "th" | "s" | "dh" | "d" | "l" | "r" | "sh";

/** Lip sounds are judged by sound and lips; tongue sounds by sound only (the camera can't see the tongue). */
export type Kind = "lips" | "tongue";

export interface WordInfo {
  word: string;
  pron: string; // space-separated phonemes from the model's vocabulary
  partner: string; // the minimal-pair word you get if the target sound goes wrong
  sound: Sound; // the sound being practised (always the first sound here)
  partnerSound: Sound;
  kind: Kind;
}

const PAIRS: [string, string, string, string, Sound, Sound, Kind][] = [
  ["vine", "v aɪ n", "wine", "w aɪ n", "v", "w", "lips"],
  ["vest", "v ɛ s t", "west", "w ɛ s t", "v", "w", "lips"],
  ["fan", "f æ n", "pan", "p æ n", "f", "p", "lips"],
  ["fig", "f ɪ ɡ", "pig", "p ɪ ɡ", "f", "p", "lips"],
  ["fool", "f uː l", "pool", "p uː l", "f", "p", "lips"],
  ["think", "θ ɪ ŋ k", "sink", "s ɪ ŋ k", "th", "s", "tongue"],
  ["then", "ð ɛ n", "den", "d ɛ n", "dh", "d", "tongue"],
  ["light", "l aɪ t", "right", "ɹ aɪ t", "l", "r", "tongue"],
  ["sip", "s ɪ p", "ship", "ʃ ɪ p", "s", "sh", "tongue"],
];

export const LEXICON: Record<string, WordInfo> = {};
for (const [a, pa, b, pb, sa, sb, kind] of PAIRS) {
  LEXICON[a] = { word: a, pron: pa, partner: b, sound: sa, partnerSound: sb, kind };
  LEXICON[b] = { word: b, pron: pb, partner: a, sound: sb, partnerSound: sa, kind };
}

/** Word chips, grouped by what does the work. */
export const GROUPS: { kind: Kind; label: string; pairs: [string, string][] }[] = [
  { kind: "lips", label: "Lips", pairs: PAIRS.filter((p) => p[6] === "lips").map((p) => [p[0], p[2]]) },
  { kind: "tongue", label: "Tongue", pairs: PAIRS.filter((p) => p[6] === "tongue").map((p) => [p[0], p[2]]) },
];

/** Every sound, in the order the coach introduces them. */
export const SOUNDS: Sound[] = ["v", "w", "f", "p", "th", "s", "dh", "d", "l", "r", "sh"];

/** How a sound is written for the learner. */
export const SOUND_LABEL: Record<Sound, string> = { v: "v", w: "w", f: "f", p: "p", th: "th", s: "s", dh: "voiced th", d: "d", l: "l", r: "r", sh: "sh" };

/** The mouth shape each practised sound needs. */
export const SOUND_VISEME: Record<Sound, VisemeId> = { v: "FF", f: "FF", w: "W", p: "PP", th: "TH", dh: "TH", s: "SS", d: "DD", l: "LL", r: "RR", sh: "SH" };

export const LIP_TIP: Record<"v" | "w" | "f" | "p", string> = {
  v: "rest your upper teeth lightly on your lower lip, and keep your lips relaxed, not rounded.",
  f: "rest your upper teeth lightly on your lower lip, then blow air out between them.",
  w: "push your lips forward into a small circle, and keep your teeth off your lower lip.",
  p: "press both lips together, then pop them open.",
};

/** Where the tongue goes, for the tongue sounds. Completes "For “th”, …". */
export const TONGUE_TIP: Record<"th" | "dh" | "s" | "d" | "l" | "r" | "sh", string> = {
  th: "put the tip of your tongue lightly between your top and bottom teeth, and blow air out over it, with no voice.",
  dh: "put the tip of your tongue lightly between your teeth, and let your voice buzz while the air flows over it.",
  s: "keep the tip of your tongue just behind your top teeth, close to the ridge but not touching, and push air through the narrow gap.",
  d: "press the tip of your tongue on the ridge just behind your top teeth, then let it go.",
  l: "press the tip of your tongue on the ridge just behind your top teeth and keep it there, while your voice flows out around the sides.",
  r: "curl the tip of your tongue up and back so it doesn't touch the roof of your mouth, and round your lips a little.",
  sh: "pull your tongue back a little from where it is for s, raise the middle of it, and push your lips forward.",
};

/** How to make each sound: lips or tongue, whichever does the work. */
export const HOW: Record<Sound, string> = { ...LIP_TIP, ...TONGUE_TIP };

export const SOUND_TIP: Record<Sound, string> = {
  v: "Let your voice buzz while your teeth touch your lip: “vvv”.",
  w: "Start with your lips rounded like “oo”, then open into the vowel: “oo-ine”.",
  f: "Blow a steady stream of air between your teeth and lip: “fff”.",
  p: "Build a little air behind closed lips, then let it go with a small puff.",
  th: "Hold the tongue between your teeth and blow a soft “thhh” before the vowel.",
  dh: "Hold the tongue between your teeth and hum through it, “ðððen”, without stopping the air.",
  s: "Keep your teeth almost closed and make a thin, sharp hiss: “sss”.",
  d: "Tap the ridge behind your top teeth quickly with the tip of your tongue: “d-d-d”.",
  l: "Hold “lll” with your tongue on the ridge before you say the vowel.",
  r: "Start from “errr” with your tongue curled back, then open into the vowel.",
  sh: "Make a soft, wide hush, like asking someone to be quiet: “shhh”.",
};

/**
 * The fix when the partner sound was heard instead of the target, keyed `target>partner`:
 * what the tongue probably did, and what to change.
 */
export const TONGUE_FIX: Record<string, string> = {
  "th>s": "Your tongue stayed behind your teeth, which makes an “s”. Bring the tip forward so it peeks out between your teeth.",
  "s>th": "Your tongue came out between your teeth, which makes a “th”. Keep the tip behind your top teeth.",
  "dh>d": "Your tongue tip pressed on the ridge and stopped the air, which makes a “d”. Rest it between your teeth instead and keep the voice flowing.",
  "d>dh": "Your tongue went between your teeth, which makes a “th”. For “d”, tap the ridge just behind your top teeth.",
  "l>r": "Your tongue tip didn't touch the roof of your mouth, which makes an “r”. Press it on the ridge just behind your top teeth.",
  "r>l": "Your tongue tip touched the roof of your mouth, which makes an “l”. Curl it back without touching anything, and round your lips a little.",
  "s>sh": "Your tongue was pulled back, which makes a “sh”. Move the tip forward, just behind your top teeth, and relax your lips.",
  "sh>s": "Your tongue was too far forward, which makes an “s”. Pull it back a little, raise the middle, and push your lips forward.",
};

/** What the lips did, in words, for each shape we can recognise. */
export const SHAPE_DESC: Record<"FF" | "W" | "PP", string> = {
  FF: "your upper teeth touched your lower lip",
  W: "your lips rounded forward",
  PP: "your lips closed fully",
};
