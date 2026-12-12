// Everyday phrases and the gesture that commonly goes with each one in different cultures.
// These are common patterns, not rules: gestures vary by region, age, setting and person.

export type CultureId = "india" | "usuk" | "japan" | "arab";

export const CULTURES: { id: CultureId; label: string; voice: string }[] = [
  { id: "india", label: "India", voice: "en-IN" },
  { id: "usuk", label: "USA / UK", voice: "en-US" },
  { id: "japan", label: "Japan", voice: "en-US" },
  { id: "arab", label: "Middle East / Arab", voice: "en-US" },
];

export interface NativeWord {
  text: string; // in the local script
  roman: string; // how to read it in Latin letters
  female?: { text: string; roman: string }; // when the form changes with the speaker's gender
}

export interface PhraseGesture {
  gestures: string[]; // played one after another
  note: string;
  native?: NativeWord; // the same phrase in the local language
}

/** Languages of the native words, and what the voice can't do perfectly. */
export const NATIVE_LANG: Partial<Record<CultureId, { name: string; caveat?: string }>> = {
  india: { name: "Hindi" },
  japan: { name: "Japanese", caveat: "Pitch accent is approximate." },
  arab: { name: "Arabic", caveat: "The voice can't make the Arabic ħ and ʕ sounds, so “Marhaba”, “Na'am” and “Ta'āl” are close, not exact." },
};

export const PHRASES: { id: string; text: string; by: Record<CultureId, PhraseGesture> }[] = [
  {
    id: "hello",
    text: "Hello!",
    by: {
      india: { gestures: ["namaste"], note: "Namaste: palms pressed together at the chest with a slight bow of the head. Common in greetings, especially with elders. A handshake is also common in business.", native: { text: "नमस्ते", roman: "Namaste" } },
      usuk: { gestures: ["wave"], note: "A wave with an open hand. Up close, a handshake or a nod is common too; in the UK greetings are often a little more reserved." },
      japan: { gestures: ["bowLight"], note: "A light bow (about 15°) from the waist, back straight. Handshakes happen in business with foreigners, often with a small bow.", native: { text: "こんにちは", roman: "Konnichiwa" } },
      arab: { gestures: ["handOnHeart"], note: "Right hand on the heart with a slight nod, often with “as-salamu alaykum”. Many people only shake hands with the same gender; hand on heart is a polite alternative.", native: { text: "مرحبا", roman: "Marhaba" } },
    },
  },
  {
    id: "thanks",
    text: "Thank you.",
    by: {
      india: { gestures: ["namaste"], note: "A small namaste or a gentle head wobble are both common ways to show thanks.", native: { text: "धन्यवाद", roman: "Dhanyavaad" } },
      usuk: { gestures: ["smallNod"], note: "A smile and a small nod. People rarely add a hand gesture for thanks." },
      japan: { gestures: ["bowMedium"], note: "A medium bow (about 30°). The deeper and longer the bow, the more gratitude it shows.", native: { text: "ありがとうございます", roman: "Arigatō gozaimasu" } },
      arab: { gestures: ["handOnHeart"], note: "Right hand placed on the heart, sometimes with a small bow of the head, shows sincere thanks.", native: { text: "شكرًا", roman: "Shukran" } },
    },
  },
  {
    id: "yes",
    text: "Yes.",
    by: {
      india: { gestures: ["wobble"], note: "The head wobble (a soft side-to-side tilt) often means “yes”, “okay” or “I'm listening”. It can look like “no” to visitors, but it isn't.", native: { text: "हाँ जी", roman: "Hān jī" } },
      usuk: { gestures: ["nod"], note: "Nodding the head up and down." },
      japan: { gestures: ["nod"], note: "Nodding, often while saying “hai”. Frequent small nods also just mean “I'm listening”, not always agreement.", native: { text: "はい", roman: "Hai" } },
      arab: { gestures: ["nod"], note: "A nod, usually a single dip of the head downward.", native: { text: "نعم", roman: "Na'am" } },
    },
  },
  {
    id: "no",
    text: "No.",
    by: {
      india: { gestures: ["shake"], note: "Shaking the head side to side, as in many countries. Don't confuse it with the softer, rolling head wobble, which means yes.", native: { text: "नहीं", roman: "Nahīn" } },
      usuk: { gestures: ["shake"], note: "Shaking the head side to side." },
      japan: { gestures: ["faceWave"], note: "An open hand waved side to side in front of the face, meaning “no” or “not me”. A direct spoken “no” is often softened.", native: { text: "いいえ、違います", roman: "Iie, chigaimasu" } },
      arab: { gestures: ["tiltBackNo"], note: "Tipping the head back with raised eyebrows, often with a “tsk” click, means “no” in many Arab countries (also in Greece and Turkey).", native: { text: "لا", roman: "Lā" } },
    },
  },
  {
    id: "sorry",
    text: "Sorry.",
    by: {
      india: { gestures: ["namaste"], note: "Folded hands (namaste) with a lowered head is a common way to apologise sincerely.", native: { text: "माफ़ कीजिए", roman: "Māf kījiye" } },
      usuk: { gestures: ["handOnHeart"], note: "Often just words and a sorry expression; a hand on the chest makes it feel sincere." },
      japan: { gestures: ["bowDeep"], note: "A deep bow (about 45°), held for a moment. A deeper, longer bow is a stronger apology.", native: { text: "すみません", roman: "Sumimasen" } },
      arab: { gestures: ["handOnHeart"], note: "Hand on the heart with a slight bow of the head.", native: { text: "آسف", roman: "Āsif", female: { text: "آسفة", roman: "Āsfa" } } },
    },
  },
  {
    id: "come",
    text: "Come here, please.",
    by: {
      india: { gestures: ["beckonDown"], note: "Palm facing down, fingers scooping toward you. Curling one finger upward can feel rude.", native: { text: "आइए", roman: "Āiye" } },
      usuk: { gestures: ["beckonUp"], note: "Palm up, curling the fingers (or one index finger) toward you." },
      japan: { gestures: ["beckonDown"], note: "Palm facing down, fingers waving toward you. Palm-up beckoning is used for animals and can feel rude.", native: { text: "こちらへどうぞ", roman: "Kochira e dōzo" } },
      arab: { gestures: ["beckonDown"], note: "Palm down, fingers scooping toward you. Curling one finger upward is considered rude.", native: { text: "تعال", roman: "Ta'āl" } },
    },
  },
  {
    id: "great",
    text: "Great job!",
    by: {
      india: { gestures: ["thumbsUp"], note: "Thumbs up is widely understood and friendly, especially among younger people.", native: { text: "बहुत बढ़िया", roman: "Bahut baṛhiyā" } },
      usuk: { gestures: ["thumbsUp"], note: "Thumbs up means “good” or “well done”." },
      japan: { gestures: ["smallNod"], note: "A smile and nod, or words of praise. Thumbs up is understood but less common than in the US.", native: { text: "すごいですね", roman: "Sugoi desu ne" } },
      arab: { gestures: ["handOnHeart"], note: "Praise in words, often with hand on heart. Thumbs up can be offensive in some places (it is in parts of Iran and Iraq), so avoid it unless you know it's fine.", native: { text: "ممتاز", roman: "Mumtāz" } },
    },
  },
];
