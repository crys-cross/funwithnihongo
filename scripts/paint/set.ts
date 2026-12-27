// The set the painter paints from: a stall, houses, the shrine steps and the pagoda, built at real size.
import {
  BoxGeometry, BufferGeometry, ConeGeometry, CylinderGeometry, Float32BufferAttribute, Group, LatheGeometry, Mesh, PlaneGeometry, type ShaderMaterial,
  SphereGeometry, TorusGeometry, Vector2, Vector3,
} from 'three';
import * as draw from './draw.ts';
import { pick, roll } from './draw.ts';
import { type Finish, finish, lights } from './studio.ts';

type Paint = Finish | ShaderMaterial;
const made = (paint: Paint) => ('isMaterial' in paint ? paint : finish(paint));
const mesh = (shape: BufferGeometry, paint: Paint, x = 0, y = 0, z = 0) => { const m = new Mesh(shape, made(paint)); m.position.set(x, y, z); return m; };
export const box = (w: number, h: number, d: number, x: number, y: number, z: number, paint: Paint) => mesh(new BoxGeometry(w, h, d), paint, x, y, z);
export const card = (w: number, h: number, x: number, y: number, z: number, paint: Paint) => mesh(new PlaneGeometry(w, h), paint, x, y, z);
export const light = (x: number, y: number, z: number, reach: number, r: number, g: number, b: number) => lights.push({ at: new Vector3(x, y, z), reach, color: new Vector3(r, g, b) });

/** A surface from a formula. u goes right and v goes down, both from 0 to 1. */
export function sheet(at: (u: number, v: number) => [number, number, number], across: number, down: number, paint: Paint) {
  const [positions, uvs, order]: number[][] = [[], [], []];
  for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) { positions!.push(...at(i / across, j / down)); uvs!.push(i / across, 1 - j / down); }
  for (let j = 0; j < down; j++) for (let i = 0; i < across; i++) { const a = j * (across + 1) + i; const c = a + across + 1; order!.push(a, c, a + 1, a + 1, c, c + 1); }
  const shape = new BufferGeometry();
  shape.setAttribute('position', new Float32BufferAttribute(positions!, 3));
  shape.setAttribute('uv', new Float32BufferAttribute(uvs!, 2));
  shape.setIndex(order!);
  shape.computeVertexNormals();
  return new Mesh(shape, made(paint));
}

function lantern(x: number, y: number, z: number, size: number) {
  const g = new Group();
  const outline = Array.from({ length: 27 }, (_, i) => new Vector2(size * (0.42 + 0.58 * Math.sin((i / 26) * Math.PI) ** 0.55), (i / 26 - 0.5) * size * 2.5));
  g.add(mesh(new LatheGeometry(outline, 24), { color: '#ffd98a', glow: 1.15, mottle: 0.25 }));
  for (const s of [-1, 1]) g.add(mesh(new CylinderGeometry(size * 0.46, size * 0.46, size * 0.22, 16), { color: '#2a1636', mottle: 0.4 }, 0, s * size * 1.28, 0));
  g.position.set(x, y, z);
  return g;
}

