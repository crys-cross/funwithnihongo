import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import { ShaderMaterial, type Texture } from 'three';
import { color } from './theme.ts';
import { useCanvasTexture } from './useCanvasTexture.ts';
import { wind, windGlsl } from './wind.ts';

const DOTS = 16;
const PANELS = 5;
const WIDTH = 0.62;
const HEIGHT = 0.64;

const vertexShader = /* glsl */ `
  uniform float time, panel; varying vec2 vUv; varying float vFold;
  ${windGlsl}
  void main() {
    vUv = uv;
    float loose = (1.0 - uv.y) * (1.0 - uv.y);
    float wave = sin(time * 1.1 + panel * 1.3 + uv.x * 3.2);
    vFold = cos(time * 1.1 + panel * 1.3 + uv.x * 3.2) * loose;
    float push = windHere((modelMatrix * vec4(position, 1.0)).x);
    float flap = push * loose * (0.24 + 0.1 * sin(time * 9.0 + panel * 1.7 + uv.x * 4.0));
    vFold += push * loose * 0.8 * cos(time * 9.0 + panel * 1.7 + uv.x * 4.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x + flap * 0.35, position.y + flap * 0.3, position.z + wave * loose * 0.07 + flap, 1.0);
  }`;

// The curtain is woven from LEDs: each character is a 16x16 bitmap, drawn as round lights in cloth.
const fragmentShader = /* glsl */ `
  uniform sampler2D letters; uniform float rows, shift, panel, time; uniform vec3 cloth, thread, lit, warm;
  varying vec2 vUv; varying float vFold;
  void main() {
    vec2 grid = vUv * vec2(18.0, 20.0);
    vec2 cell = floor(grid);
    vec2 inside = fract(grid) - 0.5;
    vec2 pixel = cell - vec2(1.0, 2.0);
    float on = 0.0;
    if (pixel.x >= 0.0 && pixel.x < 16.0 && pixel.y >= 0.0 && pixel.y < 16.0) {
      float line = 15.0 - pixel.y + floor(shift * 16.0);
      vec2 at = vec2((panel * 16.0 + pixel.x + 0.5) / 80.0, 1.0 - (mod(line, rows * 16.0) + 0.5) / (rows * 16.0));
      on = step(0.5, texture2D(letters, at).a);
    }
    // While the row rolls, stray lights catch. Between rolls, a sheen crosses the cloth.
    float roll = sin(fract(shift) * 3.14159);
    float stray = step(0.9, fract(sin(dot(cell + floor(time * 14.0) + panel * 19.0, vec2(12.9898, 78.233))) * 43758.5453)) * roll;
    float across = (panel + vUv.x) / 5.0 + vUv.y * 0.18;
    float sheen = smoothstep(0.09, 0.0, abs(across - fract(time * 0.2) * 1.7 + 0.2));
    float soft = clamp(fwidth(grid.x) * 0.75, 0.04, 0.5);
    float dotShape = 1.0 - smoothstep(0.4 - soft, 0.4 + soft, length(inside));
    vec3 c = cloth * (1.0 + vFold * 0.5);
    c = mix(c, thread, dotShape * (0.35 + sheen * 0.65));
    c = mix(c, lit, stray * dotShape * 0.55);
    c += warm * 0.16 * smoothstep(0.3, 1.0, vUv.y);
    c = mix(c, lit * (1.0 + sheen * 0.25), on * mix(0.28, 1.0, dotShape));
    gl_FragColor = vec4(c, 1.0);
    #include <colorspace_fragment>
  }`;

function panelMaterial(letters: Texture, rows: number, panel: number) {
  return new ShaderMaterial({
    vertexShader, fragmentShader,
    uniforms: {
      wind, letters: { value: letters }, rows: { value: rows }, panel: { value: panel }, shift: { value: 0 }, time: { value: 0 },
      cloth: { value: color.night }, thread: { value: color.dusk }, lit: { value: color.current }, warm: { value: color.lamp },
    },
  });
}

/** A split curtain that shows a row of characters, then rolls to the next. */
export function Noren({ rows }: { rows: string[] }) {
  const letters = useCanvasTexture(
    { width: DOTS * PANELS, height: DOTS * rows.length, font: `${DOTS}px "DotGothic16"`, text: rows.join(''), pixelated: true },
    (ctx) => {
      ctx.font = `${DOTS}px "DotGothic16"`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'white';
      rows.forEach((row, y) => [...row].forEach((char, x) => ctx.fillText(char, x * DOTS + DOTS / 2, y * DOTS + DOTS / 2)));
    },
  );
  const materials = useMemo(
    () => Array.from({ length: PANELS }, (_, i) => panelMaterial(letters, rows.length, i)),
    [letters, rows.length],
  );

  useFrame(({ clock, frameloop }) => {
    const time = frameloop === 'always' ? clock.elapsedTime : 0;
    const beat = time / 5;
    const roll = Math.max(0, (beat % 1) - 0.86) / 0.14;
    materials.forEach(({ uniforms }) => {
      uniforms.time!.value = time;
      uniforms.shift!.value = (Math.floor(beat) % rows.length) + roll;
    });
  });

  return (
    <group>
      {materials.map((material, i) => (
        <mesh key={i} material={material} renderOrder={-5} position={[(i - (PANELS - 1) / 2) * (WIDTH + 0.035), -HEIGHT / 2, 0]}>
          <planeGeometry args={[WIDTH, HEIGHT, 12, 8]} />
        </mesh>
      ))}
    </group>
  );
}
