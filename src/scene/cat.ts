import {
  BoxGeometry, type BufferGeometry, CanvasTexture, CatmullRomCurve3, type Color, DoubleSide, Euler, Float32BufferAttribute, Group,
  LatheGeometry, MathUtils, Mesh, Path, ShaderMaterial, Shape, ShapeGeometry, SphereGeometry, SplineCurve, SRGBColorSpace, TubeGeometry, Vector2, Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { color, css } from './theme.ts';

/** From the paws to the tips of the ears, in the cat's own units. */
export const TALL = 1.7;

// Lit in flat bands, warm from above like the lanterns, with dusk in the shade. Calico patches are
// drawn per pixel, so their edges stay smooth at any size. `cut` hides what's below a page edge.
const common = /* glsl */ `
  uniform float cut; uniform vec3 shade, lamp;
  float light(vec3 normal) { return dot(normalize(normal) * (gl_FrontFacing ? 1.0 : -1.0), normalize(vec3(0.35, 0.8, 0.55))); }
  vec3 lit(vec3 c, float l) {
    float w = fwidth(l) + 0.012;
    c = mix(mix(c, shade, 0.42), c, smoothstep(-0.12 - w, -0.12 + w, l));
    return mix(c, lamp, 0.24 * c.r * smoothstep(0.72 - w, 0.72 + w, l));
  }`;
const cut = { value: -1 };
const shared = { cut, shade: { value: color.dusk }, lamp: { value: color.lamp } };

const fur = new ShaderMaterial({
  side: DoubleSide,
  uniforms: { ...shared, ginger: { value: color.persimmon }, ink: { value: color.nightDeep } },
  vertexShader: /* glsl */ `
    attribute vec3 tint; attribute float coat; varying vec3 vAt, vNormal2, vTint; varying float vCoat;
    void main() {
      vAt = position; vTint = tint; vCoat = coat; vNormal2 = normalMatrix * normal;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 ginger, ink; varying vec3 vAt, vNormal2, vTint; varying float vCoat;
    ${common}
    vec3 patch_(vec3 c, vec4 at, vec3 tint) {
      float d = length(vAt - at.xyz) - at.w + sin(vAt.y * 21.0) * 0.008;
      float e = fwidth(d);
      return mix(c, tint, smoothstep(e, -e, d));
    }
    void main() {
      if (gl_FragCoord.y < cut) discard;
      vec3 c = vTint;
      if (vCoat > 2.5) c = patch_(c, vec4(0.6, 0.74, 0.2, 0.32), ink);
      else if (vCoat > 1.5) { c = patch_(c, vec4(0.34, 0.27, 0.1, 0.34), ginger); c = patch_(c, vec4(-0.32, 0.3, 0.12, 0.31), ink); }
      else if (vCoat > 0.5) { c = patch_(c, vec4(0.42, 0.42, 0.05, 0.36), ginger); c = patch_(c, vec4(-0.36, 0.22, -0.16, 0.3), ink); }
      gl_FragColor = vec4(lit(c, light(vNormal2)), 1.0);
      #include <colorspace_fragment>
    }`,
});

type Point = [x: number, y: number, z: number];
/** Which calico patches to paint. */
const Coat = { plain: 0, body: 1, head: 2, tail: 3 };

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
const piece = (...parts: BufferGeometry[]) => {
  const mesh = new Mesh(mergeGeometries(parts), fur);
  mesh.frustumCulled = false;
  return mesh;
};

const HEAD = new Vector3(0.47, 0.385, 0.39);
const EAR = { x: 0.28, y: 0.25, z: 0.02, tilt: 0.34 };

/** The mask's curve: a shallow shell with a snout. */
const shell = (x: number, y: number) => 0.42 - 0.5 * x * x - 0.26 * (y - 0.1) ** 2 + 0.5 * Math.exp(-(x * x * 7 + (y + 0.55) ** 2 * 5));

function maskPaint() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const X = (n: number) => size / 2 + (n * size) / 2.3;
  const Y = (n: number) => size / 2 - (n * size) / 2.3;
  /** A brush stroke through curves: start, then a bend and an end for each. */
  const stroke = (width: number, ink: string, start: [number, number], ...bends: [number, number, number, number][]) => {
    ctx.lineWidth = width;
    ctx.strokeStyle = ink;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(X(start[0]), Y(start[1]));
    for (const [a, b, c, d] of bends) ctx.quadraticCurveTo(X(a), Y(b), X(c), Y(d));
    ctx.stroke();
  };
  ctx.fillStyle = css.paper;
  ctx.fillRect(0, 0, size, size);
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
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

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

/** A festival fox mask (狐面) worn on the side of the head. The hole is cut where the ear really passes through. */
function foxMask() {
  const size = 0.4;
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
  const hole = new Path();
  hole.absellipse(at.x, at.y, wide, wide * 0.8, 0, Math.PI * 2, true, Math.atan2(across.y, across.x));
  outline.holes.push(hole);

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
    uniforms: { ...shared, paint: { value: maskPaint() } },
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
  holder.add(mesh);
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
  pose: (pose: Pose, eyes: Eyes) => void;
  /** Holds on to an edge this far up its body, or not at all. */
  holdAt: (height: number | null) => void;
  /** Hides everything below this row of the canvas, in its own pixels from the bottom. */
  cutBelow: (row: number) => void;
};

/** A small calico with a fox mask on the side of its head. It only knows how to look, not why. */
export function makeCat(): Cat {
  const { paper, persimmon, nightDeep, dusk, lamp, current } = color;
  const group = new Group();

  group.add(piece(
    dye(lathe([[0, 0], [0.4, 0], [0.47, 0.1], [0.46, 0.26], [0.38, 0.5], [0.29, 0.7], [0.2, 0.84], [0, 0.92]], 36, 48).scale(1, 1, 0.86), paper, Coat.body),
    dye(ball(0.13, 0.1, 0.17, [0.17, 0.08, 0.37]), paper),
    dye(tube([[-0.27, 0.72, 0.1], [0, 0.66, 0.29], [0.27, 0.72, 0.1], [0, 0.8, -0.24], [-0.27, 0.72, 0.1]], 0.045, 40), persimmon),
    dye(ball(0.085, 0.085, 0.085, [0, 0.6, 0.335]), lamp),
    dye(new BoxGeometry(0.02, 0.07, 0.02).translate(0, 0.575, 0.415), nightDeep),
  ));

  const tail = new Group();
  tail.position.set(0.2, 0.1, -0.28);
  tail.add(piece(
    dye(tube([[0, 0, 0], [0.4, -0.04, 0.08], [0.56, 0.18, 0.16], [0.46, 0.42, 0.18], [0.58, 0.62, 0.2]], 0.075), persimmon, Coat.tail),
    dye(ball(0.075, 0.075, 0.075, [0.58, 0.62, 0.2], 10), nightDeep),
  ));
  group.add(tail);

  const restingPaw = piece(dye(ball(0.13, 0.1, 0.17, [-0.17, 0.08, 0.37]), paper));
  const raisedPaw = new Group();
  raisedPaw.position.set(-0.3, 0.52, 0.1);
  raisedPaw.add(piece(
    dye(tube([[0, 0, 0], [-0.14, 0.12, 0.1], [-0.17, 0.34, 0.16], [-0.15, 0.5, 0.17]], 0.085), paper),
    dye(ball(0.115, 0.12, 0.1, [-0.15, 0.54, 0.18]), paper),
  ));
  const edgePaws = piece(...[-1, 1].map((s) => dye(ball(0.12, 0.1, 0.12, [s * 0.34, 0.05, 0.5]), paper)));
  group.add(restingPaw, raisedPaw, edgePaws);

  const head = new Group();
  head.rotation.order = 'YXZ';
  head.position.set(0, 1.08, 0.06);
  const ears = [-1, 1].flatMap((s) => {
    const place = (g: BufferGeometry) => g.rotateZ(-s * EAR.tilt).translate(s * EAR.x, EAR.y, EAR.z);
    return [
      dye(place(lathe([[0.2, -0.08], [0.185, 0.05], [0.12, 0.2], [0.055, 0.31], [0, 0.345]], 18, 28).scale(1, 1, 0.55)), s < 0 ? nightDeep : persimmon),
      dye(place(lathe([[0.115, 0], [0.1, 0.08], [0.055, 0.19], [0, 0.25]], 12, 18).scale(1, 1, 0.5).translate(0, 0.01, 0.062)), s < 0 ? dusk : paper),
    ];
  });
  const whiskers = [-1, 1].flatMap((s) => [0, 1].map((k) =>
    dye(tube([[s * 0.2, -0.1 - k * 0.045, 0.33], [s * 0.4, -0.09 - k * 0.08, 0.3], [s * 0.56, -0.06 - k * 0.11, 0.22]], 0.0075, 10), dusk)));
  head.add(piece(
    dye(ball(HEAD.x, HEAD.y, HEAD.z, [0, 0, 0], 32), paper, Coat.head), ...ears, ...whiskers,
    dye(ball(0.115, 0.075, 0.07, [-0.055, -0.12, 0.355]), paper), dye(ball(0.115, 0.075, 0.07, [0.055, -0.12, 0.355]), paper),
    dye(ball(0.035, 0.025, 0.02, [0, -0.07, 0.425], 8), persimmon),
    dye(tube([[0.2, 0.355, 0.16], [0, 0.345, 0.225], [-0.25, 0.27, 0.255], [-0.42, 0.13, 0.17], [-0.48, 0, -0.02]], 0.018), current),
  ));
  const arc = (bend: number) => piece(...[-1, 1].map((s) => {
    const x = s * 0.175;
    return dye(tube([[x - 0.07, bend < 0 ? 0.03 : 0, 0.366 - (s < 0 ? 0.02 : 0)], [x, bend, 0.375], [x + 0.07, bend < 0 ? 0.03 : 0, 0.366 - (s > 0 ? 0.02 : 0)]], 0.016, 12), nightDeep);
  }));
  const eyes: Record<Eyes, Mesh> = {
    open: piece(...[-1, 1].flatMap((s) => [
      dye(new SphereGeometry(1, 28, 14).scale(0.058, 0.078, 0.03).rotateY(s * 0.42).translate(s * 0.175, 0, 0.352), nightDeep),
      dye(ball(0.018, 0.022, 0.012, [s * 0.175 + 0.022, 0.032, 0.385], 8), paper),
    ])),
    happy: arc(0.06),
    low: arc(-0.01),
  };
  eyes.open.position.y = 0.03;
  head.add(eyes.open, eyes.happy, eyes.low, foxMask());
  group.add(head);

  return {
    group,
    pose(p, look) {
      head.rotation.set(p.nod, p.turn, p.tilt);
      tail.rotation.z = p.tail;
      restingPaw.visible = p.paw < 0.05;
      raisedPaw.visible = !restingPaw.visible;
      raisedPaw.scale.setScalar(MathUtils.lerp(0.4, 1, p.paw));
      raisedPaw.rotation.x = (1 - p.paw) * 0.9;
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
