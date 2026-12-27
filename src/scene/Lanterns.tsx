import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending, BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, LatheGeometry,
  type Group, Object3D, ShaderMaterial, type Texture, Vector2, Vector3,
} from 'three';
import { games } from '../games/registry.ts';
import { COVERED, passage } from './Curtain.tsx';
import { isPhone } from './paintQueue.ts';
import { ALL, lamps, NEAR, spread } from './painted.ts';
import { stallX } from './street.ts';
import { color, mix } from './theme.ts';
import { useCanvasTexture } from './useCanvasTexture.ts';
import { windHere } from './wind.ts';

/** The first character of every stall's sign. */
const marks = games.map((game) => (game.open ? game.sign[0]! : '準'));

type Point = [x: number, y: number, z: number];
export type LanternString = { from: Point; to: Point; sag: number; count: number; size: number };

const body = new LatheGeometry(
  Array.from({ length: 33 }, (_, i) => {
    const t = i / 32;
    const swell = Math.sin(Math.PI * (0.14 + t * 0.72));
    const rib = Math.abs(Math.sin(t * Math.PI * 8)) * 0.009;
    return new Vector2(0.3 * swell + rib, t * 0.86 - 0.43);
  }),
  20,
);
const cap = new LatheGeometry([new Vector2(0, -0.045), new Vector2(0.15, -0.045), new Vector2(0.15, 0.045), new Vector2(0, 0.045)], 16);

const litGlsl = /* glsl */ `
  uniform float spread, arrival; attribute float order;
  float wait_(float x) { return abs(x - arrival) + order; }
  float lit(float x) { return smoothstep(0.0, 0.5, spread - wait_(x)); }
  float flare(float x) { return 0.55 * lit(x) * exp(-max(spread - wait_(x) - 0.3, 0.0) * 1.1); }`;

