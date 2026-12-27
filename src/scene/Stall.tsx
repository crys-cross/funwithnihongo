import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BufferGeometry, type Color, DoubleSide, Float32BufferAttribute, type Mesh, type Points, ShaderMaterial } from 'three';
import { draw, pulls } from '../games/words/crayon.ts';
import type { Game, OpenGame, Tease } from '../games/registry.ts';
import { play } from '../sound.ts';
import { Noren } from './Noren.tsx';
import { color, css, mix } from './theme.ts';
import { useCanvasTexture } from './useCanvasTexture.ts';
import { windHere } from './wind.ts';

const wood = mix(color.nightDeep, color.persimmon, 0.28);
/** Tints anything the lamps don't reach. */
const shade = mix(color.dusk, color.paper, 0.22);
const woodLit = mix(color.dusk, color.lamp, 0.42);

/** Striped cloth roof: flat strips from the ridge down to a scalloped front edge. */
function awning(light: Color, dark: Color) {
  const positions: number[] = [];
  const colors: number[] = [];
  const strips = 13;
  const width = 4.1;
  const push = (points: number[][], shade: number, i: number) => {
    const c = (i % 2 ? light : dark).clone().multiplyScalar(shade);
    for (const p of points) { positions.push(p[0]!, p[1]!, p[2]!); colors.push(c.r, c.g, c.b); }
  };
  for (let i = 0; i < strips; i++) {
    const l = -width / 2 + (width * i) / strips;
    const r = l + width / strips;
    const back = [3.5, -0.75] as const;
    const front = [2.98, 0.95] as const;
    push([[l, front[0], front[1]], [r, front[0], front[1]], [r, back[0], back[1]], [l, front[0], front[1]], [r, back[0], back[1]], [l, back[0], back[1]]], 0.82, i);
    const m = (l + r) / 2;
    for (let s = 0; s < 8; s++) {
      const a = Math.PI * (s / 8);
      const b = Math.PI * ((s + 1) / 8);
      const h = (r - l) / 2;
      push([[m, front[0], front[1]], [m - Math.cos(a) * h, front[0] - Math.sin(a) * 0.17, front[1]], [m - Math.cos(b) * h, front[0] - Math.sin(b) * 0.17, front[1]]], 1, i);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return g;
}

function Sign({ text, reading, lit = true }: { text: string; reading: string; lit?: boolean }) {
  const texture = useCanvasTexture({ width: 1024, height: 200, font: '112px "Dela Gothic One"', text: text + reading }, (ctx) => {
    ctx.fillStyle = css.paper;
    ctx.fillRect(0, 0, 1024, 200);
    ctx.fillStyle = css.nightDeep;
    ctx.font = '112px "Dela Gothic One"';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const chars = [...text];
    const step = Math.min(250, 860 / chars.length);
    chars.forEach((char, i) => ctx.fillText(char, 512 + (i - (chars.length - 1) / 2) * step, 134));
    ctx.font = '34px "Dela Gothic One"';
    const kana = [...reading];
    const kanaStep = (step * chars.length) / kana.length;
    kana.forEach((char, i) => ctx.fillText(char, 512 + (i - (kana.length - 1) / 2) * kanaStep, 54));
  });
  return (
    <mesh position={[0, 2.5, 0.9]}>
      <planeGeometry args={[3.5, 0.68]} />
      <meshBasicMaterial map={texture} color={lit ? 'white' : shade} />
    </mesh>
  );
}

/** Seigaiha waves on the cloth that covers the counter front. */
function CounterCloth({ lit = true }: { lit?: boolean }) {
  const texture = useCanvasTexture({ width: 1024, height: 256 }, (ctx) => {
    ctx.fillStyle = css.night;
    ctx.fillRect(0, 0, 1024, 256);
    const r = 64;
    for (let row = 0; row < 10; row++) {
      for (let x = -1; x < 10; x++) {
        const cx = x * r * 2 + (row % 2 ? r : 0);
        const cy = row * r * 0.5 + 24;
        for (const [k, fill] of [[1, css.dusk], [0.82, css.night], [0.64, css.dusk], [0.46, css.night], [0.28, css.dusk]] as const) {
          ctx.beginPath();
          ctx.arc(cx, cy, r * k, 0, Math.PI * 2);
          ctx.fillStyle = fill;
          ctx.fill();
        }
      }
    }
    const light = ctx.createLinearGradient(0, 0, 0, 256);
    light.addColorStop(0, `${css.lamp}66`);
    light.addColorStop(0.7, `${css.lamp}00`);
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, 1024, 256);
  });
  return (
    <mesh position={[0, 0.48, 0.71]}>
      <planeGeometry args={[3.5, 0.86]} />
      <meshBasicMaterial map={texture} color={lit ? 'white' : shade} />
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
    ctx.fillStyle = css.paper;
    ctx.fillRect(0, 0, CARD.width, CARD.height);
    if (char.length > 1) {
      ctx.translate(4, (CARD.height - CARD.width) / 2 + 4);
      draw(ctx, pulls(char), CARD.width - 8);
      // Coloring in wipes what's under each shape, so the paper goes back in behind.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = css.paper;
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
    <mesh ref={card} position={position} rotation={[-0.14, 0, tilt]}>
      <planeGeometry args={[0.3, 0.4]} />
      <meshBasicMaterial map={texture} side={DoubleSide} />
    </mesh>
  );
}

const openRoofs = {
  persimmon: awning(color.paper, color.persimmon),
  dusk: awning(color.paper, mix(color.dusk, color.nightDeep, 0.25)),
  lamp: awning(color.paper, color.lamp),
  teal: awning(color.paper, mix(color.current, color.nightDeep, 0.52)),
};
const closedRoof = awning(mix(color.night, color.dusk, 0.9), mix(color.nightDeep, color.dusk, 0.35));

function Frame({ roof }: { roof?: OpenGame['roof'] }) {
  const lit = roof !== undefined;
  const front = lit ? woodLit : mix(color.nightDeep, color.dusk, 0.8);
  const side = lit ? wood : mix(color.nightDeep, color.dusk, 0.4);
  return (
    <>
      {[-1.74, 1.74].map((x) => (
        <mesh key={x} position={[x, 1.46, 0]}>
          <boxGeometry args={[0.03, 2.8, 1.3]} />
          <meshBasicMaterial color={side} />
        </mesh>
      ))}
      {[-1.78, 1.78].flatMap((x) => [0.78, -0.65].map((z) => (
        <mesh key={`${x}${z}`} position={[x, 1.46, z]}>
          <boxGeometry args={[0.1, 2.92, 0.1]} />
          <meshBasicMaterial color={z > 0 ? front : side} />
        </mesh>
      )))}
      <mesh position={[0, 0.48, 0.1]}>
        <boxGeometry args={[3.5, 0.94, 1.18]} />
        <meshBasicMaterial color={side} />
      </mesh>
      <mesh position={[0, 0.97, 0.16]}>
        <boxGeometry args={[3.72, 0.07, 1.34]} />
        <meshBasicMaterial color={front} />
      </mesh>
      <CounterCloth lit={lit} />
      <mesh geometry={roof ? openRoofs[roof] : closedRoof}><meshBasicMaterial vertexColors side={DoubleSide} /></mesh>
    </>
  );
}

function OpenStall({ game, x: street }: { game: OpenGame; x: number }) {
  return (
    <>
      <Frame roof={game.roof} />
      <mesh position={[0, 1.55, -0.62]}>
        <planeGeometry args={[3.5, 2.4]} />
        <meshBasicMaterial color={mix(color.lamp, color.persimmon, 0.35)} />
      </mesh>
      {game.wares.map((char, i) => {
        const x = (i - (game.wares.length - 1) / 2) * 0.44;
        return <Card key={char} char={char} position={[x, 1.19, 0.5 - Math.abs(x) * 0.08]} tilt={-x * 0.07} street={street} />;
      })}
      <Sign text={game.sign} reading={game.reading} />
      <group position={[0, 2.14, 0.86]}><Noren rows={game.cloth} /></group>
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
    door.current?.position.set(jolt * 0.4, 1.6 + lift, 0.72 + jolt);
  });

  const shutter = useCanvasTexture({ width: 512, height: 256 }, (ctx) => {
    for (let y = 0; y < 256; y += 16) {
      const slat = ctx.createLinearGradient(0, y, 0, y + 16);
      slat.addColorStop(0, css.dusk);
      slat.addColorStop(0.75, css.night);
      slat.addColorStop(1, css.nightDeep);
      ctx.fillStyle = slat;
      ctx.fillRect(0, y, 512, 16);
    }
  });
  return (
    <>
      <Frame />
      {tease !== 'hammer' && <mesh position={[0, 1.17, 0.69]} material={gap}><planeGeometry args={[3.46, 0.34]} /></mesh>}
      <mesh ref={door} position={[0, 1.6, 0.72]}>
        <planeGeometry args={[3.46, 1.2]} />
        <meshBasicMaterial map={shutter} />
      </mesh>
      {tease === 'hammer' && <points ref={grains} geometry={dust.geometry} material={dust.material} />}
      <Sign text="準備中" reading="じゅんびちゅう" lit={false} />
    </>
  );
}

/** `here` means the player is standing in front of it. */
export function Stall({ game, x, here }: { game: Game; x: number; here: boolean }) {
  return <group position={[x, 0, 0]}>{game.open ? <OpenStall game={game} x={x} /> : <ClosedStall tease={game.tease} here={here} />}</group>;
}
