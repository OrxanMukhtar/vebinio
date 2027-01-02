import { randomUUID } from 'node:crypto';
import { fail, json, readBody } from './api.js';
import { inquiryEmail, sendEmail } from './email.js';
import { keyed } from './token.js';

const PER_HOUR = 5, SOURCES = ['yours', 'photos', 'fee'], EVENTS = ['view', 'demo', 'contact'];
const NEEDS = ['DATABASE_URL', 'BOOKING_SECRET', 'RESEND_API_KEY', 'BOOKING_FROM', 'INQUIRY_EMAIL'];
const from = s => (SOURCES.includes(s) ? s : 'other');

function validate(b) {
  const text = k => (typeof b[k] === 'string' ? b[k].trim() : ''), errors = {};
  const v = { name: text('name'), email: text('email'), listing: text('listing'), message: text('message') };
  if (!v.name || v.name.length > 100) errors.name = 'Please enter your name.';
  if (v.email.length > 200 || !/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(v.email)) errors.email = 'Please enter a valid email address.';
  if (v.listing.length > 500) errors.listing = 'Please use a shorter link.';
  if (v.message.length > 2000) errors.message = 'Please keep your message under 2,000 characters.';
  return Object.keys(errors).length ? { errors } : { value: v };
}

// Messages from the sales page, and anonymous daily counts of what visitors of each ad do.
export function createLeads({ query, env, fetch = globalThis.fetch, log = console.error }) {
  const live = () => NEEDS.every(n => env[n]);

  // Sends every unsent inquiry, so one email outage heals itself.
  async function notify() {
    const unsent = await query('select id::text, name, email, listing, message, source from inquiries where notified_at is null order by created_at desc limit 5');
    for (const r of unsent) {
      try {
        await sendEmail({ env, fetch }, { id: r.id, to: env.INQUIRY_EMAIL, replyTo: r.email, ...inquiryEmail(r) });
        await query('update inquiries set notified_at = now() where id = $1', [r.id]);
      } catch (e) { log(`Inquiry ${r.id} is saved but the email failed: ${e.message}`); }
    }
  }

  async function create(request) {
    const { body, bad } = await readBody(request);
    if (bad) return bad;
    if (body.website) return json({ ok: true }, 201);
    const { errors, value: v } = validate(body);
    if (errors) return fail(400, Object.values(errors)[0], { fields: errors });
    if (!live()) return fail(503, 'This form is not available right now. Please message us on Instagram.');
    const ip = keyed(env.BOOKING_SECRET, 'ip', request.headers.get('x-real-ip') ?? 'unknown');
    const [{ n }] = await query("select count(*)::int as n from inquiries where ip_hash = $1 and created_at > now() - interval '1 hour'", [ip]);
    if (n >= PER_HOUR) return fail(429, 'Too many messages. Please try again in an hour.');
    await query('insert into inquiries (id, name, email, listing, message, source, ip_hash) values ($1, $2, $3, $4, $5, $6, $7)',
      [randomUUID(), v.name, v.email, v.listing, v.message, from(body.source), ip]);
    try { await notify(); } catch (e) { log(`Could not check for unsent inquiries: ${e.message}`); }
    return json({ ok: true }, 201);
  }

  async function event(request) {
    const { body, bad } = await readBody(request);
    if (bad) return bad;
    if (!EVENTS.includes(body.event)) return fail(400, 'Unknown event.');
    // A missed count is only logged: the visitor's page must not show an error for it.
    if (env.DATABASE_URL) try { await query(
      'insert into page_events (day, event, source, n) values (current_date, $1, $2, 1) on conflict (day, event, source) do update set n = page_events.n + 1', [body.event, from(body.source)]); } catch (e) { log(`Could not count an event: ${e.code ?? ''} ${e.message}`); }
    return new Response(null, { status: 204 });
  }

  const safe = fn => async request => {
    try { return await fn(request); } catch (e) {
      log(`Inquiry error: ${e.code ?? ''} ${e.message}`);
      return fail(500, 'Something went wrong on our side. Please try again.');
    }
  };
  return { create: safe(create), event: safe(event), status: async () => json({ live: live() }) };
}
