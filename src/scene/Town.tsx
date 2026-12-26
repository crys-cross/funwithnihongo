import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BackSide, type Color, InstancedBufferAttribute, InstancedMesh, Matrix4, type Mesh, PlaneGeometry, ShaderMaterial, Shape, ShapeGeometry, Vector2, Vector3 } from 'three';
import { games } from '../games/registry.ts';
import { glows, moonFor, sightGlsl } from './sky.ts';
import { stallX, street } from './street.ts';
import { color, mix } from './theme.ts';

/** A two-storey townhouse in silhouette: deep eaves over each floor, a capped ridge on top. */
function house(width: number, floor: number) {
  const w = width / 2;
  const upper = w * 0.78;
  const s = new Shape();
  const right: [number, number][] = [
    [w, 0], [w, floor], [w + 0.4, floor + 0.04], [w + 0.4, floor + 0.13], [upper, floor * 1.34],
    [upper, floor * 1.95], [upper + 0.5, floor * 1.95 + 0.04], [upper + 0.5, floor * 1.95 + 0.14],
    [upper * 0.86, floor * 2.45], [upper * 0.86, floor * 2.45 + 0.12],
  ];
  s.moveTo(-w, 0);
  for (const [x, y] of right) s.lineTo(x, y);
  for (const [x, y] of right.toReversed()) s.lineTo(-x, y);
  return new ShapeGeometry(s);
}

// Fixed numbers, so the street looks the same on every visit.
const noise = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };

const rows = [
  { z: -4.5, tone: 0.2, floor: 1.35, count: 19, gap: 3.7 },
  { z: -9, tone: 0.44, floor: 2.0, count: 17, gap: 4.9 },
  { z: -15, tone: 0.68, floor: 2.9, count: 15, gap: 6.4 },
];

type Pane = { x: number; y: number; z: number; w: number; h: number; light: Color; frame: Color; seed: number };

