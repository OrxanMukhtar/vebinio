const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const day = s => new Date(s + 'T00:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

export function hostEmail(site, r, link) {
  const unit = site.units[r.unit]?.name ?? r.unit;
  const rows = [['Cabin', unit], ['Arrival', day(r.arrival)], ['Departure', day(r.departure)], ['Guests', r.guests], ['Total before tax', '$' + r.total.toLocaleString('en-US')], ['Name', r.name], ['Phone', r.phone], ['Email', r.email], ['Note', r.note || 'None']];
  const intro = `New booking request for ${site.name}.`, next = 'Open your private link to accept or decline. Accepting blocks these dates. Your guest is not told automatically, so please reply to them.';
  return {
    subject: `Booking request: ${unit}, ${day(r.arrival)}, ${r.name}`.replace(/\s+/g, ' '),
    text: `${intro}\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${next}\n${link}\n\nDo not forward this email: anyone with the link can answer the request.`,
    html: `<div style="font:16px/1.5 system-ui,sans-serif;color:#14292a;max-width:520px"><p>${esc(intro)}</p><table cellpadding="6" style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="color:#475a58;vertical-align:top">${esc(k)}</td><td style="white-space:pre-wrap"><b>${esc(v)}</b></td></tr>`).join('')}</table><p>${esc(next)}</p><p><a href="${esc(link)}" style="display:inline-block;background:#ea2e00;color:#ffffff;padding:14px 24px;border-radius:8px;font-size:19px;font-weight:700;text-decoration:none">Answer this request</a></p><p style="color:#475a58;font-size:14px">Do not forward this email: anyone with the link can answer the request.</p></div>`,
  };
}

export function inquiryEmail(r) {
  const rows = [['Name', r.name], ['Email', r.email], ['Listing', r.listing || 'None'], ['Message', r.message || 'None'], ['Ad', r.source]];
  return {
    subject: `Reclusia inquiry from ${r.name}`.replace(/\s+/g, ' '),
    text: `New message from the sales page.\n\n${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\nReply to this email to answer them.`,
    html: `<div style="font:16px/1.5 system-ui,sans-serif;max-width:520px"><p>New message from the sales page.</p>${rows.map(([k, v]) => `<p style="white-space:pre-wrap"><b>${esc(k)}:</b> ${esc(v)}</p>`).join('')}<p>Reply to this email to answer them.</p></div>`,
  };
}

export async function sendEmail({ env, fetch }, { id, to, replyTo, ...content }) {
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `booking-${id}` },
    body: JSON.stringify({ from: env.BOOKING_FROM, to: [to], reply_to: replyTo, ...content }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`email provider answered ${res.status}`);
}
