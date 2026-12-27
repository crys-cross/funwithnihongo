import {
  BackSide, BoxGeometry, type BufferGeometry, CanvasTexture, CatmullRomCurve3, type Color, CylinderGeometry, DoubleSide, Euler, Float32BufferAttribute, Group,
  LatheGeometry, MathUtils, Mesh, Path, ShaderMaterial, Shape, ShapeGeometry, SphereGeometry, SplineCurve, SRGBColorSpace, TubeGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { GameId } from '../../shared/games/types.ts';
import { color, css, mix } from './theme.ts';

// Lit in flat bands, warm from above like the lanterns, with dusk in the shade. Coats are
// drawn per pixel, so their edges stay smooth at any size. `cut` hides what's below a page edge.
const common = /* glsl */ `
  uniform float cut; uniform vec3 shade, lamp;
  float light(vec3 normal) { return dot(normalize(normal) * (gl_FrontFacing ? 1.0 : -1.0), normalize(vec3(0.35, 0.8, 0.55))); }
  vec3 lit(vec3 c, float l) {
    float w = fwidth(l) + 0.012;
    c = mix(mix(c, shade, 0.42), c, smoothstep(-0.12 - w, -0.12 + w, l));
    return mix(c, lamp, 0.24 * c.r * smoothstep(0.72 - w, 0.72 + w, l));
  }`;
const shared = { shade: { value: color.dusk }, lamp: { value: color.lamp } };

type Cut = { value: number };
const makeFur = (cut: Cut, cheeks: Vector2) => new ShaderMaterial({
  side: DoubleSide,
  uniforms: { ...shared, cut, cheeks: { value: cheeks }, ginger: { value: color.persimmon }, ink: { value: color.nightDeep } },
  vertexShader: /* glsl */ `
    attribute vec3 tint; attribute float coat; varying vec3 vAt, vNormal2, vTint; varying float vCoat;
    void main() {
      vAt = position; vTint = tint; vCoat = coat; vNormal2 = normalMatrix * normal;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 ginger, ink; uniform vec2 cheeks; varying vec3 vAt, vNormal2, vTint; varying float vCoat;
    ${common}
    vec3 patch_(vec3 c, vec4 at, vec3 tint) {
      float d = length(vAt - at.xyz) - at.w + sin(vAt.y * 21.0) * 0.008;
      float e = fwidth(d);
      return mix(c, tint, smoothstep(e, -e, d));
    }
    vec3 band(vec3 c, float d, float where) {
      float e = fwidth(d) + 0.02;
      return mix(c, vCoat > 5.2 ? ginger : ink, smoothstep(-e, e, d) * where);
    }
    void main() {
      if (gl_FragCoord.y < cut) discard;
      vec3 c = vTint;
      // Tabby stripes: across the head from above, and around the body and tail.
      if (vCoat > 6.5) c = band(c, sin(vAt.y * 17.0 + abs(vAt.x) * 5.0) - 0.45, step(0.3, abs(vAt.x) + max(-vAt.z, 0.0)));
      else if (vCoat > 5.5) c = band(c, abs(sin(vAt.x * 15.0)) * 1.4 - 0.75 - max(0.3 - vAt.y, 0.0) * 9.0, 1.0);
      // Dipped in ink, with an uneven edge.
      else if (vCoat > 4.5) c = band(c, (vAt.y - 0.62 + sin(vAt.x * 30.0) * 0.03) * 8.0, 1.0);
      else if (vCoat > 3.5) c = band(c, (vAt.y - 0.46 + sin(vAt.x * 34.0) * 0.02) * 12.0, 1.0);
      else if (vCoat > 2.5) c = patch_(c, vec4(0.6, 0.74, 0.2, 0.32), ink);
      else if (vCoat > 1.5) { c = patch_(c, vec4(0.34, 0.27, 0.1, 0.34), ginger); c = patch_(c, vec4(-0.32, 0.3, 0.12, 0.31), ink); }
      else if (vCoat > 0.5) { c = patch_(c, vec4(0.42, 0.42, 0.05, 0.36), ginger); c = patch_(c, vec4(-0.36, 0.22, -0.16, 0.3), ink); }
      // Rosy cheeks, on heads only.
      if (vCoat > 0.0 && fract(vCoat) > 0.2) { vec2 p = (vec2(abs(vAt.x), vAt.y) - cheeks) / vec2(0.1, 0.07); c = mix(c, ginger, 0.42 * exp(-dot(p, p)) * step(0.0, vAt.z)); }
      gl_FragColor = vec4(lit(c, light(vNormal2)), 1.0);
      #include <colorspace_fragment>
    }`,
});
/** The ink line around everything: the same shape, a little bigger, seen from inside. */
const LINE = 0.016;
const makeInk = (cut: Cut) => new ShaderMaterial({
  side: BackSide,
  uniforms: { cut, ink: { value: mix(color.nightDeep, color.persimmon, 0.13) } },
  vertexShader: /* glsl */ `
    attribute float coat;
    void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * (coat < 0.0 ? 0.0 : ${LINE.toFixed(3)}), 1.0); }`,
  fragmentShader: 'uniform float cut; uniform vec3 ink; void main() { if (gl_FragCoord.y < cut) discard; gl_FragColor = vec4(ink, 1.0);\n#include <colorspace_fragment>\n}',
});

type Point = [x: number, y: number, z: number];
/** What to paint over the plain color: calico patches, ink or tabby stripes. Fine parts, like whiskers, get no ink line. */
const Coat = { fine: -1, plain: 0, body: 1, head: 2, tail: 3, inkEar: 4, inkTail: 5, tabbyHead: 6, tabbyBody: 7 };

const ball = (x: number, y: number, z: number, at: Point = [0, 0, 0], detail = 16) => new SphereGeometry(1, detail * 2, detail).scale(x, y, z).translate(...at);
const tube = (points: Point[], radius: number, steps = 28) => new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), steps, radius, 10);
const lathe = (outline: [number, number][], steps: number, around: number) => new LatheGeometry(new SplineCurve(outline.map((p) => new Vector2(...p))).getPoints(steps), around);