const paper = new ShaderMaterial({
  uniforms: {
    ...lamps, unlit: { value: color.dusk }, time: { value: 0 }, core: { value: color.paper }, lamp: { value: color.lamp }, rim: { value: color.persimmon },
    ink: { value: mix(color.persimmon, color.nightDeep, 0.62) }, letters: { value: null as Texture | null },
  },
  vertexShader: /* glsl */ `
    uniform float time; attribute float letter; varying vec2 vUv; varying vec3 vIn; varying float vFace, vFlame, vLit, vLetter;
    ${litGlsl}
    void main() {
      vUv = uv; vIn = position; vLetter = letter;
      float x = instanceMatrix[3].x;
      vLit = lit(x);
      float who = x * 3.1 + instanceMatrix[3].z;
      vFlame = 0.95 + 0.05 * sin(time * 2.3 + who) * sin(time * 5.1 + who * 2.0) + flare(x) * 0.4;
      vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vec3 n = normalize(mat3(modelViewMatrix * instanceMatrix) * normal);
      vFace = abs(dot(n, normalize(-view.xyz)));
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 core, lamp, rim, unlit, ink; uniform sampler2D letters; varying vec2 vUv; varying vec3 vIn; varying float vFace, vFlame, vLit, vLetter;
    void main() {
      float up = abs(vUv.y - 0.44) * 2.0;
      // Glowing paper: pale at the heart, amber around it, and a warm edge.
      vec3 c = mix(mix(rim, lamp, 0.45), lamp, smoothstep(0.05, 0.6, vFace));
      c = mix(c, core, smoothstep(0.35, 1.0, vFace) * (1.0 - smoothstep(0.1, 1.05, up)) * 0.72 * vFlame);
      c = mix(c, mix(rim, lamp, 0.35), smoothstep(0.6, 1.0, up) * 0.7);
      float rib = abs(fract(vUv.y * 8.0) - 0.5) * 2.0;
      float fine = clamp(1.0 - fwidth(vUv.y) * 14.0, 0.0, 1.0);
      c *= 1.0 - 0.16 * smoothstep(0.7, 1.0, rib) * fine;
      if (vLetter >= 0.0 && vIn.z > 0.0) {
        vec2 at = vIn.xy / vec2(0.42, 0.5) + 0.5;
        float mark = at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0 ? texture2D(letters, vec2((vLetter + at.x) / ${marks.length.toFixed(1)}, at.y)).a : 0.0;
        c = mix(c, ink, mark * 0.9);
      }
      c = mix(unlit * (0.42 + 0.3 * vFace), c * vFlame, vLit);
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
});

const glow = new ShaderMaterial({
  uniforms: { ...lamps, tint: { value: color.lamp } },
  vertexShader: /* glsl */ `
    attribute float size; varying float vLit;
    ${litGlsl}
    void main() {
      vLit = lit(position.x) + flare(position.x);
      vec4 view = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * view;
      gl_PointSize = min(size * projectionMatrix[1][1] * 520.0 / -view.z, 420.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 tint; varying float vLit;
    void main() {
      float d = 1.0 - min(length(gl_PointCoord - 0.5) * 2.0, 1.0);
      gl_FragColor = vec4(tint, d * d * d * 0.34 * vLit);
      #include <colorspace_fragment>
    }`,
  transparent: true, depthWrite: false, blending: AdditiveBlending,
});

type Lantern = { at: Vector3; size: number; order: number; letter: number };

/** Two at the corners of every open stall, with the first character of its sign. */
const corners = (): Lantern[] => games.flatMap((game, i) => (game.open
  ? [-1, 1].map((side) => ({ at: new Vector3(stallX(i) + side * 1.99, 1.98, 0.62), size: 0.66, order: 0, letter: i })) : []));

function layout(strings: LanternString[]) {
  const lanterns: Lantern[] = corners();
  const cords: Vector3[] = [];
  for (const { from, to, sag, count, size } of strings) {
    const a = new Vector3(...from);
    const b = new Vector3(...to);
    const curve = new CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => {
      const t = i / 12;
      const p = a.clone().lerp(b, t);
      p.y -= sag * 4 * t * (1 - t);
      return p;
    }));
    const points = curve.getPoints(40);
    points.slice(1).forEach((p, i) => cords.push(points[i]!, p));
    for (let i = 0; i < count; i++) {
      const at = curve.getPoint((i + 0.5) / count);
      at.y -= 0.52 * size;
      // Outward from where the player arrived, the back rows a little later.
      lanterns.push({ at, size, order: Math.abs(at.z) * 0.3 + ((i * 0.618) % 1) * 0.7, letter: -1 });
    }
  }
  return { lanterns, cords };
}

/** Lit paper lanterns, hung along sagging cords and at the corners of the stalls. */
export function Lanterns({ strings, entered, playing, still }: { strings: LanternString[]; entered: boolean; playing: boolean; still: boolean }) {
  const group = useRef<Group>(null);
  const letters = useCanvasTexture({ width: 128 * marks.length, height: 128, font: '104px "Dela Gothic One"', text: marks.join('') }, (ctx) => {
    ctx.font = '104px "Dela Gothic One"';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    marks.forEach((mark, i) => ctx.fillText(mark, i * 128 + 64, 68));
  });
  paper.uniforms.letters!.value = letters;
  const { lanterns, cords } = useMemo(() => layout(strings), [strings]);
  const bodies = useRef<InstancedMesh>(null);
  const tops = useRef<InstancedMesh>(null);
  const bottoms = useRef<InstancedMesh>(null);

  const cordGeometry = useMemo(() => new BufferGeometry().setFromPoints(cords), [cords]);
  const glowGeometry = useMemo(() => {
    const g = new BufferGeometry().setFromPoints(lanterns.map((l) => l.at));
    g.setAttribute('size', new Float32BufferAttribute(lanterns.map((l) => l.size * 2.6), 1));
    g.setAttribute('order', new Float32BufferAttribute(lanterns.map((l) => l.order), 1));
    return g;
  }, [lanterns]);
  const bodyGeometry = useMemo(() => {
    const g = body.clone();
    g.setAttribute('order', new InstancedBufferAttribute(new Float32Array(lanterns.map((l) => l.order)), 1));
    g.setAttribute('letter', new InstancedBufferAttribute(new Float32Array(lanterns.map((l) => l.letter)), 1));
    return g;
  }, [lanterns]);

  const place = useMemo(() => {
    const dummy = new Object3D();
    return (time: number) => {
      lanterns.forEach(({ at, size }, i) => {
        const push = windHere(at.x);
        const swing = Math.sin(time * 0.9 + at.x * 1.7 + at.z) * 0.05 + push * (0.42 + 0.14 * Math.sin(time * 6 + at.x * 2.3));
        dummy.rotation.set(swing * 0.5, 0, swing);
        dummy.scale.setScalar(size);
        // It hangs, so it swings from the cord and not from its middle.
        const hang = 0.52 * size;
        const x = at.x + Math.sin(swing) * hang;
        const y0 = at.y + (1 - Math.cos(swing)) * hang;
        dummy.position.set(x, y0, at.z);
        dummy.updateMatrix();
        glowGeometry.attributes.position!.setXYZ(i, x, y0, at.z);
        bodies.current?.setMatrixAt(i, dummy.matrix);
        for (const [mesh, y] of [[tops.current, 0.46], [bottoms.current, -0.46]] as const) {
          dummy.position.set(x - Math.sin(swing) * y * size, y0 + Math.cos(swing) * y * size, at.z);
          dummy.updateMatrix();
          mesh?.setMatrixAt(i, dummy.matrix);
        }
      });
      for (const mesh of [bodies.current, tops.current, bottoms.current]) if (mesh) mesh.instanceMatrix.needsUpdate = true;
      glowGeometry.attributes.position!.needsUpdate = true;
    };
  }, [glowGeometry, lanterns]);

  useLayoutEffect(() => place(0), [place]);
  useFrame(({ clock, size }, delta) => {
    // On a phone they'd hang behind the answer box, whichever way it's held.
    if (group.current) group.current.visible = !(playing && (isPhone(Math.min(screen.width, screen.height)) || size.width / size.height < 0.8)) || (passage.value >= 0 && passage.value < COVERED);
    const time = still ? 0 : clock.elapsedTime;
    place(time);
    paper.uniforms.time!.value = time;
    if (still) spread.value = ALL;
    else if (spread.value < (entered ? ALL : NEAR)) spread.value += Math.min(delta, 0.05) * (entered ? 20 : 4.2);
  });

  const count = lanterns.length;
  return (
    <group ref={group}>
      <instancedMesh ref={bodies} args={[bodyGeometry, paper, count]} frustumCulled={false} />
      {[tops, bottoms].map((ref, i) => (
        <instancedMesh key={i} ref={ref} args={[cap, undefined, count]} frustumCulled={false}>
          <meshBasicMaterial color={color.nightDeep} />
        </instancedMesh>
      ))}
      <lineSegments geometry={cordGeometry}><lineBasicMaterial color={color.nightDeep} /></lineSegments>
      <points geometry={glowGeometry} material={glow} frustumCulled={false} />
    </group>
  );
}