/* ---------- the stall ---------- */
const GOODS = ['#e2583c', '#f7c45a', '#3f8f96', '#5a4aa8', '#fff0d4', '#8a3a50', '#d98a4a'];
function daruma(x: number, y: number, z: number, r = 0.1) {
  const g = new Group();
  g.add(mesh(new SphereGeometry(r, 20, 16).scale(1, 1.08, 1), { color: '#e0402f' }), mesh(new SphereGeometry(r * 0.64, 16, 12).scale(1, 0.82, 0.5), { color: '#fff0d4' }, 0, r * 0.25, r * 0.74));
  for (const s of [-1, 1]) g.add(mesh(new SphereGeometry(0.013, 8, 8), { color: '#1a1030', mottle: 0 }, s * 0.025, r * 0.35, r * 1.06));
  g.position.set(x, y + r, z);
  return g;
}
export function stallLights() {
  light(0, 2.15, -0.75, 1.35, 2, 1.42, 0.8);
  for (const s of [-1, 1]) { light(s * 1.3, 1.7, -0.6, 1, 0.9, 0.5, 0.2); light(s * 1.97, 2, 1, 1.1, 1.1, 0.72, 0.38); }
  light(0, 3.9, 1.2, 1.3, 0.7, 0.48, 0.32);
  light(0, 1, 1.7, 1.9, 1.15, 0.62, 0.3);
}
/** The back wall and two shelves of things for sale. Every one is stocked differently. */
export function shelves() {
  const g = new Group();
  g.add(box(3.6, 2.6, 0.06, 0, 1.3, -1.72, { map: draw.wood('#b06a3e', 512, 512, 8), mottle: 0.6 }));
  const plank = finish({ map: draw.wood('#c98250', 1024, 128, 2) });
  for (const y of [1.36, 1.86]) {
    g.add(box(3.4, 0.05, 0.32, 0, y, -1.52, plank));
    let x = -1.53;
    while (x < 1.5) {
      const [k, w, h, color] = [roll(), roll(0.09, 0.22), roll(0.14, 0.34), pick(GOODS)];
      if (k < 0.4) g.add(box(w, h, 0.16, x, y + 0.03 + h / 2, -1.5, { color }));
      else if (k < 0.7) g.add(mesh(new CylinderGeometry(w * 0.5, w * 0.42, h, 14), { color }, x, y + 0.03 + h / 2, -1.5));
      else g.add(daruma(x, y + 0.03, -1.5));
      x += w + roll(0.05, 0.12);
    }
  }
  return g;
}
export function counterFront() {
  const g = new Group();
  const dark = finish({ map: draw.wood('#7a3d3c', 512, 512, 7) });
  g.add(box(3.62, 0.92, 0.5, 0, 0.46, -0.2, dark), box(3.76, 0.08, 0.74, 0, 0.98, -0.16, { map: draw.wood('#c98250', 1024, 128, 2) }));
  g.add(sheet((u, v) => [(u - 0.5) * 3.3, 0.93 - v * 0.74, 0.12 + Math.sin(u * 34) * 0.022 * v], 90, 8, { map: draw.waves('#3d3a90', '#5a56b8'), repeat: [2.6, 0.7], mottle: 0.7 }));
  g.add(box(3.34, 0.05, 0.03, 0, 0.93, 0.13, { color: '#ffcf7d' }));
  for (const s of [-1, 1]) g.add(box(0.13, 0.94, 0.13, s * 1.75, 0.47, 0.06, { map: draw.wood('#a8603f', 256, 512, 2, true) }));
  return g;
}
export const counterTop = () => box(3.9, 0.08, 0.8, 0, 0.98, -0.16, { map: draw.wood('#c98250', 1024, 256, 4) });
/** What stands on the counter, between the cards: paper, brush jars and daruma. */
export function goods() {
  const g = new Group();
  const paper = finish({ color: '#f4dfb4', mottle: 0.2 });
  for (let i = 0; i < 8; i++) {
    const x = (i - 3.5) * 0.43 + roll(-0.03, 0.03);
    if (i % 3 === 0) for (let k = 0; k < 6; k++) { const b = box(0.2, 0.012, 0.27, x, 1.03 + k * 0.016, 0.06, paper); b.rotation.y = roll(-0.25, 0.25); g.add(b); }
    else if (i % 3 === 1) {
      g.add(mesh(new CylinderGeometry(0.075, 0.06, 0.17, 16), { color: pick(['#3f8f96', '#8a3a50', '#5a4aa8']) }, x, 1.1, 0.05));
      for (let k = 0; k < 5; k++) {
        const lean = roll(-0.25, 0.25);
        const brush = new Group();
        brush.add(mesh(new CylinderGeometry(0.009, 0.009, 0.3, 6), { color: pick(['#d98a4a', '#8a5230', '#e2583c']) }, 0, 0.12, 0), mesh(new ConeGeometry(0.02, 0.08, 8), { color: '#241433' }, 0, 0.3, 0));
        brush.position.set(x + roll(-0.04, 0.04), 1.14, 0.05 + roll(-0.03, 0.03));
        brush.rotation.z = lean;
        g.add(brush);
      }
    } else g.add(daruma(x, 1.02, 0.07));
  }
  return g;
}
/** The roof cloth, sagging a little between its stripes. The site bends its own roof to the same curve. */
export const roofAt = (u: number, v: number): [number, number, number] => [(u - 0.5) * 4.25, 3.02 - v * 0.52 - Math.sin(v * Math.PI) * 0.07 - Math.sin(u * 9 * Math.PI) ** 2 * 0.018, -1.1 + v * 1.95];
export const roof = () => sheet(roofAt, 72, 14, { map: draw.cloth(), mottle: 0.45, thin: true });
export const valance = () => sheet((u, v) => { const p = roofAt(u, 1); return [p[0], 2.5 - v * 0.3, p[2] + Math.sin(u * 40) * 0.012 * v]; }, 90, 4, { map: draw.scallops(), mottle: 0.35, thin: true });
export function signboard() {
  const g = new Group();
  g.add(box(2.35, 0.92, 0.09, 0, 0, 0, { color: '#5a2430' }), card(2.2, 0.78, 0, 0, 0.05, { map: draw.wood('#f3dfb4', 1024, 400, 2), mottle: 0.3, glow: 0.85 }), box(2.6, 0.08, 0.26, 0, 0.48, 0.02, { color: '#7a3d3c' }));
  return g;
}
export const shutter = () => card(3.6, 1.6, 0, 1.73, 0, { map: draw.slats(), mottle: 0.7 });
export const side = () => { const g = new Group(); g.add(box(1.8, 1.36, 0.05, 0, 0.66, 0, { map: draw.wood('#7a3d3c', 512, 512, 7) })); for (const y of [1.36, 1.86]) g.add(box(0.34, 0.05, 0.05, -0.68, y, 0, { color: '#c98250' })); for (const x of [-0.79, 0.79]) g.add(box(0.12, 2.6, 0.06, x, 1.25, 0.01, { map: draw.wood('#a8603f', 256, 512, 2, true) })); return g; };
export const post = () => box(0.3, 2.9, 0.1, 0, 1.4, 0, { map: draw.wood('#a8603f', 256, 512, 2, true) });

