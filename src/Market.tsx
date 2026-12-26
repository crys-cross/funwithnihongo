import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { Vector3 } from 'three';
import { games } from './games/registry.ts';
import { COVERED, Curtain, passage, PASSED } from './scene/Curtain.tsx';
import { Embers } from './scene/Embers.tsx';
import { Fireworks } from './scene/Fireworks.tsx';
import { Keeper } from './scene/Keeper.tsx';
import { Lanterns, type LanternString } from './scene/Lanterns.tsx';
import { Passersby } from './scene/Passersby.tsx';
import { EYE, FOV, LOOK_UP, REACH } from './scene/sky.ts';
import { SkyLanterns } from './scene/SkyLanterns.tsx';
import { Stall } from './scene/Stall.tsx';
import { SPACING, stallX, street } from './scene/street.ts';
import { Town } from './scene/Town.tsx';
import { gustAt, wind } from './scene/wind.ts';
import { useMotion } from './ui/useMotion.ts';

/** entry: stepped back for the title. street: facing a stall. sky: looking up, behind a game. */
export type View = 'entry' | 'street' | 'sky';

const strings: LanternString[] = [
  // One swag either side of every stall, meeting above its roof.
  ...Array.from({ length: games.length + 3 }, (_, i): LanternString => {
    const x = stallX(i - 2);
    return { from: [x, 5.05, -0.8], to: [x + SPACING, 5.05, -0.8], sag: 0.42, count: 4, size: 0.78 };
  }),
  { from: [street.from - 14, 5.5, -3.4], to: [street.to + 14, 5.5, -3.4], sag: 0.5, count: 32, size: 0.55 },
  { from: [street.from - 18, 6.6, -8], to: [street.to + 18, 6.6, -8], sag: 0.6, count: 36, size: 0.55 },
];

/** The stall cat lives on the first open stall. */
const home = stallX(Math.max(0, games.findIndex((game) => game.open)));

const STALL_FRONT = 0.9;
/** Close enough on tall screens for the street's lanterns to show along the bottom of the sky. */
const TALL_SKY = 8.4;

/** How much of the street to show, measured at the stall front. Wide screens are framed by
 *  height, so the stall clears the title and buttons. Narrow ones are framed by the stall's width. */
function frame(view: View, aspect: number) {
  const tall = aspect < 0.8;
  const entry = view === 'entry';
  const shown = tall
    ? entry
      ? { height: Math.max(5 / aspect, 9.4), aim: aspect > 0.56 ? 3 : 2.1 }
      : { height: 4.6 / aspect, aim: 1.55 }
    : entry ? { height: 7.6, aim: 2.55 } : { height: 5.6, aim: 1.5 };
  const back = STALL_FRONT + Math.max(shown.height, 4.6 / aspect) / (REACH * 2);
  if (view !== 'sky') return { distance: back, aim: shown.aim };
  const distance = tall ? TALL_SKY : back;
  return { distance, aim: EYE + LOOK_UP * distance };
}

function Camera({ view, x, still }: { view: View; x: number; still: boolean }) {
  const { camera, size, invalidate } = useThree();
  const look = useRef(new Vector3());
  const started = useRef(false);
  const was = useRef(view);
  /** Where the camera was when it set off through the curtain. */
  const from = useRef({ at: new Vector3(), look: new Vector3() });
  const { distance, aim } = frame(view, size.width / size.height);

  const settle = (blend: number, sway = 0) => {
    camera.position.lerp(new Vector3(x + sway, EYE, distance), blend);
    look.current.lerp(new Vector3(x, aim, 0), blend);
    camera.lookAt(look.current);
  };

  useLayoutEffect(() => {
    if (was.current !== view) {
      const through = was.current === 'street' && view === 'sky' && !still;
      // Turning back halfway drops the curtain, and the camera eases home from wherever it is.
      passage.value = through ? 0 : -1;
      if (through) { from.current.at.copy(camera.position); from.current.look.copy(look.current); }
      was.current = view;
    }
    if (still) passage.value = -1;
    if (still || !started.current) settle(1);
    started.current = true;
    invalidate();
  });
  useFrame(({ clock }, delta) => {
    if (still) return;
    const sway = Math.sin(clock.elapsedTime * 0.25) * 0.28;
    if (passage.value < 0) return settle(1 - Math.exp(-Math.min(delta, 0.1) * 3), sway);
    passage.value += Math.min(delta, 0.05);
    if (passage.value < COVERED) {
      const t = passage.value / COVERED;
      const goal = new Vector3(x, 1.84, 1.9);
      camera.position.lerpVectors(from.current.at, goal, t * t);
      look.current.lerpVectors(from.current.look, new Vector3(x, 1.84, 0), Math.min(1, t * 1.4));
      camera.lookAt(look.current);
      return;
    }
    // Behind the cloth, straight to the sky.
    settle(1, sway);
    if (passage.value > PASSED) passage.value = -1;
  });
  return null;
}

/** One breeze for the whole street. */
function Wind({ still }: { still: boolean }) {
  useFrame(({ clock }) => {
    const { front, strength } = gustAt(clock.elapsedTime);
    wind.value.set(front, still ? 0 : strength);
  });
  return null;
}

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  override render() { return this.state.failed ? null : this.props.children; }
}

function canDraw() {
  try {
    return Boolean(document.createElement('canvas').getContext('webgl2'));
  } catch {
    return false;
  }
}

/** The street behind every screen. The menus don't depend on it, so it may fail quietly. */
export function Market({ view, stall }: { view: View; stall: number }) {
  const still = !useMotion();
  const [drawable] = useState(canDraw);
  if (!drawable) return null;
  const x = stallX(stall);
  const game = games[stall];
  return (
    <div className="scene" aria-hidden="true">
      <SceneBoundary>
        <Canvas flat dpr={[1, 1.75]} frameloop={still ? 'demand' : 'always'} camera={{ fov: FOV, near: 0.1, far: 120 }}>
          <Camera view={view} x={x} still={still} />
          <Wind still={still} />
          <Town />
          <Passersby still={still} />
          <Lanterns strings={strings} entered={view !== 'entry'} still={still} />
          {games.map((game, i) => <Stall key={game.id} game={game} x={stallX(i)} here={view === 'street' && stall === i} />)}
          {!still && <Embers from={street.from - 7} to={street.to + 7} />}
          <SkyLanterns still={still} />
          <Keeper sky={view === 'sky'} home={home} still={still} />
          {!still && <Fireworks />}
          {game?.open && !still && <Curtain row={game.cloth[0]!} />}
        </Canvas>
      </SceneBoundary>
    </div>
  );
}
