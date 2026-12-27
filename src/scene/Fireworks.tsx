import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferGeometry, Color, Float32BufferAttribute, MathUtils, Points, ShaderMaterial, Vector2, Vector3 } from 'three';
import { play } from '../sound.ts';
import { type Cue, onCue, type Spot } from './cues.ts';
import { glows, halfView, REACH, skyPoint, toView } from './sky.ts';
import { color } from './theme.ts';
import { useDispose } from './useDispose.ts';

const POOL = 16;
/** Seconds a shell climbs before it opens. */
const RISE = 0.3;
const DEPTH = 24;
/** Each spark is drawn a few times along its path, which makes a streak. */
const TRAIL = 9;
const FINISH = '完';

const vertexShader = /* glsl */ `
  uniform float age, spread, fall, hang, life, streak, pixels; uniform vec3 from; attribute vec2 own;
  varying float vFade, vHeat, vInner;
  void main() {
    float speed = own.x;
    float lag = own.y;
    vec4 at;
    float size;
    if (age < 0.0) {
      // Climbing: one bright head and a thin tail.
      // Each spark fills the gaps in the others' tails, so the trail reads as one line.
      lag = clamp(lag + fract(speed * 57.3) / ${TRAIL.toFixed(1)}, 0.0, 1.0);
      float t = clamp(1.0 + age / ${RISE.toFixed(2)} - lag * 0.24, 0.0, 1.0);
      at = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      at.xyz += from * (1.0 - t) * (1.0 - t);
      at.x += sin(t * 18.0 + speed * 40.0) * 0.012 * spread * lag;
      float shown = step(0.93, fract(speed * 91.7));
      vFade = shown * (1.0 - lag) * smoothstep(0.0, 0.15, t);
      vHeat = 0.8 - lag * 0.6;
      size = 0.052 * (1.0 - 0.6 * lag);
    } else {
      float t = max(age - lag * streak, 0.0);
      float open = 1.0 - exp(-t * 3.0 * speed);
      at = modelMatrix * vec4(position * open * spread, 1.0);
      // Gravity pulls down the screen, however the shell is turned.
      float drop = max(t - hang, 0.0);
      at.y -= drop * drop * fall * spread;
      float left = clamp(1.0 - age / life, 0.0, 1.0);
      float twinkle = 0.55 + 0.45 * sin(age * 30.0 + speed * 300.0);
      vFade = smoothstep(0.0, 0.08, age) * smoothstep(0.0, 0.55, left) * mix(1.0, twinkle, smoothstep(0.45, 0.8, age / life));
      vFade *= (1.0 - lag) * (1.0 - lag);
      vHeat = exp(-age * 4.5) + 0.25 * (1.0 - lag) * step(lag, 0.01);
      size = mix(0.022, 0.04, exp(-age * 3.0)) * (1.0 - 0.55 * lag);
    }
    vInner = step(length(position), 0.7);
    vec4 view = viewMatrix * at;
    gl_Position = projectionMatrix * view;
    gl_PointSize = max(size * spread * projectionMatrix[1][1] * pixels / -view.z, 1.5) * 2.0;
  }`;

// Sparks cover what's behind them. If they only added light, orange over an indigo sky would turn pink.
const fragmentShader = /* glsl */ `
  uniform vec3 tint, heart, core; varying float vFade, vHeat, vInner;
  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float body = smoothstep(0.62, 0.3, d);
    float halo = pow(max(1.0 - d, 0.0), 2.0) * 0.45;
    vec3 c = mix(mix(tint, heart, vInner), core, clamp(vHeat, 0.0, 0.9));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
    float light = max(body, halo) * vFade;
    gl_FragColor = vec4(gl_FragColor.rgb * light, body * vFade);
  }`;

type Shell = { geometry: BufferGeometry; fall: number; hang: number; life: number; streak: number };

/** `points` are where the sparks end up, 1 being the edge of the shell. */
function sparks(points: [x: number, y: number, z: number, speed: number][], trail = TRAIL) {
  const positions: number[] = [];
  const own: number[] = [];
  for (const [x, y, z, speed] of points) {
    for (let i = 0; i < trail; i++) { positions.push(x, y, z); own.push(speed, i / trail); }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('own', new Float32BufferAttribute(own, 2));
  return geometry;
}

function ball(count: number, reach: (i: number) => number) {
  return Array.from({ length: count }, (_, i): [number, number, number, number] => {
    const y = 1 - (2 * (i + 0.5)) / count;
    const r = Math.sqrt(1 - y * y);
    const a = i * 2.39996;
    const far = reach(i);
    return [Math.cos(a) * r * far, y * far, Math.sin(a) * r * far, 0.85 + Math.random() * 0.3];
  });
}

const ring = (count: number, far: number) => Array.from({ length: count }, (_, i): [number, number, number, number] => {
  const a = (i / count) * Math.PI * 2;
  return [Math.cos(a) * far, Math.sin(a) * far, 0, 0.95 + Math.random() * 0.1];
});

/** The character's 16x16 bitmap, one spark per dot, like the LED curtain. */
function letter(char: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.font = '16px "DotGothic16"';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(char, 8, 8);
  const { data } = ctx.getImageData(0, 0, 16, 16);
  const points: [number, number, number, number][] = [];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) if (data[(y * 16 + x) * 4 + 3]! > 127) points.push([(x - 7.5) / 8, (7.5 - y) / 8, 0, 1]);
  }
  return points;
}

