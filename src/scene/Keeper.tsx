import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { MathUtils, Quaternion, Vector3 } from 'three';
import { type Eyes, makeCat, type Pose } from './cat.ts';
import type { GameId } from '../../shared/games/types.ts';
import { type Luck, type Moment, onCue, type Seat, seating } from './cues.ts';
import { REACH, toView } from './sky.ts';

type Act = Partial<Pose> & { eyes?: Eyes; hop?: number };

/** What it does about each moment, and for how long. */
const reactions: Record<Moment, Act & { ms: number }> = {
  right: { ms: 750, eyes: 'happy', turn: -0.15, nod: -0.1, hop: 0.24 },
  wrong: { ms: 1000, eyes: 'open', turn: -0.35, tilt: 0.3, nod: 0.05 },
  help: { ms: 1500, eyes: 'open', turn: -0.6, nod: -0.22, tilt: -0.08 },
  rival: { ms: 700, eyes: 'open', turn: -0.85, nod: -0.05 },
};
const results: Record<Luck, Act> = {
  great: { eyes: 'happy', paw: 1, turn: -0.2 },
  good: { eyes: 'happy', turn: -0.25, nod: 0.04 },
  later: { eyes: 'low', turn: -0.2, nod: 0.14, tilt: 0.08 },
};
/** The last ten seconds with animation off, when it can't fidget: up at the clock, tail in the air. */
const watching: Act = { turn: -0.5, nod: -0.24, tilt: 0.1, tail: 0.32 };
/** Where it looks when nothing is happening: at you, at the card, or down the street. */
const glances: [turn: number, nod: number][] = [[-0.1, 0], [-0.55, -0.18], [-0.35, 0.05], [0.4, 0], [-0.7, -0.05]];

const ROOF = {};
const ROOF_SIZE = 1.12;
/** On the roof cloth, beside the sign. */
const roofAt = (x: number) => new Vector3(x + 1.32, 2.57, 0.36);
/** Close to the camera, so it's in front of everything in the sky. */
const DEPTH = 4;
const FORWARD = new Vector3(0, 0, 1);

