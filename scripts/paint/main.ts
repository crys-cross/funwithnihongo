// The painter's page. `window.paint(name)` paints one image and gives back a WebP for each screen size.
import '@fontsource/dela-gothic-one';
import { Group, type Object3D, Vector3 } from 'three';
import { BAY, cloudSpan, crowd, hillIslands, housePlane, type Island, type LayerName, layers, shrinePlane, stallIslands, stoneSpan, type Tier } from '../../src/scene/paintSpec.ts';
import * as draw from './draw.ts';
import { canvas, reseed, roll, type Robe } from './draw.ts';
import * as set from './set.ts';
import { light } from './set.ts';
import { lights, studio, type Touch, type View } from './studio.ts';

const QUALITY = 0.84;
const NIGHT_LEAVES = ['#1f2860', '#283872', '#32498a', '#415f9a', '#5478a8'];
const GREEN_LEAVES = ['#212f60', '#28416e', '#31587c', '#427288', '#5c8c94'];

const desktop = (name: LayerName) => layers[name].desktop;
const blank = (name: LayerName) => canvas(...desktop(name), () => {});
/** Puts a painted piece in its place, and stretches its edge colors a little past it. */
function lay(onto: HTMLCanvasElement, piece: HTMLCanvasElement, { x, y, w, h }: Island, spread = true) {
  const to = onto.getContext('2d')!;
  to.imageSmoothingQuality = 'high';
  if (spread) for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]] as const) to.drawImage(piece, x + dx, y + dy, w, h);
  to.clearRect(x, y, w, h);
  to.drawImage(piece, x, y, w, h);
}

