// Webcam + MediaPipe FaceLandmarker. Everything runs locally: the WASM and the
// model are served from /public, and no frame ever leaves the browser.
import { FaceLandmarker, FilesetResolver, type NormalizedLandmark } from "@mediapipe/tasks-vision";

export type Blendshapes = Record<string, number>;

export interface FaceFrame {
  t: number; // performance.now() ms
  blendshapes: Blendshapes | null; // null when no face is found
  landmarks: NormalizedLandmark[] | null;
}

export interface TrackerStats {
  fps: number; // detections per second over the last second
  delegate: "GPU" | "CPU";
}

const BASE = import.meta.env.BASE_URL;

async function createLandmarker(delegate: "GPU" | "CPU") {
  const fileset = await FilesetResolver.forVisionTasks(`${BASE}mediapipe`);
  return FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: `${BASE}models/face_landmarker.task`, delegate },
    runningMode: "VIDEO",
    numFaces: 1,
    outputFaceBlendshapes: true,
  });
}

export class FaceTracker {
  private landmarker!: FaceLandmarker;
  private video: HTMLVideoElement;
  private frameTimes: number[] = [];
  private running = false;
  private lastVideoTime = -1;
  stats: TrackerStats = { fps: 0, delegate: "GPU" };
  onFrame: (f: FaceFrame) => void = () => {};

  constructor(video: HTMLVideoElement) {
    this.video = video;
  }

  async start(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Camera access needs a secure page (https:// or localhost).");
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user", frameRate: { ideal: 30 } },
      audio: false,
    });
    this.video.srcObject = stream;
    this.video.muted = true;
    this.video.playsInline = true;
    await this.video.play();

    try {
      this.landmarker = await createLandmarker("GPU");
      this.stats.delegate = "GPU";
    } catch (e) {
      console.warn("GPU delegate failed, falling back to CPU", e);
      this.landmarker = await createLandmarker("CPU");
      this.stats.delegate = "CPU";
    }
    this.running = true;
    this.loop();
  }

  stop() {
    this.running = false;
    const s = this.video.srcObject as MediaStream | null;
    s?.getTracks().forEach((t) => t.stop());
  }

  private loop = () => {
    if (!this.running) return;
    const v = this.video;
    if (v.readyState >= 2 && v.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = v.currentTime;
      const now = performance.now();
      const res = this.landmarker.detectForVideo(v, now);
      this.frameTimes.push(now);
      while (this.frameTimes.length && now - this.frameTimes[0] > 1000) this.frameTimes.shift();
      this.stats.fps = this.frameTimes.length;

      let blendshapes: Blendshapes | null = null;
      const cats = res.faceBlendshapes?.[0]?.categories;
      if (cats) {
        blendshapes = {};
        for (const c of cats) blendshapes[c.categoryName] = c.score;
      }
      this.onFrame({ t: now, blendshapes, landmarks: res.faceLandmarks?.[0] ?? null });
    }
    // requestVideoFrameCallback fires once per new camera frame; rAF is the fallback.
    if ("requestVideoFrameCallback" in v) v.requestVideoFrameCallback(() => this.loop());
    else requestAnimationFrame(this.loop);
  };
}

export { MOUTH_KEYS } from "./blendshapes";

// Outer and inner lip contours (FaceMesh indices), for the overlay drawing.
export const LIPS_OUTER = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146, 61];
export const LIPS_INNER = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95, 78];

export function drawLips(ctx: CanvasRenderingContext2D, lm: NormalizedLandmark[], w: number, h: number) {
  ctx.clearRect(0, 0, w, h);
  for (const [path, color] of [
    [LIPS_OUTER, "#e76624"],
    [LIPS_INNER, "#338ced"],
  ] as const) {
    ctx.beginPath();
    path.forEach((i, k) => {
      const p = lm[i];
      // Video is shown mirrored, so mirror x here too.
      const x = (1 - p.x) * w;
      const y = p.y * h;
      k === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    });
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

/** Live bar readout of blendshape values. */
export class BlendshapeReadout {
  private rows = new Map<string, { bar: HTMLElement; num: HTMLElement }>();
  constructor(root: HTMLElement, keys: string[]) {
    root.innerHTML = "";
    for (const k of keys) {
      const row = document.createElement("div");
      row.className = "bs-row";
      row.innerHTML = `<span class="bs-name">${k}</span><span class="bs-track"><span class="bs-bar"></span></span><span class="bs-num">0.00</span>`;
      root.appendChild(row);
      this.rows.set(k, { bar: row.querySelector(".bs-bar")!, num: row.querySelector(".bs-num")! });
    }
  }
  update(bs: Blendshapes | null) {
    for (const [k, r] of this.rows) {
      const v = bs?.[k] ?? 0;
      r.bar.style.width = `${(v * 100).toFixed(1)}%`;
      r.num.textContent = bs ? v.toFixed(2) : "—";
    }
  }
}
