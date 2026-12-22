import test from 'node:test';
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import { createApp } from '../server.js';

// Same shape as a live Open Library answer for "rebecca daphne du maurier", captured 2026-12-21.
const OL = { docs: [{ author_name: ['Daphne du Maurier'], cover_i: 8238729, first_publish_year: 1938, key: '/works/OL36633W', number_of_pages_median: 386, title: 'Rebecca' }] };
const calls = [];
const fetcher = async (url, o) => { calls.push([String(url), o]); return { ok: true, status: 200, json: async () => (String(url).includes('/works/') ? { description: { value: 'A bride. A house.\n----\nsource' } } : String(url).includes('/search.json') ? OL : {}) }; };
async function up(opts = {}) {
  const app = await createApp({ enrich: false, fetcher, ...opts });
  await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const client = () => { let jar = ''; return async (p, data, headers = {}) => {
    const r = await fetch(base + p, data ? { method: 'POST', headers: { 'Content-Type': 'application/json', cookie: jar, ...headers }, body: JSON.stringify(data) } : { headers: { cookie: jar } });
    const c = r.headers.get('set-cookie'); if (c) { jar = c.split(';')[0]; client.last = c; }
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
  }; };
  return { app, base, client, down: () => new Promise((r) => { app.server.closeAllConnections(); app.server.close(r); }) };
}
const pw = 'test-only-value-1';

test('accounts, sessions and shared state', async () => {
  const s = await up(), a = s.client(), b = s.client();
  assert.equal((await a('/api/do', { action: 'createClub', args: {} })).status, 401);
  assert.match((await a('/api/signup', { username: 'ann', name: 'Ann', password: 'short' })).error, /8 characters/);
  await a('/api/signup', { username: 'ann', name: 'Ann', password: pw });
  assert.match(s.client.last, /HttpOnly; SameSite=Lax/);
  assert.match((await b('/api/signup', { username: 'ANN', name: 'X', password: pw })).error, /taken/);
  await b('/api/signup', { username: 'bob', name: 'Bob', password: pw });
  const { result } = await a('/api/do', { action: 'createClub', args: { name: 'C', chapterName: 'Ch', open: true } });
  assert.equal((await b('/api/state')).view.discover.length, 1, 'Bob sees what Ann made');
  await b('/api/do', { action: 'join', args: { chapterId: result.chapterId } });
  assert.equal((await a('/api/state')).view.chapters[0].members.length, 2);
  await b('/api/signout', {}); assert.equal((await b('/api/state')).view, null);
  assert.equal((await b('/api/signin', { username: 'bob', password: 'wrong-wrong' })).status, 401);
  assert.equal((await b('/api/signin', { username: 'bob', password: pw })).view.me.name, 'Bob');
  for (let i = 0; i < 10; i++) await b('/api/signin', { username: 'zed', password: 'nope-nope' });
  assert.equal((await b('/api/signin', { username: 'zed', password: 'nope-nope' })).status, 429);
  await s.down();
});
test('cross-site posts, odd actions and path tricks are refused', async () => {
  const s = await up(), a = s.client(); await a('/api/signup', { username: 'ann', name: 'Ann', password: pw });
  assert.equal((await a('/api/do', { action: 'x' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await a('/api/do', { action: 'constructor' })).status, 400);
  assert.equal((await a('/api/do', { action: 'join', args: { chapterId: '__proto__' } })).status, 400);
  for (const p of ['/..%2fserver.js', '/%2e%2e/server.js', '/../package.json']) assert.equal((await fetch(s.base + p)).status, 404);
  assert.equal((await a('/api/demo', { username: 'june' })).status, 404, 'no demo door outside demo mode');
  await s.down();
});
test('data and closed votes survive a restart', async () => {
  const file = `/tmp/bookd-${process.pid}.db`; let t = Date.now();
  let s = await up({ file, clock: () => t }), a = s.client();
  await a('/api/signup', { username: 'ann', name: 'Ann', password: pw });
  const { result } = await a('/api/do', { action: 'createClub', args: { name: 'C', chapterName: 'Ch' } });
  const bk = (x) => ({ title: x, author: 'Z', blurb: 'b' });
  const p = await a('/api/do', { action: 'startPoll', args: { chapterId: result.chapterId, closesAt: t + 36e5, options: [bk('One'), bk('Two')] } });
  await a('/api/do', { action: 'vote', args: { pollId: p.result.pollId, picks: [p.view.chapters[0].polls[0].options[1].id] } });
  await s.down(); t += 2 * 36e5;
  s = await up({ file, clock: () => t }); a = s.client();
  assert.equal((await a('/api/signin', { username: 'ann', password: pw })).view.chapters[0].polls.length, 1);
  assert.equal((await a('/api/state')).view.chapters[0].now.book.title, 'Two');
  await s.down(); for (const x of ['', '-wal', '-shm']) rmSync(file + x, { force: true });
});
test('book search, descriptions and automatic covers', async () => {
  const s = await up({ enrich: true }), a = s.client(); await a('/api/signup', { username: 'ann', name: 'Ann', password: pw });
  assert.deepEqual((await a('/api/search?q=rebecca')).books[0], { title: 'Rebecca', author: 'Daphne du Maurier', year: 1938, pages: 386, coverId: 8238729, olKey: '/works/OL36633W', blurb: '' });
  assert.equal((await a('/api/describe?key=/works/OL36633W')).blurb, 'A bride. A house.');
  const { result } = await a('/api/do', { action: 'createClub', args: { name: 'C', chapterName: 'Ch' } });
  await a('/api/do', { action: 'nominate', args: { chapterId: result.chapterId, book: { title: 'Rebecca', author: 'du Maurier' } } });
  await new Promise((r) => setTimeout(r, 200));
  const b = (await a('/api/state')).view.chapters[0].ideas[0].book;
  assert.equal(b.coverId, 8238729); assert.equal(b.pages, 386);
  await s.down();
});
test('invites send through email and text services when set up', async () => {
  const env = { BASE_URL: 'https://bookd.test', RESEND_API_KEY: 'k', MAIL_FROM: 'hi@bookd.test', TWILIO_SID: 'S', TWILIO_TOKEN: 'T', TWILIO_FROM: '+1' };
  const s = await up({ env }), a = s.client(); await a('/api/signup', { username: 'ann', name: 'Ann', password: pw });
  const { result } = await a('/api/do', { action: 'createClub', args: { name: 'C', chapterName: 'Ch' } });
  const clubId = (await a('/api/state')).view.chapters[0].club.id; calls.length = 0;
  const r = await a('/api/do', { action: 'invite', args: { clubId, chapterId: result.chapterId, to: 'd@example.com\n4165550134' } });
  assert.deepEqual(calls.map((c) => new URL(c[0]).host), ['api.resend.com', 'api.twilio.com']);
  assert.match(calls[0][1].body, /https:\/\/bookd\.test\/#join-/);
  assert.ok(r.view.chapters[0].invites.every((i) => i.sent));
  await s.down();
});
