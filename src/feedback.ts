// Turn the sound judgement and the lip judgement into one verdict and plain sentences.
import type { AudioJudgement } from "./asr";
import { HOW, LEXICON, LIP_TIP, SHAPE_DESC, SOUND_LABEL, SOUND_TIP, SOUND_VISEME, TONGUE_FIX, type WordInfo } from "./lexicon";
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
  if (!voiceFound) {
    return { verdict: "unsure", basis: "", headline: "I didn't hear you.", detail: "Speak a little louder, or move closer to the microphone, and say the word when the cue turns green.", replay: false };
  }
  if (info.kind === "tongue") return decideTongue(info, audio);
  const s = info.sound as keyof typeof LIP_TIP, ps = info.partnerSound as keyof typeof LIP_TIP;
  const lipShape = lips.status === "ok" ? lips.shape?.shape ?? "unclear" : "unclear";
  const sawPartner = SHAPE_DESC[SOUND_VISEME[ps] as keyof typeof SHAPE_DESC];
  const fixLips = `${cap(sawPartner)}, which makes a ${q(ps)}. For ${q(s)}, ${LIP_TIP[s]}`;
  const basisBoth = lips.status === "ok" ? "sound and lips" : "sound only";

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

/**
 * Tongue sounds: the camera can't see the tongue, so only the sound decides. A miss gets the fix
 * for that particular mix-up (e.g. th heard as s: the tongue stayed behind the teeth).
 */
function decideTongue(info: WordInfo, audio: AudioJudgement | null): Feedback {
  const s = info.sound, S = q(SOUND_LABEL[s]);
  const how = `For ${S}, ${HOW[s]}`;
  if (audio && audio.heard === "target")
    return { verdict: "right", basis: "sound only", headline: `Clear ${S}. That was ${q(info.word)}.`, detail: "That's where your tongue should be. Do it a few more times so it sticks.", replay: false };
  if (audio && audio.heard === "partner")
    return {
      verdict: "wrong", basis: "sound only", headline: `That sounded like ${q(info.partner)}.`,
      detail: `${TONGUE_FIX[`${s}>${info.partnerSound}`] ?? how} ${SOUND_TIP[s]}`, replay: true,
    };
  const why = !audio
    ? "The speech model isn't ready yet, and tongue sounds can only be judged by sound."
    : audio.offWord ? `That didn't sound much like ${q(info.word)} or ${q(info.partner)}.` : "I couldn't tell from the sound.";
  return { verdict: "unsure", basis: "", headline: "Not sure. Try again?", detail: `${why} ${how} Watch the side view, then say it a little slower.`, replay: false };
}

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
