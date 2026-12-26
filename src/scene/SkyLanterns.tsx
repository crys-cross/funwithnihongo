import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferGeometry, DynamicDrawUsage, Float32BufferAttribute, Points, ShaderMaterial, Vector2 } from 'three';
import { onCue, type Tint } from './cues.ts';
import { halfView, sightGlsl, toView } from './sky.ts';
import { color } from './theme.ts';

/** More than this and the oldest ones make room. */
const MAX_LANTERNS = 300;
/** Seconds the string on the page glows before it lets go. Matches `let-go` in flashcards.css. */
const LET_GO = 0.62;
const STAYING = 1e9;
// How a lantern travels. The shader and `where` below both use these.
const STAGGER = 0.45;
const SLOW = 3.4;
const SLOWER = 1.8;
const ARC = 0.1;

const vertexShader = /* glsl */ `
  uniform float time, pixels; uniform vec2 halfSize;
  attribute vec4 path; attribute vec4 own; attribute vec3 tint; attribute vec2 span;
  varying vec3 vTint; varying float vFade, vSize;
  ${sightGlsl}
  void main() {
    float leaves = own.x, seed = own.y, width = own.z, rest = own.w;
    float t = clamp((time - leaves - seed * ${STAGGER.toFixed(2)}) / (${SLOW.toFixed(2)} + seed * ${SLOWER.toFixed(2)}), 0.0, 1.0);
    float go = 1.0 - pow(1.0 - t, 3.0);
    // Up first, then away: they shrink as they drift off into the distance.
    vec2 at = mix(path.xy, path.zw, go);
    at.y += sin(go * 3.14159) * ${ARC.toFixed(2)};
    at += vec2(sin(time * 0.31 + seed * 40.0) * 0.012, sin(time * 0.43 + seed * 23.0) * 0.016) * go;
    float leave = clamp((time - span.y - seed * 0.4) / 1.6, 0.0, 1.0);
    at.y += leave * leave * 0.7;
    vTint = tint;
    vFade = smoothstep(0.0, 0.18, time - span.x) * (1.0 - leave) * mix(1.0, 0.86 + 0.14 * sin(time * 1.7 + seed * 60.0), go);
    vSize = mix(width, rest, go) * pixels;
    vec3 dir = AHEAD + vec3(at.x * halfSize.x, 0.0, 0.0) + UP * at.y * halfSize.y;
    gl_Position = projectionMatrix * viewMatrix * vec4(cameraPosition + dir * 30.0, 1.0);
    // The picture is wider than the lantern, to leave room for its light.
    gl_PointSize = vSize / 0.32;
  }`;

const fragmentShader = /* glsl */ `
  uniform vec3 core, dark; varying vec3 vTint; varying float vFade, vSize;
  void main() {
    vec2 p = (gl_PointCoord - 0.5) * vec2(2.0, -2.0);
    float soft = 0.7 / vSize;
    // Round shoulders, flat ends.
    vec2 q = p / vec2(0.32, 0.41);
    float shape = pow(pow(abs(q.x), 2.4) + pow(abs(q.y), 3.4), 0.36);
    float body = smoothstep(1.0 + soft * 3.0, 1.0 - soft * 3.0, shape);
    float cap = smoothstep(0.80 - soft * 2.0, 0.80 + soft * 2.0, abs(q.y));
    float ribs = smoothstep(0.55, 1.0, abs(fract(p.y * 9.0) - 0.5) * 2.0) * smoothstep(9.0, 20.0, vSize);
    vec3 c = mix(core, vTint, smoothstep(0.1, 0.95, length(q * vec2(1.0, 0.85))));
    c *= 1.0 - ribs * 0.22;
    c = mix(c, dark, cap);
    float halo = pow(max(1.0 - length(p), 0.0), 2.2) * 0.42;
    vec3 light = vTint * halo;
    gl_FragColor = vec4(mix(light, c, body), 1.0);
    #include <colorspace_fragment>
    float glow = mix(halo * 1.6, 1.0, body);
    gl_FragColor = vec4(gl_FragColor.rgb * mix(min(glow, 1.0), 1.0, body) * vFade, body * vFade);
  }`;

