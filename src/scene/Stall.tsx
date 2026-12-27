import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BufferGeometry, type Color, DoubleSide, Float32BufferAttribute, type Mesh, PlaneGeometry, type Points, ShaderMaterial } from 'three';
import { draw, pulls } from '../games/words/crayon.ts';
import type { Game, OpenGame, Tease } from '../games/registry.ts';
import { play } from '../sound.ts';
import { Noren } from './Noren.tsx';
import { painted } from './painted.ts';
import { stallIslands, uvOf } from './paintSpec.ts';
import { roofColors } from './roofs.ts';
import { SPACING, stallX } from './street.ts';
import { color, css, mix } from './theme.ts';
import { useCanvasTexture } from './useCanvasTexture.ts';
import { useDispose } from './useDispose.ts';
import { windHere } from './wind.ts';

/* ---------- the painted stall ---------- */
const WIDE = 4.25;
/** The roof cloth's curve, the same one the painter used. u goes right and v goes down, from 0 to 1. */
const roofAt = (u: number, v: number): Point => [(u - 0.5) * WIDE, 3.02 - v * 0.52 - Math.sin(v * Math.PI) * 0.07 - Math.sin(u * 9 * Math.PI) ** 2 * 0.018, -1.1 + v * 1.95];
type Point = [x: number, y: number, z: number];

/** Every painted part of one stall as a single mesh. `dye` is 1 on cloth that takes the stall's color, and -1 on small things that are left out until the image is here. */
function build(open: boolean, shelf: number) {
  const position: number[] = [];
  const uv: number[] = [];
  const dye: number[] = [];
  /** A piece of the image, bent over a surface. u and v go from 0 to 1, from its top left corner. */
  const lay = (name: keyof typeof stallIslands, at: (u: number, v: number) => Point, { across = 1, down = 1, cloth = 0 } = {}) => {
    const { u0, u1, v0, v1 } = uvOf(stallIslands[name], 'stall');
    for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) {
      for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]] as const) {
        const [u, v] = [(i + a) / across, (j + b) / down];
        position.push(...at(u, v));
        uv.push(u0 + (u1 - u0) * u, v1 + (v0 - v1) * v);
        dye.push(cloth);
      }
    }
  };
  /** Standing up, facing the street. */
  const front = (name: keyof typeof stallIslands, x: number, bottom: number, z: number, cloth = 0) => {
    const { wide, tall } = stallIslands[name];
    lay(name, (u, v) => [x + (u - 0.5) * wide, bottom + (1 - v) * tall, z], { cloth });
  };
  // Front to back, so what's hidden is skipped instead of painted over.
  if (open) front('goods', 0, 1, 0.12, -1);
  lay('valance', (u, v) => { const [x, y, z] = roofAt(u, 1); return [x, y - v * 0.3, z + Math.sin(u * 40) * 0.012 * v]; }, { across: 36, cloth: 1 });
  front('front', 0, -0.01, 0.21);
  lay('roof', roofAt, { across: 36, down: 6, cloth: 1 });
  front('board', BOARD.x, BOARD.y, BOARD.z);
  for (const s of [-1, 1]) lay('post', (u, v) => [s * 1.75 + (u - 0.5) * 0.14, 2.75 - v * 2.75, 0.07]);
  lay('top', (u, v) => [(u - 0.5) * 3.84, 1.03, -0.53 + v * 0.74]);
  for (const s of [-1, 1]) lay('side', (u, v) => [s * 1.75, 2.5 - v * 2.5, -1.7 + u * 1.7]);
  if (open) front(`shelf${shelf % 4 as 0 | 1 | 2 | 3}`, 0, 1, -1.7);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.setAttribute('dye', new Float32BufferAttribute(dye, 1));
  return geometry;
}
const BOARD = { x: -0.35, y: 2.8, z: -0.3 };

const paintStall = (stripe: Color, plain: Color, most: number) => painted({
  layer: 'stall', plain, most, shape: 'step(-0.5, vDye)', stands: `floor(vAt.x / ${SPACING.toFixed(2)} + 0.5) * ${SPACING.toFixed(2)}`, uniforms: { stripe: { value: stripe }, cream: { value: color.paper } }, declare: 'uniform vec3 stripe, cream;',
  touch: /* glsl */ `
    if (vDye > 0.5) c = (mod(floor((vIn.x / ${WIDE.toFixed(2)} + 0.5) * 9.0), 2.0) < 0.5 ? stripe : cream) * mix(vec3(1.0), c, shown) * 1.12;`,
});

