// Everything the painter draws flat, on 2D canvases: cloth, wood, stone, leaves, people and clouds.
// These are paint colors for the scenery, not interface colors, so they live here and not in tokens.css.

let seed = 7;
export const reseed = (to: number) => { seed = to; };
/** A repeatable random number, so painting twice gives the same picture. */
export function roll(a = 1, b?: number) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const r = seed / 4294967296;
  return b === undefined ? r * a : a + r * (b - a);
}
export const pick = <T>(from: readonly T[]) => from[Math.floor(roll(from.length))]!;

export type Pen = CanvasRenderingContext2D;
export function canvas(w: number, h: number, draw: (x: Pen, w: number, h: number) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  return c;
}
const blob = (x: Pen, fill: string | CanvasGradient, draw: () => void) => { x.fillStyle = fill; x.beginPath(); draw(); x.fill(); };

export const wood = (base: string, w = 512, h = 512, planks = 4, upright = false) => canvas(w, h, (x) => {
  let [along, across] = [w, h];
  if (upright) { x.translate(w, 0); x.rotate(Math.PI / 2); [along, across] = [h, w]; }
  x.fillStyle = base;
  x.fillRect(0, 0, along, across);
  const deep = across / planks;
  for (let i = 0; i < planks; i++) {
    x.fillStyle = `rgba(${roll() < 0.5 ? '0,0,20' : '255,220,170'},${roll(0.03, 0.16)})`;
    x.fillRect(0, i * deep, along, deep);
    for (let k = 0; k < 26; k++) {
      const y = i * deep + roll(deep);
      const from = roll(along);
      const long = roll(along * 0.2, along);
      x.strokeStyle = `rgba(${roll() < 0.6 ? '20,5,30' : '255,225,180'},${roll(0.05, 0.28)})`;
      x.lineWidth = roll(0.6, 3);
      x.beginPath();
      x.moveTo(from, y);
      x.bezierCurveTo(from + long * 0.3, y + roll(-5, 5), from + long * 0.6, y + roll(-5, 5), from + long, y + roll(-3, 3));
      x.stroke();
    }
    x.fillStyle = 'rgba(10,0,25,.55)';
    x.fillRect(0, i * deep, along, 3);
    x.fillStyle = 'rgba(255,230,190,.22)';
    x.fillRect(0, i * deep + 3, along, 2);
  }
});

