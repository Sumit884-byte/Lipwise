// The practice page's logic, without any UI: avatars and lip playback, voices, camera, mic,
// calibration and judging. React components subscribe to `state` and call the actions.
// Things that change every frame (playhead, blendshape bars, the lip overlay) are drawn
// straight into DOM elements the components hand over, so React doesn't re-render at 60 fps.
import { SpeechJudge, type AudioJudgement } from "./asr";
import { Avatar } from "./avatar";
import { AVATAR_MODELS, Avatar3D } from "./avatar3d";
import { POSES, buildCalibration, loadCalibration, median, project, saveCalibration, type Calibration, type PoseId } from "./calibration";
import { BlendshapeReadout, FaceTracker, LIPS_INNER, LIPS_OUTER, MOUTH_KEYS, drawLips, type FaceFrame } from "./face";
import { decide, type Feedback } from "./feedback";
import { LEXICON, SOUND_VISEME } from "./lexicon";
import { classifyShape, lipMatch, type MatchResult, type ShapeResult, type TakeFrame } from "./lipmatch";
import { Mic, envelope } from "./mic";
import { SideView } from "./sideview";
import { addAttempt, loadAttempts, type Attempt } from "./progress";
import { CULTURES, PHRASES, type CultureId } from "./phrases";
import { ACCENT_LABEL, VoicePlayer, type Accent, type Clip, type Gender } from "./voice";
import { LEAD_IN, VISEME_INFO, WORDS, buildTimeline, isolatedViseme, sample, spanAt, textToSegments, type Timeline, type VisemeId } from "./visemes";

export type AvatarId = "girl" | "boy" | "diagram";
export type Tab = "words" | "phrases";
export type PoseIcon = "neutral" | "wow" | "grin" | "kissing" | "lips" | "zipper";

export interface Analysis {
  word: string;
  audio: AudioJudgement | null;
  shape: ShapeResult | null;
  match: MatchResult | null;
  fb: Feedback;
  at: number;
}

export interface Cue {
  title: string;
  sub?: string;
  go?: boolean; // green: speak / hold the pose now
  icon?: string; // a lottie icon name
  bar?: boolean; // show a filling bar while holding a pose
}

export interface State {
  avatar: AvatarId;
  avatarStatus: string | null; // "Loading avatar… 40%", an error, or null when ready
  gender: Gender;
  accent: Accent;
  tab: Tab;
  word: string;
  culture: CultureId;
  phrase: string | null;
  speed: number;
  playing: boolean;
  label: string; // the current mouth shape
  tip: string;
  spans: { left: number; width: number; phone: string; key: boolean }[];
  cam: "off" | "starting" | "on";
  camError: string | null;
  fps: { text: string; ok: boolean } | null;
  asr: { state: "idle" | "loading" | "ready" | "error"; text: string };
  calibratedAt: string | null;
  busy: boolean;
  cue: Cue | null;
  result: Analysis | null;
  attempts: Attempt[];
  allBlendshapes: boolean;
  voiceNote: string | null; // e.g. "No clip for this phrase, using the browser voice"
}

const POSE_ICON: Record<PoseId, PoseIcon> = { rest: "neutral", aa: "wow", ee: "grin", oo: "kissing", ff: "lips", mm: "zipper" };
const TAKE_MS = 2400;
const READY_MS = 400;
const clear = (el: HTMLElement) => (el.replaceChildren(), el);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const store = {
  get: <T extends string>(k: string, d: T) => (localStorage.getItem(`lipwise.${k}`) as T | null) ?? d,
  set: (k: string, v: string) => localStorage.setItem(`lipwise.${k}`, v),
};

export class Engine {
  state: State;
  private listeners = new Set<() => void>();
  private tickListeners = new Set<(t: number, duration: number) => void>();