/** The name on the painted board. It's written live, so a new game needs no new picture. */
function Sign({ text, reading, lit = true }: { text: string; reading: string; lit?: boolean }) {
  const texture = useCanvasTexture({ width: 1024, height: 360, font: '180px "Dela Gothic One"', text: text + reading }, (ctx) => {
    ctx.fillStyle = css.nightDeep;
    ctx.font = '180px "Dela Gothic One"';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const chars = [...text];
    const step = Math.min(330, 780 / chars.length);
    chars.forEach((char, i) => ctx.fillText(char, 512 + (i - (chars.length - 1) / 2) * step, 218));
    ctx.font = '46px "Dela Gothic One"';
    const kana = [...reading];
    const kanaStep = (step * chars.length) / kana.length;
    kana.forEach((char, i) => ctx.fillText(char, 512 + (i - (kana.length - 1) / 2) * kanaStep, 72));
  });
  return (
    <mesh position={[BOARD.x, BOARD.y + 0.485, BOARD.z + 0.02]}>
      <planeGeometry args={[2.18, 0.767]} />
      <meshBasicMaterial map={texture} transparent opacity={lit ? 0.92 : 0.75} />
    </mesh>
  );
}

const CARD = { width: 128, height: 176 };

/** One thing for sale: a character on a card, or a drawing. */
function Card({ char, position, tilt, street }: { char: string; position: [number, number, number]; tilt: number; street: number }) {
  const card = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    // The breeze gets under the top edge.
    const push = windHere(street + position[0]);
    card.current?.rotation.set(-0.14 - push * (0.32 + 0.16 * Math.sin(clock.elapsedTime * 13 + position[0] * 5)), 0, tilt);
  });
  const texture = useCanvasTexture({ ...CARD, font: '600 104px "Klee One"', text: char }, (ctx) => {
    const page = ctx.createLinearGradient(0, 0, CARD.width, CARD.height);
    page.addColorStop(0, css.paper);
    page.addColorStop(1, css.paperWarm);
    ctx.fillStyle = page;
    ctx.fillRect(0, 0, CARD.width, CARD.height);
    if (char.length > 1) {
      ctx.translate(4, (CARD.height - CARD.width) / 2 + 4);
      draw(ctx, pulls(char), CARD.width - 8);
      // Coloring in wipes what's under each shape, so the paper goes back in behind.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = page;
      ctx.fillRect(0, 0, CARD.width, CARD.height);
      ctx.globalCompositeOperation = 'source-over';
      return;
    }
    ctx.fillStyle = css.nightDeep;
    ctx.font = '600 104px "Klee One"';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(char, CARD.width / 2, CARD.height / 2 + 4);
  });
  return (
    <mesh ref={card} position={position} rotation={[-0.14, 0, tilt]} renderOrder={-5}>
      <planeGeometry args={[0.31, 0.42]} />
      <meshBasicMaterial map={texture} side={DoubleSide} />
    </mesh>
  );
}

function OpenStall({ game, index, x: street }: { game: OpenGame; index: number; x: number }) {
  const { geometry, material } = useMemo(() => ({ geometry: build(true, index), material: paintStall(roofColors[game.roof], mix(color.dusk, color.lamp, 0.4), 1) }), [game.roof, index]);
  useDispose(() => [geometry, material]);
  return (
    <>
      <mesh geometry={geometry} material={material} renderOrder={-4} />
      {game.wares.map((char, i) => {
        const x = (i - (game.wares.length - 1) / 2) * 0.43;
        return <Card key={char} char={char} position={[x, 1.27, -0.05]} tilt={((i * 0.618) % 1 - 0.5) * 0.12} street={street} />;
      })}
      <Sign text={game.sign} reading={game.reading} />
      <group position={[0, 2.27, 0.3]}><Noren rows={game.cloth} /></group>
    </>
  );
}

// What shows under a raised shutter: a warm light with someone's legs crossing it, or two eyes in the dark.
const gapShader = {
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform float time, eyes; uniform vec3 lamp, rim, paper, ink; varying vec2 vUv;
    void main() {
      vec2 p = vec2((vUv.x - 0.5) * 3.46, vUv.y * 0.34);
      vec3 c = mix(rim, lamp, smoothstep(0.02, 0.2, p.y));
      float x = sin(time * 0.42) * 1.35 + sin(time * 0.17) * 0.3;
      float step_ = sin(time * 5.0) * 0.05;
      float legs = min(abs(p.x - x - 0.09 - step_), abs(p.x - x + 0.09 + step_));
      c = mix(ink, c, smoothstep(0.045, 0.075, legs));
      if (eyes > 0.5) {
        float blink = fract(time * 0.31) > 0.95 || fract(time * 0.31 + 0.12) > 0.97 ? 0.08 : 1.0;
        vec2 look = vec2(sin(floor(time * 0.9) * 2.4) * 0.022, 0.0);
        vec2 e = vec2(abs(p.x) - 0.12, (p.y - 0.125) / blink);
        float white = length(e) - 0.068;
        vec2 q = vec2(p.x - sign(p.x) * 0.12, (p.y - 0.125) / blink) - look;
        float pupil = length(q) - 0.036;
        float w = fwidth(p.x);
        c = mix(ink * 0.8, paper, smoothstep(w, -w, white));
        c = mix(c, ink * 0.8, smoothstep(w, -w, pupil));
      }
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
};
const KNOCKS = [0.7, 1.08, 1.46];
const ramp = (from: number, to: number, value: number) => { const t = Math.min(1, Math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };

/** Sawdust shaken loose by each knock. */
function useDust() {
  return useMemo(() => {
    const geometry = new BufferGeometry();
    const grains = Array.from({ length: 22 }, (_, i) => [((i * 0.618) % 1) * 3.1 - 1.55, 2.14 - ((i * 0.29) % 1) * 0.3, 0.8, (i * 0.377) % 1]);
    geometry.setAttribute('position', new Float32BufferAttribute(grains.flatMap(([x, y, z]) => [x!, y!, z!]), 3));
    geometry.setAttribute('seed', new Float32BufferAttribute(grains.map((g) => g[3]!), 1));
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { since: { value: 9 }, tint: { value: mix(color.dusk, color.paper, 0.55) } },
      vertexShader: /* glsl */ `
        uniform float since; attribute float seed; varying float vFade;
        void main() {
          float t = max(since - seed * 0.32, 0.0);
          vec3 p = position + vec3(sin(seed * 40.0) * 0.12 * t, -(0.25 * t + 0.75 * t * t) * (0.6 + seed * 0.6), 0.05 * t);
          vFade = smoothstep(0.0, 0.06, t) * smoothstep(1.0, 0.35, t);
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = projectionMatrix[1][1] * (10.0 + seed * 8.0) / -view.z;
        }`,
      fragmentShader: 'uniform vec3 tint; varying float vFade; void main() { gl_FragColor = vec4(tint, vFade * smoothstep(1.0, 0.5, length(gl_PointCoord - 0.5) * 2.0));\n#include <colorspace_fragment>\n}',
    });
    return { geometry, material };
  }, []);
}