/** Undyed cloth. The site colors its stripes, so every stall can share it. */
export const cloth = () => canvas(1024, 512, (x, w, h) => {
  x.fillStyle = '#fff';
  x.fillRect(0, 0, w, h);
  for (let k = 0; k < 520; k++) {
    x.fillStyle = `rgba(70,40,90,${roll(0.02, 0.1)})`;
    x.fillRect(roll(w), roll(h), roll(2, 7), roll(40, 240));
  }
  for (let i = 1; i < 9; i++) { x.fillStyle = 'rgba(50,20,60,.3)'; x.fillRect((i * w) / 9 - 1, 0, 2.5, h); }
});
export const scallops = () => canvas(1024, 160, (x, w, h) => {
  const s = w / 9;
  for (let i = 0; i < 9; i++) {
    const edge = (inset: number) => {
      x.moveTo(i * s + s, h * 0.4 * inset);
      x.bezierCurveTo(i * s + s * 0.95, h * 1.12 * inset, i * s + s * 0.05, h * 1.12 * inset, i * s, h * 0.4 * inset);
    };
    blob(x, '#fff', () => { x.rect(i * s, 0, s + 0.5, h * 0.41); edge(1); });
    x.strokeStyle = 'rgba(70,20,60,.35)';
    x.lineWidth = 4;
    x.beginPath();
    edge(0.92);
    x.stroke();
  }
});
export const waves = (ground: string, line: string) => canvas(512, 512, (x) => {
  x.fillStyle = ground;
  x.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 18; j++) for (let i = -1; i < 9; i++) for (let k = 0; k < 4; k++) {
    blob(x, k % 2 ? line : ground, () => x.arc(i * 64 + (j % 2) * 32, j * 32, 32 - k * 8, 0, 7));
  }
});
export const shoji = (lit = '#ffcf7d', bar = '#3a1f33', across = 5, down = 4) => canvas(512, 512, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h * 0.6, 30, w / 2, h * 0.5, w * 0.8);
  g.addColorStop(0, '#fff0c0');
  g.addColorStop(0.5, lit);
  g.addColorStop(1, '#d9763f');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  for (let k = 0; k < 40; k++) { x.fillStyle = `rgba(180,80,40,${roll(0.03, 0.1)})`; x.fillRect(roll(w), roll(h), roll(30, 160), roll(20, 120)); }
  x.fillStyle = bar;
  for (let i = 0; i <= across; i++) x.fillRect((i * w) / across - 7, 0, 14, h);
  for (let j = 0; j <= down; j++) x.fillRect(0, (j * h) / down - 6, w, 12);
});
export const lattice = (lit: string) => canvas(512, 512, (x, w, h) => {
  const g = x.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, lit);
  g.addColorStop(1, '#c65f38');
  x.fillStyle = g;
  x.fillRect(0, 0, w, h);
  x.fillStyle = '#2b1630';
  for (let i = 0; i < 24; i++) x.fillRect((i * w) / 24, 0, 11, h);
  x.fillRect(0, 0, w, 24);
  x.fillRect(0, h * 0.32, w, 14);
  x.fillRect(0, h - 40, w, 40);
});
export const doorCloth = (dye: string, text: string) => canvas(512, 160, (x, w, h) => {
  x.fillStyle = dye;
  for (let i = 0; i < 4; i++) x.fillRect((i * w) / 4 + 3, 0, w / 4 - 6, h);
  x.fillStyle = '#fff1d6';
  x.font = '84px "Dela Gothic One"';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  [...text].forEach((c, i) => x.fillText(c, ((i + 0.5) * w) / 4, h * 0.52));
});
export const tiles = () => canvas(64, 512, (x) => {
  for (let i = 0; i < 12; i++) {
    const g = x.createLinearGradient(0, i * 42.7, 0, i * 42.7 + 42.7);
    g.addColorStop(0, '#8088a0');
    g.addColorStop(0.25, '#f4f4ff');
    g.addColorStop(1, '#c4c8e0');
    x.fillStyle = g;
    x.fillRect(0, i * 42.7, 64, 43);
  }
});
export const slats = () => canvas(512, 512, (x, w, h) => {
  for (let i = 0; i < 16; i++) {
    const g = x.createLinearGradient(0, (i * h) / 16, 0, ((i + 1) * h) / 16);
    g.addColorStop(0, '#9c90c4');
    g.addColorStop(0.7, '#7a6ea8');
    g.addColorStop(1, '#4a4078');
    x.fillStyle = g;
    x.fillRect(0, (i * h) / 16, w, h / 16 + 1);
  }
});

/** Worn flagstones from above. Rows and stones wrap, so the picture repeats without a seam. */
export const flagstones = (size: number) => canvas(size, size, (x, w, h) => {
  x.fillStyle = '#3c2c52';
  x.fillRect(0, 0, w, h);
  const rows = 14;
  const tall = h / rows;
  for (let r = 0; r < rows; r++) {
    const cuts: number[] = [];
    for (let at = 0; at < w - size * 0.07; at += roll(size * 0.085, size * 0.19)) cuts.push(at);
    const shift = roll(size * 0.1);
    cuts.forEach((from, i) => {
      const long = (cuts[i + 1] ?? w) - from;
      const tone = pick(['#8c7396', '#7d6a92', '#9a7c94', '#85709c', '#a08298']);
      const marks = Array.from({ length: 16 }, () => [roll(long), roll(tall), roll(long * 0.1, long * 0.35), roll(3, tall * 0.2), roll(-0.3, 0.3), roll() < 0.5 ? '40,20,70' : '255,220,200', roll(0.03, 0.12)] as const);
      for (const wrap of [0, -w]) {
        x.save();
        x.translate(from + shift + wrap, r * tall);
        x.beginPath();
        x.roundRect(3, 3, long - 6, tall - 6, tall * 0.13);
        x.fillStyle = tone;
        x.fill();
        x.clip();
        for (const [mx, my, rx, ry, turn, tint, alpha] of marks) blob(x, `rgba(${tint},${alpha})`, () => x.ellipse(mx, my, rx, ry, turn, 0, 7));
        x.restore();
      }
    });
  }
});

