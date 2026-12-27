import { PerspectiveCamera, Vector2 } from 'three';
import { describe, expect, it } from 'vitest';
import { games } from '../games/registry.ts';
import { frame, STALL_FRONT, type View } from './framing.ts';
import { housePlane } from './paintSpec.ts';
import { EYE, FOV, halfView, moonFor, REACH, skyPoint } from './sky.ts';
import { stallX } from './street.ts';

const screens = [[320, 568], [320, 900], [390, 844], [768, 1024], [844, 390], [1440, 900], [2560, 1080]] as const;
const SWAY = 0.28;

describe.each(screens)('the street on a %i by %i screen', (w, h) => {
  const aspect = w / h;
  /** Where a height in the street lands on the screen, from -1 at the bottom to 1 at the top. */
  const high = (view: View, y: number, z: number) => {
    const { distance, aim } = frame(view, aspect, 0);
    const pitch = Math.atan2(aim - EYE, distance);
    const [up, away] = [y - EYE, distance - z];
    return (up * Math.cos(pitch) - away * Math.sin(pitch)) / ((away * Math.cos(pitch) + up * Math.sin(pitch)) * REACH);
  };
  it('shows the whole width of every stall', () => {
    for (let stall = 0; stall < games.length; stall++) {
      const { distance, aside } = frame('street', aspect, stall);
      const half = (distance - STALL_FRONT) * REACH * aspect;
      expect(aside + SWAY + 2.125).toBeLessThanOrEqual(half + 0.2);
    }
  });
  it('fits the roof, the sign and the cat on it', () => {
    for (const view of ['entry', 'street'] as const) expect(high(view, 3.8, 0.3)).toBeLessThan(0.98);
  });
  it('keeps the counter above the bottom, where the menu is', () => {
    expect(high('street', 1, 0.2)).toBeGreaterThan(-0.62);
  });
  it('never sees past the end of the houses', () => {
    for (const stall of [0, games.length - 1]) {
      const { distance, aside } = frame('entry', aspect, stall);
      const reach = (distance - housePlane.z) * REACH * aspect + aside + SWAY;
      // Four more bays stand past each end.
      expect(stallX(stall) + (stall ? reach : -reach)).toSatisfy((x: number) => x > -4 * 6.9 && x < (games.length + 4) * 6.9);
    }
  });
  it('keeps the whole moon on the screen, however the camera sways', () => {
    const moon = moonFor(aspect);
    const half = halfView(aspect);
    const { distance, aim } = frame('sky', aspect, 1);
    for (const sway of [-SWAY, SWAY]) {
      const camera = new PerspectiveCamera(FOV, aspect, 0.1, 200);
      camera.position.set(sway, EYE, distance);
      camera.lookAt(sway, aim, 0);
      camera.updateMatrixWorld();
      const rim = (x: number, y: number) => skyPoint(new Vector2((moon.x + x * moon.z) / half.x, (moon.y + y * moon.z) / half.y), 30, aspect, camera.position).project(camera);
      expect(rim(1, 0).x).toBeLessThan(0.96);
      expect(rim(0, 1).y).toBeLessThan(1);
    }
  });
});

it('steps aside only at the first stall, and only on wide screens', () => {
  expect(frame('street', 1.6, 0).aside).toBeGreaterThan(1);
  expect(frame('street', 1.6, 1).aside).toBe(0);
  expect(frame('street', 0.46, 0).aside).toBe(0);
  expect(frame('sky', 1.6, 0).aside).toBe(0);
});
