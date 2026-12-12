// Body gestures for the VRM avatars, as poses on the normalized humanoid skeleton.
// Euler XYZ radians; with three.js's XYZ order the z rotation applies first, then y, then x,
// all about the parent's axes. The model faces +Z (the camera) and starts in a palms-down T-pose:
//   upper arm  z: lower the arm (left negative, right positive)
//              y: twist about the hanging arm; brings forearms toward the middle (left -, right +)
//              x: raise the arm forward (negative)
//   lower arm  y: bend the elbow, forearm swings forward (left -, right +)
//   hand       x: roll the palm about the forearm; z: bend the wrist
//   head/spine x: tip forward (positive); y: turn; z: tilt sideways
import type { VRMHumanBoneName } from "@pixiv/three-vrm";

export type Euler3 = [number, number, number];
export type Pose = Partial<Record<VRMHumanBoneName, Euler3>>;

export interface Gesture {
  id: string;
  duration: number; // seconds
  frame: "face" | "body"; // how much of the avatar the camera should show
  /** Pose at progress u (0..1) and time s (seconds since start). */
  pose(u: number, s: number): Pose;
  expressions?(u: number): Record<string, number>;
}

/** Relaxed standing pose that everything blends back to. */
export const BASE_POSE: Pose = {
  leftUpperArm: [-0.08, 0, -1.3],
  rightUpperArm: [-0.08, 0, 1.3],
  leftLowerArm: [0, -0.25, 0],
  rightLowerArm: [0, 0.25, 0],
};
const B = BASE_POSE as Record<string, Euler3>;
/** Blend from the base pose of `bone` toward `to` by k. */
const toward = (bone: string, to: Euler3, k: number): Euler3 => {
  const b = B[bone] ?? [0, 0, 0];
  return [b[0] + (to[0] - b[0]) * k, b[1] + (to[1] - b[1]) * k, b[2] + (to[2] - b[2]) * k];
};

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** 0 -> 1, hold, -> 0 over the gesture. */
const hold = (u: number, inEnd = 0.25, outStart = 0.75) => smooth(0, inEnd, u) * (1 - smooth(outStart, 1, u));
const osc = (s: number, hz: number) => Math.sin(2 * Math.PI * hz * s);

// Finger curl for one hand: all four fingers bent by `c` (0 open .. 1 fist).
function fingers(side: "left" | "right", c: number, thumb = c): Pose {
  const sgn = side === "left" ? -1 : 1; // fingers curl about z, opposite on each side
  const p: Pose = {};
  for (const f of ["Index", "Middle", "Ring", "Little"]) {
    for (const seg of ["Proximal", "Intermediate", "Distal"]) p[`${side}${f}${seg}` as VRMHumanBoneName] = [0, 0, sgn * 1.3 * c];
  }
  p[`${side}ThumbProximal` as VRMHumanBoneName] = [0, sgn * -0.6 * thumb, 0];
  p[`${side}ThumbDistal` as VRMHumanBoneName] = [0, sgn * -0.6 * thumb, 0];
  return p;
}

const G = (g: Gesture) => g;

