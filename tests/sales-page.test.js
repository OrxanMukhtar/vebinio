import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../public/us/index.html', import.meta.url), 'utf8');
const end = html.slice(html.indexOf('<section class="end"'));
test('visitors can reach us by email, WhatsApp or Instagram, and the address can be read', () => {
  assert.match(end, /href="mailto:mukhtarli@qonaq\.im\?subject=[^"]+">Email mukhtarli@qonaq\.im</);
  assert.match(end, /href="https:\/\/wa\.me\/Mukhtarli"/);
  assert.match(end, /href="https:\/\/ig\.me\/m\/vebinio"/);
});
test('the top button leads to those choices, and each of them is counted', () => {
  assert.match(html, /href="\/us\/#contact"[^>]*>Message us</);
  assert.match(html, /<section class="end" id="contact"/);
  assert.match(html, /querySelectorAll\('\.reach a'\)/);
});
