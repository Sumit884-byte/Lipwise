// Anime-style 3D avatars (VRM). The mouth is driven by the same MouthParams as the 2D face,
// mapped onto each model's own morph targets. Anime faces have no "teeth on lower lip"
// shape, so the 2D close-up stays on screen as the exact reference for F/V.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils, type VRM } from "@pixiv/three-vrm";
import type { MouthParams } from "./visemes";
import { BASE_POSE, GESTURES, type Euler3, type Gesture } from "./gestures";

type Weights = Record<string, number>; // expression or morph name -> 0..1

export interface AvatarModel {
  id: string;
  label: string;
  url: string;
  credit: string;
  hide?: string[]; // mesh names to hide (accessories that get in the way of gestures)
  exprScale?: Record<string, number>; // tone down emotion expressions that look too strong on this face
  /** Turn mouth parameters into expression weights (aa/ih/ou/ee/oh) and raw morph weights. */
  mouth(p: MouthParams): { expressions: Weights; morphs: Weights };
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** Shared vowel mix: how open, how round, how spread the avatar's mouth should be. */
function vowels(p: MouthParams) {
  const round = clamp01((p.round - 0.5) / 0.5);
  const open = clamp01(p.open / 34);
  const spread = clamp01((p.w - 48) / 6);
  return {
    aa: open * (1 - round) * (1 - 0.5 * spread),
    ih: spread * clamp01(p.open / 12) * (1 - round),
    ee: spread * open * 0.6,
    ou: round * clamp01(0.4 + p.open / 20),
    oh: round * clamp01((p.open - 12) / 12),
    round,
    open,
  };
}

const BASE = import.meta.env.BASE_URL;

export const AVATAR_MODELS: AvatarModel[] = [
  {
    id: "girl",
    label: "Girl",
    url: `${BASE}models/avatars/girl.vrm`,
    credit: "VRM sample model © 2022 pixiv Inc. (VRM Public License 1.0)",
    mouth(p) {
      const v = vowels(p);
      return {
        expressions: { aa: v.aa, ih: v.ih, ee: v.ee, ou: v.ou, oh: v.oh },
        morphs: {
          "Face_Blendshape.Fcl_MTH_Close": p.press,
          "Face_Blendshape.Fcl_MTH_Small": p.press * 0.3, // not with "ou": the two morphs fight
          // f/v: upper teeth showing over a drawn-in lower lip is the closest this face gets.
          "Face_Blendshape.Fcl_MTH_Down": p.tuck * 0.7,
          "Face_Blendshape.Fcl_MTH_I": p.tuck * 0.55,
        },
      };
    },
  },
  {
    id: "boy",
    label: "Boy",
    url: `${BASE}models/avatars/boy.vrm`,
    credit: "Seed-san by VirtualCast, Inc. (VRM Public License 1.0)",
    hide: ["robo_arm"], // the backpack's robot arm hides the hands during gestures
    exprScale: { relaxed: 0.25, happy: 0.6 },
    mouth(p) {
      const v = vowels(p);
      return {
        expressions: { aa: v.aa, ih: v.ih, ee: v.ee, ou: v.ou, oh: v.oh },
        morphs: {
          mouth_short: Math.max(v.round * 0.5, p.press * 0.4),
          // f/v: lip_i shows the upper teeth; lip_down draws the lower lip in.
          lip_down: p.tuck * 0.6,
          lip_i: p.tuck * 0.6,
        },
      };
    },
  },
];

export class Avatar3D {
  readonly model: AvatarModel;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(18, 1, 0.1, 20);
  private vrm: VRM | null = null;
  private morphMeshes: THREE.Mesh[] = [];
  private clock = new THREE.Clock();
  private mouth: MouthParams | null = null;
  private nextBlink = 2;
  private raf = 0;
  private resizeObs: ResizeObserver;
  private host: HTMLElement;
  private queue: Gesture[] = [];
  private current: { g: Gesture; start: number } | null = null;
  private freeze: { g: Gesture; u: number } | null = null; // for tests and screenshots
  private debugPose: Record<string, Euler3> | null = null;
  private framing: "face" | "body" = "face";
  private shots = { face: { pos: new THREE.Vector3(), look: new THREE.Vector3() }, body: { pos: new THREE.Vector3(), look: new THREE.Vector3() } };
  private look = new THREE.Vector3();
  onGestureEnd: () => void = () => {};

  constructor(host: HTMLElement, model: AvatarModel) {
    this.host = host;
    this.model = model;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.appendChild(this.renderer.domElement);
    this.scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const key = new THREE.DirectionalLight(0xffffff, 1.8);
    key.position.set(0.5, 1.5, 2);
    this.scene.add(key);
    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(host);
    this.resize();
  }