/** One stall's cat. On the street it has its own roof. Behind its game, it goes where the game has made room. */
export function Keeper({ id, sky, playing, home, still }: { id: GameId; sky: boolean; playing: boolean; home: number; still: boolean }) {
  const { gl, camera, invalidate } = useThree();
  const cat = useMemo(() => makeCat(id), [id]);
  const now = useRef({
    place: null as object | null, seat: null as Seat | null, away: 1,
    size: 0, rise: 0,
    reaction: null as (Act & { from: number; until: number }) | null, tense: false,
    pose: { turn: -0.35, nod: 0.05, tilt: 0, tail: 0, paw: 0, lids: 1 } as Pose,
    glance: 0, nextGlance: 0, nextBlink: 2,
  });

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onCue((message) => {
      if (message.kind === 'seat') invalidate();
      if (message.kind === 'closing') { now.current.tense = message.on; invalidate(); }
      if (message.kind !== 'moment') return;
      const { current: s } = now;
      // The player's own answers come first.
      if (message.what === 'rival' && s.reaction && s.reaction.until > performance.now()) return;
      const { ms, ...act } = reactions[message.what];
      const from = performance.now();
      s.reaction = { ...act, from, until: from + ms };
      // With animation off nothing else would draw the end of it.
      clearTimeout(timer);
      timer = setTimeout(invalidate, ms + 20);
      invalidate();
    });
    return () => { stop(); clearTimeout(timer); };
  }, [invalidate]);

  useFrame(({ clock }, delta) => {
    const { current: s } = now;
    const t = clock.elapsedTime;
    const step = Math.min(delta, 0.05);
    const want = !sky ? ROOF : playing && seating.seat ? seating.by : null;

    // It ducks out of sight, then comes up in the next place.
    if (s.place !== want) {
      s.away = still ? 1 : Math.min(1, s.away + step * 7);
      if (s.away === 1) { s.place = want; s.reaction = null; s.size = 0; }
    }
    if (s.place === want) s.away = still ? 0 : Math.max(0, s.away - step * 3.6);
    if (s.place === seating.by && seating.seat) s.seat = seating.seat;
    // On the street, only the cats near the player are drawn.
    const near = s.place !== ROOF || Math.abs(home - camera.position.x) < camera.position.z * 1.1 + 2;
    cat.group.visible = s.place !== null && s.away < 1 && near;
    if (!cat.group.visible) { if (still && s.place !== want) invalidate(); return; }

    const moment = performance.now();
    if (s.reaction && s.reaction.until <= moment) s.reaction = null;
    const luck = s.place === ROOF ? undefined : s.seat?.luck;
    // One thing at a time, and the result always wins.
    const act: Act = luck ? results[luck] : s.reaction ?? (still && s.tense ? watching : {});

    if (t > s.nextGlance) { s.glance = Math.floor(Math.random() * glances.length); s.nextGlance = t + (s.tense ? 0.5 : 1.8) + Math.random() * (s.tense ? 0.5 : 3); }
    const [turn, nod] = still ? glances[2]! : glances[s.glance]!;
    const sway = still ? act.tail ?? 0 : Math.sin(t * (s.tense || s.reaction ? 7 : 1.7)) * (luck === 'later' ? 0.05 : 0.14);
    if (t > s.nextBlink + 0.14) s.nextBlink = t + 1.6 + Math.random() * 3.4;
    const target: Pose = {
      turn: act.turn ?? turn, nod: act.nod ?? nod, tilt: act.tilt ?? 0, paw: act.paw ?? 0,
      tail: sway, lids: !still && t > s.nextBlink ? 0.08 : 1,
    };
    if (luck === 'great' && !still) { target.nod += Math.sin(t * 6) * 0.05; target.tilt += Math.sin(t * 3) * 0.06; }
    for (const key of Object.keys(target) as (keyof Pose)[]) {
      const speed = key === 'lids' ? 40 : key === 'tail' ? 20 : 9;
      s.pose[key] = still ? target[key] : MathUtils.damp(s.pose[key], target[key], speed, step);
    }
    // The beckoning wave rides on top of the raised paw.
    const wave = luck === 'great' && !still ? 0.12 + 0.12 * Math.sin(t * 8) : 0;
    cat.pose({ ...s.pose, paw: s.pose.paw - wave * s.pose.paw }, act.eyes ?? 'open');

    let hop = 0;
    if (!still && s.reaction?.hop) hop = Math.sin(Math.min(1, (moment - s.reaction.from) / 420) * Math.PI) * s.reaction.hop;
    if (!still && luck === 'great') hop = Math.max(0, Math.sin(t * 6)) * 0.07;
    // Down fast, up with a little overshoot.
    const duck = s.away === 0 ? 0 : s.away - Math.sin(s.away * Math.PI) * 0.16;

    if (s.place === ROOF) {
      const scale = ROOF_SIZE / cat.tall;
      cat.group.position.copy(roofAt(home));
      cat.group.position.y += hop * scale - duck * ROOF_SIZE * 1.3;
      cat.group.quaternion.identity();
      cat.group.scale.setScalar(scale);
      cat.holdAt(null);
      // It ducks behind the roof's edge, so nothing of it shows below that.
      const edge = roofAt(home).setY(2.5).project(camera).y;
      cat.cutBelow(duck > 0 ? ((edge + 1) / 2) * gl.domElement.height : -1);
      return;
    }

    const seat = s.seat!;
    const canvas = gl.domElement.getBoundingClientRect();
    if (still || s.size === 0) { s.size = seat.size; s.rise = seat.rise; }
    s.size = MathUtils.damp(s.size, seat.size, 12, step);
    s.rise = MathUtils.damp(s.rise, seat.rise, 12, step);
    const perPixel = (2 * REACH * DEPTH) / canvas.height;
    const scale = (s.size * perPixel) / cat.tall;
    const hidden = s.size - s.rise;
    const spot = toView({ x: seat.x, y: seat.edge + hidden + duck * s.rise * 1.1 }, canvas);
    const at = new Vector3(spot.x * REACH * (canvas.width / canvas.height) * DEPTH, spot.y * REACH * DEPTH + hop * scale, -DEPTH);
    // Turned to face the camera squarely, so it looks the same wherever it sits on the page.
    const facing = new Quaternion().setFromUnitVectors(FORWARD, at.clone().negate().normalize());
    cat.group.quaternion.copy(camera.quaternion).multiply(facing);
    cat.group.position.copy(at.applyQuaternion(camera.quaternion)).add(camera.position);
    cat.group.scale.setScalar(scale);
    cat.holdAt(hidden > 4 ? hidden / (s.size / cat.tall) : null);
    cat.cutBelow(((canvas.bottom - seat.edge) / canvas.height) * gl.domElement.height);
  });

  return <primitive object={cat.group} />;
}