  // Playback
  private tl: Timeline;
  private t = 0;
  private playSpeed = 1;
  private last = 0;
  private face2d: Avatar | null = null;
  private closeup: Avatar | null = null;
  private side: SideView | null = null;
  private face3d: Avatar3D | null = null;
  private host3d: HTMLElement | null = null;
  readonly voice = new VoicePlayer();

  // Camera and judging
  private video: HTMLVideoElement | null = null;
  private overlay: HTMLCanvasElement | null = null;
  private readoutHost: HTMLElement | null = null;
  private readout: BlendshapeReadout | null = null;
  private allKeys: string[] | null = null;
  private tracker: FaceTracker | null = null;
  private mic = new Mic();
  readonly judge = new SpeechJudge();
  private cal: Calibration | null = loadCalibration();
  private frameSink: ((f: FaceFrame) => void) | null = null;
  private lastUi = 0;

  constructor() {
    const word = "vine";
    this.tl = buildTimeline(WORDS[word]);
    this.state = {
      avatar: store.get<AvatarId>("avatar", "girl"),
      avatarStatus: null,
      gender: store.get<Gender>("voice", "female"),
      accent: store.get<Accent>("accent", "us"),
      tab: "words",
      word,
      culture: store.get<CultureId>("culture", "india"),
      phrase: null,
      speed: 0.4,
      playing: false,
      label: "—",
      tip: "",
      spans: [],
      cam: "off",
      camError: null,
      fps: null,
      asr: { state: "idle", text: "Starts with the camera" },
      calibratedAt: this.cal?.at ?? null,
      busy: false,
      cue: null,
      result: null,
      attempts: loadAttempts(),
      allBlendshapes: false,
      voiceNote: null,
    };
    this.state.spans = this.spansOf(this.tl);
  }