/* ---------- roofs and houses ---------- */
export function tiledRoof(g: Group, w: number, d: number, h: number, y: number, z: number, color: string) {
  const ribs = Math.round(w / 0.17);
  const tiles = draw.tiles();
  const lift = (u: number) => (Math.abs(u - 0.5) * 2) ** 6 * 0.12 * h;
  for (const s of [1, -1]) g.add(sheet((u, v) => [(u - 0.5) * w, y + h * (1 - v) - Math.sin(v * Math.PI) * h * 0.13 + lift(u) + Math.max(0, Math.sin(u * ribs * Math.PI * 2)) * 0.04, z + (s * v * d) / 2], ribs * 8, 14, { color, map: tiles }));
  g.add(box(w + 0.1, 0.16, 0.2, 0, y + h + 0.06, z, { color: '#3b3a70' }), box(w + 0.14, 0.06, 0.28, 0, y + h + 0.16, z, { color: '#565a94' }));
  for (const s of [-1, 1]) g.add(box(0.2, 0.34, 0.26, s * (w / 2 + 0.03), y + h + 0.14, z, { color: '#3b3a70' }));
  const cap = finish({ color: '#5b608f' });
  for (let i = 0; i < ribs; i++) { const u = (i + 0.25) / ribs; const c = mesh(new CylinderGeometry(0.048, 0.048, 0.05, 10), cap, (u - 0.5) * w, y + 0.03 + lift(u), z + d / 2 + 0.01); c.rotation.x = Math.PI / 2; g.add(c); }
}
export type House = { wide: number; tone?: string; wall?: string; roof?: string; curtain?: [string, string]; dark?: number[]; low?: number; high?: number };
export function house(x: number, z: number, { wide: w, tone = '#5a3f5e', wall = '#8d7f9f', roof: tile = '#555a94', curtain, dark = [], low = 2.6, high = 1.9 }: House) {
  const g = new Group();
  const deep = 3.2;
  g.add(box(w, low, deep, 0, low / 2, 0, { map: draw.wood(tone, 512, 512, 9, true) }), card(w * 0.82, low * 0.72, 0, low * 0.42, deep / 2 + 0.02, { map: draw.lattice('#ffc468'), glow: 0.75, mottle: 0.3 }));
  tiledRoof(g, w + 0.4, deep + 1.5, 0.75, low, 0, tile);
  g.add(box(w * 0.94, high, deep * 0.8, 0, low + high / 2 + 0.2, 0, { color: wall }), box(w * 0.95, 0.1, deep * 0.82, 0, low + high * 0.32, 0, { color: '#3a2440' }));
  const panes = Math.round(w / 1.5);
  for (let i = 0; i < panes; i++) g.add(card((w / panes) * 0.66, high * 0.46, ((i + 0.5) / panes - 0.5) * w * 0.9, low + high * 0.68, deep * 0.4 + 0.03, { map: draw.shoji('#ffc468'), glow: dark.includes(i) ? 0.12 : 0.95, mottle: 0.3 }));
  tiledRoof(g, w + 0.5, deep + 1, 1.05, low + high + 0.15, 0, tile);
  if (curtain) g.add(card(w * 0.6, w * 0.19, 0, low * 0.72, deep / 2 + 0.12, { map: draw.doorCloth(...curtain), mottle: 0.4, flat: true }));
  g.position.set(x, 0, z);
  return g;
}

