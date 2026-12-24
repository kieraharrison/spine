// Talks to the bookd server. When there isn't one, runs the same rules in this browser.
import { act, addUser, view, settle, peekInvite, RuleError } from './core.js';
import { seed, DEMO_PEOPLE, CATALOGUE } from './seed.js';
import { searchBooks, describe, findMatch } from './lookup.js';

const KEY = 'bookd-preview-2';

function remote(first) {
  const call = async (path, data) => {
    let r;
    try { r = await fetch(path, data && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }); } catch { throw new RuleError("Can't reach bookd. Check your connection and try again."); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new RuleError(j.error || 'Something went wrong. Try again.'), { status: r.status });
    return j;
  };
  return {
    preview: false, demo: first.demo, first: first.view,
    refresh: async () => (await call('api/state')).view,
    signIn: async (username, password) => (await call('api/signin', { username, password })).view,
    signUp: async (a) => (await call('api/signup', a)).view,
    demoIn: async (username) => (await call('api/demo', { username })).view,
    signOut: () => call('api/signout', {}),
    act: async (action, args) => { const j = await call('api/do', { action, args }); return { view: j.view, result: j.result }; },
    invite: async (t) => (await call(`api/invite?token=${encodeURIComponent(t)}`)).invite,
    search: async (q) => ({ books: (await call(`api/search?q=${encodeURIComponent(q)}`)).books }),
    describe: async (k) => (await call(`api/describe?key=${encodeURIComponent(k)}`)).blurb,
  };
}

function local() {
  let mem = null, offline = false;
  try { mem = JSON.parse(localStorage.getItem(KEY)); } catch { /* storage may be blocked */ }
  if (!mem?.db?.users) mem = { db: seed(), uid: null };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { /* keep going in memory */ } };
  const snap = () => (mem.uid ? view(mem.db, mem.uid, Date.now()) : null);
  const change = (fn) => { const next = structuredClone(mem.db); const out = fn(next); mem.db = next; save(); return out; };
  const sync = () => { if (settle(mem.db, Date.now())) save(); };
  async function covers() {
    for (const b of Object.values(mem.db.books)) {
      if (offline || b.coverId !== undefined) continue;
      try { const m = await findMatch(b); const x = mem.db.books[b.id]; if (x) { x.coverId ??= m?.coverId || null; x.olKey ||= m?.olKey || null; } save(); } catch { offline = true; }
    }
  }
  sync(); covers();
  return {
    preview: true, demo: DEMO_PEOPLE, first: snap(),
    refresh: async () => { sync(); return snap(); },
    signUp: async (a) => { mem.uid = change((d) => addUser(d, a, Date.now())).id; save(); return snap(); },
    demoIn: async (u) => { mem.uid = Object.values(mem.db.users).find((x) => x.username === u).id; save(); return snap(); },
    signOut: async () => { mem.uid = null; save(); },
    act: async (action, args) => { const result = change((d) => act(d, mem.uid, action, args, Date.now())); covers(); return { view: snap(), result }; },
    invite: async (t) => peekInvite(mem.db, t),
    search: async (q) => {
      if (!offline) try { return { books: await searchBooks(q) }; } catch { offline = true; }
      const words = q.toLowerCase().split(/\s+/);
      return { limited: true, books: CATALOGUE.filter((b) => words.every((w) => `${b.title} ${b.author}`.toLowerCase().includes(w))) };
    },
    describe: async (k) => { try { return await describe(k); } catch { return ''; } },
    reset: () => { mem = { db: seed(), uid: null }; save(); },
  };
}

export async function connect() {
  try {
    const r = await fetch('api/state', { signal: AbortSignal.timeout(6000) });
    if (r.ok && /json/.test(r.headers.get('content-type') || '')) { const j = await r.json(); if (j.app === 'bookd') return remote(j); }
  } catch { /* no server here */ }
  return local();
}
