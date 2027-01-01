// Renders the Reclusia ads into public/us/ads. Needs Chrome or Edge, and ffmpeg for the video.
// node tools/ads/render.mjs [photos|fee|video] [feed|story]        add --at=2.5 to save single video frames to the temp folder instead
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), at = args.find(x => x.startsWith('--at='))?.slice(5).split(',').map(Number);
const pick = all => { const some = all.filter(x => args.includes(x)); return some.length ? some : all; };
const pub = fileURLToPath(new URL('../../public/', import.meta.url)), out = join(pub, 'us/ads'), FPS = 30;
const types = { '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.js': 'text/javascript' };

// The demo's API is stubbed: some booked nights next month, and a request that is accepted but goes nowhere.
const next = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1), day = d => `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path.startsWith('/api/')) { req.resume(); res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(req.method === 'GET' ? { live: true, busy: { fern: [3, 4, 20, 21, 22].map(day) } } : { ok: true })); }
  try {
    const file = path === '/ad.html' ? fileURLToPath(new URL('ad.html', import.meta.url)) : normalize(join(pub, extname(path) ? path : path + '/index.html'));
    if (path !== '/ad.html' && !file.startsWith(normalize(pub))) throw 0;
    const data = await readFile(file); res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }); res.end(data);
  } catch { res.writeHead(404); res.end(); }
}).listen(0, '127.0.0.1');
await once(server, 'listening');
const base = `http://127.0.0.1:${server.address().port}`;

const exe = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(existsSync);
// Without --disable-gpu each capture takes about ten times longer.
const chrome = spawn(exe, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--remote-debugging-port=0', `--user-data-dir=${await mkdtemp(join(tmpdir(), 'ads-'))}`, 'about:blank']);
const ws = new WebSocket(await new Promise(ok => { let s = ''; chrome.stderr.on('data', d => { const m = (s += d).match(/ws:\/\/\S+/); if (m) ok(m[0]); }); }));
await once(ws, 'open');
let id = 0, session; const wait = new Map();
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const [ok, no] = wait.get(m.id); wait.delete(m.id); m.error ? no(new Error(m.error.message)) : ok(m.result); } else if (m.method === 'Runtime.exceptionThrown') console.error('PAGE ERROR', m.params.exceptionDetails.exception?.description); };
const cdp = (method, params = {}) => new Promise((ok, no) => { wait.set(++id, [ok, no]); ws.send(JSON.stringify({ id, method, params, sessionId: session })); });
const run = async expression => { const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r.result.value; };
const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' });
session = (await cdp('Target.attachToTarget', { targetId, flatten: true })).sessionId;
await cdp('Page.enable'); await cdp('Runtime.enable');

// Inside the demo, time only moves when __step is called, so every video frame is exact however slow the capture is.
await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `if(top!==window){let t=0,q=[],n=0;const seen=new Map();
  performance.now=()=>t;window.requestAnimationFrame=f=>{q.push([++n,f]);return n};window.cancelAnimationFrame=i=>{q=q.filter(x=>x[0]!==i)};
  window.__step=ms=>{t+=ms;const now=q;q=[];now.forEach(x=>x[1](t));for(const a of document.getAnimations()){if(!seen.has(a)){seen.set(a,t);a.pause()}const c=t-seen.get(a);if(c>=a.effect.getComputedTiming().endTime)a.finish();else a.currentTime=c}}}` });

const shot = async (format, quality) => Buffer.from((await cdp('Page.captureScreenshot', { format, quality })).data, 'base64');
for (const kind of pick(['photos', 'fee', 'video'])) for (const format of pick(['feed', 'story'])) {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1080, height: format === 'story' ? 1920 : 1350, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url: `${base}/ad.html?kind=${kind}&format=${format}` });
  while (!await run(`document.readyState==='complete'&&location.search.includes('${kind}&format=${format}')`)) await new Promise(r => setTimeout(r, 100));
  await run('document.fonts.ready.then(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))).then(()=>1)');
  const name = join(out, `reclusia-${kind}-${format}`);
  if (kind !== 'video') { await writeFile(name + '.jpg', await shot('jpeg', 94)); console.log(name + '.jpg'); continue; }
  await run('ready_().then(()=>1)');
  const total = Math.round(await run('length_') * FPS);
  const ff = at ? null : spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-crf', '19', '-preset', 'slow', '-movflags', '+faststart', name + '.mp4'], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < total; i++) {
    await run(`frame_(${i / FPS}).then(()=>1)`);
    if (at) { if (at.some(s => Math.round(s * FPS) === i)) { const p = join(tmpdir(), `ad-${format}-${(i / FPS).toFixed(1)}.jpg`); await writeFile(p, await shot('jpeg', 80)); console.log(p); } continue; }
    if (i % 100 === 99) console.log(`${kind} ${format}: ${i + 1} of ${total} frames`);
    if (!ff.stdin.write(await shot('jpeg', 95))) await once(ff.stdin, 'drain');
  }
  if (ff) { ff.stdin.end(); const [code] = await once(ff, 'close'); if (code) throw new Error('ffmpeg failed'); console.log(name + '.mp4'); }
}
await cdp('Browser.close').catch(() => {}); server.close(); server.closeAllConnections(); process.exit(0);
