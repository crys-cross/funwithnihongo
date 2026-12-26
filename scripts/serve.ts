// Runs the site and the coop server on this computer.
//   node scripts/serve.ts dev       with live reload
//   node scripts/serve.ts preview   the built site from dist/
import { networkInterfaces } from 'node:os';
import { type Connect, createServer, type Plugin, preview } from 'vite';
import coop from '../netlify/server/index.ts';
import { wifiAddress as addressOn } from './wifiAddress.ts';

const COOP_PORT = 8787;
const built = process.argv[2] === 'preview';
const port = built ? 4173 : 5173;
const proxy = { '/api': { target: `http://127.0.0.1:${COOP_PORT}`, ws: true } };

/** Tells a page opened on localhost which address a phone on the same Wi-Fi should use. */
const answer: Connect.NextHandleFunction = (_request, response) => {
  const address = addressOn(networkInterfaces());
  response.setHeader('content-type', 'application/json');
  response.end(JSON.stringify({ origin: address ? `http://${address}:${port}` : null }));
};
const wifiAddress: Plugin = {
  name: 'wifi-address',
  configureServer: (server) => { server.middlewares.use('/wifi-address', answer); },
  configurePreviewServer: (server) => { server.middlewares.use('/wifi-address', answer); },
};

await new Promise<void>((resolve, reject) => {
  coop.once('error', reject);
  coop.listen(COOP_PORT, '127.0.0.1', resolve);
});
const options = { host: true, port, strictPort: true, proxy };
const site = built
  ? await preview({ plugins: [wifiAddress], preview: options })
  : await createServer({ plugins: [wifiAddress], server: options }).then((server) => server.listen());

site.printUrls();
