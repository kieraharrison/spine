// bookd server. No dependencies: Node's own http, sqlite and crypto.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COLLS, RuleError, emptyDb, act, addUser, view, settle, peekInvite } from './public/core.js';
import { seed, DEMO_PEOPLE } from './public/seed.js';
import { searchBooks, describe, findMatch } from './public/lookup.js';
import { deliver } from './deliver.js';

const kdf = promisify(scrypt);
const DEMO_PASSWORD = 'porchlight-demo'; // demo accounts only; they never exist outside BOOKD_DEMO=1
const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const SESSION_DAYS = 60;
const sha = (s) => createHash('sha256').update(s).digest('hex');
const send = (m) => { throw new RuleError(m); };

export async function createApp({ file = ':memory:', demo = false, env = {}, clock = Date.now, fetcher = fetch, enrich = true } = {}) {
  const sql = new DatabaseSync(file);
  sql.exec(`PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS docs(coll TEXT, id TEXT, json TEXT NOT NULL, PRIMARY KEY(coll,id));
    CREATE TABLE IF NOT EXISTS passwords(userId TEXT PRIMARY KEY, salt TEXT, hash TEXT);
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, userId TEXT, expires INTEGER);`);
  const q = {
    put: sql.prepare('INSERT INTO docs VALUES(?,?,?) ON CONFLICT(coll,id) DO UPDATE SET json=excluded.json'),
    del: sql.prepare('DELETE FROM docs WHERE coll=? AND id=?'),
    setPw: sql.prepare('INSERT OR REPLACE INTO passwords VALUES(?,?,?)'),
    getPw: sql.prepare('SELECT * FROM passwords WHERE userId=?'),
    addS: sql.prepare('INSERT INTO sessions VALUES(?,?,?)'),
    getS: sql.prepare('SELECT * FROM sessions WHERE hash=? AND expires>?'),
    delS: sql.prepare('DELETE FROM sessions WHERE hash=?'),
    oldS: sql.prepare('DELETE FROM sessions WHERE expires<=?'),
  };

  /* State lives in memory and every change is written through to SQLite. */
  let db = emptyDb();
  const saved = new Map();
  for (const r of sql.prepare('SELECT * FROM docs').all()) { if (db[r.coll]) db[r.coll][r.id] = JSON.parse(r.json); saved.set(`${r.coll}/${r.id}`, r.json); }
  function commit(next, extra) {
    const seen = new Set(), writes = [];
    for (const c of COLLS) for (const [id, o] of Object.entries(next[c])) {
      const k = `${c}/${id}`, j = JSON.stringify(o);
      seen.add(k);
      if (saved.get(k) !== j) writes.push([k, c, id, j]);
    }
    const gone = [...saved.keys()].filter((k) => !seen.has(k));
    if (writes.length || gone.length || extra) {
      sql.exec('BEGIN');
      try {
        writes.forEach(([, c, id, j]) => q.put.run(c, id, j));
        gone.forEach((k) => { const i = k.indexOf('/'); q.del.run(k.slice(0, i), k.slice(i + 1)); });
        extra?.();
        sql.exec('COMMIT');
      } catch (e) { sql.exec('ROLLBACK'); throw e; }
      writes.forEach(([k, , , j]) => saved.set(k, j));
      gone.forEach((k) => saved.delete(k));
    }
    db = next;
  }
  /** Run a change on a copy, so a refused action leaves nothing half-done. */
  function change(fn, extra) { const next = structuredClone(db); const out = fn(next); commit(next, extra && (() => extra(out))); return out; }
  const tick = () => { const next = structuredClone(db); if (settle(next, clock())) commit(next); };

  /* Passwords and sessions */
  const hash = async (pw, salt) => (await kdf(pw, salt, 64)).toString('hex');
  const newPw = async (pw) => { const salt = randomBytes(16).toString('hex'); return [salt, await hash(pw, salt)]; };
  const dummy = await newPw(randomBytes(8).toString('hex'));
  function startSession(res, userId, secure) {
    const token = randomBytes(32).toString('base64url');
    q.addS.run(sha(token), userId, clock() + SESSION_DAYS * 864e5);
    res.setHeader('Set-Cookie', `bookd=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure ? '; Secure' : ''}`);
  }
  const cookie = (req) => /(?:^|;\s*)bookd=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
  const who = (req) => { const t = cookie(req); const s = t && q.getS.get(sha(t), clock()); return s && db.users[s.userId] ? s.userId : null; };

  const hits = new Map();
  function limit(key, max, windowMs) {
    const now = clock(), h = (hits.get(key) || []).filter((t) => t > now - windowMs);
    if (h.length >= max) throw Object.assign(new RuleError('Too many tries. Wait a few minutes and try again.'), { status: 429 });
    h.push(now); hits.set(key, h);
  }

  if (demo && !Object.keys(db.users).length) {
    const next = seed(clock());
    const pws = await Promise.all(Object.keys(next.users).map(async (id) => [id, ...(await newPw(DEMO_PASSWORD))]));
    commit(next, () => pws.forEach((p) => q.setPw.run(...p)));
  }

  /* Fill in missing covers, one at a time, in the background */
  let filling = false;
  async function fillCovers() {
    if (!enrich || filling) return;
    filling = true;
    try {
      for (;;) {
        const b = Object.values(db.books).find((x) => x.coverId === undefined);
        if (!b) break;
        const m = await findMatch(b, fetcher);
        change((d) => { for (const x of Object.values(d.books)) if (x.key === b.key && x.coverId === undefined) { x.coverId = m?.coverId || null; x.olKey ||= m?.olKey || null; x.year ||= m?.year || null; x.pages ||= m?.pages || null; } });
        await new Promise((r) => setTimeout(r, 300));
      }
    } catch { /* Open Library is down or blocked: the drawn cover stays, and we try again later */ }
    filling = false;
  }

  const body = async (req) => {
    let s = '';
    for await (const c of req) { s += c; if (s.length > 1e5) throw Object.assign(new RuleError('That is too much text.'), { status: 413 }); }
    try { const j = JSON.parse(s || '{}'); return j && typeof j === 'object' ? j : {}; } catch { return send('That request was not readable.'); }
  };
  const state = (uid) => ({ app: 'bookd', demo: demo ? DEMO_PEOPLE : null, view: uid ? view(db, uid, clock()) : null });

  async function api(req, res, url) {
    const now = clock(), p = url.pathname;
    const ip = (env.TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',').pop().trim()) || req.socket.remoteAddress;
    const base = env.BASE_URL?.replace(/\/$/, '') || `http://${req.headers.host}`;
    const secure = base.startsWith('https:');
    if (req.method === 'POST') {
      // Only our own pages may post: blocks cross-site requests.
      const o = req.headers.origin;
      if (o && new URL(o).host !== req.headers.host && o !== new URL(base).origin) throw Object.assign(new RuleError('Open bookd directly and try again.'), { status: 403 });
      if (!/^application\/json/.test(req.headers['content-type'] || '')) throw Object.assign(new RuleError('That request was not readable.'), { status: 415 });
    }
    const uid = who(req);
    if (p === '/api/state') { tick(); return state(uid); }
    if (p === '/api/invite') return { invite: peekInvite(db, url.searchParams.get('token') || '') };
    if (p === '/api/signup' && req.method === 'POST') {
      limit(`up:${ip}`, 20, 36e5);
      const a = await body(req);
      if (typeof a.password !== 'string' || a.password.length < 8) send('Use a password with at least 8 characters.');
      if (a.password.length > 200) send('Use a shorter password.');
      const pw = await newPw(a.password);
      const user = change((d) => addUser(d, a, now), (u) => q.setPw.run(u.id, ...pw));
      startSession(res, user.id, secure);
      return state(user.id);
    }
    if (p === '/api/signin' && req.method === 'POST') {
      const a = await body(req);
      const name = String(a.username || '').trim().toLowerCase();
      limit(`in:${ip}`, 40, 9e5); limit(`in:${name}`, 10, 9e5);
      const user = Object.values(db.users).find((u) => u.username === name);
      const rec = user && q.getPw.get(user.id);
      const [salt, want] = rec ? [rec.salt, rec.hash] : dummy;
      const got = await hash(String(a.password || '').slice(0, 200), salt);
      if (!timingSafeEqual(Buffer.from(got), Buffer.from(want)) || !rec) throw Object.assign(new RuleError("That username and password don't match."), { status: 401 });
      hits.delete(`in:${name}`);
      startSession(res, user.id, secure);
      return state(user.id);
    }
    if (p === '/api/demo' && req.method === 'POST' && demo) {
      const a = await body(req);
      const user = DEMO_PEOPLE.some((d) => d[0] === a.username) && Object.values(db.users).find((u) => u.username === a.username);
      if (!user) send('Pick one of the sample people.');
      startSession(res, user.id, secure);
      return state(user.id);
    }
    if (p === '/api/signout' && req.method === 'POST') {
      const t = cookie(req); if (t) q.delS.run(sha(t));
      res.setHeader('Set-Cookie', 'bookd=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
      return state(null);
    }
    if (!uid) throw Object.assign(new RuleError('Sign in first.'), { status: 401 });
    if (p === '/api/do' && req.method === 'POST') {
      const a = await body(req);
      if (a.action === 'invite') limit(`inv:${uid}`, 20, 36e5);
      const result = change((d) => act(d, uid, a.action, a.args, now));
      if (result.inviteIds) {
        const sent = [];
        for (const id of result.inviteIds) {
          const i = db.invites[id]; if (!i || i.sent) continue;
          const c = i.chapterId && db.chapters[i.chapterId];
          if (await deliver(i, { inviter: db.users[uid].name, group: `${db.clubs[i.clubId].name}${c ? ` (${c.name})` : ''}`, link: `${base}/#join-${i.token}` }, env, fetcher)) sent.push(id);
        }
        if (sent.length) change((d) => sent.forEach((id) => { if (d.invites[id]) d.invites[id].sent = true; }));
      }
      fillCovers();
      return { ...state(uid), result };
    }
    if (p === '/api/search') {
      limit(`s:${uid}`, 60, 6e4);
      const term = (url.searchParams.get('q') || '').trim().slice(0, 120);
      if (term.length < 2) return { books: [] };
      try { return { books: await searchBooks(term, fetcher) }; } catch { throw Object.assign(new RuleError("Book search isn't answering. You can type the book in instead."), { status: 502 }); }
    }
    if (p === '/api/describe') { limit(`s:${uid}`, 60, 6e4); try { return { blurb: await describe(url.searchParams.get('key') || '', fetcher) }; } catch { return { blurb: '' }; } }
    throw Object.assign(new RuleError('Not found.'), { status: 404 });
  }

  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Frame-Options', 'DENY');
    try {
      const url = new URL(req.url, 'http://x');
      if (url.pathname.startsWith('/api/')) {
        res.setHeader('Cache-Control', 'no-store');
        const out = await api(req, res, url);
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify(out));
      }
      const file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)));
      if (!file.startsWith(PUBLIC + path.sep) || !TYPES[path.extname(file)]) throw Object.assign(new Error(), { code: 'ENOENT' });
      const data = await readFile(file);
      res.setHeader('Content-Type', TYPES[path.extname(file)]);
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: https://covers.openlibrary.org https://archive.org https://*.archive.org; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
      res.end(data);
    } catch (e) {
      const rule = e instanceof RuleError;
      res.statusCode = rule ? e.status || 400 : ['ENOENT', 'EISDIR'].includes(e.code) || e instanceof URIError ? 404 : 500;
      if (res.statusCode === 500) console.error(e);
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ error: rule ? e.message : res.statusCode === 404 ? 'Not found.' : 'Something broke on our side. Try again.' }));
    }
  });
  const timer = setInterval(() => { tick(); q.oldS.run(clock()); for (const [k, h] of hits) if (h.at(-1) < clock() - 36e5) hits.delete(k); fillCovers(); }, 15000);
  server.on('close', () => { clearInterval(timer); });
  fillCovers();
  return { server, tick, get db() { return db; } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  const { server } = await createApp({ file: process.env.BOOKD_DB || 'bookd.db', demo: process.env.BOOKD_DEMO === '1', env: process.env });
  server.listen(port, () => console.log(`bookd is running at http://localhost:${port}`));
}