const painters: Record<LayerName, (work: ReturnType<typeof studio>) => HTMLCanvasElement> = {
  clouds({ paintOver }) {
    const [w, h] = desktop('clouds');
    const up = (degrees: number) => ((cloudSpan.high - degrees) / (cloudSpan.high - cloudSpan.low)) * (h / w);
    const sky = canvas(w, h, (x) => {
      // Everything is drawn again a full width to each side, so the picture meets itself.
      const heads = (list: [number, number, number][], dim: number) => {
        const start = roll(1e6);
        for (const shift of [-1, 0, 1]) { reseed(start); draw.tower(x, w, list.map(([cx, high, r]) => [cx + shift, up(high), r] as const), dim); }
      };
      for (let i = 0; i < 15; i++) { const [cx, cy, long, thick, alpha] = [roll(w), up(roll(12, 40)) * w, roll(140, 340), roll(8, 16), roll(0.08, 0.22)]; for (const s of [-w, 0, w]) draw.wisp(x, cx + s, cy, long, thick, alpha); }
      heads([[0.47, 8, 0.05], [0.53, 6, 0.06], [0.41, 5, 0.06], [0.6, 4, 0.05]], 0.5);
      heads([[0.8, 17, 0.032], [0.77, 14.5, 0.04], [0.83, 14.5, 0.042], [0.74, 11, 0.05], [0.81, 11, 0.056], [0.88, 10.5, 0.05], [0.7, 7, 0.055], [0.78, 6.5, 0.065], [0.87, 6.5, 0.065], [0.94, 6, 0.05]], 0.12);
      heads([[0.2, 21, 0.032], [0.17, 18.5, 0.04], [0.235, 18, 0.042], [0.13, 15, 0.045], [0.2, 14.5, 0.055], [0.28, 14, 0.046], [0.08, 11, 0.05], [0.16, 10, 0.064], [0.25, 10, 0.066], [0.34, 9.5, 0.046], [0.03, 6.5, 0.055], [0.12, 5, 0.075], [0.23, 5, 0.08], [0.34, 5, 0.066]], 0);
      // Smaller ones higher up, for the sky behind a game.
      heads([[0.5, 31.2, 0.02], [0.53, 31.8, 0.024], [0.56, 31, 0.022], [0.45, 29.6, 0.018], [0.485, 29.9, 0.026], [0.52, 29.9, 0.03], [0.555, 29.8, 0.028], [0.59, 29.6, 0.02], [0.62, 29.3, 0.013]], 0.35);
      heads([[0.93, 36.4, 0.014], [0.955, 36.5, 0.017], [0.9, 35.4, 0.013], [0.925, 35.4, 0.02], [0.955, 35.3, 0.022], [0.985, 35.2, 0.016]], 0.45);
      heads([[0.69, 25.6, 0.014], [0.66, 24.6, 0.012], [0.685, 24.6, 0.018], [0.71, 24.5, 0.018], [0.735, 24.3, 0.012]], 0.5);
    });
    // The undersides melt into the haze.
    const fadeOut = (x: draw.Pen) => { const g = x.createLinearGradient(0, up(11) * w, 0, up(3) * w); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); };
    // Color runs under the soft edges, so they don't turn grey when painted over.
    const under = canvas(w, h, (x) => { x.fillStyle = '#8d74b8'; x.fillRect(0, 0, w, h); x.drawImage(sky, 0, 0); });
    const painted = paintOver(under, 340, { brush: 1.3 });
    return canvas(w, h, (x) => { x.drawImage(painted, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(sky, 0, 0); fadeOut(x); });
  },

  hill({ paint }) {
    const out = blank('hill');
    light(0, 2, 8, 9, 0.5, 0.32, 0.28);
    for (const [row, tones] of [['far', NIGHT_LEAVES], ['near', GREEN_LEAVES]] as ['far' | 'near', string[]][]) {
      const it = hillIslands[row];
      const g = new Group();
      const n = 9;
      for (let i = 0; i < n; i++) {
        const [size, y] = [roll(6.5, 9), roll(2.2, 3.4) + (row === 'far' ? 1.3 : 0)];
        const x = ((i + roll(-0.2, 0.2)) / n) * it.wide;
        const tree = set.tree(size, x, y, -i * 0.01, tones);
        g.add(tree);
        // Trees that cross an edge come back in on the other side.
        for (const s of [-it.wide, it.wide]) if (Math.abs(x + s - it.wide / 2) < it.wide / 2 + size) { const again = tree.clone(); again.position.x += s; g.add(again); }
      }
      g.add(set.card(it.wide * 3, 4, it.wide / 2, 0, -1, { color: tones[1]!, mottle: 0.5, flat: true }));
      lay(out, paint(g, { at: new Vector3(it.wide / 2, it.tall / 2, 0), wide: it.wide, tall: it.tall }, it.w, it.h, { brush: 0.45, haze: row === 'far' ? 0.5 : 0.3, edges: 0.2 }), it, false);
    }
    const it = hillIslands.pagoda;
    lights.length = 0;
    light(0, 1, 8, 6, 1.1, 0.6, 0.42);
    lay(out, paint(set.pagoda(1.35), { at: new Vector3(0, it.tall / 2, 0), wide: it.wide, tall: it.tall }, it.w, it.h, { brush: 0.8, haze: 0.42, finer: 2 }), it, false);
    return out;
  },

  houses({ paint }) {
    const { wide, tall } = housePlane;
    const g = new Group();
    const pair: [number, set.House][] = [
      [BAY / 2, { wide: 6.3, curtain: ['#3d3a90', 'ゆめまち'], dark: [2] }],
      [BAY * 1.5, { wide: 6.3, tone: '#633f56', wall: '#97809a', roof: '#4d5490', curtain: ['#a83a3c', '夢町酒湯'], dark: [0], high: 1.7 }],
    ];
    for (const [x, look] of pair) for (const s of [-wide, 0, wide]) g.add(set.house(x + s, 0, look));
    g.add(set.box(wide * 3, 2.4, 0.1, wide / 2, 1.2, -1.2, { color: '#3a2a50' }));
    for (let i = -2; i < 8; i++) light(i * 2.3, 3.6, 4.4, 1.9, 1.25, 0.8, 0.5);
    return paint(g, { at: new Vector3(wide / 2, tall / 2, 0), wide, tall }, ...desktop('houses'), { brush: 1.25, haze: 0.14 });
  },

  shrine({ paint }) {
    const { x, z, wide, tall, eye } = shrinePlane;
    const g = new Group();
    g.add(set.steps(x, -7, 3.2, 26), set.torii(x, 0, -6.5, 1.08), set.torii(x, 4.4, -16.8, 1.1));
    // Walls and trees close the sides, behind the houses that stand in front.
    for (const s of [-1, 1]) {
      g.add(set.box(2.6, 3.4, 9, x + s * 3.3, 1.7, -11.6, { map: draw.flagstones(768), mottle: 0.9 }));
      for (const [dx, y, dz, size] of [[3.1, 3.9, -10, 3.4], [4.2, 4.6, -13, 4.6], [2.9, 5.9, -17.5, 4], [5, 6.2, -19, 5]] as const) g.add(set.tree(size, x + s * dx, y, dz, dz < -15 ? NIGHT_LEAVES : GREEN_LEAVES));
    }
    for (const [dx, y, size] of [[-1.6, 5.9, 3.8], [1.7, 6.0, 3.8], [0, 6.3, 3.8]] as const) g.add(set.tree(size, x + dx, y, -20, NIGHT_LEAVES));
    light(x, 1.6, -4, 2.6, 2.3, 1.4, 0.8);
    light(x, 6.6, -15, 2.4, 1.6, 0.95, 0.55);
    return paint(g, { at: new Vector3(x, tall / 2, z), wide, tall, eye: new Vector3(...eye) }, ...desktop('shrine'), { brush: 1.15, haze: 0.16 });
  },

  stone({ paintOver }) {
    const [size] = desktop('stone');
    return paintOver(draw.flagstones(size), size / stoneSpan, { brush: 0.7 });
  },

  stall({ paint }) {
    const out = blank('stall');
    set.stallLights();
    const front = (y: number, i: Island, z = 0): View => ({ at: new Vector3(0, y, z), wide: i.wide, tall: i.tall });
    const put = (name: keyof typeof stallIslands, thing: Object3D, view: (i: Island) => View, touch: Touch = {}) => {
      const it = stallIslands[name];
      lay(out, paint(thing, view(it), it.w, it.h, { finer: 2, ...touch }), it);
    };
    for (const n of [0, 1, 2, 3] as const) put(`shelf${n}`, set.shelves(), (i) => front(1.75, i));
    put('front', set.counterFront(), (i) => front(i.tall / 2 - 0.01, i));
    put('goods', set.goods(), (i) => front(1.25, i));
    put('shutter', set.shutter(), (i) => front(1.73, i));
    put('valance', set.valance(), (i) => front(2.35, i), { edges: 0.3 });
    // The roof is painted square to its slope, and the counter top from above.
    const slope = new Vector3(0, 0.52, -1.95).normalize();
    put('roof', set.roof(), (i) => ({ at: new Vector3(0, 2.76, -0.125), up: slope, wide: i.wide, tall: i.tall }), { edges: 0.3 });
    put('top', set.counterTop(), (i) => ({ at: new Vector3(0, 1.02, -0.16), up: new Vector3(0, 0, -1), wide: i.wide, tall: i.tall }));
    put('side', set.side(), (i) => front(1.25, i));
    put('post', set.post(), (i) => front(1.375, i));
    put('board', set.signboard(), (i) => front(0, i));
    return out;
  },

  people({ paintOver }) {
    const [w, h] = desktop('people');
    const [cw, ch] = [w / crowd.columns, h / crowd.rows];
    const walkers: Robe[] = [
      { robe: '#3d49a8', motif: '#dfe6ff', sash: '#ff7247', bun: true, fan: true },
      { robe: '#33284f', motif: '#8a7fb8', sash: '#c9b08a', pattern: 'stripe' },
      { robe: '#f2657a', motif: '#ffe3c4', sash: '#ffd061', bun: true, child: true },
      { robe: '#e8dcc8', motif: '#4a6fb0', sash: '#2f9aa0', bun: true },
      { robe: '#2f6f8c', motif: '#c9f0f0', sash: '#ff7247', pattern: 'wave' },
      { robe: '#8a3a68', motif: '#ffc9a0', sash: '#ffd061', bun: true },
    ];
    const backs: Robe[] = [
      { robe: '#3d49a8', motif: '#dfe6ff', sash: '#ff7247', bun: true, fan: true },
      { robe: '#33284f', motif: '#8a7fb8', sash: '#c9b08a', pattern: 'stripe' },
      { robe: '#f2657a', motif: '#ffe3c4', sash: '#ffd061', bun: true, child: true },
      { robe: '#e8dcc8', motif: '#4a6fb0', sash: '#2f9aa0', bun: true },
      { robe: '#26305f', motif: '#8a9ae0', sash: '#fff1d6', pattern: 'stripe' },
    ];
    const drawn = canvas(w * 2, h * 2, (x) => {
      const each = (list: Robe[], row: number, person: typeof draw.back) => list.forEach((who, i) => {
        x.save();
        // Feet on the bottom of the cell, with a little air on every side. Children are shorter.
        const scale = ((ch * 2 - 12) / 720) * (who.child ? 0.72 : 1);
        x.translate((i + 0.5) * cw * 2, (row + 1) * ch * 2 - 4);
        x.scale(scale, scale);
        x.translate(0, -712);
        person(x, who);
        x.restore();
      });
      each(walkers, 0, draw.walker);
      each(backs, 1, draw.back);
    });
    const under = canvas(w * 2, h * 2, (x) => { for (const o of [8, 5, 3, 1]) for (const [dx, dy] of [[-o, 0], [o, 0], [0, -o], [0, o]] as const) x.drawImage(drawn, dx, dy); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#3a2a5a'; x.fillRect(0, 0, w * 2, h * 2); x.globalCompositeOperation = 'source-over'; x.drawImage(drawn, 0, 0); });
    const painted = paintOver(under, 300, { brush: 0.55 });
    return canvas(w, h, (x) => { x.imageSmoothingQuality = 'high'; x.drawImage(painted, 0, 0, w, h); x.globalCompositeOperation = 'destination-in'; x.drawImage(drawn, 0, 0, w, h); });
  },
};

const webp = async (picture: HTMLCanvasElement) => {
  const blob = await new Promise<Blob | null>((resolve) => { picture.toBlob(resolve, 'image/webp', QUALITY); });
  if (blob?.type !== 'image/webp') throw new Error('This Chrome can’t save WebP.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
};

async function paint(name: LayerName): Promise<Record<Tier, string>> {
  const lettering = 'ゆめまち夢町酒湯';
  await document.fonts.load('84px "Dela Gothic One"', lettering);
  if (!document.fonts.check('84px "Dela Gothic One"', lettering)) throw new Error('The sign font didn’t load.');
  reseed(11);
  lights.length = 0;
  const picture = painters[name](studio());
  const [w, h] = layers[name].phone;
  const small = canvas(w, h, (x) => { x.imageSmoothingQuality = 'high'; x.drawImage(picture, 0, 0, w, h); });
  return { desktop: await webp(picture), phone: await webp(small) };
}
declare global { interface Window { paint: typeof paint } }
window.paint = paint;
