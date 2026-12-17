import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const { rewrites } = JSON.parse(readFileSync('vercel.json', 'utf8'));
const frontend = rewrites.find(rule => rule.destination === '/index.html');
const match = new RegExp('^' + frontend.source + '$');
for (const path of ['/', '/login', '/bookings/new', '/bookings/demo/edit', '/public-bill/demo', '/accounts', '/settings']) {
  assert.ok(match.test(path), 'Missing app fallback for ' + path);
}
const assets = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name !== 'index.html')
  .map(entry => entry.parentPath.slice(4).replaceAll('\\','/') + '/' + entry.name);
for (const path of [...assets, '/.well-known/assetlinks.json']) {
  assert.ok(!match.test(path), 'App fallback intercepts ' + path);
}
for (const required of ['/sw.js','/manifest.webmanifest','/notifications.js']) assert.ok(assets.includes(required));
console.log('Deep link and static route checks passed for ' + assets.length + ' files');
