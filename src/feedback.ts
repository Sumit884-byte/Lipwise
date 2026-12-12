// Turn the sound judgement and the lip judgement into one verdict and plain sentences.
import type { AudioJudgement } from "./asr";
import { LEXICON, LIP_TIP, SHAPE_DESC, SOUND_TIP, SOUND_VISEME } from "./lexicon";
import type { ShapeResult } from "./lipmatch";

export type Verdict = "right" | "wrong" | "unsure";

export interface Feedback {
  verdict: Verdict;
  basis: string; // what the verdict rests on, shown to the user
  headline: string;
  detail: string;
  replay: boolean; // replay the target sound in slow motion
}

export interface LipsInput {
  status: "ok" | "no-face" | "uncalibrated" | "off";
  shape: ShapeResult | null;
}

const q = (s: string) => `“${s}”`;

export function decide(word: string, audio: AudioJudgement | null, lips: LipsInput, voiceFound: boolean): Feedback {
  const info = LEXICON[word];
  const s = info.sound, ps = info.partnerSound;
  const lipShape = lips.status === "ok" ? lips.shape?.shape ?? "unclear" : "unclear";
  const sawPartner = SHAPE_DESC[SOUND_VISEME[ps] as keyof typeof SHAPE_DESC];
  const fixLips = `${cap(sawPartner)}, which makes a ${q(ps)}. For ${q(s)}, ${LIP_TIP[s]}`;
  const basisBoth = lips.status === "ok" ? "sound and lips" : "sound only";

  if (!voiceFound) {
    return { verdict: "unsure", basis: "", headline: "I didn't hear you.", detail: "Speak a little louder, or move closer to the microphone, and say the word when the cue turns green.", replay: false };
  }

  if (audio && audio.heard === "target") {
    if (lipShape === "partner") {
      return { verdict: "right", basis: basisBoth, headline: `Sounded right: ${q(word)}.`, detail: `But ${sawPartner}. ${cap(LIP_TIP[s])}`, replay: true };
    }
    return { verdict: "right", basis: basisBoth, headline: `Clear ${q(s)}. That was ${q(word)}.`, detail: lipShape === "target" ? "Your lips made the right shape too." : "", replay: false };
  }

  if (audio && audio.heard === "partner") {
    const detail =
      lipShape === "partner" ? fixLips
      : lipShape === "target" ? `Your lips looked right, but it sounded like ${q(info.partner)}. ${SOUND_TIP[s]}`
      : `For ${q(s)}, ${LIP_TIP[s]}`;
    return { verdict: "wrong", basis: basisBoth, headline: `That sounded like ${q(info.partner)}.`, detail, replay: true };
  }

  // The sound was unclear (or the speech model isn't available): fall back to the lips.
  const why = !audio ? "The speech model isn't ready yet, so this is judged from your lips only." : audio.offWord ? `That didn't sound much like ${q(word)} or ${q(info.partner)}.` : "I couldn't tell from the sound alone.";
  // Without the sound, the lips alone decide only on strong evidence; a weak shape is "not sure".
  const clear = lips.status === "ok" && !!lips.shape?.clear;
  if (lipShape === "target" && clear) return { verdict: "right", basis: "lips only", headline: `Your lips made a clear ${q(s)} shape.`, detail: why, replay: false };
  if (lipShape === "partner" && clear) return { verdict: "wrong", basis: "lips only", headline: `Your lips made a ${q(ps)} shape.`, detail: `${why} ${fixLips}`, replay: true };
  if (lipShape !== "unclear")
    return { verdict: "unsure", basis: "", headline: "Not sure. Try again?", detail: `${why} Your lips moved a little toward ${q(lipShape === "target" ? s : ps)}, but not clearly enough to judge without the sound. Say it out loud, a little slower.`, replay: false };
  const lipsWhy =
    lips.status === "no-face" ? "I couldn't see your face clearly either." : lips.status === "uncalibrated" ? "Calibrate the camera so your lips can be checked too." : "Your lip shape wasn't clear either.";
  return { verdict: "unsure", basis: "", headline: "Not sure. Try again?", detail: `${why} ${lipsWhy} Say it a little slower and clearer.`, replay: false };
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
