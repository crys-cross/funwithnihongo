import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BackSide, BufferGeometry, Float32BufferAttribute, type Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { games } from '../games/registry.ts';
import { roofColors } from './roofs.ts';
import { BAY, cloudSpan, hillIslands, housePlane, type Island, shrinePlane, stoneSpan, uvOf } from './paintSpec.ts';
import { lampGlsl, lamps, painted } from './painted.ts';
import { glows, moonFor, sightGlsl } from './sky.ts';
import { SPACING, street } from './street.ts';
import { color, mix } from './theme.ts';
import { paint } from './usePaint.ts';

const hashGlsl = /* glsl */ `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }`;

/** The evening gradient, from the rooftops up. `y` is how high it looks, from 0 to 1. */
const eveningGlsl = /* glsl */ `
  uniform vec3 high, mid, rose, peach;
  vec3 evening(float y) {
    vec3 c = mix(peach, rose, smoothstep(0.0, 0.15, y));
    c = mix(c, mid, smoothstep(0.1, 0.3, y));
    return mix(c, high, smoothstep(0.28, 0.62, y));
  }`;
const evening = { high: { value: color.skyHigh }, mid: { value: color.skyMid }, rose: { value: color.skyRose }, peach: { value: color.skyPeach } };

const sky = new ShaderMaterial({
  side: BackSide,
  depthWrite: false,
  uniforms: {
    ...evening, ...paint.clouds, time: { value: 0 }, pale: { value: color.paper }, shade: { value: color.dusk }, moon: { value: new Vector3() },
    glowAt: { value: glows.map((glow) => glow.at) }, glowTint: { value: glows.map((glow) => glow.tint) },
  },
  vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform float time, shown; uniform sampler2D map; uniform vec3 pale, shade, moon, glowAt[${glows.length}], glowTint[${glows.length}]; varying vec3 vDir;
    ${sightGlsl}
    ${hashGlsl}
    ${eveningGlsl}
    void main() {
      vec3 d = normalize(vDir);
      vec2 sky = vec2(atan(d.x, -d.z), asin(d.y));
      vec3 c = evening(d.y);

      vec2 g = sky * 52.0;
      vec2 id = floor(g);
      float h = hash(id);
      vec2 off = fract(g) - 0.5 - (vec2(hash(id + 3.0), hash(id + 7.0)) - 0.5) * 0.6;
      float star = d.y < 0.16 ? 0.0 : step(0.9, h) * (1.0 - smoothstep(0.0, 0.03 + 0.09 * hash(id + 1.0), length(off)));
      c += pale * star * (0.75 + 0.35 * sin(time * (1.0 + h * 2.0) + h * 80.0)) * smoothstep(0.16, 0.42, d.y);

      // Flat to the camera when it looks up, so what's drawn here keeps its shape.
      float ahead = dot(d, AHEAD);
      vec2 flat_ = ahead > 0.1 ? vec2(d.x, dot(d, UP)) / ahead : vec2(9.0);

      // A soft painted moon: a warm disc, a few grey seas, and a wide halo.
      vec2 m = (flat_ - moon.xy) / moon.z;
      float r = length(m);
      float soft = max(fwidth(m.x) * 1.5, 0.0001);
      c += pale * vec3(1.0, 0.86, 0.72) * 0.2 * exp(-max(r - 1.0, 0.0) * 1.7) * step(0.98, r);
      if (r < 1.1) {
        float seas = smoothstep(0.35, 0.95, noise(m * 1.9 + 4.0) * 0.6 + noise(m * 4.3) * 0.4);
        vec3 face = mix(pale, shade, 0.3 * seas + 0.22 * smoothstep(-0.2, 1.1, dot(m, vec2(0.6, -0.7))));
        c = mix(c, face, 1.0 - smoothstep(1.0 - soft, 1.0 + soft, r));
      }

      vec2 at = vec2(sky.x / ${((cloudSpan.wide * Math.PI) / 180).toFixed(5)} + time * 0.0007, (sky.y - ${((cloudSpan.low * Math.PI) / 180).toFixed(5)}) / ${(((cloudSpan.high - cloudSpan.low) * Math.PI) / 180).toFixed(5)});
      vec4 cloud = vec4(0.0);
      if (at.y > 0.0 && at.y < 1.0) cloud = texture2D(map, at) * vec4(vec3(1.0), shown);
      c = mix(c, cloud.rgb, cloud.a);
      // Fireworks light the clouds more than the clear sky.
      for (int i = 0; i < ${glows.length}; i++) {
        vec2 away = flat_ - glowAt[i].xy;
        c += glowTint[i] * glowAt[i].z * exp(-dot(away, away) * 34.0) * (0.3 + 0.7 * cloud.a);
      }
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
});

const open = games.map((game) => (game.open ? 1 : 0));
const roofs = games.map((game) => (game.open ? roofColors[game.roof] : color.dusk));

/** Wet flagstones. What they mirror is worked out from where each stall, lantern and window really is. */
const paving = new ShaderMaterial({
  uniforms: {
    ...lamps, ...evening, stone: paint.stone.map, laid: paint.stone.shown, facades: paint.houses.map, built: paint.houses.shown,
    time: { value: 0 }, plain: { value: mix(color.nightDeep, color.dusk, 0.75) }, night: { value: color.nightDeep }, dusk: { value: color.dusk },
    lamp: { value: color.lamp }, ember: { value: color.persimmon }, cream: { value: color.paper }, led: { value: color.current }, open: { value: open }, roofs: { value: roofs },
  },
  vertexShader: 'varying vec2 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: /* glsl */ `
    uniform sampler2D stone, facades; uniform float laid, built, time, open[${games.length}]; uniform vec3 plain, night, dusk, lamp, ember, cream, led, roofs[${games.length}]; varying vec2 vAt;
    ${hashGlsl}
    ${eveningGlsl}
    ${lampGlsl}
    float within(float x, float from, float to, float soft) { return smoothstep(from - soft, from + soft, x) * (1.0 - smoothstep(to - soft, to + soft, x)); }
    void main() {
      vec3 slab = mix(plain, texture2D(stone, vAt / ${stoneSpan.toFixed(2)}).rgb, laid);
      // The stone's own blurred picture stands in for noise: a texture read costs far less than working it out.
      vec3 rough = textureLod(stone, vAt * vec2(0.043, 0.11) + 0.37, 5.0).rgb;
      vec3 broad = textureLod(stone, vAt.yx * 0.021, 6.0).rgb;

      // Light from the nearest stall, warm close by and gone a few steps away.
      int near = int(clamp(floor(vAt.x / ${SPACING.toFixed(2)} + 0.5), 0.0, ${(games.length - 1).toFixed(1)}));
      float pool = 0.0;
      for (int i = 0; i < ${games.length}; i++) { vec2 off = (vAt - vec2(float(i) * ${SPACING.toFixed(2)}, 1.3)) / vec2(2.6, 2.2); pool += open[i] * exp(-dot(off, off)); }
      pool *= smoothstep(0.0, 1.6, spread - abs(vAt.x - arrival));
      vec3 c = slab * (vec3(0.26, 0.2, 0.42) + mix(ember, lamp, 0.55) * (pool * 0.85 + 0.12));

      // Bounce the view off the ground, a little unevenly, and see what's there.
      vec3 at = vec3(vAt.x, 0.0, vAt.y);
      vec3 look = normalize(at - cameraPosition);
      vec3 up = vec3(look.x, -look.y, look.z);
      up.x += (rough.r - 0.2) * 0.12;
      up.y *= 1.0 + (rough.b - 0.24) * 0.9;
      vec3 seen = evening(0.12);
      float far = (${housePlane.z.toFixed(1)} - at.z) / up.z;
      vec2 wall = vec2(at.x + up.x * far, up.y * far);
      float shop = built * step(0.0, far) * step(wall.y, ${housePlane.tall.toFixed(1)});
      vec4 facade = textureLod(facades, vec2(wall.x / ${housePlane.wide.toFixed(2)}, clamp(wall.y / ${housePlane.tall.toFixed(2)}, 0.0, 1.0)), 5.0);
      if (floor(wall.x / ${BAY.toFixed(2)}) == 0.0) facade = vec4(dusk * 0.7, 0.8);
      seen = mix(seen, lampLit(facade.rgb, wall.x, 1.0), shop * facade.a);
      float t = (0.1 - at.z) / up.z;
      if (t > 0.0) {
        vec2 hit = vec2(at.x + up.x * t, up.y * t);
        int i = int(clamp(floor(hit.x / ${SPACING.toFixed(2)} + 0.5), 0.0, ${(games.length - 1).toFixed(1)}));
        float x = hit.x - float(i) * ${SPACING.toFixed(2)};
        float on = open[i] * smoothstep(0.0, 1.6, spread - abs(hit.x - arrival));
        vec3 warm = mix(ember, lamp, 0.4) * mix(0.12, 0.85, on);
        vec3 stall = mix(mix(night, dusk, 0.8), warm, smoothstep(0.7, 1.15, hit.y));
        stall = mix(stall, mix(night, led, 0.3 * on), within(hit.y, 1.75, 2.25, 0.12) * open[i]);
        stall = mix(stall, mix(roofs[i], cream, 0.4) * mix(0.2, 0.9, on), smoothstep(2.05, 2.5, hit.y));
        float side = hit.y > 2.3 ? 2.1 : 1.76;
        float body = within(x, -side, side, 0.22) * (1.0 - smoothstep(2.8, 3.2, hit.y));
        float board = within(x, -1.5, 0.8, 0.2) * within(hit.y, 2.95, 3.65, 0.2);
        seen = mix(seen, stall, body);
        seen = mix(seen, cream * mix(0.2, 0.85, on), board);
        vec2 lit = vec2(abs(x) - 1.97, (hit.y - 1.98) * 0.7);
        seen += lamp * on * 0.9 * exp(-dot(lit, lit) * 26.0);
      }
      float shine = 0.16 + 0.62 * pow(1.0 + look.y, 3.0);
      shine *= 0.4 + 0.6 * smoothstep(0.17, 0.25, broad.r);
      // Joints stay dry and dark.
      shine *= smoothstep(0.02, 0.12, slab.b);
      c = mix(c, seen, clamp(shine, 0.0, 0.8));

      // The dark under each counter, and the calm strip where the menu sits.
      float under = within(vAt.x - float(near) * ${SPACING.toFixed(2)}, -1.8, 1.8, 0.2) * (1.0 - smoothstep(0.05, 0.75, vAt.y)) * step(-1.9, vAt.y);
      c *= 1.0 - 0.72 * under;
      c = mix(c, night, 0.72 * smoothstep(2.2, 6.5, vAt.y));
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
});

/** Flat pieces of scenery, one behind another, joined into one mesh. */
function flats(pieces: { x: number; y: number; z: number; wide: number; tall: number; uv: { u0: number; u1: number; v0: number; v1: number } }[]) {
  const position: number[] = [];
  const uv: number[] = [];
  for (const p of pieces) {
    const [l, r, b, t] = [p.x - p.wide / 2, p.x + p.wide / 2, p.y, p.y + p.tall];
    position.push(l, b, p.z, r, b, p.z, r, t, p.z, l, b, p.z, r, t, p.z, l, t, p.z);
    uv.push(p.uv.u0, p.uv.v0, p.uv.u1, p.uv.v0, p.uv.u1, p.uv.v1, p.uv.u0, p.uv.v0, p.uv.u1, p.uv.v1, p.uv.u0, p.uv.v1);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return geometry;
}

/** Bays of houses needed so an ultrawide screen never sees the end of the street. */
const BEYOND = 4;
const clock = { value: 0 };
const housePaint = painted({
  layer: 'houses', plain: mix(color.night, color.dusk, 0.5), shape: 'step(vUv.y, 0.78)', uniforms: { time: clock }, declare: 'uniform float time;',
  // Someone crosses upstairs now and then, and the paper windows show their shadow.
  touch: /* glsl */ `
    float bay = floor(vAt.x / ${BAY.toFixed(2)});
    vec2 who = vec2(vAt.x - (bay + 0.5) * ${BAY.toFixed(2)} - mix(-9.0, 9.0, fract(time * 0.021 + bay * 0.381)), vAt.y - 3.45);
    float shadow = max((1.0 - smoothstep(0.2, 0.25, length(who - vec2(0.0, 0.62)))), (1.0 - smoothstep(0.3, 0.36, abs(who.x))) * step(who.y, 0.44));
    c *= 1.0 - 0.5 * shadow * smoothstep(0.25, 0.5, t.r - t.b) * step(3.3, vAt.y) * step(vAt.y, 4.7);`,
});
const shrinePaint = painted({ layer: 'shrine', plain: mix(color.night, color.dusk, 0.35), shape: 'step(vUv.y, 0.42)' });
const hillPaint = painted({ layer: 'hill', plain: mix(color.night, color.dusk, 0.3), shape: '0.0', touch: 'c = mix(c, haze, 0.12);' });

function useScenery() {
  return useMemo(() => {
    const bays = Array.from({ length: games.length + BEYOND * 2 }, (_, i) => i - BEYOND);
    const houses = flats(bays.filter((bay) => bay !== 0).map((bay) => {
      const half = ((bay % 2) + 2) % 2;
      return { x: (bay + 0.5) * BAY, y: 0, z: housePlane.z, wide: BAY, tall: housePlane.tall, uv: { u0: half / 2, u1: (half + 1) / 2, v0: 0, v1: 1 } };
    }));
    const shrine = flats([{ x: shrinePlane.x, y: 0, z: shrinePlane.z, wide: shrinePlane.wide, tall: shrinePlane.tall, uv: { u0: 0, u1: 1, v0: 0, v1: 1 } }]);
    const piece = (name: keyof typeof hillIslands, x: number, y: number, z: number, size: number) => {
      const it: Island = hillIslands[name];
      return { x, y, z, wide: it.wide * size, tall: it.tall * size, uv: uvOf(it, 'hill') };
    };
    const rows = [-1, 0, 1, 2].flatMap((n) => [piece('far', 8 + n * 33, 1.5, -32, 1), piece('near', n * 33, 0, -24, 1)]);
    const hills = flats([...rows, piece('pagoda', 8.2, 3.6, -27, 1.12)].sort((a, b) => b.z - a.z));
    return { houses, shrine, hills };
  }, []);
}

/** The sky is there behind every screen, games included. */
export function Sky() {
  const dome = useRef<Mesh>(null);
  useFrame(({ camera, clock: { elapsedTime }, frameloop, size }) => {
    dome.current?.position.copy(camera.position);
    sky.uniforms.moon!.value = moonFor(size.width / size.height);
    if (frameloop === 'always') sky.uniforms.time!.value = elapsedTime;
  });
  // Drawn after the solid parts of the scene, so hidden sky costs nothing.
  return <mesh ref={dome} material={sky} renderOrder={1} frustumCulled={false}><sphereGeometry args={[60, 32, 20]} /></mesh>;
}

const ground = new PlaneGeometry(130, 60).rotateX(-Math.PI / 2);

/** Everything painted that stands behind the stalls, and the ground they stand on. */
export function Town() {
  const { houses, shrine, hills } = useScenery();
  useFrame(({ clock: { elapsedTime }, frameloop }) => { if (frameloop === 'always') clock.value = paving.uniforms.time!.value = elapsedTime; });
  return (
    <>
      {/* Nearest first, after the stalls, so nothing is painted only to be covered up. */}
      <mesh geometry={ground} material={paving} position={[street.middle, 0, 0]} renderOrder={-3} />
      <mesh geometry={houses} material={housePaint} renderOrder={-3} />
      <mesh geometry={shrine} material={shrinePaint} renderOrder={-2} />
      <mesh geometry={hills} material={hillPaint} renderOrder={-1} />
    </>
  );
}
