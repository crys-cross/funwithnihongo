import { Color, MathUtils, Vector2, Vector3 } from 'three';

/** The camera's lens and height, and where the sky is when it looks up behind a game. */
export const FOV = 34;
export const EYE = 1.75;
const TILT = MathUtils.degToRad(31);
export const LOOK_UP = Math.tan(TILT);
export const REACH = Math.tan(MathUtils.degToRad(FOV / 2));

const ahead = new Vector3(0, Math.sin(TILT), -Math.cos(TILT));
const up = new Vector3(0, Math.cos(TILT), Math.sin(TILT));

/** The same two directions, for shaders. */
export const sightGlsl = /* glsl */ `
  const vec3 AHEAD = vec3(${ahead.toArray().map((n) => n.toFixed(6)).join(', ')});
  const vec3 UP = vec3(${up.toArray().map((n) => n.toFixed(6)).join(', ')});`;

/** Half the width and height of the view, one step ahead of the camera. */
export const halfView = (aspect: number) => new Vector2(REACH * aspect, REACH);

/** Page pixels to view positions, where the edges are -1 and 1. */
export const toView = (at: { x: number; y: number }, canvas: DOMRect) =>
  new Vector2(((at.x - canvas.left) / canvas.width) * 2 - 1, 1 - ((at.y - canvas.top) / canvas.height) * 2);

/** The point in the scene that shows up at this view position, this far from the camera. */
export function skyPoint(view: Vector2, depth: number, aspect: number, camera: Vector3) {
  const half = halfView(aspect);
  return camera.clone()
    .addScaledVector(ahead, depth)
    .addScaledVector(up, view.y * half.y * depth)
    .add(new Vector3(view.x * half.x * depth, 0, 0));
}

/** Where the moon hangs, and its radius. It moves in and shrinks on tall screens, so phones see it too. */
export function moonFor(aspect: number) {
  const wide = MathUtils.clamp((aspect - 0.46) / 0.74, 0, 1);
  const half = halfView(aspect);
  // Always clear of the side, however narrow the screen is.
  const radius = Math.min(MathUtils.lerp(0.055, 0.088, wide), half.x * 0.36);
  return new Vector3(
    Math.min(MathUtils.lerp(0.6, 0.74, wide) * half.x, half.x * 0.95 - radius),
    MathUtils.lerp(0.6, 0.34, wide) * half.y,
    radius,
  );
}

/** Firework light on the mist: left, middle and right. x and y are the place, z is the strength. */
export const glows = Array.from({ length: 3 }, () => ({ at: new Vector3(), tint: new Color() }));