/** A pulled-down shutter, for a game that isn't built yet. Something behind it gives the secret away. */
function ClosedStall({ tease, here }: { tease: Tease; here: boolean }) {
  const door = useRef<Mesh>(null);
  const dust = useDust();
  const grains = useRef<Points>(null);
  const before = useRef(0);
  const gap = useMemo(() => new ShaderMaterial({
    ...gapShader,
    uniforms: {
      time: { value: 0 }, eyes: { value: tease === 'peek' ? 1 : 0 },
      lamp: { value: color.lamp }, rim: { value: color.persimmon }, paper: { value: color.paper }, ink: { value: color.nightDeep },
    },
  }), [tease]);

  useFrame(({ clock, frameloop }, delta) => {
    const still = frameloop !== 'always';
    const time = still ? 1.2 : clock.elapsedTime;
    gap.uniforms.time!.value = time;
    let lift = tease === 'light' ? 0.13 : 0;
    let jolt = 0;
    if (tease === 'peek') {
      const t = time % 8;
      // Up slowly, down in a hurry.
      lift = still ? 0.24 : 0.24 * ramp(1.2, 2, t) * (1 - ramp(5.6, 5.72, t));
    }
    if (tease === 'hammer' && !still) {
      const t = time % 5.4;
      for (const knock of KNOCKS) {
        const since = t - knock;
        if (since >= 0 && since < 0.3) jolt = Math.sin(since * 62) * Math.exp(-since * 15) * 0.05;
        if (since >= 0 && before.current < knock) {
          dust.material.uniforms.since!.value = 0;
          if (here) play('knock');
        }
      }
      before.current = t;
      dust.material.uniforms.since!.value += Math.min(delta, 0.05);
    }
    if (grains.current) grains.current.visible = !still && dust.material.uniforms.since!.value < 1.3;
    door.current?.position.set(jolt * 0.4, 1.75 + lift, 0.13 + jolt);
  });

  const { frame, shutter, material } = useMemo(() => {
    const { u0, u1, v0, v1 } = uvOf(stallIslands.shutter, 'stall');
    const shutter = new PlaneGeometry(3.46, 1.44);
    shutter.setAttribute('uv', new Float32BufferAttribute([u0, v1, u1, v1, u0, v0, u1, v0], 2));
    return { frame: build(false, 0), shutter, material: paintStall(mix(color.dusk, color.night, 0.3), mix(color.night, color.dusk, 0.6), 0.2) };
  }, []);
  useDispose(() => [frame, shutter, material, gap, dust.geometry, dust.material]);
  return (
    <>
      <mesh geometry={frame} material={material} renderOrder={-4} />
      {tease !== 'hammer' && <mesh position={[0, 1.21, 0.1]} material={gap}><planeGeometry args={[3.42, 0.34]} /></mesh>}
      <mesh ref={door} geometry={shutter} material={material} />
      {tease === 'hammer' && <points ref={grains} geometry={dust.geometry} material={dust.material} position={[0, 0, -0.6]} />}
      <Sign text="準備中" reading="じゅんびちゅう" lit={false} />
    </>
  );
}

/** `here` means the player is standing in front of it. */
export function Stall({ game, index, here }: { game: Game; index: number; here: boolean }) {
  const x = stallX(index);
  return <group position={[x, 0, 0]}>{game.open ? <OpenStall game={game} index={index} x={x} /> : <ClosedStall tease={game.tease} here={here} />}</group>;
}
