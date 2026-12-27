// The painter's camera and brushes: it renders the set into buffers, then paints over them.
import {
  CanvasTexture, Color, DoubleSide, FloatType, Group, HalfFloatType, LinearFilter, LinearSRGBColorSpace, Matrix3, Matrix4, Mesh, NearestFilter, NoColorSpace,
  NoToneMapping, type Object3D, OrthographicCamera, PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, ShaderMaterial, type Texture, Vector2, Vector3, Vector4,
  type WebGLRenderTarget as Target, WebGLRenderer, WebGLRenderTarget,
} from 'three';

const MOST_LIGHTS = 48;
/** The draft was painted this many pixels to a street unit. Brush sizes were chosen there. */
const DRAFT_SCALE = 264;

export type Light = { at: Vector3; reach: number; color: Vector3 };
export const lights: Light[] = [];

const noise = /* glsl */ `
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  float vn3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
  float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 6; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }
  float fbm3(vec3 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn3(p); p = p * 2.03 + 7.1; a *= .5; } return s; }`;

const shared = {
  mode: { value: 0 }, count: { value: 0 },
  lightAt: { value: [] as Vector4[] }, lightColor: { value: [] as Vector3[] },
  above: { value: new Vector3(0.3, 0.34, 0.74) }, below: { value: new Vector3(0.42, 0.24, 0.4) },
  moonFrom: { value: new Vector3(-0.4, 0.7, 0.5).normalize() }, moonlight: { value: new Vector3(0.16, 0.22, 0.46) },
};

export type Finish = {
  color?: string; map?: HTMLCanvasElement; repeat?: [number, number];
  /** How much light it gives off by itself, 0 to 1. */
  glow?: number;
  /** How uneven the color is. */
  mottle?: number;
  /** Lit the same from every side, for flat pictures. */
  flat?: boolean;
  /** Thin enough for light to come through. */
  thin?: boolean;
};
let surfaces = 0;

export function finish({ color = '#fff', map, repeat, glow = 0, mottle = 0.8, flat = false, thin = false }: Finish) {
  surfaces++;
  const tint = new Color().setStyle(color, LinearSRGBColorSpace);
  let texture: Texture | null = null;
  if (map) {
    texture = new CanvasTexture(map);
    texture.colorSpace = NoColorSpace;
    texture.anisotropy = 8;
    if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
  }
  return new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      ...shared, tint: { value: tint }, map: { value: texture }, mapped: { value: texture ? 1 : 0 }, glow: { value: glow },
      // Spread out, so neighbors never share a number and an edge can be found between them.
      who: { value: (surfaces * 0.618034) % 1 }, mottle: { value: mottle }, flatness: { value: flat ? 1 : 0 }, thin: { value: thin ? 1 : 0 },
      uvMatrix: { value: new Matrix3().setUvTransform(0, 0, repeat?.[0] ?? 1, repeat?.[1] ?? 1, 0, 0, 0) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vAt, vFacing; varying vec2 vMap; uniform mat3 uvMatrix;
      void main() { vMap = (uvMatrix * vec3(uv, 1.)).xy; vec4 w = modelMatrix * vec4(position, 1.); vAt = w.xyz; vFacing = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `
      varying vec3 vAt, vFacing; varying vec2 vMap;
      uniform int mode, count; uniform vec3 tint, above, below, moonFrom, moonlight; uniform sampler2D map;
      uniform float mapped, glow, who, mottle, flatness, thin; uniform vec4 lightAt[${MOST_LIGHTS}]; uniform vec3 lightColor[${MOST_LIGHTS}];
      ${noise}
      void main() {
        vec4 t = mapped > .5 ? texture2D(map, vMap) : vec4(1.);
        if (t.a < .5) discard;
        vec3 a = tint * t.rgb;
        a *= mix(1., .62 + .8 * fbm3(vAt * vec3(2.2, 3.1, 2.2) + who * 3.7), mottle);
        a = mix(a, a.bgr, mottle * .1 * (fbm3(vAt * 9. + who) - .4));
        vec3 n = normalize(vFacing);
        if (!gl_FrontFacing && thin < .5) n = -n;
        if (mode == 1) { gl_FragColor = vec4(n * .5 + .5, who); return; }
        if (mode == 2) { gl_FragColor = vec4(vAt, 1. + glow); return; }
        vec3 l = mix(below, above, n.y * .5 + .5) + moonlight * max(0., dot(n, moonFrom));
        for (int i = 0; i < ${MOST_LIGHTS}; i++) {
          if (i >= count) break;
          vec3 d = lightAt[i].xyz - vAt; float reach = lightAt[i].w; float far = length(d);
          float w = flatness > .5 ? .75 : max(0., (dot(n, d / far) + .35) / 1.35);
          if (thin > .5) w = .55 + .45 * abs(dot(n, d / far));
          l += lightColor[i] * w / (1. + far * far / (reach * reach));
        }
        gl_FragColor = vec4(a * l * (1. - min(glow, 1.)) + a * glow, 1.);
      }`,
  });
}

