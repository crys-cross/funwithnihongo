// Paints the street's scenery and saves it in src/scene/paint/, one folder per screen size.
//   npm run paint                     everything
//   npm run paint -- --only=houses    one image, or several with commas
//   npm run paint -- --check          only check the files that are there
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createServer } from 'vite';
import { budget, type LayerName, layerNames, layers, type Tier, webpSize } from '../../src/scene/paintSpec.ts';
import { withPage } from '../chrome.ts';

const AT_ONCE = 4;
/** The slowest go first, so they don't hold up the end. */
const order: LayerName[] = ['hill', 'stall', 'shrine', 'houses', 'people', 'stone', 'clouds'];
const tiers = ['desktop', 'phone'] as const;
const root = join(import.meta.dirname, '../..');
const fileOf = (tier: Tier, name: LayerName) => join(root, 'src/scene/paint', tier, `${name}.webp`);
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',');
const unknown = only?.filter((name) => !layerNames.includes(name as LayerName)) ?? [];
if (unknown.length) throw new Error(`No image called ${unknown.join(', ')}. There are: ${layerNames.join(', ')}`);

function check() {
  for (const tier of tiers) {
    let total = 0;
    for (const name of layerNames) {
      if (!existsSync(fileOf(tier, name))) throw new Error(`Missing: ${tier}/${name}.webp`);
      const file = readFileSync(fileOf(tier, name));
      if (String(webpSize(file)) !== String(layers[name][tier])) throw new Error(`Wrong size: ${tier}/${name}.webp`);
      total += file.length;
    }
    console.log(`${tier}: ${Math.round(total / 1000)} kB of ${budget[tier] / 1000}`);
    if (total > budget[tier]) throw new Error(`The ${tier} images are too heavy.`);
  }
}

if (!process.argv.includes('--check')) {
  const server = await createServer({ root, configFile: false, logLevel: 'error', server: { host: '127.0.0.1', port: 0, hmr: false, watch: null } });
  await server.listen();
  const { port } = server.httpServer!.address() as { port: number };
  const jobs = order.filter((name) => !only || only.includes(name));
  try {
    const workers = Array.from({ length: AT_ONCE }, async () => {
      for (let name = jobs.shift(); name; name = jobs.shift()) {
        const started = Date.now();
        const painted = await withPage(`http://127.0.0.1:${port}/scripts/paint/index.html`, async (evaluate) =>
          await evaluate(`window.paint(${JSON.stringify(name)})`)) as Record<Tier, string>;
        for (const tier of tiers) {
          const bytes = Buffer.from(painted[tier], 'base64');
          if (String(webpSize(bytes)) !== String(layers[name][tier])) throw new Error(`${name} came out the wrong size.`);
          mkdirSync(join(fileOf(tier, name), '..'), { recursive: true });
          // Written beside it first, so a failed run never leaves half a file.
          writeFileSync(`${fileOf(tier, name)}.new`, bytes);
          renameSync(`${fileOf(tier, name)}.new`, fileOf(tier, name));
        }
        console.log(`${name}: ${tiers.map((t) => `${Math.round(Buffer.byteLength(painted[t], 'base64') / 1000)} kB`).join(' / ')}, ${((Date.now() - started) / 1000).toFixed(0)}s`);
      }
    });
    // If one fails, the others finish what they're on and close their Chrome before this stops.
    for (const worker of workers) worker.catch(() => { jobs.length = 0; });
    const failed = (await Promise.allSettled(workers)).find((result) => result.status === 'rejected');
    if (failed) throw failed.reason;
  } finally {
    await server.close();
  }
}
check();
