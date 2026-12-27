import { type Color, DoubleSide, ShaderMaterial, type ShaderMaterialParameters } from 'three';
import type { LayerName } from './paintSpec.ts';
import { color } from './theme.ts';
import { paint } from './usePaint.ts';

/** How far the lantern light has spread along the street, and the stall it started from. */
export const spread = { value: 0 };
export const arrival = { value: 0 };
/** Before the player enters, only the lanterns in view are lit. */
export const NEAR = 6.2;
export const ALL = 90;

/** Painted scenery is always painted lit. This turns it down to moonlight wherever the lanterns aren't on yet. */
export const lampGlsl = /* glsl */ `
  uniform float spread, arrival;
  const vec3 MOONLIT = vec3(0.13, 0.13, 0.4);
  vec3 lampLit(vec3 c, float x, float most) { return c * mix(MOONLIT, vec3(1.0), most * smoothstep(0.0, 1.6, spread - abs(x - arrival))); }`;
export const lamps = { spread, arrival };

/** Edges stay smooth without sorting: how much of each pixel is covered goes to antialiasing. */
export const crispGlsl = /* glsl */ `
  float crisp(float a) { return clamp((a - 0.5) / max(fwidth(a), 0.0001) + 0.5, 0.0, 1.0); }`;

type Options = {
  layer: LayerName;
  /** What shows until the image arrives, or if it never does. */
  plain: Color;
  /** GLSL that says whether there's anything here without the image, from 0 to 1. `vUv` and `vAt` are available. */
  shape?: string;
  /** How much the lanterns light it, from 0 to 1. */
  most?: number;
  /** More GLSL that changes `c`, before the light falls on it. */
  touch?: string;
  declare?: string;
  /** GLSL for where it stands along the street, if the light should reach all of it at once. */
  stands?: string;
  uniforms?: ShaderMaterialParameters['uniforms'];
};

/** A cutout from a painted layer, lit by the street's lanterns. */
export function painted({ layer, plain, shape = '1.0', most = 1, touch = '', declare = '', stands = 'vAt.x', uniforms = {} }: Options) {
  return new ShaderMaterial({
    side: DoubleSide,
    alphaToCoverage: true,
    uniforms: { ...lamps, ...paint[layer], plain: { value: plain }, most: { value: most }, haze: { value: color.dusk }, ...uniforms },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vAt, vIn; attribute float dye; varying float vDye;
      void main() { vUv = uv; vDye = dye; vIn = position; vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map; uniform float shown, most; uniform vec3 plain, haze; varying vec2 vUv; varying vec3 vAt, vIn; varying float vDye;
      ${lampGlsl}
      ${crispGlsl}
      ${declare}
      void main() {
        vec4 t = texture2D(map, vUv);
        float a = mix(${shape}, crisp(t.a), shown);
        if (a < 0.01) discard;
        vec3 c = mix(plain, t.rgb, shown);
        ${touch}
        gl_FragColor = vec4(lampLit(c, ${stands}, most), a);
        #include <colorspace_fragment>
      }`,
  });
}