export const GESTURES: Record<string, Gesture> = {
  nod: G({ id: "nod", duration: 1.1, frame: "face", pose: (u, s) => ({ head: [0.22 * hold(u, 0.1, 0.85) * (0.5 + 0.5 * Math.abs(osc(s, 1.6))), 0, 0] }) }),
  smallNod: G({ id: "smallNod", duration: 0.9, frame: "face", pose: (u) => ({ head: [0.16 * Math.sin(Math.PI * u), 0, 0] }) }),
  shake: G({ id: "shake", duration: 1.3, frame: "face", pose: (u, s) => ({ head: [0, 0.32 * hold(u, 0.1, 0.85) * osc(s, 2.2), 0] }) }),
  // Indian head wobble: a soft side-to-side roll, often meaning "yes", "okay" or "I see".
  wobble: G({ id: "wobble", duration: 1.4, frame: "face", pose: (u, s) => ({ head: [0, 0, 0.2 * hold(u, 0.1, 0.85) * osc(s, 1.8)], neck: [0, 0, -0.06 * hold(u, 0.1, 0.85) * osc(s, 1.8)] }) }),
  // Head tipped back with raised eyebrows (often with a "tsk" click): "no" in parts of the Middle East.
  tiltBackNo: G({
    id: "tiltBackNo",
    duration: 1.3,
    frame: "face",
    pose: (u) => ({ head: [-0.28 * hold(u, 0.2, 0.7), 0, 0] }),
    expressions: (u) => ({ surprised: 0.5 * hold(u, 0.2, 0.7) }),
  }),
  bowLight: bow("bowLight", 0.25, 1.6),
  bowMedium: bow("bowMedium", 0.5, 2.0),
  bowDeep: bow("bowDeep", 0.8, 2.6),
  wave: G({
    id: "wave",
    duration: 2.0,
    frame: "body",
    pose: (u, s) => {
      const k = hold(u, 0.2, 0.8);
      return {
        // Arm out to the side and twisted so the elbow bends upward, palm to the camera.
        rightUpperArm: toward("rightUpperArm", [-1.45, 0, 0.35], k),
        rightLowerArm: toward("rightLowerArm", [0, 1.45 + 0.35 * osc(s, 2.2), 0], k),
      };
    },
    expressions: (u) => ({ happy: 0.6 * hold(u) }),
  }),
  namaste: G({
    id: "namaste",
    duration: 2.4,
    frame: "body",
    pose: (u) => {
      const k = hold(u, 0.22, 0.78), bowK = hold(u, 0.35, 0.65);
      return {
        leftUpperArm: toward("leftUpperArm", [-0.15, -0.5, -1.3], k),
        rightUpperArm: toward("rightUpperArm", [-0.15, 0.5, 1.3], k),
        leftLowerArm: toward("leftLowerArm", [0, -2.0, 0], k),
        rightLowerArm: toward("rightLowerArm", [0, 2.0, 0], k),
        leftHand: [0, -0.6 * k, 0], // fingers point up, palms together
        rightHand: [0, 0.6 * k, 0],
        spine: [0.12 * bowK, 0, 0],
        head: [0.18 * bowK, 0, 0],
      };
    },
    expressions: (u) => ({ relaxed: 0.5 * hold(u) }),
  }),
  handOnHeart: G({
    id: "handOnHeart",
    duration: 2.2,
    frame: "body",
    pose: (u) => {
      const k = hold(u, 0.22, 0.78);
      return {
        rightUpperArm: toward("rightUpperArm", [-0.2, 0.85, 1.28], k),
        rightLowerArm: toward("rightLowerArm", [0, 2.05, 0], k),
        head: [0.14 * hold(u, 0.35, 0.7), 0, 0],
      };
    },
    expressions: (u) => ({ relaxed: 0.6 * hold(u) }),
  }),
  // US/UK "come here": palm up, fingers curling toward you.
  beckonUp: G({
    id: "beckonUp",
    duration: 2.2,
    frame: "body",
    pose: (u, s) => {
      const k = hold(u, 0.2, 0.8);
      const curl = k * (0.5 + 0.5 * osc(s, 1.8));
      return {
        rightUpperArm: toward("rightUpperArm", [-0.45, 0.35, 1.25], k),
        rightLowerArm: toward("rightLowerArm", [0, 1.5, 0], k),
        rightHand: [-1.5 * k, 0, 0],
        ...fingers("right", curl, 0),
      };
    },
  }),
  // "Come here" with the palm down, fingers scooping toward you: common in India, Japan and the Middle East.
  beckonDown: G({
    id: "beckonDown",
    duration: 2.2,
    frame: "body",
    pose: (u, s) => {
      const k = hold(u, 0.2, 0.8);
      const scoop = k * (0.5 + 0.5 * osc(s, 1.8));
      return {
        rightUpperArm: toward("rightUpperArm", [-0.45, 0.35, 1.25], k),
        rightLowerArm: toward("rightLowerArm", [0, 1.5, 0], k),
        rightHand: [1.5 * k, 0, 0.5 * scoop],
        ...fingers("right", 0.9 * scoop, 0),
      };
    },
  }),
  // Japan "no" / "not me": open hand waved side to side in front of the face.
  faceWave: G({
    id: "faceWave",
    duration: 2.0,
    frame: "body",
    pose: (u, s) => {
      const k = hold(u, 0.2, 0.8);
      return {
        // Forearm angled up so the hand stands a little in front of the face, not on it.
        rightUpperArm: toward("rightUpperArm", [-1.0, 0.9 + 0.2 * osc(s, 2.4), 1.25], k),
        rightLowerArm: toward("rightLowerArm", [0, 1.4, 0], k),
        rightHand: [0, 0, 0],
      };
    },
  }),
  thumbsUp: G({
    id: "thumbsUp",
    duration: 1.8,
    frame: "body",
    pose: (u) => {
      const k = hold(u, 0.2, 0.8);
      return {
        rightUpperArm: toward("rightUpperArm", [-0.4, 0.3, 1.25], k),
        rightLowerArm: toward("rightLowerArm", [0, 1.55, 0], k),
        ...fingers("right", 1 * k, 0),
        rightThumbProximal: [0, -0.5 * k, 0], // thumb out of the fist, pointing up
        rightThumbMetacarpal: [0, 0, -0.6 * k],
      };
    },
    expressions: (u) => ({ happy: 0.5 * hold(u) }),
  }),
};

function bow(id: string, depth: number, duration: number): Gesture {
  return {
    id,
    duration,
    frame: "body",
    pose: (u) => {
      const k = hold(u, 0.3, 0.7) * depth;
      return {
        spine: [0.45 * k, 0, 0],
        chest: [0.3 * k, 0, 0],
        neck: [0.15 * k, 0, 0],
        head: [0.1 * k, 0, 0],
      };
    },
  };
}
