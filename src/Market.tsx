import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Component, type ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { type Group, Vector3 } from 'three';
import { games } from './games/registry.ts';
import { COVERED, Curtain, passage, PASSED } from './scene/Curtain.tsx';
import { Embers } from './scene/Embers.tsx';
import { frame, type View } from './scene/framing.ts';
import { Fireworks } from './scene/Fireworks.tsx';
import { Keeper } from './scene/Keeper.tsx';
import { Lanterns, type LanternString } from './scene/Lanterns.tsx';
import { arrival } from './scene/painted.ts';
import { Passersby } from './scene/Passersby.tsx';
import { EYE, FOV } from './scene/sky.ts';
import { SkyLanterns } from './scene/SkyLanterns.tsx';
import { Stall } from './scene/Stall.tsx';
import { SPACING, stallX, street } from './scene/street.ts';
import { Sky, Town } from './scene/Town.tsx';
import { PaintLoader } from './scene/usePaint.ts';
import { gustAt, wind } from './scene/wind.ts';
import { useMotion } from './ui/useMotion.ts';

const strings: LanternString[] = [
  // One swag between every two stalls, hung in front and high, so it frames the view.
  ...Array.from({ length: games.length + 3 }, (_, i): LanternString => {
    const x = stallX(i - 2) + 0.9;
    return { from: [x, 5.0, 1.1], to: [x + SPACING, 5.0, 1.1], sag: 0.5, count: 6, size: 0.66 };
  }),
  { from: [street.from - 14, 5.5, -2.8], to: [street.to + 14, 5.5, -2.8], sag: 0.5, count: 38, size: 0.5 },
];

function Camera({ view, stall, still }: { view: View; stall: number; still: boolean }) {
  const { camera, size, invalidate } = useThree();
  const look = useRef(new Vector3());
  const started = useRef(false);
  const was = useRef(view);
  /** Where the camera was when it set off through the curtain. */
  const from = useRef({ at: new Vector3(), look: new Vector3() });
  const { distance, aim, aside } = frame(view, size.width / size.height, stall);
  const home = stallX(stall);
  const x = home + aside;

  const settle = (blend: number, sway = 0) => {
    camera.position.lerp(new Vector3(x + sway, EYE, distance), blend);
    // Behind a game the view slides without turning, so the moon and fireworks stay where the page expects them.
    look.current.lerp(new Vector3(view === 'sky' ? x + sway : x, aim, 0), blend);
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
      const goal = new Vector3(home, 2, 1.5);
      camera.position.lerpVectors(from.current.at, goal, t * t);
      look.current.lerpVectors(from.current.look, new Vector3(home, 2, 0), Math.min(1, t * 1.4));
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

/** The street rests while a game is open: it's below the view, so there's no point in drawing it. */
function Street({ away, children }: { away: boolean; children: ReactNode }) {
  const group = useRef<Group>(null);
  useFrame(() => { if (group.current) group.current.visible = !away || (passage.value >= 0 && passage.value < COVERED); });
  return <group ref={group}>{children}</group>;
}

/** The street behind every screen. The menus don't depend on it, so it may fail quietly. */
export function Market({ view, stall }: { view: View; stall: number }) {
  const still = !useMotion();
  const [drawable] = useState(canDraw);
  if (!drawable) return null;
  // The light spreads from the first stall the player sees.
  useState(() => { arrival.value = stallX(stall); });
  const game = games[stall];
  const playing = view === 'sky';
  return (
    <div className="scene" aria-hidden="true">
      <SceneBoundary>
        <Canvas flat dpr={[1, 1.75]} frameloop={still ? 'demand' : 'always'} camera={{ fov: FOV, near: 0.1, far: 120 }}>
          <PaintLoader playing={playing} still={still} />
          <Camera view={view} stall={stall} still={still} />
          <Wind still={still} />
          <Sky />
          <Street away={playing}>
            <Town />
            <Passersby still={still} />
            {games.map((game, i) => <Stall key={game.id} game={game} index={i} here={view === 'street' && stall === i} />)}
            {!still && <Embers from={street.from - 7} to={street.to + 7} />}
          </Street>
          <Lanterns strings={strings} entered={view !== 'entry'} playing={playing} still={still} />
          <SkyLanterns still={still} />
          {games.map((game, i) => game.open && <Keeper key={game.id} id={game.id} sky={playing} playing={stall === i} home={stallX(i)} still={still} />)}
          {!still && <Fireworks />}
          {game?.open && !still && <Curtain row={game.cloth[0]!} />}
        </Canvas>
      </SceneBoundary>
    </div>
  );
}
