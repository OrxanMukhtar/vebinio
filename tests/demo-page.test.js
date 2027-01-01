import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sites } from '../server/sites.js';

const html = readFileSync(new URL('../public/us/demo/index.html', import.meta.url), 'utf8');
test('cabins, sizes and prices shown in the demo match what the server charges', () => {
  const shown = [...html.matchAll(/\{id:'(\w+)',n:'([^']+)',g:(\d+),p:(\d+)/g)].map(m => [m[1], { name: m[2], guests: +m[3], price: +m[4] }]);
  const real = Object.entries(sites['reclusia-demo'].units).map(([id, { name, guests, price }]) => [id, { name, guests, price }]);
  assert.deepEqual(shown, real);
  assert.match(html, new RegExp(`CLEAN=${sites['reclusia-demo'].cleaning}\\b`));
});
test('the demo says it is a made-up place and where details go', () => {
  assert.match(html, /Reclusia is a made-up place/);
  assert.match(html, /Your details go to Vebinio/);
  assert.match(html, /Nothing you type here is sent or saved/);
});