export type View = {
  /** The middle of what's painted, and which way is right and up on it. */
  at: Vector3; right?: Vector3; up?: Vector3; wide: number; tall: number;
  /** Paint it as seen from here, instead of straight on. */
  eye?: Vector3;
};
export type Touch = {
  /** 1 is the draft's fine brush, used up close. 2 is the broad one, for far things. */
  brush?: number;
  edges?: number;
  /** Evening haze over the lower part, from 0 to 1. */
  haze?: number;
  /** Paint at this many times the final size, then shrink. */
  finer?: number;
};

/** One renderer for one image. */
export function studio() {
  const renderer = new WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, alpha: true, premultipliedAlpha: false });
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  const quad = new Mesh(new PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  const stage = new Scene().add(quad);
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const target = (w: number, h: number, { exact = false, samples = 0 } = {}) =>
    new WebGLRenderTarget(w, h, { type: exact ? FloatType : HalfFloatType, samples, minFilter: exact ? NearestFilter : LinearFilter, magFilter: exact ? NearestFilter : LinearFilter });
  const pass = (code: string, inputs: Record<string, unknown>, into: Target | null) => {
    const uniforms = Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, { value: v instanceof WebGLRenderTarget ? v.texture : v }]));
    quad.material = new ShaderMaterial({ vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: `varying vec2 v; uniform vec2 px;\n${noise}\n${code}`, uniforms, depthTest: false, depthWrite: false });
    renderer.setRenderTarget(into);
    renderer.render(stage, flat);
    quad.material.dispose();
    return into;
  };

  /** Turns a picture and its buffers into brushwork. `px` is one draft pixel, so every image gets the same size of dab. */
  function brush(source: Target | Texture, w: number, h: number, scale: number, { brush: size = 1, edges = 0.55 }: Touch, buffers?: { facing: Target; at: Target }) {
    const px = new Vector2(1 / w, 1 / h).multiplyScalar(scale / DRAFT_SCALE);
    const dabs = target(w, h);
    pass(/* glsl */ `uniform sampler2D t; uniform float rad;
      void main() {
        // Eight wedges around each point: the calmest one wins, which flattens color into dabs and keeps edges.
        vec4 m[8]; vec3 s[8]; float alpha = texture2D(t, v).a;
        for (int k = 0; k < 8; k++) { m[k] = vec4(0.); s[k] = vec3(0.); }
        float turn = (fbm(v / px * .006) - .5) * 5.; mat2 M = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
        for (int j = -6; j <= 6; j++) for (int i = -6; i <= 6; i++) {
          vec2 o = vec2(float(i), float(j)) / 6.; float d = dot(o, o); if (d > 1.) continue;
          vec4 q = texture2D(t, v + M * (o * vec2(1.35, .72)) * rad * px); vec3 c = min(q.rgb, vec3(4.));
          int k = int(mod(floor(atan(o.y, o.x) / 6.28318 * 8. + 8.), 8.)); float w = exp(-d * 2.2);
          for (int z = 0; z < 8; z++) if (z == k || d < .0001) { m[z] += vec4(c * w, w); s[z] += c * c * w; }
        }
        vec3 o = vec3(0.); float W = 0.;
        for (int k = 0; k < 8; k++) { vec3 a = m[k].rgb / max(m[k].a, 1e-4); vec3 q = abs(s[k] / max(m[k].a, 1e-4) - a * a); float e = 1. / (1. + pow(max(0., (q.r + q.g + q.b) * 900.), 4.)) + 1e-5; o += a * e; W += e; }
        gl_FragColor = vec4(o / W, alpha);
      }`, { t: source, rad: 4.5 * size, px }, dabs);
    renderer.setSize(w, h, false);
    renderer.setClearColor(0, 0);
    pass(/* glsl */ `uniform sampler2D dabs, raw, facing, cover; uniform float keep, edges;
      void main() {
        vec2 u = v + (vec2(fbm(v / px * .02), fbm(v / px * .02 + 9.)) - .47) * 5. * px;
        vec3 c = mix(texture2D(dabs, u).rgb, texture2D(raw, v).rgb, keep); float alpha = texture2D(cover, u).a;
        if (edges > 0.) {
          // A colored line where forms meet, not a black one.
          float e = 0.; vec4 n0 = texture2D(facing, u);
          for (int i = 0; i < 4; i++) { vec2 o = (i == 0 ? vec2(1, 0) : i == 1 ? vec2(0, 1) : i == 2 ? vec2(-1, 0) : vec2(0, -1)) * px * 1.6; vec4 n = texture2D(facing, u + o); if (n.a == 0. || n0.a == 0.) continue; e = max(e, step(.002, abs(n.a - n0.a)) * .8); e = max(e, smoothstep(.25, .7, length(n.xyz - n0.xyz))); }
          c = mix(c, c * c * vec3(.62, .42, .62), e * edges);
        }
        // Bristle marks, then grain in the pigment.
        float turn = fbm(v / px * .0018) * 6.; vec2 r = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * (v / px);
        c *= 1. + (fbm(r * vec2(.012, .16)) - .47) * .26; c *= 1. + (fbm(v / px * .35) - .47) * .05;
        c = c / (1. + max(0., max(c.r, max(c.g, c.b)) - .82) * .55);
        float l = dot(c, vec3(.3, .59, .11)); c = mix(vec3(l), c, 1.06); c = mix(c, c + vec3(.02, -.005, .05), 1. - smoothstep(0., .4, l));
        gl_FragColor = vec4(clamp(c, 0., 1.), alpha);
      }`, { dabs, raw: source, cover: source, facing: buffers?.facing.texture ?? null, keep: size > 1.4 ? 0.1 : 0.35, edges: buffers ? edges : 0, px }, null);
    dabs.dispose();
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    out.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
    return out;
  }

  /** Paints some of the set at this pixel size. Everywhere it doesn't reach stays clear. */
  function paint(set: Object3D, view: View, w: number, h: number, touch: Touch = {}) {
    const { finer = 1, haze = 0 } = touch;
    const [W, H] = [w * finer, h * finer];
    const { at, right = new Vector3(1, 0, 0), up = new Vector3(0, 1, 0), wide, tall, eye } = view;
    const out = right.clone().cross(up).normalize();
    let camera: OrthographicCamera | PerspectiveCamera;
    if (eye) {
      // A window in the plane, seen from the eye.
      const off = at.clone().sub(eye);
      const depth = -off.dot(out);
      const near = 0.5;
      const k = near / depth;
      camera = new PerspectiveCamera();
      camera.position.copy(eye);
      const [x, y] = [off.dot(right), off.dot(up)];
      camera.projectionMatrix.makePerspective((x - wide / 2) * k, (x + wide / 2) * k, (y + tall / 2) * k, (y - tall / 2) * k, near, 200);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    } else {
      camera = new OrthographicCamera(-wide / 2, wide / 2, tall / 2, -tall / 2, 0.01, 120);
      camera.position.copy(at).addScaledVector(out, 30);
    }
    camera.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right, up, out));
    camera.updateMatrixWorld(true);

    const nearest = [...lights].sort((a, b) => a.at.distanceTo(at) - b.at.distanceTo(at)).slice(0, MOST_LIGHTS);
    shared.count.value = nearest.length;
    shared.lightAt.value = Array.from({ length: MOST_LIGHTS }, (_, i) => { const l = nearest[i]; return l ? new Vector4(...l.at.toArray(), l.reach) : new Vector4(0, -99, 0, 1); });
    shared.lightColor.value = Array.from({ length: MOST_LIGHTS }, (_, i) => nearest[i]?.color.clone().multiplyScalar(0.62) ?? new Vector3());

    const scene = new Scene().add(new Group().add(set));
    const shoot = (mode: number, into: Target) => {
      shared.mode.value = mode;
      renderer.setRenderTarget(into);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
      return into;
    };
    const lit = shoot(0, target(W, H, { samples: 4 }));
    const facing = shoot(1, target(W, H));
    const where = shoot(2, target(W, H, { exact: true }));
    const shaded = target(W, H);
    pass(/* glsl */ `uniform sampler2D lit, facing, at; uniform float unit, haze, ground, aspect;
      void main() {
        vec4 L = texture2D(lit, v); vec4 P = texture2D(at, v);
        if (L.a < .01) { gl_FragColor = vec4(0.); return; }
        vec3 c = L.rgb / L.a; vec3 N = texture2D(facing, v).xyz * 2. - 1.;
        if (P.w > .5) {
          // Contact shadows: violet where things meet.
          float ao = 0.;
          for (int i = 0; i < 28; i++) { float a = float(i) * 2.399 + h21(gl_FragCoord.xy) * 6.28; float r = .42 * unit * sqrt((float(i) + .5) / 28.); vec4 q = texture2D(at, v + vec2(cos(a), sin(a) * aspect) * r); if (q.w < .5) continue; vec3 k = q.xyz - P.xyz; float l = length(k); ao += max(0., dot(k / max(l, .001), N) - .12) * smoothstep(.9, .2, l); }
          c *= mix(vec3(.3, .16, .46), vec3(1.), mix(clamp(1. - ao / 28. * 2.3, 0., 1.), 1., min(1., (P.w - 1.) * 1.2)));
          c += vec3(.1, .13, .3) * smoothstep(.5, 1., N.y) * .5;
          c = mix(c, vec3(.52, .36, .66), haze * (1. - smoothstep(ground, ground + 5., P.y) * .6) * (1. - min(1., P.w - 1.) * .5));
        }
        gl_FragColor = vec4(c, L.a);
      }`, { lit, facing, at: where, unit: 1 / wide, haze, ground: at.y - tall / 2, aspect: wide / tall, px: new Vector2() }, shaded);
    // Color runs past every edge, so nothing dark or clear is mixed in when the image is shrunk.
    let bled = shaded;
    for (const step of [1, 2, 4, 8, 16]) {
      const next = target(W, H);
      pass(/* glsl */ `uniform sampler2D t; uniform float far;
        void main() { vec4 c = texture2D(t, v); if (c.a > .98 || c.r + c.g + c.b > 0. && far > 1.5) { gl_FragColor = c; return; }
          vec3 s = vec3(0.); float k = 0.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec4 q = texture2D(t, v + vec2(float(i), float(j)) * px * far); float w = q.r + q.g + q.b > 0. ? .05 + q.a : 0.; s += q.rgb * w; k += w; }
          gl_FragColor = vec4(k > 0. ? s / k : c.rgb, c.a); }`, { t: bled, far: step, px: new Vector2(1 / W, 1 / H) }, next);
      bled.dispose();
      bled = next;
    }
    const painted = brush(bled, W, H, W / wide, touch, { facing, at: where });
    for (const t of [lit, facing, where, bled]) t.dispose();
    return painted;
  }

  /** Paints over a flat picture. */
  function paintOver(picture: HTMLCanvasElement, scale: number, touch: Touch = {}) {
    const texture = new CanvasTexture(picture);
    texture.colorSpace = NoColorSpace;
    texture.premultiplyAlpha = false;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    const out = brush(texture, picture.width, picture.height, scale, touch);
    texture.dispose();
    return out;
  }
  return { paint, paintOver };
}