/** Gives a shape its color, so everything that moves together can be one mesh. */
function dye(geometry: BufferGeometry, tint: Color, coat = Coat.plain) {
  const { count } = geometry.attributes.position!;
  geometry.setAttribute('tint', new Float32BufferAttribute(Array.from({ length: count }, () => tint.toArray()).flat(), 3));
  geometry.setAttribute('coat', new Float32BufferAttribute(new Float32Array(count).fill(coat), 1));
  return geometry;
}
/** The same, but fading from one color at the top to another at the bottom. */
function shine(geometry: BufferGeometry, top: Color, bottom: Color) {
  dye(geometry, top);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const { position, tint } = geometry.attributes;
  for (let i = 0; i < position!.count; i++) {
    const { r, g, b } = mix(bottom, top, (position!.getY(i) - min.y) / (max.y - min.y));
    tint!.setXYZ(i, r, g, b);
  }
  return geometry;
}
type Piece = (...parts: BufferGeometry[]) => Mesh;

type Head = { x: number; y: number; z: number };
const EAR = { x: 0.28, y: 0.25, z: 0.02, tilt: 0.34 };

type Mask = {
  outline: () => Shape;
  /** Its curve: how far each point stands out. */
  shell: (x: number, y: number) => number;
  paint: () => CanvasTexture;
  size: number;
  /** Whether the ear beside it stands up, and needs a hole to pass through. */
  hole: boolean;
  /** Parts that stand out too far to be bent from the shell, like a nose. */
  extras?: BufferGeometry[];
};
type Stroke = (width: number, ink: string, start: [number, number], ...bends: [number, number, number, number][]) => void;

/** Paints a mask's face. X and Y turn mask positions into canvas ones. */
function paintMask(draw: (ctx: CanvasRenderingContext2D, stroke: Stroke, X: (n: number) => number, Y: (n: number) => number) => void) {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const X = (n: number) => size / 2 + (n * size) / 2.3;
  const Y = (n: number) => size / 2 - (n * size) / 2.3;
  /** A brush stroke through curves: start, then a bend and an end for each. */
  const stroke: Stroke = (width, ink, start, ...bends) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = ink;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(X(start[0]), Y(start[1]));
    for (const [a, b, c, d] of bends) ctx.quadraticCurveTo(X(a), Y(b), X(c), Y(d));
    ctx.stroke();
  };
  draw(ctx, stroke, X, Y);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** A festival fox mask (狐面): a shallow shell with a snout. */
const fox: Mask = {
  size: 0.4, hole: true,
  shell: (x, y) => 0.42 - 0.5 * x * x - 0.26 * (y - 0.1) ** 2 + 0.5 * Math.exp(-(x * x * 7 + (y + 0.55) ** 2 * 5)),
  outline() {
    const outline = new Shape();
    outline.moveTo(0, -0.92);
    outline.bezierCurveTo(0.26, -0.9, 0.3, -0.6, 0.55, -0.34);
    outline.bezierCurveTo(0.84, -0.06, 0.86, 0.22, 0.8, 0.48);
    outline.lineTo(0.84, 1.02);
    outline.lineTo(0.36, 0.7);
    outline.quadraticCurveTo(0, 0.78, -0.36, 0.7);
    outline.lineTo(-0.84, 1.02);
    outline.lineTo(-0.8, 0.48);
    outline.bezierCurveTo(-0.86, 0.22, -0.84, -0.06, -0.55, -0.34);
    outline.bezierCurveTo(-0.3, -0.6, -0.26, -0.9, 0, -0.92);
    return outline;
  },
  paint: () => paintMask((ctx, stroke, X, Y) => {
    ctx.fillStyle = css.paper;
    ctx.fillRect(0, 0, 512, 512);
    for (const s of [-1, 1]) {
      ctx.fillStyle = css.persimmon;
      ctx.beginPath();
      ctx.moveTo(X(s * 0.78), Y(0.92));
      ctx.lineTo(X(s * 0.36), Y(0.6));
      ctx.lineTo(X(s * 0.74), Y(0.45));
      ctx.fill();
      stroke(15, css.persimmon, [s * 0.14, 0.1], [s * 0.4, 0.42, s * 0.72, 0.24]);
      stroke(17, css.nightDeep, [s * 0.2, 0.02], [s * 0.42, 0.26, s * 0.64, 0.12]);
      stroke(9, css.nightDeep, [s * 0.2, 0.02], [s * 0.42, 0.04, s * 0.64, 0.12]);
      stroke(9, css.persimmon, [s * 0.3, -0.22], [s * 0.46, -0.18, s * 0.6, -0.1]);
      stroke(9, css.persimmon, [s * 0.27, -0.34], [s * 0.4, -0.32, s * 0.5, -0.26]);
    }
    ctx.fillStyle = css.lamp;
    ctx.beginPath();
    ctx.arc(X(0), Y(0.42), 17, 0, 7);
    ctx.fill();
    ctx.fillStyle = css.nightDeep;
    ctx.beginPath();
    ctx.ellipse(X(0), Y(-0.66), 19, 12, 0, 0, 7);
    ctx.fill();
    stroke(7, css.nightDeep, [-0.16, -0.78], [0, -0.86, 0.16, -0.78]);
  }),
};

const oval = (wide: number, top: number, chin: number) => () => {
  const outline = new Shape();
  outline.moveTo(0, -chin);
  outline.bezierCurveTo(wide * 0.6, -chin, wide, -chin * 0.45, wide, 0.12);
  outline.bezierCurveTo(wide, top * 0.8, wide * 0.6, top, 0, top);
  outline.bezierCurveTo(-wide * 0.6, top, -wide, top * 0.8, -wide, 0.12);
  outline.bezierCurveTo(-wide, -chin * 0.45, -wide * 0.6, -chin, 0, -chin);
  return outline;
};