  // ---------- store plumbing ----------
  subscribe = (fn: () => void) => (this.listeners.add(fn), () => void this.listeners.delete(fn));
  getState = () => this.state;
  onTick(fn: (t: number, duration: number) => void) {
    this.tickListeners.add(fn);
    fn(this.t, this.tl.duration);
    return () => void this.tickListeners.delete(fn);
  }
  private set(patch: Partial<State>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  // ---------- elements handed over by components ----------
  // React (StrictMode, in development) can attach the same element twice: clear it first so
  // only one drawing lives in it, or a frozen first copy covers the live one.
  attachFace2D(el: HTMLElement | null) {
    this.face2d = el ? new Avatar(clear(el)) : null;
    this.show();
  }
  attachCloseup(el: HTMLElement | null) {
    this.closeup = el ? new Avatar(clear(el), "128 268 144 100", "Close-up of the avatar's lips") : null;
    this.show();
  }
  attachSide(el: HTMLElement | null) {
    this.side = el ? new SideView(clear(el)) : null;
    this.show();
  }
  attach3D(el: HTMLElement | null) {
    this.host3d = el;
    if (el) this.setAvatar(this.state.avatar);
    else (this.face3d?.dispose(), (this.face3d = null));
  }
  attachCamera(video: HTMLVideoElement | null, overlay: HTMLCanvasElement | null) {
    this.video = video;
    this.overlay = overlay;
  }
  attachReadout(el: HTMLElement | null) {
    this.readoutHost = el;
    this.readout = el ? new BlendshapeReadout(el, this.state.allBlendshapes && this.allKeys ? this.allKeys : MOUTH_KEYS) : null;
  }
  get avatar3d() {
    return this.face3d;
  }
  /** For the ?debug test hook. */
  debugState() {
    return { t: this.t, playing: this.state.playing, speed: this.playSpeed, gender: this.state.gender, accent: this.state.accent, duration: this.tl.duration };
  }

  // ---------- avatar & playback ----------
  private spansOf(tl: Timeline) {
    // The first sound is the one being practised, so it is the one highlighted.
    return tl.spans
      .filter((s) => s.seg.viseme !== "rest")
      .map((s, i) => ({ left: (s.start / tl.duration) * 100, width: ((s.end - s.start) / tl.duration) * 100, phone: s.seg.phone, key: i === 0 && !!VISEME_INFO[s.seg.viseme] }));
  }

  async setAvatar(id: AvatarId) {
    store.set("avatar", id);
    const model = AVATAR_MODELS.find((m) => m.id === id);
    if (id === "girl") this.setGender("female");
    if (id === "boy") this.setGender("male");
    this.face3d?.dispose();
    this.face3d = null;
    this.set({ avatar: id, avatarStatus: model ? "Loading avatar…" : null });
    if (!model || !this.host3d) return;
    const view = new Avatar3D(this.host3d, model);
    this.face3d = view;
    try {
      await view.load((f) => this.face3d === view && this.set({ avatarStatus: `Loading avatar… ${Math.round(f * 100)}%` }));
    } catch (e) {
      if (this.face3d === view) this.set({ avatarStatus: `Couldn't load the avatar: ${(e as Error).message}` });
      return;
    }
    if (this.face3d !== view) return;
    view.render(sample(this.tl, this.t));
    view.setFraming(this.state.tab === "phrases" ? "body" : "face");
    this.set({ avatarStatus: null });
  }

  avatarCredit() {
    const model = AVATAR_MODELS.find((m) => m.id === this.state.avatar);
    return model ? model.credit : "";
  }

  private show() {
    const p = sample(this.tl, this.t);
    this.face2d?.render(p);
    this.face3d?.render(p);
    this.closeup?.render(p);
    this.side?.render(p);
    this.tickListeners.forEach((l) => l(this.t, this.tl.duration));
    const span = spanAt(this.tl, this.t);
    const info = span && VISEME_INFO[span.seg.viseme];
    const label = info ? info.label : span?.seg.phone || "—";
    if (label !== this.state.label) this.set({ label, tip: info ? info.tip : "" });
  }

  private frame = (now: number) => {
    if (!this.state.playing) return;
    this.t += (now - this.last) * this.playSpeed;
    this.last = now;
    if (this.t >= this.tl.duration) {
      this.t = this.tl.duration;
      this.set({ playing: false });
    }
    if (this.t < 0) return void requestAnimationFrame(this.frame); // waiting for the speech in the clip
    this.show();
    if (this.state.playing) requestAnimationFrame(this.frame);
  };

  private play(tl: Timeline, atSpeed: number, startT = 0) {
    this.tl = tl;
    this.t = startT;
    this.playSpeed = atSpeed;
    this.last = performance.now();
    this.set({ spans: this.spansOf(tl), playing: true });
    requestAnimationFrame(this.frame);
  }

  scrub(fraction: number) {
    this.set({ playing: false });
    this.t = Math.min(1, Math.max(0, fraction)) * this.tl.duration;
    this.show();
  }

  setWord(w: string) {
    this.voice.stop();
    this.tl = buildTimeline(WORDS[w]);
    this.t = 0;
    this.set({ word: w, playing: false, spans: this.spansOf(this.tl), voiceNote: null });
    this.show();
  }

  setSpeed(v: number) {
    this.set({ speed: v });
    if (this.state.playing && this.playSpeed !== 1) {
      this.playSpeed = v;
      this.voice.setRate(v);
    }
  }

  setGender(g: Gender) {
    store.set("voice", g);
    this.set({ gender: g });
  }

  setAccent(a: Accent) {
    store.set("accent", a);
    this.set({ accent: a });
  }

  /** Speak with the browser voice and call `onStart` when the sound begins (or soon anyway). */
  private speak(text: string, lang: string, onStart: () => void) {
    if (!("speechSynthesis" in window)) return onStart();
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang;
    const v = speechSynthesis.getVoices().find((x) => x.lang.replace("_", "-").startsWith(lang));
    if (v) u.voice = v;
    let started = false;
    u.onstart = () => ((started = true), onStart());
    speechSynthesis.speak(u);
    setTimeout(() => !started && onStart(), 400); // some browsers never fire onstart
  }

  /** Lip timeline stretched to the speech inside a clip, and where to start so lips and sound line up. */
  private synced(segs: Parameters<typeof buildTimeline>[0], c: Clip) {
    return { tl: buildTimeline(segs, c.speech[1] - c.speech[0]), startT: LEAD_IN - c.speech[0] };
  }

  /** Play a clip with lips in sync; falls back to the browser voice (normal speed) or silent lips. */
  private async sayClip(c: Clip | null, text: string, segs: Parameters<typeof buildTimeline>[0], rate: number, lang: string) {
    window.speechSynthesis?.cancel();
    if (c && (await this.voice.playClip(c, rate))) {
      const { tl, startT } = this.synced(segs, c);
      return this.play(tl, rate, startT);
    }
    this.voice.stop();
    if (rate === 1) this.speak(text, lang, () => this.play(buildTimeline(segs), 1));
    else this.play(buildTimeline(segs), rate); // too slow for sound: lips only
  }

  async sayWord(slow = false) {
    const { word, gender, accent, speed } = this.state;
    const rate = slow ? speed : 1;
    const c = await this.voice.clip(accent, gender, word);
    const own = accent === "us" || (await this.voice.hasOwnClip(accent, gender, word));
    this.set({ voiceNote: own ? null : `The ${ACCENT_LABEL[accent]} ${gender} voice doesn't say “${word}” clearly, so you're hearing the US ${gender} voice.` });
    return this.sayClip(c, word, WORDS[word], rate, "en-US");
  }

  replayViseme(id: VisemeId) {
    this.voice.stop();
    this.play(buildTimeline(isolatedViseme(id)), this.state.speed);
  }

  // ---------- phrases ----------
  setTab(tab: Tab) {
    this.face3d?.setFraming(tab === "phrases" ? "body" : "face");
    this.set({ tab });
    if (tab === "words") this.setWord(this.state.word);
  }

  setCulture(c: CultureId) {
    store.set("culture", c);
    this.set({ culture: c, phrase: null });
  }

  /** Culture → the English accent that fits it best. Only India has its own English voice. */
  accentFor(c: CultureId): Accent {
    return c === "india" ? "in" : c === "usuk" ? this.state.accent : "us";
  }

  async playPhrase(id: string) {
    const ph = PHRASES.find((p) => p.id === id)!;
    const culture = CULTURES.find((x) => x.id === this.state.culture)!;
    this.set({ phrase: id });
    this.face3d?.setFraming("body");
    this.face3d?.playGestures(ph.by[culture.id].gestures);
    const c = await this.voice.clip(this.accentFor(culture.id), this.state.gender, `phrase-${id}`);
    return this.sayClip(c, ph.text, textToSegments(ph.text), 1, culture.voice);
  }

  /** The phrase in the local language (Hindi, Japanese, Arabic). */
  async playNative(id: string) {
    const ph = PHRASES.find((p) => p.id === id)!;
    const n = ph.by[this.state.culture].native;
    if (!n) return;
    const roman = this.state.gender === "female" && n.female ? n.female.roman : n.roman;
    this.set({ phrase: id });
    this.face3d?.setFraming("body");
    this.face3d?.playGestures(ph.by[this.state.culture].gestures);
    const c = await this.voice.nativeClip(this.state.culture, this.state.gender, id);
    return this.sayClip(c, roman, textToSegments(roman), 1, "en-US");
  }

  // ---------- camera, mic, speech model ----------
  async startCamera() {
    if (!this.video || !this.overlay || this.state.cam !== "off") return;
    this.set({ cam: "starting", camError: null });
    const video = this.video, overlay = this.overlay;
    const octx = overlay.getContext("2d")!;
    try {
      this.tracker ??= new FaceTracker(video);
      this.tracker.onFrame = (f) => {
        if (!this.allKeys && f.blendshapes) this.allKeys = Object.keys(f.blendshapes);
        if (f.landmarks) drawLips(octx, f.landmarks, overlay.width, overlay.height);
        else octx.clearRect(0, 0, overlay.width, overlay.height);
        this.frameSink?.(f);
        if (f.t - this.lastUi > 66) {
          this.lastUi = f.t;
          this.readout?.update(f.blendshapes);
          const { fps, delegate } = this.tracker!.stats;
          const fpsText = f.blendshapes ? `${fps} fps · ${delegate}` : `${fps} fps · no face`;
          if (fpsText !== this.state.fps?.text) this.set({ fps: { text: fpsText, ok: fps >= 20 } });
        }
      };
      await this.tracker.start();
      await this.mic.start();
      overlay.width = video.videoWidth;
      overlay.height = video.videoHeight;
      this.set({ cam: "on" });
      this.loadSpeechModel();
      if (!this.cal) this.calibrate();
    } catch (err) {
      this.set({ cam: "off", camError: `Could not start the camera or microphone: ${(err as Error).message}` });
    }
  }

  loadSpeechModel() {
    if (this.state.asr.state === "loading" || this.state.asr.state === "ready") return Promise.resolve(this.judge.device);
    this.set({ asr: { state: "loading", text: "Loading…" } });
    this.judge.onProgress = (loaded, total) => {
      if (total) this.set({ asr: { state: "loading", text: `Downloading ${Math.round(loaded / 1e6)} / ${Math.round(total / 1e6)} MB` } });
    };
    return this.judge
      .load()
      .then(() => (this.set({ asr: { state: "ready", text: `Ready (${this.judge.device})` } }), this.judge.device))
      .catch((e) => (this.set({ asr: { state: "error", text: `Failed to load: ${(e as Error).message}. Judging by lips only.` } }), ""));
  }

  setAllBlendshapes(all: boolean) {
    this.set({ allBlendshapes: all });
    this.attachReadout(this.readoutHost);
  }

  // ---------- calibration ----------
  async calibrate() {
    if (this.state.busy || this.state.cam !== "on") return;
    this.set({ busy: true });
    const poses = {} as Record<PoseId, number[]>;
    try {
      for (const [i, pose] of POSES.entries()) {
        this.set({ cue: { title: `${i + 1}/${POSES.length} · ${pose.say}`, sub: pose.how, icon: POSE_ICON[pose.id] } });
        await sleep(1300); // time to get into the pose
        const got: number[][] = [];
        this.frameSink = (f) => f.blendshapes && got.push(project(f.blendshapes));
        this.set({ cue: { title: `${i + 1}/${POSES.length} · ${pose.say}`, sub: pose.how, icon: POSE_ICON[pose.id], go: true, bar: true } });
        await sleep(1300);
        this.frameSink = null;
        if (got.length < 8) {
          this.set({ cue: { title: "I couldn't see your face", sub: "Face the camera in good light, then press Calibrate again.", icon: "eyes" } });
          return;
        }
        poses[pose.id] = got[0].map((_, k) => median(got.map((g) => g[k])));
      }
      this.cal = buildCalibration(poses);
      saveCalibration(this.cal);
      this.set({ calibratedAt: this.cal.at, cue: { title: "Calibrated", sub: "Now press Try it and say the word.", go: true, icon: "check" } });
      setTimeout(() => this.state.cue?.title === "Calibrated" && this.set({ cue: null }), 2000);
    } finally {
      this.frameSink = null;
      this.set({ busy: false });
    }
  }

  // ---------- a practice attempt ----------
  private lipPoints(f: FaceFrame): [number, number][] | null {
    if (!f.landmarks) return null;
    const w = this.video?.videoWidth || 640, h = this.video?.videoHeight || 480;
    return [...LIPS_OUTER, ...LIPS_INNER].map((i) => [f.landmarks![i].x * w, f.landmarks![i].y * h]);
  }

  /** Simple loudness-based voice finder, for when the speech model isn't available. */
  private voiceFromLevel(pcm: Float32Array): { found: boolean; onset: number } {
    const env = envelope(pcm);
    if (env.length < 20) return { found: false, onset: 0 };
    const floor = median(env.filter((x) => x.t < 300).map((x) => x.rms)) || 1e-4;
    const peak = Math.max(...env.map((x) => x.rms));
    if (peak < floor * 3 || peak < 0.01) return { found: false, onset: 0 };
    const thr = floor + 0.2 * (peak - floor);
    const i = env.findIndex((x, k) => x.t >= 300 && x.rms > thr && (env[k + 1]?.rms ?? 0) > thr);
    return { found: i >= 0, onset: i >= 0 ? env[i].t : 0 };
  }

  async analyze(w: string, pcm: Float32Array, frames: TakeFrame[]): Promise<Analysis> {
    const info = LEXICON[w];
    const level = this.voiceFromLevel(pcm);
    let audio: AudioJudgement | null = null;
    if (this.judge.ready && level.found) {
      try {
        audio = await this.judge.judge(pcm, w);
      } catch (e) {
        console.warn("speech judge failed", e);
      }
    }
    // Where the target sound and the whole word are, in ms from the start of the take.
    const first = audio?.firstSound ?? { start: level.onset, end: level.onset + 120 };
    const span = audio?.wordSpan ?? { start: level.onset, end: level.onset + 600 };
    const faceShare = frames.length ? frames.filter((x) => x.f).length / frames.length : 0;
    const lipsStatus = !this.cal ? "uncalibrated" : faceShare < 0.5 ? "no-face" : "ok";
    let shape: ShapeResult | null = null, match: MatchResult | null = null;
    if (this.cal && lipsStatus === "ok" && level.found) {
      // Tongue sounds can't be seen, so only lip words get a shape check; all get the overall match.
      if (info.kind === "lips") shape = classifyShape(this.cal, frames, { start: first.start - 200, end: first.end + 80 }, SOUND_VISEME[info.sound], SOUND_VISEME[info.partnerSound]);
      match = lipMatch(this.cal, w, frames, span);
    }
    const fb = decide(w, audio, { status: lipsStatus, shape }, level.found);
    return { word: w, audio, shape, match, fb, at: Date.now() };
  }

  /** Show a result, save it, and replay the missed sound if it was wrong. */
  finish(a: Analysis) {
    addAttempt({ word: a.word, sound: LEXICON[a.word].sound, verdict: a.fb.verdict, match: a.match?.overall ?? null, at: new Date(a.at).toISOString() });
    this.set({ result: a, attempts: loadAttempts() });
    if (a.fb.replay) setTimeout(() => this.replayViseme(SOUND_VISEME[LEXICON[a.word].sound]), 700);
  }

  async tryIt() {
    if (this.state.busy || this.state.cam !== "on") return;
    this.set({ busy: true });
    const w = this.state.word;
    const frames: TakeFrame[] = [];
    const t0 = performance.now();
    this.frameSink = (f) => frames.push({ t: f.t - t0, f: f.blendshapes ? project(f.blendshapes) : null, lips: this.lipPoints(f) });
    this.mic.begin();
    this.set({ cue: { title: "Get ready…", sub: "Mouth relaxed", icon: "neutral" } });
    await sleep(READY_MS);
    this.set({ cue: { title: `Say “${w}”`, go: true, icon: "ear" } });
    await sleep(TAKE_MS - READY_MS);
    this.frameSink = null;
    const pcm = this.mic.end();
    this.set({ cue: { title: "Checking…", icon: "thinking" } });
    try {
      this.finish(await this.analyze(w, pcm, frames));
    } finally {
      this.set({ cue: null, busy: false });
    }
  }
}

export const engine = new Engine();
