// Runs the race server by itself, on the host that render.yaml describes.
import server, { hangUp } from './index.ts';

const port = Number(process.env.PORT ?? 8787);
server.listen(port, '0.0.0.0', () => console.log(`Race server on port ${port}`));

process.once('SIGTERM', () => {
  hangUp();
  server.close();
  // Phones that have vanished never answer, so don't wait for them.
  setTimeout(() => process.exit(0), 2000).unref();
});
