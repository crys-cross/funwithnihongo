import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, ShaderMaterial } from 'three';
import { color } from './theme.ts';
import { useDispose } from './useDispose.ts';
import { wind, windGlsl } from './wind.ts';

const COUNT = 150;

/** Sparks from the grills, drifting up through the lantern light. */
export function Embers({ from, to }: { from: number; to: number }) {
  const { geometry, material } = useMemo(() => {
    const seeds = Array.from({ length: COUNT * 4 }, () => Math.random());
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(new Float32Array(COUNT * 3), 3));
    geometry.setAttribute('seed', new Float32BufferAttribute(seeds, 4));
    const material = new ShaderMaterial({
      transparent: true, depthWrite: false, blending: AdditiveBlending,
      uniforms: { wind, time: { value: 4 }, span: { value: [from, to] }, warm: { value: color.lamp }, hot: { value: color.persimmon } },
      vertexShader: /* glsl */ `
        uniform float time; uniform vec2 span; attribute vec4 seed; varying float vLight; varying float vHot;
        ${windGlsl}
        void main() {
          float life = fract(seed.w + time * (0.025 + seed.y * 0.035));
          vec3 p = vec3(mix(span.x, span.y, seed.x), life * 8.5, mix(-3.6, 3.4, seed.z));
          p.x += sin(time * (0.4 + seed.y) + seed.w * 40.0) * 0.45 * (0.3 + life);
          p.x += windHere(p.x) * (0.5 + seed.y);
          p.z += cos(time * (0.3 + seed.x) + seed.y * 40.0) * 0.3;
          vec4 view = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = min(projectionMatrix[1][1] * (10.0 + seed.y * 14.0) / -view.z, 14.0);
          vLight = smoothstep(0.0, 0.1, life) * smoothstep(1.0, 0.45, life) * (0.6 + 0.4 * sin(time * 5.0 + seed.w * 60.0));
          vHot = seed.z;
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 warm, hot; varying float vLight; varying float vHot;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          gl_FragColor = vec4(mix(warm, hot, vHot * 0.6), smoothstep(1.0, 0.1, d) * vLight * 0.9);
          #include <colorspace_fragment>
        }`,
    });
    return { geometry, material };
  }, [from, to]);
  useDispose(() => [geometry, material]);
  useFrame(({ clock, frameloop }) => { if (frameloop === 'always') material.uniforms.time!.value = 4 + clock.elapsedTime; });
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
