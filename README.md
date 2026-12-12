# Lipwise

Practise English sounds that differ mainly in what your lips do (v/w, f/p) or where your tongue
goes (th/s, th/d, l/r, s/sh) by watching an avatar, with a side view of the inside of the mouth,
and seeing your own mouth tracked live. Everything runs in the browser: the face model and its
runtime are served from this app, and no video or audio is uploaded.

## Code layout

- `src/engine.ts`: everything the practice page does, without UI (avatars, playback, voices,
  camera, calibration, judging). React components subscribe to its state.
- `src/components/`: the UI (shadcn/ui in `components/ui`, plus the Watch and You panels, result
  card, progress strip and `LottieIcon`).
- `src/visemes.ts`, `asr.ts`, `lipmatch.ts`, `feedback.ts`: mouth shapes (lips and tongue) and
  judging, unchanged by the UI. `src/lexicon.ts` holds the word pairs and the lip and tongue tips.
- `src/sideview.ts`: the side view (cut-away) of the mouth that shows the tongue. Its shapes come
  from a pure function, so they can be rendered and checked outside the browser.
- `src/coach.ts`: the practice coach, a pure function from attempt history to advice.

## Run

```sh
npm install      # also downloads the models into public/ (about 500 MB, once)
npm run dev      # open http://localhost:5173 in Chrome
```

The camera only works on `https://` or `localhost`.

## Live site

**https://lipwise.vercel.app** (Vercel, free plan). Deploy a new version with:

```sh
node scripts/build-vercel.mjs        # builds dist/ for hosting (about 84 MB)
vercel deploy dist --prod --project lipwise
```

The hosted build differs from `npm run dev` in one way: Vercel's free plan caps a deployment at
100 MB, so the 490 MB speech model is not uploaded. The browser downloads it from Hugging Face
instead (`huggingface.co`, pinned to revision `c69750f5…` in `src/asr.worker.ts`), and the
browser caches it after the first visit. Your audio and video still never leave the device:
Hugging Face only serves the model files, so it sees the visitor's IP address and nothing
else. Everything else (face model, avatars, voices, ONNX Runtime) is served by the site itself.
Local development stays fully self-hosted.

## Voices

Every practice word and phrase is pre-rendered with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M)
(Apache-2.0), so the voice sounds the same on every device. There are 190 MP3s, about 1.7 MB in total.

- **English in three accents**, each with a female and a male voice: US (`af_heart`, `am_fenrir`),
  UK (`bf_emma`, `bm_george`) and Indian English (`hf_alpha`, `hm_omega`). The Indian voices tend
  to merge W into V, the very mistake Lipwise teaches, so "wine" and "west" are spelled with a
  short "u" glide for them.
- **Native words** for each phrase in Hindi (`hf_beta`, `hm_psi`), Japanese (`jf_nezumi`,
  `jm_kumo`) and Arabic. kokoro-js only ships an English phonemizer, so these come from IPA
  written by hand in `scripts/make-voices.mjs`. Kokoro has no Arabic voice and no ħ or ʕ sound, so
  Arabic uses the US voices with the closest sounds; the app says so.

The voice follows the avatar (Girl → female, Boy → male), and the **Voice** and **Accent** buttons
change it. In Phrases, India uses the Indian English voice; other cultures use the chosen accent or
US English. Slow motion slows the sound too (pitch preserved), down to 0.25×. After changing the
word or phrase lists, run `npm run voices` (needs ffmpeg and the speech model); anything without a
clip falls back to the browser's built-in voice.

Practice words are chosen by the app's own phoneme model: each word is rendered several ways (as
text and as phoneme spellings, at a few speeds), and `scripts/judge-clip.mjs` scores the trimmed
MP3 against the word's pair and keeps the clearest. Kokoro's voices make the same mistakes
learners do (the UK and Indian voices often turn th into z or d), so this matters. If no rendering
in a voice is clearly the word, that clip is left out and the app plays the US voice of the same
gender, with a note saying so. Today that is "then" in the UK male and Indian male voices.

Check the clips at any time with `node scripts/check-voices.mjs`:

- English practice words: all 106 clips (18 words in six voices, minus the two above) are heard as
  themselves rather than their pair (think vs sink, then vs den), outside the app's "not sure" band.
- Native words: compared with the target IPA, the average error is 10–19% for Hindi and Arabic and
  about 30% for Japanese. The recogniser is weak on Japanese, so this is a rough check, not a
  native speaker's verdict. The weakest are very short words (Japanese "hai" in the male voice).

## Pages

- **Practice** (`/`): pick an avatar (3D anime **Girl** or **Boy**, or the 2D **Diagram** face). It says a word and can replay it, or a single mouth
  shape (F/V, P/B/M, U/OO, W) or tongue position (TH, S/Z, SH, T/D/N, L, R), in slow motion with a
  speed slider. Words come in two groups: **Lips** (vine/wine, vest/west, fan/pan, fig/pig,
  fool/pool) and **Tongue** (think/sink, then/den, light/right, sip/ship). Next to the avatar, a
  lips close-up and a side view inside the mouth move with every word; the side view shows the
  tongue, teeth, ridge and roof of the mouth, and rings the spot where the tongue touches. Click or drag the timeline to
  scrub. On the right: start the camera and mic, calibrate once, then press **Try it** (or Space)
  and say the word. You get a verdict (✓ right / ✗ not quite / ? not sure), a sentence on what to
  change, a lip-match score, your lips next to the target shape, and an automatic slow-motion
  replay of the sound you missed. The progress strip keeps your last attempts.
  Below it, the **Coach** reads your attempt history and gives one piece of advice: the pattern it
  sees (for example "your v is turning into a w"), what to practise next, a short drill, and a
  **Practise slowly** button that opens that word at 0.4×. It is plain rules in `src/coach.ts`
  (no AI model), and it uses only the history stored in your browser.
