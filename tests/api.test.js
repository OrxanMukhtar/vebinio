import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, good } from './helpers.js';

test('a request is stored and emailed to the host', async () => {
  const s = await setup(), r = await s.json('create', good);
  assert.equal(r.status, 201); assert.equal(r.total, 652);
  const [row] = (await s.db.query('select *, arrival::text as a from booking_requests')).rows;
  assert.equal(row.a, '2027-03-09'); assert.equal(row.status, 'pending'); assert.ok(row.notified_at);
  assert.doesNotMatch(row.ip_hash, /1\.1\.1\.1/);
  assert.equal(s.sent.length, 1);
  assert.deepEqual(s.sent[0].to, ['host@example.com']); assert.equal(s.sent[0].reply_to, 'ann@example.com');
  for (const x of ['The Hermit', 'Mar 9', 'Mar 12', '$652', '(555) 010-0199', 'Bringing a dog', 'https://site.example/us/request/#']) assert.ok(s.sent[0].text.includes(x), x);
});
test('guest text is escaped in the email', async () => {
  const s = await setup(); await s.json('create', { ...good, name: '<img src=x>\nBcc: a@b.co' });
  assert.ok(!s.sent[0].html.includes('<img')); assert.ok(!/[\r\n]/.test(s.sent[0].subject));
});
test('a failed email does not lose the request, and the next request sends it', async () => {
  const s = await setup(); s.mail.up = false;
  assert.equal((await s.json('create', good)).status, 201);
  assert.equal(s.sent.length, 0); assert.equal(s.logs.length, 1); assert.ok(!s.logs[0].includes('ann@example.com'));
  s.mail.up = true; await s.json('create', { ...good, unit: 'ridge' });
  assert.equal(s.sent.length, 2);
});
test('bad input is refused and not stored', async () => {
  const s = await setup();
  assert.equal((await s.json('create', { ...good, guests: 9 })).status, 400);
  assert.equal((await s.json('create', { ...good, site: 'constructor' })).status, 404);
  assert.equal((await s.json('create', '{oops')).status, 400);
  assert.equal((await s.json('create', 'null')).status, 400);
  assert.equal((await s.json('create', { ...good, note: 'x'.repeat(20000) })).status, 413);
  assert.equal((await s.db.query('select 1 from booking_requests')).rows.length, 0);
});
test('the hidden field quietly drops bots', async () => {
  const s = await setup(); assert.equal((await s.json('create', { ...good, website: 'http://spam' })).status, 201);
  assert.equal(s.sent.length, 0); assert.equal((await s.db.query('select 1 from booking_requests')).rows.length, 0);
});
test('the sixth request in an hour from one address is refused', async () => {
  const s = await setup();
  for (let i = 0; i < 5; i++) assert.equal((await s.json('create', good)).status, 201);
  assert.equal((await s.json('create', good)).status, 429);
  assert.equal((await s.json('create', good, '2.2.2.2')).status, 201);
});
test('accepting blocks the nights but leaves the departure day open', async () => {
  const s = await setup(); await s.json('create', good);
  assert.ok(!(await s.busy()).hermit.includes('2027-03-09'));
  assert.equal((await s.json('decision', { token: s.token(0), action: 'accept' })).request.status, 'accepted');
  const b = (await s.busy()).hermit;
  assert.ok(b.includes('2027-03-09') && b.includes('2027-03-11') && !b.includes('2027-03-12'));
  assert.equal((await s.json('create', { ...good, arrival: '2027-03-11', departure: '2027-03-13' })).status, 409);
  assert.equal((await s.json('create', { ...good, arrival: '2027-03-12', departure: '2027-03-14' })).status, 201);
});
test('sample booked days are refused too', async () => {
  const s = await setup(); assert.ok((await s.busy()).hermit.includes('2027-03-05'));
  assert.equal((await s.json('create', { ...good, arrival: '2027-03-04', departure: '2027-03-06' })).status, 409);
});
test('of two overlapping requests only one can be accepted', async () => {
  const s = await setup(); await s.json('create', good); await s.json('create', { ...good, arrival: '2027-03-11', departure: '2027-03-14' });
  const r = await Promise.all([0, 1].map(i => s.json('decision', { token: s.token(i), action: 'accept' })));
  assert.deepEqual(r.map(x => x.status).sort(), [200, 409]);
  const rows = (await s.db.query('select status from booking_requests order by status')).rows.map(x => x.status);
  assert.deepEqual(rows, ['accepted', 'pending']);
});
test('viewing changes nothing and shows the guest contact', async () => {
  const s = await setup(); await s.json('create', good);
  const r = await s.json('decision', { token: s.token(0), action: 'view' });
  assert.equal(r.request.status, 'pending'); assert.equal(r.request.phone, good.phone); assert.equal(r.request.unitName, 'The Hermit');
  assert.equal(r.request.ip_hash, undefined);
});
test('cancelling an accepted request frees the nights', async () => {
  const s = await setup(); await s.json('create', good); const token = s.token(0);
  await s.json('decision', { token, action: 'accept' });
  assert.equal((await s.json('decision', { token, action: 'decline' })).request.status, 'declined');
  assert.ok(!(await s.busy()).hermit.includes('2027-03-09'));
});
test('pressing accept twice is harmless', async () => {
  const s = await setup(); await s.json('create', good); const d = { token: s.token(0), action: 'accept' };
  await s.json('decision', d); const r = await s.json('decision', d);
  assert.equal(r.status, 200); assert.equal(r.request.status, 'accepted');
});
test('a changed or missing token is refused', async () => {
  const s = await setup(); await s.json('create', good); const t = s.token(0);
  for (const token of [t.slice(0, -2) + 'zz', t.split('.')[0], '', null, 'a.b'])
    assert.equal((await s.json('decision', { token, action: 'accept' })).status, 404);
  assert.equal((await s.json('decision', { token: t, action: 'explode' })).status, 400);
});
test('missing setup gives a clear 503 and stores nothing', async () => {
  for (const k of ['BOOKING_SECRET', 'RESEND_API_KEY', 'RECLUSIA_DEMO_HOST_EMAIL', 'BOOKING_FROM']) {
    const s = await setup({ [k]: '' });
    assert.equal((await s.json('create', good)).status, 503, k);
    assert.ok(s.logs[0].includes(k)); assert.equal((await s.db.query('select 1 from booking_requests')).rows.length, 0);
  }
});
test('without the accounts set up, the demo still gets its sample calendar and is told not to send', async () => {
  const get = async s => { const r = await s.api.availability(new Request('https://site.example/api?site=reclusia-demo')); return { status: r.status, ...(await r.json()) }; };
  const off = await get(await setup({ RESEND_API_KEY: '' })), on = await get(await setup());
  assert.equal(off.status, 200); assert.equal(off.live, false); assert.ok(off.busy.hermit.includes('2027-03-05'));
  assert.equal(on.live, true); assert.deepEqual(off.busy, on.busy);
});