const shapes = {
  chrysanthemum: (): Shell => ({ geometry: sparks(ball(110, (i) => (i % 3 ? 1 : 0.55))), fall: 0.16, hang: 0.2, life: 2, streak: 0.24 }),
  ring: (): Shell => ({ geometry: sparks([...ring(44, 1), ...ball(26, () => 0.38)]), fall: 0.14, hang: 0.3, life: 1.9, streak: 0.16 }),
  willow: (): Shell => ({ geometry: sparks(ball(80, (i) => 0.7 + (i % 4) * 0.1), 12), fall: 0.3, hang: 0.15, life: 2.9, streak: 0.62 }),
  letter: (): Shell => ({ geometry: sparks(letter(FINISH), 4), fall: 0.12, hang: 1.7, life: 3.4, streak: 0.12 }),
};
type Shape = keyof typeof shapes;
/** A shape made for one answer, from the player's own strokes. */
const written = (points: Spot[]): Shell => ({ geometry: sparks(points.map(({ x, y }) => [x, y, 0, 1]), 5), fall: 0.12, hang: 0.9, life: 2.3, streak: 0.12 });
const bursts: Shape[] = ['chrysanthemum', 'ring', 'chrysanthemum', 'willow'];

/** Fireworks behind a game: one per right answer, a volley at the finish, then a slow few until the player moves on. */
export function Fireworks() {
  const { gl, camera, size } = useThree();
  const shells = useMemo(() => Object.fromEntries(Object.entries(shapes).map(([name, make]) => [name, make()])) as Record<Shape, Shell>, []);
  const pool = useMemo(() => Array.from({ length: POOL }, () => {
    const material = new ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, depthWrite: false,
      uniforms: {
        age: { value: 0 }, spread: { value: 1 }, fall: { value: 0 }, hang: { value: 0 }, life: { value: 1 }, streak: { value: 0 }, pixels: { value: 1 },
        from: { value: new Vector3() }, tint: { value: new Color() }, heart: { value: new Color() }, core: { value: color.paper },
      },
    });
    const points = new Points(shells.chrysanthemum.geometry, material);
    points.visible = false;
    points.frustumCulled = false;
    points.renderOrder = 3;
    return points;
  }), [shells]);
  useDispose(() => [...Object.values(shells).map((shell) => shell.geometry), ...pool.map((points) => points.material as ShaderMaterial)]);
  const next = useRef(0);
  const count = useRef(0);
  const heat = useRef([0, 0, 0]);
  /** Shapes made for one answer, freed when their place in the pool is used again. */
  const { current: own } = useRef(new Map<Points, BufferGeometry>());
  const screen = useRef(size);
  screen.current = size;

  // The character needs its web font. Until then it's drawn with whatever font there is.
  useEffect(() => {
    let current = true;
    void document.fonts.load('16px "DotGothic16"', FINISH).then(() => {
      if (!current) return;
      shells.letter.geometry.dispose();
      shells.letter = shapes.letter();
    }, () => {});
    return () => { current = false; };
  }, [shells]);

  useEffect(() => {
    const waiting = new Set<ReturnType<typeof setTimeout>>();
    const later = (ms: number, act: () => void) => {
      const timer = setTimeout(() => { waiting.delete(timer); act(); }, ms);
      waiting.add(timer);
    };
    const quiet = () => { waiting.forEach(clearTimeout); waiting.clear(); };

    /** `radius` is a share of half the view's height. */
    const launch = (shape: Shape | Shell, view: Vector2, radius: number, tint: Color, heart?: Color) => {
      const aspect = screen.current.width / screen.current.height;
      const points = pool[next.current++ % POOL]!;
      const { geometry, ...shell } = typeof shape === 'string' ? shells[shape] : shape;
      const { uniforms } = points.material as ShaderMaterial;
      own.get(points)?.dispose();
      own.delete(points);
      if (typeof shape !== 'string') own.set(points, geometry);
      points.geometry = geometry;
      points.position.copy(skyPoint(view, DEPTH, aspect, camera.position));
      points.quaternion.copy(camera.quaternion);
      if (shape === 'ring') { points.rotateX(0.5 + Math.random() * 0.6); points.rotateY(Math.random() - 0.5); }
      else if (typeof shape === 'string' && shape !== 'letter') points.rotation.set(Math.random() * 3, Math.random() * 3, 0);
      points.visible = true;
      const spread = radius * REACH * DEPTH;
      for (const [name, value] of Object.entries(shell)) uniforms[name]!.value = value;
      uniforms.age!.value = -RISE;
      uniforms.spread!.value = spread;
      (uniforms.from!.value as Vector3).set((Math.random() - 0.5) * spread * 0.6, -spread * 2.4, 0);
      (uniforms.tint!.value as Color).copy(tint);
      (uniforms.heart!.value as Color).copy(heart ?? (tint === color.persimmon ? color.lamp : tint === color.lamp ? color.persimmon : color.paper));
      later(RISE * 1000, () => {
        const third = Math.min(2, Math.max(0, Math.floor((view.x + 1) * 1.5)));
        const { at, tint: light } = glows[third]!;
        const half = halfView(aspect);
        at.set(view.x * half.x, view.y * half.y, at.z);
        light.copy(tint);
        heat.current[third] = 1;
      });
    };

    /** Places clear of the results: around them on wide screens, above and below on tall ones. */
    const edge = (n: number) => {
      const side = n % 2 ? 1 : -1;
      if (screen.current.width > screen.current.height) return new Vector2(side * (0.5 + Math.random() * 0.36), -0.15 + Math.random() * 0.85);
      return new Vector2(side * (0.15 + Math.random() * 0.6), n % 3 === 2 ? -0.62 - Math.random() * 0.1 : 0.5 + Math.random() * 0.35);
    };

    const stop = onCue((message: Cue) => {
      if (message.kind === 'burst') {
        const canvas = gl.domElement.getBoundingClientRect();
        const [main, heart] = message.colors ? message.colors.map((c) => new Color(c)) as [Color, Color] : [color[message.tint]];
        const shape = message.sparks?.length ? written(message.sparks) : bursts[count.current++ % bursts.length]!;
        launch(shape, toView(message.at, canvas), message.radius / (canvas.height / 2), main, heart);
      }
      if (message.kind === 'clear') quiet();
      if (message.kind === 'finale') {
        quiet();
        const tall = screen.current.width < screen.current.height;
        const own = color[message.tint];
        const tints = [own, color.lamp, own, color.paper];
        const scale = tall ? 0.75 : 1;
        // The character opens as the finish tune starts.
        const canvas = gl.domElement.getBoundingClientRect();
        const above = toView(message.at, canvas);
        const size = message.radius / (canvas.height / 2);
        later(200, () => launch('letter', above, size, color.lamp));
        for (let i = 0; i < 9; i++) {
          later(750 + i * 330 + Math.random() * 160, () => {
            const view = edge(i);
            launch(i % 4 === 3 ? 'willow' : i % 3 === 1 ? 'ring' : 'chrysanthemum', view, (0.3 + Math.random() * 0.16) * scale, tints[i % tints.length]!);
            later(RISE * 1000, () => play('boom', 0, view.x * 0.7));
          });
        }
        const linger = (n: number) => later(3200 + Math.random() * 2600, () => {
          if (!document.hidden) launch(bursts[n % bursts.length]!, edge(n), (0.24 + Math.random() * 0.1) * scale, tints[n % tints.length]!);
          linger(n + 1);
        });
        later(3600, () => linger(0));
      }
    });
    return () => { stop(); quiet(); };
  }, [camera, gl, pool, shells, own]);

  useFrame((_, delta) => {
    const step = Math.min(delta, 0.05);
    const pixels = gl.domElement.height / 2;
    for (const points of pool) {
      if (!points.visible) continue;
      const { age, life, pixels: scale } = (points.material as ShaderMaterial).uniforms;
      age!.value += step;
      scale!.value = pixels;
      if (age!.value >= life!.value) points.visible = false;
    }
    // Quick answers share one slow swell of light instead of flashing, and it never gets bright enough to strobe.
    glows.forEach((glow, i) => {
      heat.current[i]! *= Math.exp(-step * 2.2);
      glow.at.z = MathUtils.damp(glow.at.z, heat.current[i]! * 0.15, 7, step);
    });
  });

  useEffect(() => () => { for (const glow of glows) glow.at.z = 0; own.forEach((geometry) => geometry.dispose()); own.clear(); }, [own]);

  return <>{pool.map((points, i) => <primitive key={i} object={points} />)}</>;
}