export const leaves = (tones: string[], n = 2600, clumps = 15) => canvas(1024, 1024, (x, w, h) => {
  const heads = Array.from({ length: clumps }, () => {
    const a = roll(6.28);
    const r = Math.sqrt(roll()) * 0.33;
    return [0.5 + Math.cos(a) * r * 1.05, 0.46 + Math.sin(a) * r * 0.9, roll(0.1, 0.17)] as const;
  }).sort((a, b) => a[1] - b[1]);
  x.strokeStyle = '#2a1636';
  x.lineCap = 'round';
  for (const [cx, cy] of heads) {
    x.lineWidth = roll(8, 20);
    x.beginPath();
    x.moveTo(w / 2, h);
    x.quadraticCurveTo(w / 2 + roll(-40, 40), h * 0.7, cx * w, cy * h);
    x.stroke();
  }
  // Solid masses first, then dabs of light on top of them.
  for (const [cx, cy, r] of heads) for (let k = 0; k < 9; k++) {
    blob(x, tones[0]!, () => x.ellipse((cx + Math.cos(k * 0.7) * r * 0.55) * w, (cy + Math.sin(k * 0.7) * r * 0.38) * h, r * 0.62 * w, r * 0.46 * h, 0, 0, 7));
  }
  for (const [cx, cy, r] of heads) for (let i = 0; i < n / clumps; i++) {
    const a = roll(6.28);
    const q = Math.sqrt(roll()) * r;
    const lit = (-Math.sin(a) * q * 0.85) / r * 0.5 + 0.5 + roll(-0.22, 0.22);
    blob(x, tones[Math.max(0, Math.min(tones.length - 1, Math.floor(lit * tones.length)))]!, () =>
      x.ellipse((cx + Math.cos(a) * q * 1.25) * w, (cy + Math.sin(a) * q * 0.85) * h, roll(6, 17), roll(4, 9), roll(3.14), 0, 7));
  }
});

/* People, drawn in a box 320 wide and 720 tall. */
export type Robe = { robe: string; motif: string; sash: string; pattern?: 'flower' | 'stripe' | 'wave'; bun?: boolean; fan?: boolean; child?: boolean };
const SKIN = '#f0bf98';
const HAIR = '#1a1234';

function patterned(x: Pen, { robe, motif, sash, pattern = 'flower' }: Robe, outline: () => void) {
  blob(x, robe, outline);
  x.save();
  x.beginPath();
  outline();
  x.clip();
  for (let i = 0; i < 46; i++) {
    const at = [roll(-120, 120), roll(170, 660)] as const;
    const r = roll(7, 15);
    if (pattern === 'stripe') { x.fillStyle = motif; x.fillRect(-140 + i * 16, 150, 4, 540); }
    else if (pattern === 'wave') blob(x, motif, () => { x.arc(...at, r * 0.9, Math.PI, 0); x.arc(...at, r * 0.5, 0, Math.PI, true); });
    else {
      for (let k = 0; k < 5; k++) blob(x, motif, () => x.arc(at[0] + Math.cos(k * 1.257) * r * 0.8, at[1] + Math.sin(k * 1.257) * r * 0.8, r * 0.55, 0, 7));
      blob(x, sash, () => x.arc(...at, r * 0.35, 0, 7));
    }
  }
  const g = x.createLinearGradient(-90, 0, 90, 0);
  g.addColorStop(0, 'rgba(20,10,60,.5)');
  g.addColorStop(0.4, 'rgba(20,10,60,0)');
  g.addColorStop(0.75, 'rgba(255,190,110,.2)');
  g.addColorStop(1, 'rgba(20,10,60,.25)');
  x.fillStyle = g;
  x.fillRect(-150, 150, 300, 540);
  x.restore();
}
const line = (x: Pen, tone: string, wide: number, ...p: [number, number][]) => {
  x.strokeStyle = tone;
  x.lineWidth = wide;
  x.lineCap = x.lineJoin = 'round';
  x.beginPath();
  x.moveTo(...p[0]!);
  if (p.length === 3) x.quadraticCurveTo(...p[1]!, ...p[2]!);
  else p.slice(1).forEach((at) => x.lineTo(...at));
  x.stroke();
};
const FOLD = 'rgba(15,5,45,.5)';
const fanFace = (x: Pen, at: [number, number]) => {
  blob(x, '#8a5230', () => x.rect(at[0] - 3, at[1] + 30, 6, 60));
  blob(x, '#fff1d6', () => x.ellipse(...at, 38, 40, 0, 0, 7));
  blob(x, '#ff7247', () => x.arc(...at, 17, 0, 7));
};

