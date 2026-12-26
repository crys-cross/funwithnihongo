import { useFrame, useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import { DoubleSide, InstancedBufferAttribute, InstancedMesh, PlaneGeometry, ShaderMaterial } from 'three';
import { color, css } from './theme.ts';
import { useCanvasTexture } from './useCanvasTexture.ts';

const BEHIND = 12;
const FIGURES = 4;

/** Four people in festival clothes, each drawn in a box 100 wide and 200 tall, facing right. */
function drawPeople(ctx: CanvasRenderingContext2D) {
  const fill = (tone: string, draw: () => void) => { ctx.fillStyle = tone; ctx.beginPath(); draw(); ctx.fill(); };
  const round = (tone: string, x: number, y: number, r: number) => fill(tone, () => ctx.arc(x, y, r, 0, 7));
  const shape = (tone: string, ...points: [number, number][]) => fill(tone, () => points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))));
  const line = (tone: string, width: number, ...points: [number, number][]) => {
    ctx.strokeStyle = tone;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  const { nightDeep: ink, night, dusk, persimmon, lamp, paper, current } = css;
  const robe = (tone: string, x: number, top: number, wide: number) => {
    shape(tone, [x - wide * 0.5, top], [x + wide * 0.5, top], [x + wide * 0.72, 190], [x - wide * 0.72, 190]);
    round(tone, x, top + 3, wide * 0.5);
    for (const foot of [-0.35, 0.3]) shape(ink, [x + wide * foot, 188], [x + wide * (foot + 0.4), 188], [x + wide * (foot + 0.4), 197], [x + wide * foot, 197]);
  };
  const at = (cell: number, draw: () => void) => { ctx.save(); ctx.translate(cell * 100, 0); draw(); ctx.restore(); };
  ctx.save();
  ctx.scale(256 / 100, 512 / 200);
  at(0, () => {
    robe(night, 50, 58, 34);
    shape(dusk, [56, 64], [72, 104], [58, 122], [46, 84]);
    shape(persimmon, [31, 88], [68, 88], [70, 106], [30, 106]);
    round(persimmon, 28, 94, 11);
    round(ink, 51, 36, 15);
    round(ink, 38, 24, 9);
    round(lamp, 34, 18, 3.5);
  });
  at(1, () => {
    robe(dusk, 46, 54, 40);
    shape(current, [25, 102], [68, 102], [68, 108], [24, 108]);
    line(dusk, 12, [58, 64], [76, 84]);
    line(ink, 3, [76, 86], [82, 62]);
    round(paper, 84, 50, 14);
    round(persimmon, 84, 50, 6);
    round(ink, 47, 32, 15);
  });
  at(2, () => {
    robe(persimmon, 42, 118, 32);
    shape(night, [25, 140], [60, 140], [61, 152], [24, 152]);
    line(persimmon, 9, [52, 124], [70, 132]);
    line(paper, 1.5, [70, 132], [74, 146]);
    round(current, 75, 156, 11);
    shape(persimmon, [68, 156], [78, 152], [82, 156], [78, 160]);
    round(ink, 43, 98, 16);
    round(ink, 27, 90, 7);
  });
  at(3, () => {
    robe(night, 34, 58, 36);
    shape(lamp, [15, 98], [54, 98], [54, 104], [14, 104]);
    robe(dusk, 72, 120, 26);
    line(night, 9, [46, 68], [60, 112]);
    round(ink, 35, 36, 15);
    round(ink, 72, 104, 13);
  });
  ctx.restore();
}

/** People strolling past, mostly behind the stalls. They keep near the camera, so the street never runs out of them. */
export function Passersby({ still }: { still: boolean }) {
  const { size } = useThree();
  const tall = size.width / size.height < 0.8;
  const people = useCanvasTexture({ width: 1024, height: 512 }, drawPeople);

  const mesh = useMemo(() => {
    const geometry = new PlaneGeometry(0.5, 1, 1, 6).translate(0, 0.5, 0);
    const who: number[] = [];
    // The first one is the only one who walks in front, on narrow screens where a stall fills the view.
    who.push(0, 0.3, 0.62, 1.9);
    for (let i = 0; i < BEHIND; i++) {
      const pace = 0.32 + ((i * 0.37) % 1) * 0.36;
      // Furthest first, so nearer people are drawn over them.
      who.push(i % FIGURES, (i * 0.618034) % 1, i % 3 === 1 ? -pace : pace, -3.3 + (i / BEHIND) * 1.9);
    }
    geometry.setAttribute('who', new InstancedBufferAttribute(new Float32Array(who), 4));
    const material = new ShaderMaterial({
      side: DoubleSide, transparent: true, depthWrite: false,
      uniforms: { time: { value: 0 }, people: { value: people }, front: { value: 0 }, haze: { value: color.dusk }, lamp: { value: color.lamp } },
      vertexShader: /* glsl */ `
        uniform float time, front; attribute vec4 who; varying vec2 vUv; varying float vFar;
        void main() {
          float ahead = step(0.0, who.w);
          float reach = mix(12.0, 7.5, ahead);
          float x = mod(who.y * reach * 2.0 + time * who.z - cameraPosition.x + reach, reach * 2.0) - reach + cameraPosition.x;
          float stride = time * abs(who.z) * 8.0 + who.y * 40.0;
          vec3 p = position * 1.62 * mix(1.0, front, ahead);
          // Hems swing and heads bob a little with every step.
          p.x += sin(stride) * 0.045 * (1.0 - uv.y) * (1.0 - uv.y);
          p.y += abs(cos(stride)) * 0.022;
          p.x *= sign(who.z);
          vUv = vec2((who.x + uv.x) / ${FIGURES.toFixed(1)}, uv.y);
          vFar = clamp(-who.w / 4.0, 0.0, 1.0);
          gl_Position = projectionMatrix * viewMatrix * vec4(p + vec3(x, 0.0, who.w), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D people; uniform vec3 haze, lamp; varying vec2 vUv; varying float vFar;
        void main() {
          vec4 c = texture2D(people, vUv);
          if (c.a < 0.02) discard;
          // Lantern light catches their heads and shoulders.
          float rim = 1.0 - texture2D(people, vUv + vec2(0.0, 0.014)).a;
          vec3 tone = mix(c.rgb, haze * 0.75, 0.2 + vFar * 0.35);
          gl_FragColor = vec4(mix(tone, lamp, rim * 0.7), c.a);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new InstancedMesh(geometry, material, BEHIND + 1);
    mesh.frustumCulled = false;
    return mesh;
  }, [people]);

  useFrame(({ clock }) => {
    const { time, front } = (mesh.material as ShaderMaterial).uniforms;
    // Phones see fewer people, and with animation off nobody is caught standing in front of the stall.
    mesh.count = tall ? 7 : BEHIND + 1;
    front!.value = tall && !still ? 1 : 0;
    time!.value = still ? 7 : clock.elapsedTime;
  });
  return <primitive object={mesh} />;
}