/** A tengu (天狗): a red mountain spirit with a very long nose, stern about brushwork. */
const tengu: Mask = {
  size: 0.38, hole: true,
  outline: oval(0.8, 0.92, 0.92),
  shell: (x, y) => 0.42 - 0.46 * x * x - 0.2 * y * y + 0.1 * Math.exp(-((Math.abs(x) - 0.4) ** 2 * 22 + (y + 0.12) ** 2 * 14)),
  paint: () => paintMask((ctx, stroke, X, Y) => {
    ctx.fillStyle = css.persimmon;
    ctx.fillRect(0, 0, 512, 512);
    for (const s of [-1, 1]) {
      stroke(46, css.nightDeep, [s * 0.16, 0.36], [s * 0.36, 0.66, s * 0.66, 0.6]);
      ctx.fillStyle = css.lamp;
      ctx.beginPath();
      ctx.ellipse(X(s * 0.36), Y(0.16), 34, 23, s * -0.25, 0, 7);
      ctx.fill();
      ctx.fillStyle = css.nightDeep;
      ctx.beginPath();
      ctx.arc(X(s * 0.33), Y(0.16), 12, 0, 7);
      ctx.fill();
      stroke(26, css.paper, [s * 0.08, -0.36], [s * 0.36, -0.3, s * 0.56, -0.58]);
    }
    stroke(16, css.nightDeep, [-0.2, -0.56], [0, -0.48, 0.2, -0.56]);
    stroke(30, css.paper, [0, -0.74], [0.02, -0.82, 0, -0.92]);
  }),
  extras: [
    dye(tube([[0, 0.02, 0.36], [0, -0.14, 0.75], [0, -0.36, 1.1], [0, -0.52, 1.38]], 0.14), color.persimmon),
    dye(ball(0.155, 0.155, 0.155, [0, -0.52, 1.38], 10), color.persimmon),
  ],
};

/** A hyottoko (ひょっとこ): the comic dancer who blows on the fire, mouth always off to one side. */
const hyottoko: Mask = {
  size: 0.44, hole: false,
  outline: oval(0.84, 0.86, 0.86),
  shell: (x, y) => 0.42 - 0.46 * x * x - 0.24 * y * y + 0.13 * Math.exp(-((Math.abs(x) - 0.45) ** 2 * 14 + (y + 0.16) ** 2 * 14)),
  paint: () => paintMask((ctx, stroke, X, Y) => {
    ctx.fillStyle = css.paper;
    ctx.fillRect(0, 0, 512, 512);
    // The spotted towel tied round its head.
    ctx.fillStyle = css.current;
    ctx.fillRect(0, 0, 512, Y(0.5));
    ctx.fillStyle = css.paper;
    for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.arc(X(-0.78 + (i % 7) * 0.26), Y(i < 7 ? 0.62 : 0.8), 12, 0, 7); ctx.fill(); }
    ctx.fillStyle = `${css.persimmon}88`;
    for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(X(s * 0.5), Y(-0.16), 44, 0, 7); ctx.fill(); }
    // One eye wide, one squeezed.
    ctx.fillStyle = css.nightDeep;
    ctx.beginPath();
    ctx.arc(X(-0.32), Y(0.14), 25, 0, 7);
    ctx.fill();
    ctx.fillStyle = css.paper;
    ctx.beginPath();
    ctx.arc(X(-0.3), Y(0.17), 8, 0, 7);
    ctx.fill();
    stroke(15, css.nightDeep, [0.16, 0.12], [0.33, 0.24, 0.52, 0.1]);
    stroke(20, css.nightDeep, [-0.54, 0.34], [-0.36, 0.5, -0.16, 0.38]);
    stroke(20, css.nightDeep, [0.14, 0.3], [0.34, 0.4, 0.54, 0.28]);
    stroke(10, css.nightDeep, [-0.08, -0.1], [0, -0.18, 0.08, -0.1]);
  }),
  extras: [
    dye(tube([[0.06, -0.42, 0.3], [0.16, -0.43, 0.52], [0.26, -0.42, 0.66]], 0.13, 14), color.paper),
    dye(tube([[0.25, -0.42, 0.65], [0.29, -0.42, 0.7]], 0.15, 4), color.persimmon),
    dye(ball(0.07, 0.07, 0.03, [0.3, -0.42, 0.72], 8), color.nightDeep),
  ],
};
/** A tanuki (狸): the shopkeepers' good-luck animal, off to play a trick with a leaf on its head. */
const tanukiFur = mix(mix(color.lamp, color.persimmon, 0.45), color.nightDeep, 0.3);
const leaf = color.current.clone().offsetHSL(-0.16, -0.12, -0.24);
const tanuki: Mask = {
  size: 0.42, hole: true,
  outline: oval(0.88, 0.8, 0.84),
  shell: (x, y) => 0.42 - 0.44 * x * x - 0.24 * y * y + 0.22 * Math.exp(-(x * x * 9 + (y + 0.34) ** 2 * 12)),
  paint: () => paintMask((ctx, stroke, X, Y) => {
    const spot = (x: number, y: number, wide: number, tall: number, ink: string, lean = 0) => {
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(X(x), Y(y), wide, tall, lean, 0, 7);
      ctx.fill();
    };
    ctx.fillStyle = `#${tanukiFur.getHexString()}`;
    ctx.fillRect(0, 0, 512, 512);
    spot(0, -0.62, 150, 92, css.paper);
    for (const s of [-1, 1]) {
      spot(s * 0.42, 0.06, 74, 52, css.nightDeep, s * 0.5);
      spot(s * 0.34, 0.12, 27, 27, css.paper);
      spot(s * 0.32, 0.12, 14, 16, css.nightDeep);
      stroke(26, css.paper, [s * 0.2, 0.42], [s * 0.38, 0.54, s * 0.58, 0.42]);
    }
    spot(0, -0.34, 66, 50, css.paper);
    stroke(11, css.nightDeep, [-0.24, -0.52], [-0.12, -0.66, 0, -0.52], [0.12, -0.66, 0.24, -0.52]);
  }),
  extras: [
    dye(ball(0.12, 0.085, 0.08, [0, -0.24, 0.66], 10), color.nightDeep),
    ...[-1, 1].flatMap((s) => [
      dye(ball(0.2, 0.2, 0.09, [s * 0.6, 0.66, 0.16], 12), tanukiFur),
      dye(ball(0.11, 0.11, 0.05, [s * 0.6, 0.66, 0.235], 10), color.nightDeep),
    ]),
    // The leaf it changes shape with.
    dye(ball(0.17, 0.27, 0.03, [0, 0, 0], 12).rotateX(-0.55).rotateZ(0.5).translate(-0.24, 0.72, 0.4), leaf),
    dye(tube([[-0.36, 0.95, 0.27], [-0.24, 0.72, 0.435], [-0.09, 0.45, 0.55]], 0.016, 8), color.paper),
  ],
};
/** Splits every triangle in four, so a flat shape can be bent into a curve. */
function finer(points: Vector3[]) {
  const out: Vector3[] = [];
  for (let i = 0; i < points.length; i += 3) {
    const [a, b, c] = [points[i]!, points[i + 1]!, points[i + 2]!];
    const [ab, bc, ca] = [a.clone().lerp(b, 0.5), b.clone().lerp(c, 0.5), c.clone().lerp(a, 0.5)];
    out.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }
  return out;
}