/** Someone seen from behind, looking at the same thing the player is. */
export function back(x: Pen, who: Robe) {
  for (const s of [-1, 1]) {
    blob(x, '#e9b48f', () => x.rect(s * 24 - 11, 640, 22, 46));
    blob(x, '#5a2430', () => { x.rect(s * 25 - 21, 684, 42, 12); x.rect(s * 25 - 15, 694, 8, 16); x.rect(s * 25 + 7, 694, 8, 16); });
    blob(x, '#e9b48f', () => x.ellipse(s * 92, 442, 12, 18, 0, 0, 7));
  }
  for (const s of [-1, 1]) patterned(x, who, () => {
    x.moveTo(s * 50, 176);
    x.bezierCurveTo(s * 86, 190, s * 100, 250, s * 104, 330);
    x.lineTo(s * 118, 432);
    x.quadraticCurveTo(s * 90, 452, s * 62, 436);
    x.lineTo(s * 56, 300);
  });
  patterned(x, who, () => {
    x.moveTo(-62, 190);
    x.bezierCurveTo(-40, 168, -22, 160, 0, 160);
    x.bezierCurveTo(22, 160, 40, 168, 62, 190);
    x.bezierCurveTo(66, 260, 60, 310, 62, 360);
    x.bezierCurveTo(80, 460, 76, 560, 66, 652);
    x.quadraticCurveTo(0, 668, -66, 652);
    x.bezierCurveTo(-78, 560, -80, 460, -62, 360);
    x.bezierCurveTo(-60, 310, -66, 260, -62, 190);
  });
  for (const [ax, ay, bx, by] of [[-20, 400, -34, 640], [18, 420, 40, 640], [-52, 200, -56, 430], [52, 200, 56, 430]] as const) line(x, FOLD, 5, [ax, ay], [ax * 1.3, (ay + by) / 2], [bx, by]);
  blob(x, who.sash, () => { x.moveTo(-63, 296); x.quadraticCurveTo(0, 306, 63, 296); x.lineTo(63, 372); x.quadraticCurveTo(0, 382, -63, 372); });
  if (who.bun) {
    blob(x, who.sash, () => {
      x.moveTo(0, 326);
      x.bezierCurveTo(-30, 280, -78, 282, -70, 330);
      x.bezierCurveTo(-66, 366, -30, 356, 0, 338);
      x.bezierCurveTo(30, 356, 66, 366, 70, 330);
      x.bezierCurveTo(78, 282, 30, 280, 0, 326);
    });
    blob(x, who.sash, () => { x.moveTo(-6, 336); x.lineTo(-38, 440); x.lineTo(-10, 434); x.lineTo(2, 340); x.lineTo(16, 434); x.lineTo(44, 430); x.lineTo(8, 336); });
    for (const s of [-1, 1]) line(x, 'rgba(60,5,30,.5)', 4, [s * 60, 316], [s * 28, 320], [0, 332]);
  }
  blob(x, SKIN, () => { x.moveTo(-17, 120); x.lineTo(-20, 172); x.quadraticCurveTo(0, 196, 20, 172); x.lineTo(17, 120); });
  blob(x, '#fff0dc', () => { x.moveTo(-30, 166); x.quadraticCurveTo(0, 206, 30, 166); x.lineTo(36, 172); x.quadraticCurveTo(0, 220, -36, 172); });
  for (const s of [-1, 1]) blob(x, SKIN, () => x.ellipse(s * 50, 100, 9, 15, 0, 0, 7));
  blob(x, HAIR, () => {
    x.moveTo(-50, 96);
    x.bezierCurveTo(-56, 30, 56, 30, 50, 96);
    x.bezierCurveTo(48, 132, 26, 150, 0, 150);
    x.bezierCurveTo(-26, 150, -48, 132, -50, 96);
  });
  if (who.bun) {
    blob(x, HAIR, () => x.ellipse(4, 34, 30, 25, 0, 0, 7));
    blob(x, '#ffb545', () => { x.arc(-26, 44, 9, 0, 7); x.arc(-38, 56, 7, 0, 7); });
  }
  x.strokeStyle = 'rgba(150,130,230,.6)';
  x.lineWidth = 5;
  x.beginPath();
  x.arc(0, 98, 40, 3.7, 4.6);
  x.stroke();
  if (who.fan) fanFace(x, [91, 346]);
}