  async load(onProgress?: (frac: number) => void): Promise<void> {
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));
    const gltf = await loader.loadAsync(this.model.url, (e) => e.total && onProgress?.(e.loaded / e.total));
    const vrm = gltf.userData.vrm as VRM;
    VRMUtils.removeUnnecessaryVertices(gltf.scene);
    VRMUtils.combineSkeletons(gltf.scene);
    vrm.scene.traverse((o) => {
      o.frustumCulled = false;
      if (this.model.hide?.includes(o.name)) o.visible = false;
    });
    // VRM 1.0 models face +Z; turn to face the camera, which sits on +Z looking back.
    if (vrm.meta.metaVersion === "0") VRMUtils.rotateVRM0(vrm);
    this.scene.add(vrm.scene);
    vrm.update(0);
    vrm.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && m.morphTargetDictionary) this.morphMeshes.push(m);
    });
    this.vrm = vrm;
    this.frameHead();
    this.loop();
  }

  /** Two camera shots: a face close-up for practising words, upper body for gestures. */
  private frameHead() {
    const h = this.vrm!.humanoid;
    const head = new THREE.Vector3(), chest = new THREE.Vector3();
    h.getNormalizedBoneNode("head")!.getWorldPosition(head);
    (h.getNormalizedBoneNode("upperChest") ?? h.getNormalizedBoneNode("chest"))!.getWorldPosition(chest);
    // The head bone sits near the jaw; aim just above it so eyes-to-chin fills the frame.
    const face = head.clone().add(new THREE.Vector3(0, 0.035, 0));
    this.shots.face.look.copy(face);
    this.shots.face.pos.set(face.x, face.y + 0.01, face.z + 0.72);
    const body = chest.clone().lerp(head, 0.55);
    this.shots.body.look.copy(body);
    this.shots.body.pos.set(body.x, body.y + 0.05, body.z + 2.6);
    const shot = this.shots[this.framing];
    this.camera.position.copy(shot.pos);
    this.look.copy(shot.look);
    this.camera.lookAt(this.look);
  }

  setFraming(f: "face" | "body") {
    this.framing = f;
  }

  /** Play gestures one after another (replacing anything queued). */
  playGestures(ids: string[]) {
    this.queue = ids.map((id) => GESTURES[id]).filter(Boolean);
    this.current = null;
  }

  /** Debug: hold an explicit pose (bone -> Euler), for tuning gestures. */
  setDebugPose(p: Record<string, Euler3> | null) {
    this.debugPose = p;
  }

  /** Hold one gesture at progress u, for screenshots. Pass null to release. */
  freezeGesture(id: string | null, u = 0.5) {
    this.freeze = id ? { g: GESTURES[id], u } : null;
  }

  private resize() {
    const w = this.host.clientWidth || 300, h = this.host.clientHeight || 300;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(p: MouthParams) {
    this.mouth = p;
  }

  /** Debug helper: set raw morphs directly (used to pick the mapping). */
  setRaw(w: Weights) {
    for (const m of this.morphMeshes) for (const [name, x] of Object.entries(w)) {
      const i = m.morphTargetDictionary![name];
      if (i != null) m.morphTargetInfluences![i] = x;
    }
  }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const vrm = this.vrm;
    if (!vrm) return;
    const dt = this.clock.getDelta(), t = this.clock.elapsedTime;
    const em = vrm.expressionManager!;
    // Idle: blink every few seconds and a slight head sway, so the avatar feels alive.
    const sinceBlink = t - this.nextBlink;
    em.setValue("blink", sinceBlink > 0 && sinceBlink < 0.15 ? Math.sin((sinceBlink / 0.15) * Math.PI) : 0);
    if (sinceBlink >= 0.15) this.nextBlink = t + 2.5 + Math.random() * 3;

    // Body: base pose, then the current gesture, then small idle/talking motion on top.
    if (!this.current && this.queue.length) this.current = { g: this.queue.shift()!, start: t };
    let gPose: ReturnType<Gesture["pose"]> = {}, gExpr: Record<string, number> = {};
    const active = this.freeze ?? (this.current && { g: this.current.g, u: (t - this.current.start) / this.current.g.duration });
    if (active) {
      const u = Math.min(1, active.u), s = this.freeze ? active.u * active.g.duration : t - this.current!.start;
      gPose = active.g.pose(u, s);
      gExpr = active.g.expressions?.(u) ?? {};
      if (!this.freeze && active.u >= 1) {
        this.current = null;
        if (!this.queue.length) this.onGestureEnd();
      }
    }
    const talk = this.mouth ? Math.min(1, this.mouth.open / 30 + this.mouth.round * 0.2) : 0;
    const idle: Partial<Record<string, Euler3>> = {
      spine: [0.012 * Math.sin(t * 1.3), 0, 0], // breathing
      neck: [0.015 * Math.sin(t * 0.7), 0.03 * Math.sin(t * 0.5), 0],
      head: [0.07 * talk, 0.02 * talk * Math.sin(t * 3), 0.015 * Math.sin(t * 0.9)], // talking nods along with the mouth
      rightLowerArm: [0, 0.12 * talk, 0], // a small beat with the hand while talking
    };
    if (this.debugPose) gPose = { ...gPose, ...this.debugPose };
    const names = new Set([...Object.keys(BASE_POSE), ...Object.keys(gPose), ...Object.keys(idle)]);
    for (const name of names) {
      const bone = vrm.humanoid.getNormalizedBoneNode(name as Parameters<typeof vrm.humanoid.getNormalizedBoneNode>[0]);
      if (!bone) continue;
      const b = (gPose as Record<string, Euler3>)[name] ?? (BASE_POSE as Record<string, Euler3>)[name] ?? [0, 0, 0];
      const d = idle[name] ?? [0, 0, 0];
      bone.rotation.set(b[0] + d[0], b[1] + d[1], b[2] + d[2]);
    }
    for (const k of ["happy", "relaxed", "surprised"]) em.setValue(k, (gExpr[k] ?? 0) * (this.model.exprScale?.[k] ?? 1));

    // Camera glides between the face and upper-body shots.
    const shot = this.shots[this.framing], ease = 1 - Math.exp(-dt * 5);
    this.camera.position.lerp(shot.pos, ease);
    this.look.lerp(shot.look, ease);
    this.camera.lookAt(this.look);

    const mouth = this.mouth ? this.model.mouth(this.mouth) : { expressions: {}, morphs: {} };
    for (const k of ["aa", "ih", "ou", "ee", "oh"]) em.setValue(k, mouth.expressions[k] ?? 0);
    vrm.update(dt);
    this.setRaw(mouth.morphs); // after vrm.update, which only touches expression-bound morphs
    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    if (this.vrm) VRMUtils.deepDispose(this.vrm.scene);
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