/** Every full lantern string ends up here, so a good round fills the sky. */
export function SkyLanterns({ still }: { still: boolean }) {
  const { gl, invalidate } = useThree();
  const points = useMemo(() => {
    const geometry = new BufferGeometry();
    for (const [name, size] of [['position', 3], ['path', 4], ['own', 4], ['tint', 3], ['span', 2]] as const) {
      const attribute = new Float32BufferAttribute(new Float32Array(MAX_LANTERNS * size), size);
      attribute.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, attribute);
    }
    geometry.setDrawRange(0, 0);
    const material = new ShaderMaterial({
      vertexShader, fragmentShader, transparent: true, premultipliedAlpha: true, depthWrite: false,
      uniforms: { time: { value: 0 }, pixels: { value: 1 }, halfSize: { value: new Vector2() }, core: { value: color.paper }, dark: { value: color.nightDeep } },
    });
    const points = new Points(geometry, material);
    points.frustumCulled = false;
    points.renderOrder = 2;
    return points;
  }, []);

  const used = useRef({ next: 0, shown: 0, tints: [] as Tint[] });

  // Switched off in mid-flight: everything arrives, or is gone.
  useEffect(() => {
    if (!still) return;
    const { own, span } = points.geometry.attributes as Record<string, Float32BufferAttribute>;
    const { time } = (points.material as ShaderMaterial).uniforms;
    for (let i = 0; i < used.current.shown; i++) {
      own!.setX(i, -100);
      span!.setXY(i, -100, span!.getY(i) > time!.value ? STAYING : -100);
    }
    own!.needsUpdate = span!.needsUpdate = true;
    invalidate();
  }, [invalidate, points, still]);

  useEffect(() => {
    const { path, own, tint, span } = points.geometry.attributes as Record<string, Float32BufferAttribute>;
    const { time } = (points.material as ShaderMaterial).uniforms;
    const { current: count } = used;
    /** Sends a lantern somewhere new from wherever it is now. */
    const redirect = (i: number, rest: Vector2) => {
      const [leaves, seed, width, small] = [own!.getX(i), own!.getY(i), own!.getZ(i), own!.getW(i)];
      const t = Math.min(1, Math.max(0, (time!.value - leaves - seed * STAGGER) / (SLOW + seed * SLOWER)));
      const go = 1 - (1 - t) ** 3;
      const at = new Vector2(path!.getX(i), path!.getY(i)).lerp(new Vector2(path!.getZ(i), path!.getW(i)), go);
      path!.setXYZW(i, at.x, at.y + Math.sin(go * Math.PI) * ARC, rest.x, rest.y);
      own!.setXYZW(i, still ? -100 : time!.value - seed * STAGGER, seed, width + (small - width) * go, small);
    };
    const stop = onCue((message) => {
      if (message.kind === 'clear') {
        // With animation off they simply go out.
        for (let i = 0; i < count.shown; i++) if (span!.getY(i) > time!.value) span!.setY(i, still ? -100 : time!.value);
        span!.needsUpdate = true;
      }
      if (message.kind === 'scatter') {
        const canvas = gl.domElement.getBoundingClientRect();
        const here = Array.from({ length: count.shown }, (_, i) => i).filter((i) => span!.getY(i) > time!.value && (!message.tint || count.tints[i] === message.tint));
        const free = message.to.slice(0, here.length).map((spot) => toView(spot, canvas));
        for (const i of here) {
          // The nearest free place, so they drift instead of crossing the whole sky.
          const at = new Vector2(path!.getZ(i), path!.getW(i));
          const nearest = free.reduce((best, spot, n) => (spot.distanceToSquared(at) < free[best]!.distanceToSquared(at) ? n : best), 0);
          const [spot] = free.splice(nearest, 1);
          if (spot) redirect(i, spot);
        }
        path!.needsUpdate = own!.needsUpdate = true;
      }
      if (message.kind === 'release') {
        const canvas = gl.domElement.getBoundingClientRect();
        const { r, g, b } = color[message.tint];
        message.from.forEach((from, i) => {
          const at = count.next++ % MAX_LANTERNS;
          const start = toView(from, canvas);
          const rest = toView(message.to[i]!, canvas);
          const seed = (count.next * 0.618034) % 1;
          path!.setXYZW(at, start.x, start.y, rest.x, rest.y);
          // Widths are shares of the view's height, so they hold when the view changes size.
          own!.setXYZW(at, still ? -100 : time!.value + LET_GO, seed, message.size / canvas.height, 0.017 + seed * 0.016);
          tint!.setXYZ(at, r, g, b);
          count.tints[at] = message.tint;
          span!.setXY(at, still ? -100 : time!.value + LET_GO, STAYING);
        });
        count.shown = Math.min(MAX_LANTERNS, Math.max(count.shown, count.next));
        points.geometry.setDrawRange(0, count.shown);
        for (const attribute of [path, own, tint, span]) attribute!.needsUpdate = true;
      }
      invalidate();
    });
    return stop;
  }, [gl, invalidate, points, still]);

  useFrame(({ size, frameloop }, delta) => {
    const { time, pixels, halfSize } = (points.material as ShaderMaterial).uniforms;
    if (frameloop === 'always') time!.value += Math.min(delta, 0.1);
    pixels!.value = gl.domElement.height;
    (halfSize!.value as Vector2).copy(halfView(size.width / size.height));
  });

  return <primitive object={points} />;
}
