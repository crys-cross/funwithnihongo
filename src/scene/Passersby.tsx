import { useFrame, useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import { DoubleSide, InstancedBufferAttribute, InstancedMesh, PlaneGeometry, ShaderMaterial } from 'three';
import { lampGlsl, lamps } from './painted.ts';
import { BAY, crowd } from './paintSpec.ts';
import { color } from './theme.ts';
import { paint } from './usePaint.ts';
import { useDispose } from './useDispose.ts';

const BEHIND = 12;
/** People stopped to look: at the shrine steps, and beside a couple of stalls. Position, then who. */
const LOOKING: [x: number, z: number, who: number][] = [
  [BAY * 0.5 - 0.62, -1.5, 0], [BAY * 0.5 + 0.12, -1.7, 1], [BAY * 0.5 + 0.72, -1.4, 2], [BAY * 0.5 - 0.1, -3.9, 3],
  [BAY * 1.5 + 0.3, -1.9, 4], [BAY * 1.5 + 0.95, -1.8, 3], [BAY * 2.5 - 0.5, -1.8, 1], [BAY * 2.5 + 0.1, -1.7, 2], [BAY * 3.5 + 0.2, -1.9, 0],
];

/** People strolling past, mostly behind the stalls, and a few who have stopped to look. Strollers keep near the camera, so the street never runs out of them. */
export function Passersby({ still }: { still: boolean }) {
  const { size } = useThree();
  const tall = size.width / size.height < 0.8;

  const mesh = useMemo(() => {
    const geometry = new PlaneGeometry(0.5, 1.125, 1, 6).translate(0, 0.5625, 0);
    const crowded: { who: [look: number, x: number, pace: number, z: number]; spare?: boolean }[] = [];
    // The only one who walks in front, on narrow screens where a stall fills the view.
    crowded.push({ who: [0, 0.3, 0.62, 1.9] });
    // These stand still: no pace, and their place where the others keep a head start.
    for (const [x, z, look] of LOOKING) crowded.push({ who: [look, x, 0, z] });
    for (let i = 0; i < BEHIND; i++) {
      const pace = 0.32 + ((i * 0.37) % 1) * 0.36;
      crowded.push({ who: [i % crowd.walkers, (i * 0.618034) % 1, i % 3 === 1 ? -pace : pace, -4.6 + (i / BEHIND) * 1.9], spare: i % 2 === 1 });
    }
    // Furthest first, so nearer people are drawn over them.
    crowded.sort((a, b) => a.who[3] - b.who[3]);
    geometry.setAttribute('who', new InstancedBufferAttribute(new Float32Array(crowded.flatMap((one) => one.who)), 4));
    geometry.setAttribute('spare', new InstancedBufferAttribute(new Float32Array(crowded.map((one) => (one.spare ? 1 : 0))), 1));
    const material = new ShaderMaterial({
      side: DoubleSide, transparent: true, depthWrite: false,
      uniforms: { ...lamps, ...paint.people, time: { value: 0 }, front: { value: 0 }, few: { value: 0 }, haze: { value: color.dusk }, lamp: { value: color.lamp } },
      vertexShader: /* glsl */ `
        uniform float time, front, few; attribute vec4 who; attribute float spare; varying vec2 vUv; varying float vFar, vX;
        void main() {
          float ahead = step(0.0, who.w);
          float walks = step(0.01, abs(who.z));
          float reach = mix(12.0, 7.5, ahead);
          float x = mod(who.y * reach * 2.0 + time * who.z - cameraPosition.x + reach, reach * 2.0) - reach + cameraPosition.x;
          x = mix(who.y, x, walks);
          float stride = time * abs(who.z) * 8.0 + who.y * 40.0;
          vec3 p = position * 1.5 * mix(1.0, front, ahead) * (1.0 - few * spare);
          // Hems swing and heads bob a little with every step.
          p.x += sin(stride) * 0.045 * (1.0 - uv.y) * (1.0 - uv.y) * walks;
          p.y += abs(cos(stride)) * 0.022 * walks;
          p.x += sin(time * 0.7 + who.y * 9.0) * 0.012 * uv.y * (1.0 - walks);
          p.x *= who.z < 0.0 ? -1.0 : 1.0;
          vUv = vec2((who.x + uv.x) / ${crowd.columns.toFixed(1)}, (uv.y + walks) / ${crowd.rows.toFixed(1)});
          vFar = clamp(-who.w / 4.5, 0.0, 1.0);
          vX = x;
          gl_Position = projectionMatrix * viewMatrix * vec4(p + vec3(x, 0.0, who.w), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; uniform float shown; uniform vec3 haze, lamp; varying vec2 vUv; varying float vFar, vX;
        ${lampGlsl}
        void main() {
          vec4 c = texture2D(map, vUv);
          if (c.a * shown < 0.02) discard;
          // Lantern light catches their heads and shoulders.
          float rim = clamp(c.a - texture2D(map, vUv + vec2(0.0, 0.012)).a, 0.0, 1.0);
          vec3 tone = mix(c.rgb, haze * 0.8, 0.1 + vFar * 0.25);
          gl_FragColor = vec4(lampLit(mix(tone, lamp, rim * 0.55), vX, 1.0), c.a * shown);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new InstancedMesh(geometry, material, crowded.length);
    mesh.frustumCulled = false;
    return mesh;
  }, []);
  useDispose(() => [mesh.geometry, mesh.material as ShaderMaterial]);

  useFrame(({ clock }) => {
    const { time, front, few } = (mesh.material as ShaderMaterial).uniforms;
    // Phones see fewer people, and with animation off nobody is caught standing in front of the stall.
    few!.value = tall ? 1 : 0;
    front!.value = tall && !still ? 1 : 0;
    time!.value = still ? 7 : clock.elapsedTime;
  });
  return <primitive object={mesh} />;
}