/* ---------- the shrine ---------- */
export function torii(x: number, y: number, z: number, size: number) {
  const g = new Group();
  const red = finish({ color: '#e8503a', mottle: 0.7 });
  const black = finish({ color: '#2a1636' });
  for (const s of [-1, 1]) { const leg = mesh(new CylinderGeometry(0.15, 0.19, 3.4, 18), red, s * 1.45, 1.7, 0); leg.rotation.z = s * 0.035; g.add(leg, mesh(new CylinderGeometry(0.21, 0.23, 0.4, 18), black, s * 1.5, 0.2, 0)); }
  g.add(box(3.6, 0.22, 0.2, 0, 2.62, 0, red), box(0.3, 0.5, 0.16, 0, 2.95, 0.02, { color: '#ffcf7d' }));
  const beam = (at: number, h: number, d: number, w: number, paint: ShaderMaterial) => g.add(sheet((u, v) => [(u - 0.5) * w, at + (Math.abs(u - 0.5) * 2) ** 2.4 * 0.22 + Math.cos(v * Math.PI * 2) * h, Math.sin(v * Math.PI * 2) * d], 30, 12, paint));
  beam(3.3, 0.13, 0.17, 4.3, red);
  beam(3.52, 0.1, 0.24, 4.6, black);
  g.position.set(x, y, z);
  g.scale.setScalar(size);
  return g;
}
const RISE = 0.17;
const RUN = 0.36;
export function steps(x: number, z: number, w: number, n: number) {
  const g = new Group();
  const tones = [finish({ color: '#8b7f9e' }), finish({ color: '#6c6288' })];
  for (let i = 0; i < n; i++) g.add(box(w, RISE * (i + 1), RUN, x, (RISE * (i + 1)) / 2, z - i * RUN, tones[i % 2]!));
  for (const s of [-1, 1]) for (let i = 0; i < n; i += 3) g.add(box(0.18, 0.5, 0.18, x + (s * w) / 2, RISE * i + 0.4, z - i * RUN, { color: '#a49ab8' }));
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
    const [ly, lz] = [1.15 + i * 0.95, z - 0.4 - i * 2.05];
    g.add(lantern(x + s * (w / 2 - 0.2), ly + 0.35, lz, 0.17));
    light(x + s * (w / 2 - 0.2), ly + 0.35, lz + 0.2, 1.5, 1.5, 0.86, 0.4);
  }
  return g;
}
export const stepHeight = (z: number, start: number) => RISE * ((start - z) / RUN + 1);
export const tree = (size: number, x: number, y: number, z: number, tones: string[]) => card(size * 1.25, size, x, y, z, { map: draw.leaves(tones), mottle: 0.3, flat: true });

function hipRoof(g: Group, w: number, h: number, y: number) {
  const paint = finish({ color: '#4c5796', mottle: 0.7 });
  const ribs = Math.round(w * 5);
  for (let k = 0; k < 4; k++) {
    const face = sheet((u, v) => { const r = (w / 2) * (0.12 + 0.88 * v); return [(u - 0.5) * 2 * r, h * (1 - v) ** 1.7 + (Math.abs(u - 0.5) * 2) ** 3 * v * v * h * 0.42 + Math.max(0, Math.sin(u * ribs * 6.283)) * 0.025, r]; }, ribs * 6, 10, paint);
    const turned = new Group().add(face);
    turned.rotation.y = (k * Math.PI) / 2;
    turned.position.y = y;
    g.add(turned);
  }
}
export function pagoda(size: number) {
  const g = new Group();
  const [red, rail, gold] = [finish({ color: '#b8443f' }), finish({ color: '#e2694a' }), finish({ color: '#ffcf7d' })];
  let y = 0;
  let w = 3.4;
  for (let i = 0; i < 5; i++) {
    g.add(box(w * 0.62, 1.25, w * 0.62, 0, y + 0.62, 0, red), card(w * 0.4, 0.66, 0, y + 0.62, w * 0.31 + 0.02, { map: draw.shoji('#ffcf7d', '#6a2430', 5, 3), glow: 0.9 }), box(w * 0.8, 0.1, w * 0.8, 0, y + 0.12, 0, rail));
    hipRoof(g, w * 1.5, 0.8, y + 1.15);
    y += 1.72;
    w *= 0.9;
  }
  g.add(mesh(new CylinderGeometry(0.05, 0.09, 2.2, 8), gold, 0, y + 0.9, 0));
  for (let i = 0; i < 6; i++) g.add(mesh(new TorusGeometry(0.2 - i * 0.02, 0.035, 6, 16).rotateX(Math.PI / 2), gold, 0, y + 0.5 + i * 0.2, 0));
  g.scale.setScalar(size);
  return g;
}
