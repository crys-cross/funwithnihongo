import { createServer } from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import { HEALTH_PATH, ROOM_PATH } from '../shared/protocol.ts';
import { type Connection, Rooms } from './rooms.ts';

const MAX_SOCKETS = 180;
const MESSAGES_PER_SECOND = 20;
const HEARTBEAT_MS = 20_000;
const PICK_ROOM_MS = 10_000;

const rooms = new Rooms();
const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 });

const server = createServer((request, response) => {
  // The host asks this to see if a deploy worked, and the site asks it to wake a sleeping server.
  if (request.url?.split('?')[0] === HEALTH_PATH) {
    response.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' });
    response.end('ok');
    return;
  }
  response.writeHead(404, { 'content-type': 'text/plain' });
  response.end('Not found');
});

/** Where the live site is, when it isn't served from this server's own address. Host names with commas between, set in render.yaml. */
const siteHosts = (process.env.SITE_HOSTS ?? '').split(',').map((host) => host.trim()).filter(Boolean);

/** Browsers always say which site a socket was opened from. Only this site's pages may play. */
function sameSite(origin: string | undefined, hosts: (string | string[] | undefined)[]) {
  try {
    return origin !== undefined && hosts.includes(new URL(origin).host);
  } catch {
    return false;
  }
}

server.on('upgrade', (request, socket, head) => {
  const { origin, host, 'x-forwarded-host': forwarded } = request.headers;
  const allowed = request.url?.split('?')[0] === ROOM_PATH && sameSite(origin, [host, forwarded, ...siteHosts]) && sockets.clients.size < MAX_SOCKETS;
  if (!allowed) {
    console.warn(`Refused a connection from ${origin ?? 'an unknown page'} to ${host ?? 'an unknown host'}. ${sockets.clients.size} open.`);
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    return;
  }
  sockets.handleUpgrade(request, socket, head, accept);
});

function accept(socket: WebSocket) {
  const connection: Connection = {
    send: (message) => { if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message)); },
    close: () => socket.close(1000),
  };
  let alive = true;
  let allowance = MESSAGES_PER_SECOND;
  let filledAt = Date.now();

  socket.on('message', (data) => {
    const now = Date.now();
    allowance = Math.min(MESSAGES_PER_SECOND, allowance + ((now - filledAt) / 1000) * MESSAGES_PER_SECOND);
    filledAt = now;
    if (allowance < 1) return socket.close(1008, 'Too many messages');
    allowance -= 1;
    let message: unknown;
    try { message = JSON.parse(String(data)); } catch { return; }
    rooms.receive(connection, message);
  });
  socket.on('pong', () => { alive = true; });
  // An error is always followed by close, which does the tidying up.
  socket.on('error', () => {});

  // A page that connects but never picks a room would keep the server running for nothing.
  const undecided = setTimeout(() => { if (!rooms.has(connection)) socket.close(1000); }, PICK_ROOM_MS);
  // Notices phones that vanish without closing.
  const heartbeat = setInterval(() => {
    if (!alive) return socket.terminate();
    alive = false;
    socket.ping();
  }, HEARTBEAT_MS);
  socket.on('close', () => { clearInterval(heartbeat); clearTimeout(undecided); rooms.disconnect(connection); });
}

/** Tells every player's browser that the server is going, so it reconnects straight away. */
export function hangUp() {
  for (const socket of sockets.clients) socket.close(1012, 'Server restarting');
}

export default server;
