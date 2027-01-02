import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { createLeads } from '../server/leads.js';

const env = { BOOKING_SECRET: 'test-secret', RESEND_API_KEY: 'test', BOOKING_FROM: 'Vebinio <hello@example.com>', INQUIRY_EMAIL: 'owner@example.com', DATABASE_URL: 'test' };
const good = { name: 'Ann Lee', email: 'ann@example.com', listing: 'https://example.com/cabin', message: 'Two cabins', source: 'fee' };
async function setup(over = {}) {
  const db = new PGlite(), sent = [], mail = { up: true }, logs = [];
  await db.exec(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
  const leads = createLeads({
    query: async (t, p) => (await db.query(t, p)).rows, env: { ...env, ...over }, log: m => logs.push(m),
    fetch: async (_, init) => { if (!mail.up) return new Response('', { status: 500 }); sent.push({ key: init.headers['Idempotency-Key'], ...JSON.parse(init.body) }); return Response.json({}); },
  });
  const post = async (fn, body, ip = '1.1.1.1') => leads[fn](new Request('https://site.example/api', { method: 'POST', headers: { 'x-real-ip': ip }, body: JSON.stringify(body) }));
  const rows = async t => (await db.query(`select * from ${t}`)).rows;
  return { db, sent, mail, logs, leads, post, rows };
}

test('an inquiry is stored with its ad and emailed to the owner', async () => {
  const s = await setup(); assert.equal((await s.post('create', good)).status, 201);
  const [r] = await s.rows('inquiries');
  assert.equal(r.source, 'fee'); assert.ok(r.notified_at); assert.ok(!r.ip_hash.includes('1.1.1.1'));
  assert.deepEqual(s.sent[0].to, ['owner@example.com']); assert.equal(s.sent[0].reply_to, 'ann@example.com');
  for (const x of ['Ann Lee', 'https://example.com/cabin', 'Two cabins', 'fee']) assert.ok(s.sent[0].text.includes(x), x);
});
test('visitor text is escaped and cannot break the subject', async () => {
  const s = await setup(); await s.post('create', { ...good, name: '<img src=x>\nBcc: a@b.co' });
  assert.ok(!s.sent[0].html.includes('<img')); assert.ok(!/[\r\n]/.test(s.sent[0].subject));
});
test('bad input is refused and bots are dropped without storing', async () => {
  const s = await setup();
  assert.equal((await s.post('create', { ...good, email: 'nope' })).status, 400);
  assert.equal((await s.post('create', { ...good, name: ' ' })).status, 400);
  assert.equal((await s.post('create', { ...good, message: 'x'.repeat(2001) })).status, 400);
  assert.equal((await s.post('create', { ...good, website: 'spam' })).status, 201);
  assert.equal((await s.rows('inquiries')).length, 0); assert.equal(s.sent.length, 0);
});
test('a failed email keeps the inquiry and the next one sends both', async () => {
  const s = await setup(); s.mail.up = false; assert.equal((await s.post('create', good)).status, 201);
  assert.ok(!s.logs.join().includes('ann@example.com'));
  s.mail.up = true; await s.post('create', good); assert.equal(s.sent.length, 2);
  assert.notEqual(s.sent[0].key, s.sent[1].key);
});
test('the sixth inquiry in an hour from one address is refused', async () => {
  const s = await setup(); for (let i = 0; i < 5; i++) assert.equal((await s.post('create', good)).status, 201);
  assert.equal((await s.post('create', good)).status, 429); assert.equal((await s.post('create', good, '2.2.2.2')).status, 201);
});
test('the form is only offered once every account is set up', async () => {
  assert.deepEqual(await (await (await setup()).leads.status()).json(), { live: true });
  const s = await setup({ INQUIRY_EMAIL: '' });
  assert.deepEqual(await (await s.leads.status()).json(), { live: false });
  assert.equal((await s.post('create', good)).status, 503);
});
test('events are counted per day, event and ad, with nothing about the visitor', async () => {
  const s = await setup();
  for (const source of ['fee', 'fee', 'photos']) assert.equal((await s.post('event', { event: 'demo', source })).status, 204);
  await s.post('event', { event: 'view', source: 'whatever' });
  const r = await s.rows('page_events');
  assert.deepEqual(r.map(x => [x.event, x.source, x.n]).sort(), [['demo', 'fee', 2], ['demo', 'photos', 1], ['view', 'other', 1]]);
  assert.deepEqual(Object.keys(r[0]).sort(), ['day', 'event', 'n', 'source']);
  assert.equal((await s.post('event', { event: 'hack' })).status, 400);
});
test('without a database events are ignored quietly', async () => {
  const s = await setup({ DATABASE_URL: '' }); assert.equal((await s.post('event', { event: 'view' })).status, 204);
  assert.equal((await s.rows('page_events')).length, 0);
});
test('a broken database does not turn a page visit into an error', async () => {
  const s = await setup(); await s.db.exec('drop table page_events');
  assert.equal((await s.post('event', { event: 'view' })).status, 204); assert.equal(s.logs.length, 1);
});