/** Someone strolling to the right. */
export function walker(x: Pen, who: Robe) {
  for (const [at, lift] of [[-44, -8], [40, 0]] as const) {
    blob(x, '#e9b48f', () => x.rect(at - 10, 636 + lift, 21, 50));
    blob(x, '#5a2430', () => { x.rect(at - 20, 684 + lift, 50, 11); x.rect(at - 12, 693 + lift, 9, 15); x.rect(at + 14, 693 + lift, 9, 15); });
  }
  blob(x, SKIN, () => x.ellipse(74, 432, 12, 17, 0.3, 0, 7));
  patterned(x, who, () => {
    x.moveTo(-34, 178);
    x.bezierCurveTo(-14, 158, 18, 158, 34, 182);
    x.bezierCurveTo(48, 240, 44, 300, 44, 350);
    x.bezierCurveTo(62, 450, 74, 560, 76, 650);
    x.quadraticCurveTo(8, 672, -72, 646);
    x.bezierCurveTo(-64, 540, -58, 450, -46, 356);
    x.bezierCurveTo(-54, 300, -50, 230, -34, 178);
  });
  line(x, FOLD, 5, [26, 400], [40, 520], [30, 650]);
  line(x, FOLD, 4, [-20, 410], [-34, 520], [-40, 640]);
  blob(x, who.sash, () => { x.moveTo(-50, 290); x.quadraticCurveTo(0, 302, 46, 292); x.lineTo(45, 368); x.quadraticCurveTo(0, 378, -48, 366); });
  if (who.bun) {
    blob(x, who.sash, () => x.ellipse(-62, 320, 25, 36, 0.25, 0, 7));
    blob(x, who.sash, () => { x.moveTo(-60, 336); x.lineTo(-92, 432); x.lineTo(-62, 428); x.lineTo(-46, 350); });
    line(x, 'rgba(60,5,30,.5)', 4, [-52, 318], [-66, 322], [-78, 312]);
  }
  // The near arm swings across the body.
  patterned(x, who, () => {
    x.moveTo(-20, 188);
    x.bezierCurveTo(14, 178, 30, 210, 40, 280);
    x.lineTo(84, 420);
    x.quadraticCurveTo(50, 462, 8, 440);
    x.lineTo(-14, 300);
    x.quadraticCurveTo(-30, 230, -20, 188);
  });
  line(x, FOLD, 5, [-14, 300], [0, 380], [8, 438]);
  blob(x, SKIN, () => { x.moveTo(-12, 122); x.lineTo(-14, 172); x.quadraticCurveTo(6, 190, 22, 172); x.lineTo(18, 122); });
  blob(x, '#fff0dc', () => { x.moveTo(-24, 170); x.quadraticCurveTo(6, 200, 28, 168); x.lineTo(34, 178); x.quadraticCurveTo(4, 214, -30, 180); });
  // Face, looking ahead, with only the lightest features.
  blob(x, SKIN, () => {
    x.moveTo(-6, 58);
    x.bezierCurveTo(34, 52, 52, 74, 50, 98);
    x.lineTo(58, 110);
    x.lineTo(49, 114);
    x.bezierCurveTo(48, 138, 30, 148, 4, 142);
  });
  blob(x, 'rgba(255,110,90,.4)', () => x.arc(28, 120, 11, 0, 7));
  blob(x, HAIR, () => x.ellipse(36, 100, 4.5, 9, 0, 0, 7));
  blob(x, HAIR, () => {
    x.moveTo(44, 80);
    x.bezierCurveTo(40, 34, -50, 26, -52, 96);
    x.bezierCurveTo(-52, 132, -30, 150, -6, 146);
    x.bezierCurveTo(4, 130, 8, 110, 6, 92);
    x.bezierCurveTo(20, 92, 36, 90, 44, 80);
  });
  if (who.bun) {
    blob(x, HAIR, () => x.ellipse(-44, 48, 24, 22, 0, 0, 7));
    blob(x, '#ffb545', () => { x.arc(-22, 42, 9, 0, 7); x.arc(-10, 36, 7, 0, 7); });
  }
  x.strokeStyle = 'rgba(150,130,230,.6)';
  x.lineWidth = 5;
  x.beginPath();
  x.arc(-2, 92, 38, 3.9, 4.9);
  x.stroke();
  if (who.fan) fanFace(x, [92, 380]);
}

