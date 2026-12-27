// Starts Chrome without a window and talks to it. No npm packages. Set CHROME_PATH if Chrome isn't found.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

function findChrome() {
  const paths = [
    process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/sbin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  ];
  const found = paths.find((p) => p && existsSync(p));
  if (!found) throw new Error('Chrome not found. Set CHROME_PATH to its location.');
  return found;
}

type Reply = { id?: number; method?: string; params?: { exceptionDetails?: Details }; error?: { message: string }; result?: unknown };
type Details = { text: string; exception?: { description?: string } };

/** Opens a page, runs `use` with a way to evaluate code in it, and always closes Chrome after. */
export async function withPage<T>(url: string, use: (evaluate: (code: string) => Promise<unknown>) => Promise<T>): Promise<T> {
  const program = findChrome();
  const profile = mkdtempSync(join(tmpdir(), 'paint-chrome-'));
  const chrome = spawn(program, [
    '--headless=new', '--no-sandbox', '--no-first-run', '--mute-audio', '--disable-gpu-watchdog',
    // Software WebGL, so it paints the same on every computer.
    '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  let quit = () => {};
  try {
    const port = await new Promise<string>((resolve, reject) => {
      let log = '';
      chrome.stderr.on('data', (chunk: Buffer) => {
        log += chunk.toString();
        const match = /DevTools listening on ws:\/\/[^:]+:(\d+)/.exec(log);
        if (match) resolve(match[1]!);
      });
      chrome.on('error', reject);
      chrome.on('exit', () => reject(new Error(`Chrome closed early:\n${log.slice(-800)}`)));
      setTimeout(() => reject(new Error('Chrome took too long to start.')), 30_000).unref();
    });
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json() as { type: string; webSocketDebuggerUrl: string }[];
    const socket = new WebSocket(targets.find((t) => t.type === 'page')!.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
    const waiting = new Map<number, (reply: Reply) => void>();
    /** Ends every wait if Chrome goes away or takes far too long, so the command never hangs. */
    let fail = (_reason: Error) => {};
    const trouble = new Promise<never>((_resolve, reject) => { fail = reject; });
    trouble.catch(() => {});
    socket.onclose = () => fail(new Error('Chrome closed before it was done.'));
    chrome.once('exit', () => fail(new Error('Chrome closed before it was done.')));
    setTimeout(() => fail(new Error('Chrome took more than five minutes.')), 300_000).unref();
    let id = 0;
    let loaded = () => {};
    const load = new Promise<void>((resolve) => { loaded = resolve; });
    socket.onmessage = ({ data }) => {
      const reply = JSON.parse(String(data)) as Reply;
      if (reply.id !== undefined) { waiting.get(reply.id)?.(reply); waiting.delete(reply.id); }
      if (reply.method === 'Page.loadEventFired') loaded();
      const problem = reply.method === 'Runtime.exceptionThrown' ? reply.params?.exceptionDetails : undefined;
      if (problem) console.error(problem.exception?.description ?? problem.text);
    };
    const send = async (method: string, params = {}) => {
      const reply = await Promise.race([trouble, new Promise<Reply>((resolve) => { waiting.set(++id, resolve); socket.send(JSON.stringify({ id, method, params })); })]);
      if (reply.error) throw new Error(`${method}: ${reply.error.message}`);
      return reply.result;
    };
    quit = () => { send('Browser.close').catch(() => {}); };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.navigate', { url });
    await Promise.race([trouble, load]);
    return await use(async (code) => {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true }) as { result: { value: unknown }; exceptionDetails?: Details };
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    });
  } finally {
    if (chrome.exitCode === null) {
      const closed = new Promise((resolve) => { chrome.once('exit', resolve); });
      // A clean close lets Chrome's helper processes finish writing to the profile.
      quit();
      await Promise.race([closed, new Promise((resolve) => { setTimeout(resolve, 4000); })]);
      if (chrome.exitCode === null) chrome.kill('SIGKILL');
    }
    try {
      rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    } catch {
      console.warn(`Could not remove Chrome's temporary folder: ${profile}`);
    }
  }
}