- **Phrases & gestures** (tab on the Practice page): pick a culture (India, USA / UK, Japan,
  Middle East / Arab) and a phrase (hello, thank you, yes, no, sorry, come here, great job). The 3D
  avatar says it and makes the gesture people commonly use there (namaste, bows of different depths,
  head wobble, hand on heart, palm-down beckoning, and so on), with a short note explaining it.
  For India, Japan and the Middle East, **Hear it in Hindi / Japanese / Arabic** plays the same
  phrase in the local language, shown in its own script and in Latin letters.
  While speaking any word or phrase, the avatar also nods slightly, breathes and moves its hand.
  The gesture notes describe common patterns, not rules; they vary by region, age and setting.
- **Risk check** (`/riskcheck.html`): record 5 takes each of "vine" and "wine" and see whether
  any blendshape separates them.

## How the risk check measures separation

- Each take lasts 2.2 s. The first 0.4 s ("get ready") is your resting face, the baseline.
- The microphone level, never the audio itself, finds the moment you start voicing.
- For each of the 52 blendshapes, the feature is its peak rise above baseline from 250 ms before
  voicing to 150 ms after it, the window where the lips form /v/ or /w/.
- Blendshapes are ranked by effect size (Cohen's d), and the page reports leave-one-out accuracy
  of a nearest-centroid classifier on the top 3 features. Features are re-ranked inside every fold,
  so the held-out take never helps pick them. With 52 candidates and 10 takes, some blendshape can
  split the takes by luck, so trust the leave-one-out number over "no overlap".
- "Download takes (JSON)" saves the raw per-frame data for later analysis.

## How an attempt is judged

1. **Sound decides right or wrong.** A wav2vec2 phoneme recognizer
   ([onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX](https://huggingface.co/onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX),
   Apache-2.0) runs in a Web Worker: 4-bit on WebGPU, or int8 on the CPU. It scores how well the
   audio fits the target word against its minimal-pair partner (vine vs wine). A small margin, or
   audio that fits neither word, gives "not sure".
2. **Lips explain why.** Calibration records your own rest, "aah", "eee", "ooo", "fff" and "mmm"
   shapes. The speech model finds when the first sound happens; in that window, the rule checks
   whether your lips came closer to the target shape (teeth on lip, rounded, or pressed) or to the
   partner's.
3. **Lip match** compares your whole lip movement with the avatar's, mapped onto your calibrated
   shapes, using dynamic time warping so speaking faster or slower isn't penalised.
   Tongue words (think/sink, then/den, light/right, sip/ship) skip this step: the camera can't see
   the tongue, so they are judged by sound only, and a miss gets the fix for that mix-up (th heard
   as s: "your tongue stayed behind your teeth…") with the side view of where the tongue goes.
4. If the sound is unclear, the lips decide on their own, and the card says "judged by lips only".
   They only do so on clear evidence: the shape must be close to your calibrated pose and well
   away from your resting mouth (a still, relaxed mouth is flat and used to pass as "v").
   Otherwise the answer is "not sure". This was found in the first real-person test.

The thresholds (`MARGIN_UNSURE`, `OFFWORD_GAP` in `src/asr.ts`, and the shape ratios in
`src/lipmatch.ts`) were set on synthetic voices and synthetic face data. M3 measures them on real
recordings.

## Credits

- Girl avatar: VRM sample model "VRM1_Constraint_Twist_Sample", © 2022 pixiv Inc.,
  [VRM Public License 1.0](https://vrm.dev/licenses/1.0/).
- Boy avatar: "Seed-san" by VirtualCast, Inc., [VRM Public License 1.0](https://vrm.dev/licenses/1.0/)
  (credit required).
- Voices: [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0); see Voices above
  for which voice is used where. The clips are pre-rendered into `public/audio/` by
  `npm run voices` (needs ffmpeg) and are fine to ship in production. The generator's
  espeak-based phonemizer runs only on the developer's machine and is not shipped.
- Animated emoji: [Noto Emoji animations](https://googlefonts.github.io/noto-emoji-animation/) by
  Google, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (credited in the app footer;
  two files had their After Effects expressions removed so the light Lottie player can run them).
- UI: [shadcn/ui](https://ui.shadcn.com) components (MIT) on React, Radix and Tailwind CSS;
  icons from Lucide (ISC); animations played with lottie-react (MIT).
- Phoneme model: wav2vec2-lv-60-espeak-cv-ft (Meta AI), ONNX conversion by onnx-community, Apache-2.0.
- Face tracking: MediaPipe FaceLandmarker (Google), Apache-2.0.

The 3D faces have no "teeth on lower lip" shape and no tongue, so F/V uses their closest mix
(upper teeth showing). The 2D lips close-up and the side view next to them always show the exact
shape.

## Status

- M1 (skeleton + risk check): built. The camera risk check still needs a real person.
- M2 (classifier + feedback): built, with on-device audio judging and lip matching added. Tested
  with synthetic voices in the browser and synthetic face data; not yet with real people.
