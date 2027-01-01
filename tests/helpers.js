import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { createApi } from '../server/api.js';

export const env = { BOOKING_SECRET: 'test-secret-test-secret-test-secret', RESEND_API_KEY: 'test', BOOKING_FROM: 'Reclusia <bookings@example.com>', RECLUSIA_DEMO_HOST_EMAIL: 'host@example.com', PUBLIC_ORIGIN: 'https://site.example' };

export async function setup(over = {}) {
  const db = new PGlite();
  await db.exec(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  const sent = [], mail = { up: true };
  const fetch = async (url, init) => {
    if (!mail.up) return new Response('down', { status: 500 });
    sent.push({ url, key: init.headers['Idempotency-Key'], ...JSON.parse(init.body) });
    return Response.json({ id: 'x' });
  };
  const logs = [];
  const query = async (t, p) => (await db.query(t, p)).rows;
  const api = createApi({ query, env: { ...env, ...over }, fetch, now: () => new Date('2027-03-01T18:00:00Z'), log: m => logs.push(m) });
  const post = (fn, body, ip = '1.1.1.1') => api[fn](new Request('https://site.example/api', { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': ip }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
  const json = async (fn, body, ip) => { const r = await post(fn, body, ip); return { status: r.status, ...(await r.json()) }; };
  const busy = async () => (await (await api.availability(new Request('https://site.example/api?site=reclusia-demo'))).json()).busy;
  const token = i => decodeURIComponent(sent[i].text.match(/#(\S+)/)[1]);
  return { db, sent, mail, logs, json, busy, token, api };
}
export const good = { site: 'reclusia-demo', unit: 'hermit', arrival: '2027-03-09', departure: '2027-03-12', guests: 2, name: 'Ann Lee', email: 'ann@example.com', phone: '(555) 010-0199', note: 'Bringing a dog' };