/** A mask worn on the side of the head. The hole is cut where the ear really passes through. */
function wear({ size, shell, outline: draw, paint, hole: pierced, extras }: Mask, HEAD: Head, cut: Cut, piece: Piece, ink: ShaderMaterial) {
  const holder = new Group();
  holder.rotation.copy(new Euler(-0.6, 0.95, -0.35, 'YXZ'));
  const out = new Vector3(0, 0, 1).applyEuler(holder.rotation);
  const reach = Math.sqrt((HEAD.x * out.x) ** 2 + (HEAD.y * out.y) ** 2 + (HEAD.z * out.z) ** 2);
  holder.position.set(HEAD.x ** 2 * out.x, HEAD.y ** 2 * out.y, HEAD.z ** 2 * out.z).divideScalar(reach).addScaledVector(out, -0.045);
  holder.scale.setScalar(size);
  holder.updateMatrix();

  const inside = holder.matrix.clone().invert();
  const lean = new Vector3(Math.sin(EAR.tilt), Math.cos(EAR.tilt), 0);
  const along = (t: number) => new Vector3(EAR.x, EAR.y, EAR.z).addScaledVector(lean, t).applyMatrix4(inside);
  let t = 0;
  while (t < 0.4 && along(t).z < shell(along(t).x, along(t).y)) t += 0.004;
  const at = along(t);
  const across = new Vector3(Math.cos(EAR.tilt), -Math.sin(EAR.tilt), 0).transformDirection(inside);
  const wide = (Math.max(0.05, 0.2 - t * 0.5) / size) * 1.22;

  const outline = draw();
  const hole = new Path();
  hole.absellipse(at.x, at.y, wide, wide * 0.8, 0, Math.PI * 2, true, Math.atan2(across.y, across.x));
  if (pierced) outline.holes.push(hole);

  const flat = new ShapeGeometry(outline, 16).toNonIndexed();
  let points = Array.from({ length: flat.attributes.position!.count }, (_, i) => new Vector3().fromBufferAttribute(flat.attributes.position!, i));
  points = finer(finer(points));
  // Normals come from the curve itself, so the shell looks smooth.
  const step = 0.01;
  const normals = points.map(({ x, y }) => new Vector3(shell(x - step, y) - shell(x + step, y), shell(x, y - step) - shell(x, y + step), 2 * step).normalize());
  flat.setAttribute('position', new Float32BufferAttribute(points.flatMap(({ x, y }) => [x, y, shell(x, y)]), 3));
  flat.setAttribute('normal', new Float32BufferAttribute(normals.flatMap((n) => n.toArray()), 3));
  flat.setAttribute('uv', new Float32BufferAttribute(points.flatMap(({ x, y }) => [0.5 + x / 2.3, 0.5 + y / 2.3]), 2));

  const mesh = new Mesh(flat, new ShaderMaterial({
    side: DoubleSide,
    uniforms: { ...shared, cut, paint: { value: paint() } },
    vertexShader: 'varying vec2 vUv; varying vec3 vNormal2; void main() { vUv = uv; vNormal2 = normalMatrix * normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D paint; varying vec2 vUv; varying vec3 vNormal2;
      ${common}
      void main() {
        if (gl_FragCoord.y < cut) discard;
        gl_FragColor = vec4(lit(gl_FrontFacing ? texture2D(paint, vUv).rgb : shade, light(vNormal2)), 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.frustumCulled = false;
  // A slightly larger copy behind it, for the ink line round its edge.
  const rim = new Mesh(flat.clone(), new ShaderMaterial({ side: DoubleSide, uniforms: ink.uniforms, vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: ink.fragmentShader }));
  rim.scale.set(1.055, 1.055, 1);
  rim.position.z = -0.13;
  rim.frustumCulled = false;
  holder.add(mesh, rim);
  if (extras) holder.add(piece(...extras));
  return holder;
}

export type Eyes = 'open' | 'happy' | 'low';
export type Pose = {
  /** Head: left or right, up or down, and leaning. */
  turn: number; nod: number; tilt: number;
  tail: number;
  /** 0 is a resting paw, 1 is raised and beckoning. */
  paw: number;
  /** How open the eyes are, for blinking. */
  lids: number;
};

export type Cat = {
  group: Group;
  /** From the paws to the top of the ears, in the cat's own units. */
  tall: number;
  pose: (pose: Pose, eyes: Eyes) => void;
  /** Holds on to an edge this far up its body, or not at all. */
  holdAt: (height: number | null) => void;
  /** Hides everything below this row of the canvas, in its own pixels from the bottom. */
  cutBelow: (row: number) => void;
};

type Profile = {
  /** From the paws to the top of the ears, in the cat's own units. */
  tall: number;
  body: { outline: [number, number][]; tint: Color; coat: number };
  head: Head & { height: number; tint: Color; coat: number };
  ears: { folded: true; tint: Color } | { folded: false; outer: [number, number][]; inner: [number, number][]; tints: [Color, Color]; insides: [Color, Color]; coat: number };
  paws: Color;
  /** The paw that holds the tool, if it needs to stand out from it. */
  grip?: Color;
  muzzle: Color;
  /** Plain dark eyes, one color, or a different one on each side. */
  eye: Color | [Color, Color] | null;
  collar: { tint: Color; y: number; wide: number; bell: Color };
  tail: { path: Point[]; radius: number; tint: Color; coat: number; tip: Color; at: Point };
  whisker: Color;
  mask: Mask;
  strap: Color;
  marks?: BufferGeometry[];
  /** Fur that sticks out from its head. */
  cheeks?: BufferGeometry[];
  /** What it holds up in its paw, standing on the paw at the origin. */
  prop?: () => BufferGeometry[];
};

/** Smoke from a fresh inkstone. */
const smoke = mix(color.dusk, color.paper, 0.52);
const golden = mix(color.lamp, color.paper, 0.18);
const bamboo = mix(color.lamp, color.persimmon, 0.45);

const cream = mix(color.paper, color.lamp, 0.1);
const shadeCream = mix(cream, color.dusk, 0.16);

/** Beads on six rods, one above the bar and four below, with a number already on it. */
function abacus(): BufferGeometry[] {
  const [wide, tall, rods] = [0.36, 0.92, 6];
  const bar = -0.075;
  const bead = () => lathe([[0, -0.026], [0.03, -0.024], [0.06, 0], [0.03, 0.024], [0, 0.026]], 6, 14).scale(1, 1, 0.8).rotateZ(Math.PI / 2);
  const wood = (x: number, y: number, w: number, h: number) => dye(new BoxGeometry(w, h, 0.09).translate(x, y, 0), bamboo);
  const lift = tall / 2 - 0.02;
  return [
    ...[-1, 1].flatMap((s) => [wood((s * wide) / 2, lift, 0.05, tall), wood(0, lift + (s * tall) / 2, wide + 0.05, 0.05)]),
    wood(bar, lift, 0.025, tall),
    ...Array.from({ length: rods }, (_, i) => {
      const y = lift + (i - (rods - 1) / 2) * 0.143;
      const ones = [2, 4, 1, 3, 0, 2][i]!;
      return [
        dye(new CylinderGeometry(0.01, 0.01, wide, 6).rotateZ(Math.PI / 2).translate(0, y, 0), color.nightDeep),
        dye(bead().translate(i % 2 ? bar - 0.04 : bar - 0.065, y, 0), color.lamp),
        ...Array.from({ length: 4 }, (_unused, n) => dye(bead().translate(bar + 0.04 + n * 0.05 + (n < ones ? 0 : 0.028), y, 0), color.persimmon)),
      ];
    }).flat(),
  ];
}

/** Zeni's shop apron (前掛け): cloth cut from the same curve as its body, with an old coin on it. */
function apron(outline: [number, number][], dyeing: Color): BufferGeometry[] {
  const curve = new SplineCurve(outline.map(([x, y]) => new Vector2(x, y))).getPoints(48);
  const part = (from: number, to: number, out: number, spread: number) =>
    new LatheGeometry(curve.filter(({ y, x }) => y >= from && y <= to && x > 0.2).map(({ x, y }) => new Vector2(x + out, y)), 28, -spread, spread * 2).scale(1, 1, 0.86);
  const coin = new Shape();
  coin.absarc(0, 0, 0.105, 0, Math.PI * 2, false);
  const hole = new Path();
  hole.moveTo(-0.034, -0.034).lineTo(-0.034, 0.034).lineTo(0.034, 0.034).lineTo(0.034, -0.034).lineTo(-0.034, -0.034);
  coin.holes.push(hole);
  return [
    dye(part(0.05, 0.52, 0.018, 0.82), dyeing),
    dye(part(0.47, 0.55, 0.03, Math.PI), color.persimmon),
    dye(new ShapeGeometry(coin, 24).rotateX(-0.16).translate(0, 0.3, 0.475), color.lamp),
  ];
}

const profiles: Record<GameId, () => Profile> = {
  /** A small calico. */
  flashcards: () => ({
    tall: 1.7,
    body: { outline: [[0, 0], [0.4, 0], [0.47, 0.1], [0.46, 0.26], [0.38, 0.5], [0.29, 0.7], [0.2, 0.84], [0, 0.92]], tint: color.paper, coat: Coat.body },
    head: { x: 0.47, y: 0.385, z: 0.39, height: 1.08, tint: color.paper, coat: Coat.head },
    ears: {
      folded: false, coat: Coat.plain, tints: [color.nightDeep, color.persimmon], insides: [color.dusk, color.paper],
      outer: [[0.2, -0.08], [0.185, 0.05], [0.12, 0.2], [0.055, 0.31], [0, 0.345]], inner: [[0.115, 0], [0.1, 0.08], [0.055, 0.19], [0, 0.25]],
    },
    paws: color.paper, muzzle: color.paper, eye: null, whisker: color.dusk,
    collar: { tint: color.persimmon, y: 0.72, wide: 0.27, bell: color.lamp },
    tail: { path: [[0, 0, 0], [0.4, -0.04, 0.08], [0.56, 0.18, 0.16], [0.46, 0.42, 0.18], [0.58, 0.62, 0.2]], radius: 0.075, tint: color.persimmon, coat: Coat.tail, tip: color.nightDeep, at: [0.2, 0.1, -0.28] },
    mask: fox, strap: color.persimmon,
  }),
  /** Tall and slim, the color of thin ink, and dipped in the thick kind. */
  brush: () => ({
    tall: 2.1,
    body: { outline: [[0, 0], [0.31, 0], [0.38, 0.1], [0.37, 0.3], [0.29, 0.66], [0.22, 0.96], [0.17, 1.14], [0, 1.22]], tint: smoke, coat: Coat.plain },
    head: { x: 0.42, y: 0.35, z: 0.36, height: 1.42, tint: smoke, coat: Coat.plain },
    ears: {
      folded: false, coat: Coat.inkEar, tints: [smoke, smoke], insides: [color.dusk, color.dusk],
      outer: [[0.19, -0.1], [0.175, 0.06], [0.115, 0.26], [0.05, 0.42], [0, 0.47]], inner: [[0.105, 0], [0.09, 0.1], [0.045, 0.26], [0, 0.34]],
    },
    paws: color.nightDeep, muzzle: mix(smoke, color.paper, 0.55), eye: color.lamp, whisker: color.paper,
    collar: { tint: color.nightDeep, y: 1.06, wide: 0.22, bell: color.persimmon },
    tail: { path: [[0, 0, 0], [0.34, -0.03, 0.1], [0.5, 0.24, 0.14], [0.4, 0.56, 0.12], [0.5, 0.92, 0.1]], radius: 0.055, tint: smoke, coat: Coat.inkTail, tip: color.nightDeep, at: [0.16, 0.08, -0.24] },
    mask: tengu, strap: color.paper,
    marks: [dye(ball(0.2, 0.34, 0.1, [0, 0.66, 0.2]), mix(smoke, color.paper, 0.55))],
    prop: () => [
      dye(new CylinderGeometry(0.036, 0.042, 1.02, 14).translate(0, 0.16, 0), bamboo),
      dye(new CylinderGeometry(0.062, 0.05, 0.12, 14).translate(0, 0.7, 0), color.persimmon),
      dye(lathe([[0.058, 0.75], [0.1, 0.86], [0.085, 0.98], [0.03, 1.12], [0, 1.18]], 18, 18), color.paper),
      dye(lathe([[0.092, 0.97], [0.066, 1.05], [0.032, 1.14], [0, 1.2]], 14, 18), color.nightDeep),
      dye(tube([[0.03, 0.99, 0.086], [0.024, 1.05, 0.066], [0.012, 1.11, 0.044]], 0.011, 8), color.paper),
      dye(tube([[0, -0.35, 0], [0.05, -0.46, 0.02], [0, -0.52, 0.03]], 0.014, 10), color.persimmon),
    ],
  }),
  /** Round and golden, with folded ears and somebody's drawing all over it. */
  words: () => ({
    tall: 1.58,
    body: { outline: [[0, 0], [0.5, 0], [0.61, 0.12], [0.6, 0.32], [0.5, 0.56], [0.36, 0.72], [0.22, 0.8], [0, 0.86]], tint: golden, coat: Coat.tabbyBody },
    head: { x: 0.56, y: 0.42, z: 0.43, height: 1.03, tint: golden, coat: Coat.tabbyHead },
    ears: { folded: true, tint: golden },
    paws: color.paper, grip: golden, muzzle: color.paper, eye: null, whisker: color.nightDeep,
    collar: { tint: color.dusk, y: 0.68, wide: 0.36, bell: color.persimmon },
    tail: { path: [[0, 0, 0], [0.32, 0, 0.06], [0.42, 0.16, 0.14], [0.32, 0.3, 0.16]], radius: 0.115, tint: golden, coat: Coat.plain, tip: color.persimmon, at: [0.36, 0.12, -0.24] },
    mask: hyottoko, strap: color.current,
    marks: [
      dye(ball(0.27, 0.24, 0.12, [0, 0.3, 0.44]), color.paper),
      dye(tube([[-0.13, 0.42, 0.55], [-0.06, 0.36, 0.565], [-0.1, 0.3, 0.567], [-0.02, 0.27, 0.567], [-0.04, 0.2, 0.56]], 0.018, 20), color.current),
      dye(tube([[0.06, 0.41, 0.56], [0.15, 0.38, 0.545], [0.07, 0.33, 0.567], [0.16, 0.29, 0.55]], 0.018, 18), color.persimmon),
    ],
    prop: () => [
      dye(new CylinderGeometry(0.1, 0.1, 0.62, 18).translate(0, 0.1, 0), color.current),
      dye(new CylinderGeometry(0.105, 0.105, 0.4, 18).translate(0, 0.08, 0), color.paper),
      dye(new CylinderGeometry(0.108, 0.108, 0.05, 18).translate(0, 0.24, 0), color.nightDeep),
      dye(new CylinderGeometry(0.108, 0.108, 0.05, 18).translate(0, -0.08, 0), color.nightDeep),
      dye(lathe([[0.1, 0.41], [0.085, 0.43], [0.04, 0.55], [0.028, 0.57], [0, 0.575]], 14, 18), color.current),
    ],
  }),
  /** Zeni (銭), a fluffy shopkeeper with one gold eye and one silver: the luckiest kind of cat. */
  numbers: () => {
    const outline: [number, number][] = [[0, 0], [0.43, 0], [0.53, 0.11], [0.52, 0.3], [0.43, 0.54], [0.33, 0.74], [0.22, 0.86], [0, 0.93]];
    const tuft = (at: Point, size: number, lean: number) => dye(lathe([[size * 0.55, 0], [size * 0.42, size * 0.6], [0, size * 1.5]], 8, 12).scale(1, 1, 0.6).rotateZ(lean).translate(...at), cream);
    return {
      tall: 1.75,
      body: { outline, tint: cream, coat: Coat.plain },
      head: { x: 0.51, y: 0.395, z: 0.4, height: 1.12, tint: cream, coat: Coat.plain },
      ears: {
        folded: false, coat: Coat.plain, tints: [cream, cream], insides: [mix(color.persimmon, cream, 0.45), mix(color.persimmon, cream, 0.45)],
        outer: [[0.2, -0.08], [0.18, 0.05], [0.115, 0.18], [0.05, 0.28], [0, 0.31]], inner: [[0.115, 0], [0.1, 0.07], [0.055, 0.17], [0, 0.22]],
      },
      paws: color.paper, grip: color.paper, muzzle: color.paper, whisker: color.dusk,
      eye: [color.lamp, mix(color.current, color.paper, 0.3)],
      collar: { tint: color.night, y: 0.76, wide: 0.3, bell: color.lamp },
      tail: { path: [[0, 0, 0], [0.32, 0, 0.06], [0.48, 0.2, 0.1], [0.42, 0.46, 0.1], [0.5, 0.66, 0.1]], radius: 0.15, tint: cream, coat: Coat.plain, tip: color.paper, at: [0.26, 0.14, -0.3] },
      mask: tanuki, strap: color.persimmon,
      marks: [
        ...apron(outline, mix(color.night, color.current, 0.13)),
        // A ruff that spills over the collar.
        ...[-0.5, -0.25, 0, 0.25, 0.5].map((a) => dye(ball(0.105, 0.13, 0.07, [Math.sin(a) * 0.36, 0.66 - Math.cos(a) * 0.05, Math.cos(a) * 0.33], 10), a % 0.5 ? shadeCream : cream)),
      ],
      cheeks: [-1, 1].flatMap((s) => [tuft([s * 0.42, -0.06, 0.1], 0.17, -s * 1.6), tuft([s * 0.39, -0.17, 0.12], 0.18, -s * 1.95)]),
      prop: abacus,
    };
  },
};

/** One stall's cat. They all move the same way. It only knows how to look, not why. */
export function makeCat(id: GameId): Cat {
  const { paper, nightDeep, persimmon } = color;
  const inkLine = mix(nightDeep, persimmon, 0.1);
  const it = profiles[id]();
  const cut: Cut = { value: -1 };
  const fur = makeFur(cut, new Vector2((0.3 * it.head.x) / 0.47, (-0.1 * it.head.y) / 0.385));
  const ink = makeInk(cut);
  const plainPiece: Piece = (...parts) => {
    const mesh = new Mesh(mergeGeometries(parts), fur);
    mesh.frustumCulled = false;
    return mesh;
  };
  const piece: Piece = (...parts) => {
    const mesh = plainPiece(...parts);
    const line = new Mesh(mesh.geometry, ink);
    line.frustumCulled = false;
    return mesh.add(line);
  };
  const group = new Group();
  const { collar, tail: t, head: h } = it;
  /** How far out this cat's front is, next to the calico. */
  const wide = it.body.outline[2]![0] / 0.47;

  group.add(piece(
    dye(lathe(it.body.outline, 36, 48).scale(1, 1, 0.86), it.body.tint, it.body.coat),
    dye(ball(0.13, 0.1, 0.17, [0.17 * wide, 0.08, 0.37 * wide]), it.paws),
    dye(tube([[-collar.wide, collar.y, 0.1], [0, collar.y - 0.06, collar.wide + 0.02], [collar.wide, collar.y, 0.1], [0, collar.y + 0.08, -collar.wide + 0.03], [-collar.wide, collar.y, 0.1]], 0.045, 40), collar.tint),
    dye(ball(0.085, 0.085, 0.085, [0, collar.y - 0.12, collar.wide + 0.065]), collar.bell),
    dye(new BoxGeometry(0.02, 0.07, 0.02).translate(0, collar.y - 0.145, collar.wide + 0.145), nightDeep),
    ...(it.marks ?? []),
  ));

  const tail = new Group();
  tail.position.set(...t.at);
  tail.add(piece(dye(tube(t.path, t.radius), t.tint, t.coat), dye(ball(t.radius, t.radius, t.radius, t.path.at(-1), 10), t.tip)));
  group.add(tail);

  const restingPaw = piece(dye(ball(0.13, 0.1, 0.17, [-0.17 * wide, 0.08, 0.37 * wide]), it.paws));
  const raisedPaw = new Group();
  const edgePaws = piece(...[-1, 1].map((s) => dye(ball(0.12, 0.1, 0.12, [s * 0.34, 0.05, 0.5]), it.paws)));
  if (it.prop) {
    // One paw always has its tool, so the other stays on the ground.
    const reach: Point = [-0.27 * wide, 0.13, 0.3];
    raisedPaw.position.set(-0.24 * wide, collar.y * 0.68, 0.12);
    const tool = piece(...it.prop());
    tool.position.set(...reach);
    tool.rotation.z = 0.14;
    raisedPaw.add(tool, piece(
      dye(tube([[0, 0, 0], [reach[0] * 0.6, -0.05, 0.16], [reach[0], reach[1] - 0.03, reach[2] - 0.05]], 0.085), it.body.tint),
      dye(ball(0.12, 0.11, 0.12, reach), it.grip ?? it.paws),
    ));
    group.add(piece(dye(ball(0.13, 0.1, 0.17, [-0.17 * wide, 0.08, 0.37 * wide]), it.paws)));
  } else {
    raisedPaw.position.set(-0.3, 0.52, 0.1);
    raisedPaw.add(piece(
      dye(tube([[0, 0, 0], [-0.14, 0.12, 0.1], [-0.17, 0.34, 0.16], [-0.15, 0.5, 0.17]], 0.085), it.paws),
      dye(ball(0.115, 0.12, 0.1, [-0.15, 0.54, 0.18]), it.paws),
    ));
    group.add(restingPaw);
  }
  group.add(raisedPaw, edgePaws);

  const head = new Group();
  head.rotation.order = 'YXZ';
  head.position.set(0, h.height, 0.06);
  /** Places something on the face as if this were the calico's head. */
  const [fx, fy, fz] = [h.x / 0.47, h.y / 0.385, h.z / 0.39];
  const face = (g: BufferGeometry) => g.scale(fx, fy, fz);
  const { ears: e } = it;
  const ears = e.folded
    ? [-1, 1].map((s) => dye(ball(0.17, 0.06, 0.13).rotateX(0.75).rotateZ(-s * 0.62).translate(s * 0.35, 0.32, 0.12), e.tint))
    : [-1, 1].flatMap((s, i) => {
      const place = (g: BufferGeometry) => g.rotateZ(-s * EAR.tilt).translate(s * EAR.x * fx, EAR.y * fy, EAR.z);
      return [
        dye(place(lathe(e.outer, 18, 28).scale(1, 1, 0.55)), e.tints[i]!, e.coat),
        dye(place(lathe(e.inner, 12, 18).scale(1, 1, 0.5).translate(0, 0.01, 0.062)), e.insides[i]!),
      ];
    });
  const whiskers = [-1, 1].flatMap((s) => [0, 1].map((k) =>
    dye(face(tube([[s * 0.2, -0.1 - k * 0.045, 0.33], [s * 0.4, -0.09 - k * 0.08, 0.3], [s * 0.56, -0.06 - k * 0.11, 0.22]], 0.0085, 10)), it.whisker, Coat.fine)));
  // A little smile under the nose.
  const smile = [-1, 1].map((s) => dye(face(tube([[0, -0.1, 0.424], [s * 0.012, -0.128, 0.424], [s * 0.05, -0.142, 0.415], [s * 0.088, -0.122, 0.4]], 0.0075, 10)), inkLine, Coat.fine));
  head.add(piece(
    dye(ball(h.x, h.y, h.z, [0, 0, 0], 32), h.tint, h.coat + 0.25), ...ears, ...whiskers, ...smile, ...(it.cheeks ?? []),
    dye(face(ball(0.115, 0.075, 0.07, [-0.055, -0.12, 0.355])), it.muzzle), dye(face(ball(0.115, 0.075, 0.07, [0.055, -0.12, 0.355])), it.muzzle),
    dye(face(ball(0.035, 0.025, 0.02, [0, -0.07, 0.425], 8)), persimmon, Coat.fine),
    dye(face(tube([[0.2, 0.355, 0.16], [0, 0.345, 0.225], [-0.25, 0.27, 0.255], [-0.42, 0.13, 0.17], [-0.48, 0, -0.02]], 0.018)), it.strap),
  ));
  const arc = (bend: number) => plainPiece(...[-1, 1].map((s) => {
    const x = s * 0.175;
    return dye(face(tube([[x - 0.07, bend < 0 ? 0.03 : 0, 0.366 - (s < 0 ? 0.02 : 0)], [x, bend, 0.375], [x + 0.07, bend < 0 ? 0.03 : 0, 0.366 - (s > 0 ? 0.02 : 0)]], 0.016, 12)), nightDeep);
  }));
  const eyes: Record<Eyes, Mesh> = {
    open: plainPiece(...[-1, 1].flatMap((s) => {
      const eye = (Array.isArray(it.eye) ? it.eye[s < 0 ? 0 : 1]! : it.eye) ?? mix(color.lamp, persimmon, 0.45);
      const on = (x: number, y: number, z: number, out: number, up = 0, side = 0) => face(ball(x, y, z, [0, 0, 0], 14).rotateY(s * 0.42).translate(s * 0.182 + side, up, out));
      return [
        dye(on(0.092, 0.108, 0.03, 0.342), inkLine),
        // The iris catches the light from below, like glass.
        shine(on(0.076, 0.09, 0.024, 0.354, -0.006), mix(nightDeep, eye, 0.35), mix(eye, paper, 0.3)),
        dye(on(0.04, 0.06, 0.02, 0.366, 0.006), inkLine),
        dye(on(0.028, 0.032, 0.012, 0.386, 0.042, -0.022), paper),
        dye(on(0.013, 0.015, 0.01, 0.382, -0.044, 0.03), paper),
      ];
    })),
    happy: arc(0.06),
    low: arc(-0.01),
  };
  eyes.open.position.y = 0.02;
  head.add(eyes.open, eyes.happy, eyes.low, wear(it.mask, h, cut, piece, ink));
  group.add(head);

  return {
    group,
    tall: it.tall,
    pose(p, look) {
      head.rotation.set(p.nod, p.turn, p.tilt);
      tail.rotation.z = p.tail;
      if (it.prop) {
        raisedPaw.rotation.set(-p.paw * 0.35, 0, -p.paw * 0.3);
        raisedPaw.position.y = collar.y * (0.68 + p.paw * 0.08);
      } else {
        restingPaw.visible = p.paw < 0.05;
        raisedPaw.visible = !restingPaw.visible;
        raisedPaw.scale.setScalar(MathUtils.lerp(0.4, 1, p.paw));
        raisedPaw.rotation.x = (1 - p.paw) * 0.9;
      }
      for (const name of Object.keys(eyes) as Eyes[]) eyes[name].visible = name === look;
      eyes.open.scale.y = Math.max(0.08, p.lids);
    },
    holdAt(height) {
      edgePaws.visible = height !== null;
      if (height !== null) edgePaws.position.y = height;
    },
    cutBelow(row) { cut.value = row; },
  };
}
