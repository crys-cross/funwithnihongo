import { useFrame, useThree } from '@react-three/fiber';
import { useMemo } from 'react';
import { Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from 'three';
import { color } from './theme.ts';
import { useCanvasTexture } from './useCanvasTexture.ts';
import { useDispose } from './useDispose.ts';

const DOTS = 16;
const PANELS = 5;

/** Seconds: when the cloth has covered the view, and when it's all over. The camera follows the same times. */
export const COVERED = 0.44;
export const PASSED = 0.98;
/** How far through the curtain the player is, in seconds. The camera moves this. Below zero, there's no curtain. */
export const passage = { value: -1 };

/** The stall's LED curtain, close up, as the player walks through it into a game. */
export function Curtain({ row }: { row: string }) {
  const { gl } = useThree();
  const letters = useCanvasTexture({ width: DOTS * PANELS, height: DOTS, font: `${DOTS}px "DotGothic16"`, text: row, pixelated: true }, (ctx) => {
    ctx.font = `${DOTS}px "DotGothic16"`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'white';
    [...row].forEach((char, x) => ctx.fillText(char, x * DOTS + DOTS / 2, DOTS / 2));
  });
  const mesh = useMemo(() => {
    const material = new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: {
        passage, letters: { value: letters }, page: { value: new Vector2(1, 1) },
        cloth: { value: color.night }, thread: { value: color.dusk }, lit: { value: color.current }, warm: { value: color.lamp },
      },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: /* glsl */ `
        uniform sampler2D letters; uniform float passage; uniform vec2 page; uniform vec3 cloth, thread, lit, warm; varying vec2 vUv;
        float ease(float t) { t = clamp(t, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
        void main() {
          float panels = page.x < page.y ? 3.0 : 5.0;
          float down = 1.0 - vUv.y;
          // Parting: each half swings out from the middle, the hem ahead of the top.
          float part = ease((passage - ${COVERED.toFixed(2)}) / ${(PASSED - COVERED).toFixed(2)});
          float side = vUv.x < 0.5 ? -1.0 : 1.0;
          float x = vUv.x - side * part * (0.56 + 0.5 * down * (1.0 - part * 0.5)) - side * sin(down * 9.0 + passage * 20.0) * 0.008 * part;
          if ((x - 0.5) * side < 0.0) discard;
          float panel = clamp(floor(x * panels), 0.0, panels - 1.0);
          float along = x * panels - panel;
          // Covering: the panels drop one after another, middle first.
          float late = abs(panel - (panels - 1.0) * 0.5) * 0.035;
          float drop = 1.08 * ease((passage - 0.16 - late) / 0.2);
          if (down > drop + sin(along * 3.14159) * 0.02) discard;

          float cell = page.x / panels / 18.0;
          vec2 grid = vec2(along * 18.0, (vUv.y - 0.5) * page.y / cell + 8.0);
          vec2 pixel = floor(grid) - vec2(1.0, 0.0);
          float on = 0.0;
          if (pixel.x >= 0.0 && pixel.x < 16.0 && pixel.y >= 0.0 && pixel.y < 16.0) {
            float letter = panel + (${PANELS.toFixed(1)} - panels) * 0.5;
            on = step(0.5, texture2D(letters, vec2((letter * 16.0 + pixel.x + 0.5) / ${(DOTS * PANELS).toFixed(1)}, (pixel.y + 0.5) / 16.0)).a);
          }
          float soft = clamp(fwidth(grid.x), 0.03, 0.4);
          float dot_ = 1.0 - smoothstep(0.4 - soft, 0.4 + soft, length(fract(grid) - 0.5));
          float fold = sin(along * 3.14159);
          vec3 c = cloth * (0.72 + 0.34 * fold);
          c = mix(c, thread, dot_ * 0.4 * (0.6 + 0.4 * fold));
          c += warm * 0.14 * smoothstep(0.35, 1.0, vUv.y);
          c = mix(c, lit, on * mix(0.28, 1.0, dot_));
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new Mesh(new PlaneGeometry(2, 2), material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    mesh.visible = false;
    return mesh;
  }, [letters]);
  useDispose(() => [mesh.geometry, mesh.material as ShaderMaterial]);

  useFrame(() => {
    mesh.visible = passage.value >= 0.1;
    ((mesh.material as ShaderMaterial).uniforms.page!.value as Vector2).set(gl.domElement.width, gl.domElement.height);
  });
  return <primitive object={mesh} />;
}