const windowPaint = new ShaderMaterial({
  uniforms: { time: { value: 0 } },
  vertexShader: /* glsl */ `
    attribute vec3 light, frame; attribute float seed; varying vec3 vLight, vFrame; varying vec2 vAt, vSize; varying float vSeed;
    void main() {
      vSize = vec2(instanceMatrix[0].x, instanceMatrix[1].y);
      vAt = position.xy * vSize; vLight = light; vFrame = frame; vSeed = seed;
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float time; varying vec3 vLight, vFrame; varying vec2 vAt, vSize; varying float vSeed;
    void main() {
      vec3 c = vLight;
      // In some of them, someone crosses the room now and then.
      if (vSeed > 0.4) {
        float trip = fract(time * (0.02 + vSeed * 0.014) + vSeed * 7.0);
        float x = mix(-0.75, 0.75, clamp(trip / 0.42, 0.0, 1.0)) * vSize.x * (vSeed > 0.7 ? 1.0 : -1.0);
        vec2 p = (vAt - vec2(x, 0.012 * abs(sin(trip * 90.0)))) / vSize.y;
        float head = length(p - vec2(0.0, 0.1)) - 0.13;
        float body = length(max(abs(p - vec2(0.0, -0.45)) - vec2(0.09, 0.3), 0.0)) - 0.11;
        c = mix(c, mix(vLight, vFrame, 0.62), smoothstep(0.03, -0.03, min(head, body)));
      }
      float across = vAt.x / vSize.x + 0.5;
      float bar = clamp(floor(across * 6.0 + 0.5), 1.0, 5.0) / 6.0;
      float d = min(abs(across - bar) * vSize.x, abs(vAt.y - 0.12 * vSize.y));
      float w = fwidth(vAt.x);
      c = mix(c, vFrame, smoothstep(0.0175 + w * 0.6, 0.0175 - w * 0.6, d));
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
});

/** Every lit paper window on the street, behind its wooden lattice. */
function Windows({ panes }: { panes: Pane[] }) {
  const mesh = useMemo(() => {
    const geometry = new PlaneGeometry(1, 1);
    geometry.setAttribute('light', new InstancedBufferAttribute(new Float32Array(panes.flatMap((p) => p.light.toArray())), 3));
    geometry.setAttribute('frame', new InstancedBufferAttribute(new Float32Array(panes.flatMap((p) => p.frame.toArray())), 3));
    geometry.setAttribute('seed', new InstancedBufferAttribute(new Float32Array(panes.map((p) => p.seed)), 1));
    const mesh = new InstancedMesh(geometry, windowPaint, panes.length);
    panes.forEach((p, i) => mesh.setMatrixAt(i, new Matrix4().makeScale(p.w, p.h, 1).setPosition(p.x, p.y, p.z)));
    mesh.frustumCulled = false;
    return mesh;
  }, [panes]);
  return <primitive object={mesh} />;
}

function Houses() {
  const houses = useMemo(() => rows.flatMap((row, r) =>
    Array.from({ length: row.count }, (_, i) => {
      const n = noise(i + r * 31 + 1);
      const m = noise(i * 3 + r * 17 + 5);
      const width = row.gap * (0.84 + m * 0.12);
      const floor = row.floor * (0.88 + n * 0.3);
      const x = (i - (row.count - 1) / 2) * row.gap + (n - 0.5) * 0.4;
      const z = row.z - n * 0.6;
      const tone = mix(color.nightDeep, color.dusk, row.tone + (m - 0.5) * 0.08);
      const light = mix(color.dusk, color.lamp, 0.8 - r * 0.3 - n * 0.15);
      const panes: Pane[] = [];
      const pane = (px: number, y: number, w: number, h: number) => panes.push({ x: x + px, y, z: z + 0.02, w, h, light, frame: tone, seed: noise(i * 7 + r * 13 + y) });
      if (r < 2 && m > 0.25) pane(width * (n > 0.5 ? 0.2 : -0.2), floor * 1.64, width * 0.27, floor * 0.38);
      if (r === 0 && n > 0.3) pane(width * (m > 0.5 ? -0.22 : 0.22), floor * 0.5, width * 0.36, floor * 0.6);
      return {
        key: `${r}-${i}`, panes, x, z, tone,
        geometry: house(width, floor),
      };
    })), []);
  const panes = useMemo(() => houses.flatMap((h) => h.panes), [houses]);
  return (
    <>
      {rows.map((row) => (
        <mesh key={row.z} position={[0, row.floor * 0.4, row.z - 0.7]}>
          <planeGeometry args={[110, row.floor * 0.8]} />
          <meshBasicMaterial color={mix(color.nightDeep, color.dusk, row.tone - 0.06)} />
        </mesh>
      ))}
      {houses.map((h) => (
        <mesh key={h.key} position={[h.x, 0, h.z]} geometry={h.geometry}><meshBasicMaterial color={h.tone} /></mesh>
      ))}
      <Windows panes={panes} />
    </>
  );
}

const sky = new ShaderMaterial({
  side: BackSide,
  depthWrite: false,
  uniforms: {
    time: { value: 0 }, top: { value: color.nightDeep }, mid: { value: color.night }, low: { value: color.dusk },
    warm: { value: color.persimmon }, pale: { value: color.paper }, moon: { value: new Vector3() },
    glowAt: { value: glows.map((glow) => glow.at) }, glowTint: { value: glows.map((glow) => glow.tint) },
  },
  vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform float time; uniform vec3 top, mid, low, warm, pale, moon, glowAt[${glows.length}], glowTint[${glows.length}]; varying vec3 vDir;
    ${sightGlsl}
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float bar(vec2 p, vec2 at, float reach) { p -= at; p.x = max(abs(p.x) - reach, 0.0); return length(p) - 0.021; }

    // Mist drawn as stacked bars with round ends, as in painted scrolls.
    float mist(vec2 p, float drift) {
      p.x += drift;
      float d = bar(p, vec2(0.0, 0.0), 0.34);
      d = min(d, bar(p, vec2(0.16, 0.036), 0.2));
      d = min(d, bar(p, vec2(-0.2, -0.036), 0.17));
      d = min(d, bar(p, vec2(0.3, -0.036), 0.09));
      return d;
    }

    void main() {
      vec3 d = normalize(vDir);
      vec2 sky = vec2(atan(d.x, -d.z), asin(d.y));
      vec3 c = mix(low, mid, smoothstep(0.0, 0.3, d.y));
      c = mix(c, top, smoothstep(0.3, 0.85, d.y));
      c = mix(c, warm, 0.3 * (1.0 - smoothstep(-0.02, 0.16, d.y)));

      vec2 g = sky * 46.0;
      vec2 id = floor(g);
      float h = hash(id);
      float star = step(0.93, h) * smoothstep(0.12, 0.0, length(fract(g) - 0.5 - (vec2(hash(id + 3.0), hash(id + 7.0)) - 0.5) * 0.6));
      c += star * (0.45 + 0.3 * sin(time * (1.0 + h * 2.0) + h * 80.0)) * smoothstep(0.12, 0.4, d.y);

      // Flat to the camera when it looks up, so what's drawn here keeps its shape.
      float ahead = dot(d, AHEAD);
      vec2 flat_ = ahead > 0.1 ? vec2(d.x, dot(d, UP)) / ahead : vec2(9.0);

      // The moon is a disc of small lights that thin out into its shadow.
      vec2 m = (flat_ - moon.xy) / moon.z;
      float r = length(m);
      c += pale * 0.16 * exp(-max(r - 1.0, 0.0) * 1.5) * step(1.0, r);
      vec2 cell = fract(m * 9.0) - 0.5;
      vec2 at = (floor(m * 9.0) + 0.5) / 9.0;
      float shine = clamp(0.62 - dot(at, vec2(0.45, -0.5)), 0.12, 1.0);
      float blur = fwidth(m.x) * 9.0;
      float light = smoothstep(shine * 0.72 + blur, shine * 0.72 - blur, length(cell));
      float disc = smoothstep(1.0 + blur * 0.1, 1.0 - blur * 0.1, r);
      c = mix(c, mix(mix(mid, low, 0.7), pale, light), disc);

      float edge = max(fwidth(sky.y), 0.0005);
      float cover = 0.0;
      for (int i = 0; i < 6; i++) {
        float n = float(i);
        vec2 where = vec2(-1.05 + n * 0.43, 0.3 + 0.13 * mod(n * 2.0, 3.0));
        float drift = sin(time * 0.035 + n * 2.1) * 0.09;
        // Most of the sky is clear, so only work out the mist near its own height.
        if (abs(sky.y - where.y) > 0.075) continue;
        float band = mist(sky - where, drift);
        vec3 tone = mix(c, low, 0.5 + 0.1 * mod(n, 2.0));
        float within = smoothstep(edge, -edge, band);
        cover = max(cover, within);
        c = mix(c, tone, within);
        c = mix(c, warm, 0.22 * smoothstep(edge * 2.0, 0.0, abs(band)));
      }
      // Fireworks light the mist more than the clear sky.
      for (int i = 0; i < ${glows.length}; i++) {
        vec2 off = flat_ - glowAt[i].xy;
        c += glowTint[i] * glowAt[i].z * exp(-dot(off, off) * 34.0) * (0.3 + 0.7 * cover);
      }
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
});

const lamps = games.map((game, i) => new Vector2(stallX(i), game.open ? 1 : 0.16));

const paving = new ShaderMaterial({
  uniforms: {
    time: { value: 0 }, stone: { value: color.nightDeep }, joint: { value: mix(color.nightDeep, color.night, 0.1).multiplyScalar(0.7) },
    lamp: { value: color.lamp }, ember: { value: color.persimmon }, haze: { value: color.dusk }, lamps: { value: lamps },
  },
  vertexShader: 'varying vec2 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: /* glsl */ `
    uniform float time; uniform vec3 stone, joint, lamp, ember, haze; uniform vec2 lamps[${games.length}]; varying vec2 vAt;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    void main() {
      vec2 g = vec2(vAt.x / 1.25, vAt.y / 0.52);
      g.x += mod(floor(g.y), 2.0) * 0.5 + hash(vec2(floor(g.y), 3.0)) * 0.3;
      vec2 id = floor(g);
      vec2 inside = fract(g);
      vec2 aa = fwidth(g);
      vec2 near = min(inside, 1.0 - inside) * vec2(1.25, 0.52);
      vec2 w = aa * vec2(1.25, 0.52);
      float gap = max(smoothstep(0.022 + w.x, 0.022 - w.x, near.x), smoothstep(0.022 + w.y, 0.022 - w.y, near.y));
      gap *= 1.0 - smoothstep(0.3, 0.9, aa.y);

      vec3 c = mix(stone, haze, 0.08 + hash(id) * 0.1);
      float glow = 0.0;
      for (int i = 0; i < ${games.length}; i++) {
        vec2 off = (vAt - vec2(lamps[i].x, 1.0)) / vec2(3.0, 2.3);
        glow += lamps[i].y * exp(-dot(off, off));
      }
      glow *= 0.96 + 0.04 * sin(time * 3.1) * sin(time * 1.7);
      float worn = 0.75 + hash(id + 9.0) * 0.45;
      c += mix(ember, lamp, clamp(glow, 0.0, 1.0)) * glow * 0.5 * worn;
      c += mix(ember, haze, 0.6) * 0.1 * exp(-vAt.y * vAt.y * 0.05) * worn;
      c = mix(c, joint, gap * 0.85);
      c = mix(c, stone, smoothstep(4.5, 9.5, vAt.y));
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }`,
});

export function Town() {
  const dome = useRef<Mesh>(null);
  useFrame(({ camera, clock, frameloop, size }) => {
    dome.current?.position.copy(camera.position);
    sky.uniforms.moon!.value = moonFor(size.width / size.height);
    if (frameloop !== 'always') return;
    sky.uniforms.time!.value = clock.elapsedTime;
    paving.uniforms.time!.value = clock.elapsedTime;
    windowPaint.uniforms.time!.value = clock.elapsedTime;
  });
  return (
    <>
      {/* Drawn after the solid parts of the scene, so hidden sky costs nothing. */}
      <mesh ref={dome} material={sky} renderOrder={1} frustumCulled={false}><sphereGeometry args={[60, 32, 20]} /></mesh>
      <mesh rotation-x={-Math.PI / 2} position={[street.middle, 0, 0]} material={paving}><planeGeometry args={[130, 60]} /></mesh>
      <group position={[street.middle, 0, 0]}><Houses /></group>
    </>
  );
}
