// Local copy of the live setup: in-memory database, and emails are kept at /__outbox instead of being sent.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { createApi } from '../server/api.js';
import { createLeads } from '../server/leads.js';

// --no-accounts runs the site as it is before Neon and Resend are set up.
const off = process.argv.includes('--no-accounts');
const port = off ? 4174 : 4173, origin = `http://localhost:${port}`, root = fileURLToPath(new URL('../public/', import.meta.url));
const db = new PGlite(), outbox = [];
await db.exec(await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8'));
const deps = {
  query: async (t, p) => (await db.query(t, p)).rows,
  env: off ? {} : { BOOKING_SECRET: 'local-only', RESEND_API_KEY: 'local-only', BOOKING_FROM: 'dev@localhost', RECLUSIA_DEMO_HOST_EMAIL: 'host@localhost', PUBLIC_ORIGIN: origin, INQUIRY_EMAIL: 'owner@localhost', DATABASE_URL: 'local' },
  fetch: async (_, init) => { outbox.push(JSON.parse(init.body)); return Response.json({}); },
};
const api = createApi(deps), leads = createLeads(deps);
const routes = { 'GET /api/booking-requests': api.availability, 'POST /api/booking-requests': api.create, 'POST /api/booking-decision': api.decision, 'GET /api/inquiries': leads.status, 'POST /api/inquiries': leads.create, 'POST /api/events': leads.event, 'GET /__events': async () => Response.json((await db.query('select * from page_events')).rows), 'GET /__outbox': () => Response.json(outbox) };
const types = { '.html': 'text/html; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

createServer(async (req, res) => {
  const url = new URL(req.url, origin), handler = routes[`${req.method} ${url.pathname}`];
  try {
    if (handler) {
      const chunks = []; for await (const c of req) chunks.push(c);
      const r = await handler(new Request(url, { method: req.method, headers: { 'x-real-ip': 'local' }, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }));
      res.writeHead(r.status, Object.fromEntries(r.headers)); return res.end(await r.text());
    }
    let file = normalize(join(root, decodeURIComponent(url.pathname)));
    if (!file.startsWith(normalize(root))) throw new Error('outside');
    if (!extname(file)) file = join(file, 'index.html');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' }); res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, 'localhost', () => console.log(`${origin}/us/demo/`));
