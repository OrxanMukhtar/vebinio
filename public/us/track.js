// Remembers which ad brought the visitor and adds one to that day's totals. Nothing personal is sent.
const store = { get: k => { try { return sessionStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { sessionStorage.setItem(k, v); } catch {} } };
const ad = new URLSearchParams(location.search).get('utm_content');
if (ad) store.set('ad', ad);
export const source = () => ad || store.get('ad') || 'other';
/** Counts an event once per visit. */
export function count(event) {
  if (store.get('sent-' + event)) return;
  store.set('sent-' + event, '1');
  fetch('/api/events', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ event, source: source() }) }).catch(() => {});
}