/* Clouds: big soft heads, each shading into the one below. */
type Rgb = [number, number, number];
const lerp = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const rgba = (c: Rgb, a: number) => `rgba(${c.map(Math.round).join(',')},${a})`;

/** Each head is [x, y, radius] in parts of the picture's width. `dim` goes from sunlit coral to evening violet. */
export function tower(x: Pen, w: number, heads: readonly (readonly [number, number, number])[], dim = 0) {
  const hi = lerp([255, 226, 204], [150, 132, 205], dim);
  const mid = lerp([240, 160, 172], [112, 98, 184], dim);
  const low = lerp([128, 92, 176], [72, 68, 156], dim);
  const puff = (px: number, py: number, r: number, stops: [number, string][], fx = 0, fy = 0) => {
    const g = x.createRadialGradient(px + r * fx, py + r * fy, r * 0.1, px, py, r);
    stops.forEach(([at, tone]) => g.addColorStop(at, tone));
    blob(x, g, () => x.arc(px, py, r, 0, 7));
  };
  for (const [hx, hy, hr] of heads) {
    const [cx, cy, r] = [hx * w, hy * w, hr * w];
    for (let i = 0; i < 70; i++) {
      const a = -Math.PI / 2 + roll(-1, 1) * 2.05;
      const ring = r * (1 - (i / 70) * 0.12) * roll(0.55, 0.92);
      const lit = Math.max(0, Math.min(1, 0.25 + 0.62 * -Math.sin(a) + 0.14 * Math.cos(a)));
      const c = lit > 0.5 ? lerp(mid, hi, (lit - 0.5) * 2) : lerp(low, mid, lit * 2);
      puff(cx + Math.cos(a) * ring * 1.12, cy + Math.sin(a) * ring * 0.9, r * roll(0.16, 0.34), [[0, rgba(c, 0.62)], [0.72, rgba(lerp(c, low, 0.22), 0.5)], [1, rgba(lerp(c, low, 0.35), 0)]], 0.18, -0.25);
    }
    puff(cx, cy, r, [[0, rgba(lerp(hi, mid, 0.25), 0.75)], [0.5, rgba(mid, 0.62)], [0.85, rgba(low, 0.42)], [1, rgba(low, 0)]], 0.22, -0.3);
    for (let i = 0; i < 16; i++) {
      const a = -Math.PI / 2 + roll(-0.9, 1.3);
      const q = r * roll(0.2, 0.72);
      const rr = r * roll(0.14, 0.28);
      const [px, py] = [cx + Math.cos(a) * q, cy + Math.sin(a) * q * 0.8];
      const g = x.createLinearGradient(px, py - rr, px, py + rr * 0.5);
      g.addColorStop(0, rgba(hi, 0.8));
      g.addColorStop(1, rgba(mid, 0));
      blob(x, g, () => x.arc(px, py, rr, Math.PI * 1.02, Math.PI * 1.98));
    }
  }
}
export function wisp(x: Pen, cx: number, cy: number, long: number, thick: number, alpha: number) {
  const g = x.createLinearGradient(cx - long, 0, cx + long, 0);
  g.addColorStop(0, 'rgba(255,190,190,0)');
  g.addColorStop(0.5, `rgba(255,190,190,${alpha})`);
  g.addColorStop(1, 'rgba(255,190,190,0)');
  blob(x, g, () => x.ellipse(cx, cy, long, thick, 0, 0, 7));
}
