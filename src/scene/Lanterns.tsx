import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending, BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, InstancedBufferAttribute, InstancedMesh, LatheGeometry,
  Object3D, ShaderMaterial, Vector2, Vector3,
} from 'three';
import { color } from './theme.ts';
import { windHere } from './wind.ts';

type Point = [x: number, y: number, z: number];
export type LanternString = { from: Point; to: Point; sag: number; count: number; size: number };

const body = new LatheGeometry(
  Array.from({ length: 33 }, (_, i) => {
    const t = i / 32;
    const swell = Math.sin(Math.PI * (0.14 + t * 0.72));
    const rib = Math.abs(Math.sin(t * Math.PI * 8)) * 0.022;
    return new Vector2(0.3 * swell + rib, t * 0.86 - 0.43);
  }),
  20,
);
const cap = new LatheGeometry([new Vector2(0, -0.045), new Vector2(0.15, -0.045), new Vector2(0.15, 0.045), new Vector2(0, 0.045)], 16);

/** How far the light has spread along the street from the open stall. */
const spread = { value: 0 };
/** Before the player enters, only the lanterns in view are lit. */
const NEAR = 6.2;
const ALL = 90;
const litGlsl = /* glsl */ `
  uniform float spread; attribute float order;
  float lit() { return smoothstep(0.0, 0.5, spread - order); }
  float flare() { return 0.55 * lit() * exp(-max(spread - order - 0.3, 0.0) * 1.1); }`;

const paper = new ShaderMaterial({
  uniforms: { spread, unlit: { value: color.dusk }, time: { value: 0 }, core: { value: color.paper }, lamp: { value: color.lamp }, rim: { value: color.persimmon } },
  vertexShader: /* glsl */ `
    uniform float time; varying vec2 vUv; varying float vFace; varying float vFlame; varying float vLit;
    ${litGlsl}
    void main() {
      vUv = uv;
      vLit = lit();
      float who = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z;
      vFlame = 0.95 + 0.05 * sin(time * 2.3 + who) * sin(time * 5.1 + who * 2.0) + flare() * 0.4;
      vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      vec3 n = normalize(mat3(modelViewMatrix * instanceMatrix) * normal);
      vFace = abs(dot(n, normalize(-view.xyz)));
      gl_Position = projectionMatrix * view;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 core, lamp, rim, unlit; varying vec2 vUv; varying float vFace; varying float vFlame; varying float vLit;
    void main() {
      float middle = 1.0 - abs(vUv.y - 0.46) * 2.0;
      vec3 c = mix(rim, lamp, smoothstep(0.1, 0.62, vFace));
      c = mix(c, core, smoothstep(0.55, 1.0, vFace) * smoothstep(0.1, 0.9, middle) * 0.85 * vFlame);
      c = mix(unlit * (0.62 + 0.3 * vFace), c, vLit);
      float rib = abs(fract(vUv.y * 8.0) - 0.5) * 2.0;
      c *= 1.0 - 0.2 * smoothstep(0.72, 1.0, rib);
      gl_FragColor = vec4(c * vFlame, 1.0);
      #include <colorspace_fragment>
    }`,
});

const glow = new ShaderMaterial({
  uniforms: { spread, tint: { value: color.lamp } },
  vertexShader: /* glsl */ `
    attribute float size; varying float vLit;
    ${litGlsl}
    void main() {
      vLit = lit() + flare();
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

function layout(strings: LanternString[]) {
  const lanterns: { at: Vector3; size: number; order: number }[] = [];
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
      // Outward from the open stall, the back rows a little later.
      lanterns.push({ at, size, order: Math.abs(at.x) + Math.abs(at.z) * 0.3 + ((i * 0.618) % 1) * 0.7 });
    }
  }
  return { lanterns, cords };
}

/** Lit paper lanterns hung along sagging cords. */
export function Lanterns({ strings, entered, still }: { strings: LanternString[]; entered: boolean; still: boolean }) {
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
  useFrame(({ clock }, delta) => {
    const time = still ? 0 : clock.elapsedTime;
    place(time);
    paper.uniforms.time!.value = time;
    if (still) spread.value = ALL;
    else if (spread.value < (entered ? ALL : NEAR)) spread.value += Math.min(delta, 0.05) * (entered ? 20 : 4.2);
  });

  const count = lanterns.length;
  return (
    <group>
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
