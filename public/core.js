// The rules of bookd. Pure functions over a plain object, so the same code
// runs on the server and in the browser-only preview.

export const COLLS = ['users', 'clubs', 'chapters', 'members', 'books', 'reads', 'polls', 'noms', 'meetings', 'ranks', 'notes', 'invites', 'removed'];
export const emptyDb = () => Object.fromEntries(COLLS.map((c) => [c, {}]));
export const FEELS = { loved: [10, 7], fine: [6.9, 4], nope: [3.9, 1] };
const FEEL_ORDER = ['loved', 'fine', 'nope'];

export class RuleError extends Error {}
const fail = (m) => { throw new RuleError(m); };
const vals = (o) => Object.values(o);

export function newId(n = 10) {
  const a = new Uint8Array(n);
  globalThis.crypto.getRandomValues(a);
  return Array.from(a, (b) => 'abcdefghjkmnpqrstuvwxyz23456789'[b % 31]).join('');
}
const newToken = () => newId(22);

/* ---------- cleaning input ---------- */
const text = (v, max, label) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (label && !s) fail(`Add ${label}.`);
  if (s.length > max) fail(`Keep ${label || 'that'} under ${max} characters.`);
  return s;
};
const int = (v, lo, hi) => { const n = Math.round(Number(v)); return v !== '' && v != null && Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const time = (v, label) => { const n = Number(v); if (!v || !Number.isFinite(n)) fail(`Pick ${label}.`); return n; };
const zone = (z) => { try { new Intl.DateTimeFormat('en', { timeZone: z }); return typeof z === 'string' ? z : 'America/Toronto'; } catch { return 'America/Toronto'; } };
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const own = (coll, id) => (typeof id === 'string' && Object.hasOwn(coll, id) ? coll[id] : undefined);

/* ---------- people and permission ---------- */
const memKey = (chapterId, userId) => `${chapterId}:${userId}`;
const chapterOf = (db, id) => own(db.chapters, id) || fail('That chapter no longer exists.');
const clubOf = (db, id) => own(db.clubs, id) || fail('That club no longer exists.');
const membersOf = (db, chapterId) => vals(db.members).filter((m) => m.chapterId === chapterId);
const membership = (db, chapterId, userId) => own(db.members, memKey(chapterId, userId));

export function roleIn(db, chapter, userId) {
  if (db.clubs[chapter.clubId].ownerId === userId) return 'owner';
  const m = membership(db, chapter.id, userId);
  return m ? (m.mod ? 'mod' : 'member') : null;
}
const needMember = (db, chapterId, uid) => {
  const c = chapterOf(db, chapterId);
  if (!membership(db, c.id, uid)) fail('Join this chapter first.');
  return c;
};
const needMod = (db, chapterId, uid) => {
  const c = chapterOf(db, chapterId);
  if (!['owner', 'mod'].includes(roleIn(db, c, uid))) fail('Only a moderator can do that.');
  return c;
};
const needOwner = (db, clubId, uid) => {
  const c = clubOf(db, clubId);
  if (c.ownerId !== uid) fail('Only the club owner can do that.');
  return c;
};
const inClub = (db, clubId, uid) => vals(db.members).some((m) => m.clubId === clubId && m.userId === uid);

function addMember(db, chapter, userId, now, mod = false) {
  const id = memKey(chapter.id, userId);
  if (!db.members[id]) db.members[id] = { id, chapterId: chapter.id, clubId: chapter.clubId, userId, mod, joinedAt: now };
}
function dropMember(db, chapterId, userId) {
  delete db.members[memKey(chapterId, userId)];
  for (const p of vals(db.polls)) if (p.chapterId === chapterId && !p.closedAt) delete p.ballots[userId];
  for (const m of vals(db.meetings)) if (m.chapterId === chapterId) delete m.rsvp[userId];
  for (const n of vals(db.noms)) if (n.chapterId === chapterId) n.likes = n.likes.filter((u) => u !== userId);
}

/* ---------- books ---------- */
function putBook(db, clubId, b) {
  if (!b || typeof b !== 'object') fail('Pick a book.');
  const title = text(b.title, 200, 'a title');
  const author = text(b.author, 120, 'an author');
  const blurb = text(b.blurb, 600);
  const year = int(b.year, -800, 2100), pages = int(b.pages, 1, 9999);
  const coverId = int(b.coverId, 1, 1e12);
  const olKey = /^\/works\/OL\d+W$/.test(b.olKey || '') ? b.olKey : null;
  const key = `${norm(title)}|${norm(author)}`;
  let book = vals(db.books).find((x) => x.clubId === clubId && x.key === key);
  if (!book) {
    const id = newId();
    book = db.books[id] = { id, clubId, key, title, author, year: null, pages: null, blurb: '', coverId: undefined, olKey: null };
  }
  if (blurb) book.blurb = blurb;
  if (year) book.year = year;
  if (pages) book.pages = pages;
  if (coverId) book.coverId = coverId;
  if (olKey) book.olKey = olKey;
  return book;
}

/* ---------- votes ---------- */
export function tally(db, poll) {
  const n = Object.fromEntries(poll.options.map((o) => [o.id, 0]));
  for (const picks of vals(poll.ballots)) for (const p of picks) if (p in n) n[p]++;
  return n;
}
function win(db, poll, optionId, now) {
  const o = poll.options.find((x) => x.id === optionId) || fail('Pick one of the options.');
  poll.winnerId = o.id;
  poll.tied = null;
  if (poll.kind === 'book') queueBook(db, poll.chapterId, o.bookId, now);
  else {
    const id = newId();
    db.meetings[id] = { id, chapterId: poll.chapterId, at: o.at, tz: o.tz, place: o.place, note: '', rsvp: {} };
  }
}
function queueBook(db, chapterId, bookId, now) {
  const clubId = db.chapters[chapterId].clubId;
  const reads = vals(db.reads).filter((r) => r.chapterId === chapterId);
  if (reads.some((r) => r.bookId === bookId && r.status !== 'done')) return;
  const status = reads.some((r) => r.status === 'now') ? 'next' : 'now';
  const id = newId();
  db.reads[id] = { id, chapterId, clubId, bookId, status, queuedAt: now, startedAt: status === 'now' ? now : null, endedAt: null };
  for (const n of vals(db.noms)) if (n.chapterId === chapterId && n.bookId === bookId) delete db.noms[n.id];
}
function close(db, poll, now) {
  poll.closedAt = now;
  const t = tally(db, poll);
  const top = Math.max(...vals(t));
  const lead = Object.keys(t).filter((k) => t[k] === top);
  if (lead.length === 1) win(db, poll, lead[0], now);
  else poll.tied = lead; // a tie, or nobody voted: the moderator decides
}
/** Close every vote whose timer has run out. Safe to call as often as you like. */
export function settle(db, now) {
  let changed = false;
  for (const p of vals(db.polls)) if (!p.closedAt && p.closesAt <= now) { close(db, p, p.closesAt); changed = true; }
  return changed;
}

/* ---------- ranking ---------- */
export function scores(order) {
  const out = {};
  for (const f of FEEL_ORDER) {
    const [hi, lo] = FEELS[f];
    const b = order.filter((e) => e.feel === f);
    b.forEach((e, i) => { out[e.bookId] = Math.round((hi - (hi - lo) * ((i + 0.5) / b.length)) * 10) / 10; });
  }
  return out;
}
const orderOf = (db, uid, clubId) => own(db.ranks, `${uid}:${clubId}`)?.order || [];
export function tasteMatch(a, b) {
  const pos = new Map(b.map((e, i) => [e.bookId, i]));
  const shared = a.filter((e) => pos.has(e.bookId));
  if (shared.length < 3) return null;
  let same = 0, all = 0;
  for (let i = 0; i < shared.length; i++) for (let j = i + 1; j < shared.length; j++) { all++; if (pos.get(shared[i].bookId) < pos.get(shared[j].bookId)) same++; }
  return Math.round((same / all) * 100);
}

/* ---------- invites ---------- */
const findInvite = (db, token) => {
  if (typeof token !== 'string' || token.length < 10) return null;
  const inv = vals(db.invites).find((i) => i.token === token && i.status === 'pending');
  if (inv) return { inv, clubId: inv.clubId, chapterId: inv.chapterId, by: inv.by };
  const ch = vals(db.chapters).find((c) => c.shareToken === token);
  return ch ? { inv: null, clubId: ch.clubId, chapterId: ch.id, by: db.clubs[ch.clubId].ownerId } : null;
};
/** What someone holding an invite link may see before signing in. */
export function peekInvite(db, token) {
  const f = findInvite(db, token);
  if (!f || (f.chapterId && !db.chapters[f.chapterId])) return null;
  const club = db.clubs[f.clubId];
  const list = f.chapterId ? [db.chapters[f.chapterId]] : vals(db.chapters).filter((c) => c.clubId === club.id);
  return {
    club: { name: club.name, about: club.about },
    invitedBy: db.users[f.by]?.name || '',
    chapters: list.map((c) => {
      const r = vals(db.reads).find((x) => x.chapterId === c.id && x.status === 'now');
      return { id: c.id, name: c.name, about: c.about, members: membersOf(db, c.id).length, book: r ? db.books[r.bookId] : null };
    }),
  };
}

/* ---------- actions ---------- */
const actions = {
  editProfile(db, uid, a) { db.users[uid].name = text(a.name, 40, 'your name'); },

  createClub(db, uid, a, now) {
    const clubId = newId(), chId = newId();
    const club = { id: clubId, name: text(a.name, 60, 'a club name'), about: text(a.about, 300), ownerId: uid, createdAt: now };
    const ch = { id: chId, clubId, name: text(a.chapterName, 40, 'a chapter name'), about: text(a.chapterAbout, 300), open: !!a.open, shareToken: newToken(), createdAt: now };
    db.clubs[clubId] = club; db.chapters[chId] = ch;
    addMember(db, ch, uid, now);
    return { chapterId: chId };
  },
  editClub(db, uid, a) {
    const c = needOwner(db, a.clubId, uid);
    c.name = text(a.name, 60, 'a club name'); c.about = text(a.about, 300);
  },
  addChapter(db, uid, a, now) {
    const club = needOwner(db, a.clubId, uid);
    const name = text(a.name, 40, 'a chapter name');
    if (vals(db.chapters).some((c) => c.clubId === club.id && norm(c.name) === norm(name))) fail('This club already has a chapter with that name.');
    const id = newId();
    db.chapters[id] = { id, clubId: club.id, name, about: text(a.about, 300), open: !!a.open, shareToken: newToken(), createdAt: now };
    return { chapterId: id };
  },
  editChapter(db, uid, a) {
    const c = needMod(db, a.chapterId, uid);
    if ('open' in a) c.open = !!a.open;
    if ('name' in a) { needOwner(db, c.clubId, uid); c.name = text(a.name, 40, 'a chapter name'); c.about = text(a.about, 300); }
  },
  deleteChapter(db, uid, a) {
    const c = chapterOf(db, a.chapterId);
    needOwner(db, c.clubId, uid);
    if (vals(db.chapters).filter((x) => x.clubId === c.clubId).length < 2) fail('A club needs at least one chapter.');
    for (const coll of ['members', 'reads', 'polls', 'noms', 'meetings', 'invites']) for (const x of vals(db[coll])) if (x.chapterId === c.id) delete db[coll][x.id];
    delete db.chapters[c.id];
  },
  setMod(db, uid, a) {
    const c = chapterOf(db, a.chapterId);
    needOwner(db, c.clubId, uid);
    (membership(db, c.id, a.userId) || fail('They need to join the chapter first.')).mod = !!a.mod;
  },
  kick(db, uid, a, now) {
    const c = needMod(db, a.chapterId, uid);
    const club = db.clubs[c.clubId];
    if (a.userId === club.ownerId) fail("The club owner can't be removed.");
    if (a.userId === uid) fail('Use "Leave chapter" instead.');
    const target = membership(db, c.id, a.userId) || fail("They're not in this chapter.");
    if (a.wholeClub) {
      needOwner(db, club.id, uid);
      for (const m of vals(db.members)) if (m.clubId === club.id && m.userId === a.userId) dropMember(db, m.chapterId, a.userId);
      db.removed[`${club.id}:${a.userId}`] = { id: `${club.id}:${a.userId}`, at: now };
    } else {
      if (target.mod && club.ownerId !== uid) fail('Only the club owner can remove a moderator.');
      dropMember(db, c.id, a.userId);
      db.removed[`${c.id}:${a.userId}`] = { id: `${c.id}:${a.userId}`, at: now };
    }
  },
  leave(db, uid, a) {
    const c = needMember(db, a.chapterId, uid);
    dropMember(db, c.id, uid);
  },

  join(db, uid, a, now) {
    const c = chapterOf(db, a.chapterId);
    const owner = db.clubs[c.clubId].ownerId === uid;
    if (!owner) {
      if (!c.open) fail('This chapter is private. Ask a member for an invite link.');
      if (db.removed[`${c.id}:${uid}`] || db.removed[`${c.clubId}:${uid}`]) fail('You need a new invite to rejoin this chapter.');
    }
    addMember(db, c, uid, now);
    return { chapterId: c.id };
  },
  joinByToken(db, uid, a, now) {
    const f = findInvite(db, a.token) || fail('This invite link has expired. Ask for a new one.');
    const c = chapterOf(db, f.chapterId || a.chapterId);
    if (c.clubId !== f.clubId) fail('Pick a chapter from this club.');
    const bans = [`${c.id}:${uid}`, `${c.clubId}:${uid}`];
    if (!f.inv && bans.some((b) => db.removed[b])) fail('You need a new personal invite to rejoin.');
    bans.forEach((b) => delete db.removed[b]);
    addMember(db, c, uid, now);
    if (f.inv) { f.inv.status = 'joined'; f.inv.joinedBy = uid; }
    return { chapterId: c.id };
  },
  invite(db, uid, a, now) {
    const club = clubOf(db, a.clubId);
    if (a.chapterId) { if (needMod(db, a.chapterId, uid).clubId !== club.id) fail('Pick a chapter from this club.'); }
    else needOwner(db, club.id, uid);
    const list = [...new Set(String(a.to || '').split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean))];
    if (!list.length) fail('Add at least one email or phone number.');
    if (list.length > 30) fail('Invite up to 30 people at a time.');
    const made = list.map((to) => {
      const email = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/.test(to);
      const digits = to.replace(/[\s().-]/g, '');
      if (!email && !/^\+?\d{10,15}$/.test(digits)) fail(`"${to.slice(0, 60)}" doesn't look like an email or phone number.`);
      const addr = email ? to.toLowerCase() : digits.startsWith('+') ? digits : digits.length === 10 ? `+1${digits}` : `+${digits}`;
      const old = vals(db.invites).find((i) => i.status === 'pending' && i.to === addr && i.clubId === club.id && i.chapterId === (a.chapterId || null));
      if (old) return old;
      const id = newId();
      return { id, token: newToken(), clubId: club.id, chapterId: a.chapterId || null, kind: email ? 'email' : 'text', to: addr, by: uid, status: 'pending', sent: false, createdAt: now };
    });
    made.forEach((i) => { db.invites[i.id] = i; });
    return { inviteIds: made.map((i) => i.id) };
  },
  revokeInvite(db, uid, a) {
    const i = own(db.invites, a.inviteId) || fail('That invite is already gone.');
    i.chapterId ? needMod(db, i.chapterId, uid) : needOwner(db, i.clubId, uid);
    delete db.invites[i.id];
  },
  resetLink(db, uid, a) { needMod(db, a.chapterId, uid).shareToken = newToken(); },

  nominate(db, uid, a, now) {
    const c = needMember(db, a.chapterId, uid);
    const why = text(a.why, 280);
    const book = putBook(db, c.clubId, a.book);
    const r = vals(db.reads).find((x) => x.chapterId === c.id && x.bookId === book.id);
    if (r) fail(r.status === 'done' ? 'This chapter has already read that one.' : "That one's already on the reading list.");
    if (vals(db.noms).some((n) => n.chapterId === c.id && n.bookId === book.id)) fail("That one's already in the ideas pile. Give it a me too.");
    const id = newId();
    db.noms[id] = { id, chapterId: c.id, bookId: book.id, by: uid, why, likes: [uid], createdAt: now };
  },
  likeNom(db, uid, a) {
    const n = own(db.noms, a.nomId) || fail('That idea is gone.');
    needMember(db, n.chapterId, uid);
    n.likes = n.likes.includes(uid) ? n.likes.filter((u) => u !== uid) : [...n.likes, uid];
  },
  dropNom(db, uid, a) {
    const n = own(db.noms, a.nomId) || fail('That idea is gone.');
    if (n.by !== uid) needMod(db, n.chapterId, uid);
    delete db.noms[n.id];
  },

  startPoll(db, uid, a, now) {
    const c = needMod(db, a.chapterId, uid);
    const closesAt = time(a.closesAt, 'when voting ends');
    if (closesAt < now + 60000) fail('Pick an end time in the future.');
    if (closesAt > now + 90 * 864e5) fail('Votes can run for up to 90 days.');
    const kind = a.kind === 'meet' ? 'meet' : 'book';
    if (vals(db.polls).some((p) => p.chapterId === c.id && p.kind === kind && !p.closedAt)) fail(`Close the current ${kind === 'book' ? 'book' : 'meeting'} vote first.`);
    const list = Array.isArray(a.options) ? a.options : [];
    if (list.length < 2 || list.length > 7) fail(kind === 'book' ? 'Choose between 2 and 7 books.' : 'Give people between 2 and 7 choices.');
    const options = list.map((o) => {
      if (kind === 'meet') {
        const at = time(o.at, 'a date and time for each option');
        if (at < now) fail('Pick meeting times in the future.');
        return { id: newId(6), at, tz: zone(a.tz), place: text(o.place, 140, 'a place for each option') };
      }
      if (!text(o.blurb, 600)) fail(`Add a short description for ${text(o.title, 200, 'each title')}.`);
      return { id: newId(6), bookId: putBook(db, c.clubId, o).id };
    });
    if (kind === 'book' && new Set(options.map((o) => o.bookId)).size < options.length) fail('The same book is listed twice.');
    const id = newId();
    db.polls[id] = { id, chapterId: c.id, clubId: c.clubId, kind, theme: text(a.theme, 80), note: text(a.note, 500), multi: kind === 'meet' || !!a.multi, options, closesAt, closedAt: null, ballots: {}, winnerId: null, tied: null, by: uid, createdAt: now };
    return { pollId: id };
  },
  vote(db, uid, a) {
    const p = own(db.polls, a.pollId) || fail('That vote is gone.');
    needMember(db, p.chapterId, uid);
    if (p.closedAt) fail('Voting has closed.');
    const picks = [...new Set(Array.isArray(a.picks) ? a.picks : [])].filter((x) => p.options.some((o) => o.id === x));
    if (!picks.length) fail('Pick at least one.');
    if (!p.multi && picks.length > 1) fail('Pick just one.');
    p.ballots[uid] = picks;
  },
  closePoll(db, uid, a, now) {
    const p = own(db.polls, a.pollId) || fail('That vote is gone.');
    needMod(db, p.chapterId, uid);
    if (p.closedAt) fail('Voting has already closed.');
    close(db, p, now);
  },
  extendPoll(db, uid, a, now) {
    const p = own(db.polls, a.pollId) || fail('That vote is gone.');
    needMod(db, p.chapterId, uid);
    if (p.closedAt) fail('Voting has already closed.');
    const t = time(a.closesAt, 'when voting ends');
    if (t < now + 60000) fail('Pick an end time in the future.');
    if (t > now + 90 * 864e5) fail('Votes can run for up to 90 days.');
    p.closesAt = t;
  },
  breakTie(db, uid, a, now) {
    const p = own(db.polls, a.pollId) || fail('That vote is gone.');
    needMod(db, p.chapterId, uid);
    if (!p.tied || !p.tied.includes(a.optionId)) fail('Pick one of the tied options.');
    win(db, p, a.optionId, now);
  },
  cancelPoll(db, uid, a) {
    const p = own(db.polls, a.pollId) || fail('That vote is gone.');
    needMod(db, p.chapterId, uid);
    if (p.winnerId) fail('This vote already has a winner.');
    delete db.polls[p.id];
  },

  setMeeting(db, uid, a, now) {
    const c = needMod(db, a.chapterId, uid);
    const at = time(a.at, 'a date and time');
    if (at < now) fail('Pick a time in the future.');
    const f = { at, tz: zone(a.tz), place: text(a.place, 140, 'a place'), note: text(a.note, 280) };
    if (a.meetingId) {
      const m = own(db.meetings, a.meetingId);
      if (!m || m.chapterId !== c.id) fail('That meeting is gone.');
      if (m.at !== at) m.rsvp = {}; // a new time needs new answers
      Object.assign(m, f);
    } else { const id = newId(); db.meetings[id] = { id, chapterId: c.id, rsvp: {}, ...f }; }
  },
  cancelMeeting(db, uid, a) {
    const m = own(db.meetings, a.meetingId) || fail('That meeting is gone.');
    needMod(db, m.chapterId, uid);
    delete db.meetings[m.id];
  },
  rsvp(db, uid, a) {
    const m = own(db.meetings, a.meetingId) || fail('That meeting is gone.');
    needMember(db, m.chapterId, uid);
    if (!['yes', 'maybe', 'no'].includes(a.answer)) fail('Pick an answer.');
    m.rsvp[uid] = a.answer;
  },

  setNow(db, uid, a, now) {
    const c = needMod(db, a.chapterId, uid);
    const book = putBook(db, c.clubId, a.book);
    if (vals(db.reads).some((r) => r.chapterId === c.id && r.bookId === book.id && r.status !== 'done')) fail("That one's already on the reading list.");
    queueBook(db, c.id, book.id, now);
  },
  finishRead(db, uid, a, now) {
    const c = needMod(db, a.chapterId, uid);
    const cur = vals(db.reads).find((r) => r.chapterId === c.id && r.status === 'now') || fail("There's no current book to wrap up.");
    cur.status = 'done'; cur.endedAt = now;
    const next = vals(db.reads).filter((r) => r.chapterId === c.id && r.status === 'next').sort((x, y) => x.queuedAt - y.queuedAt)[0];
    if (next) { next.status = 'now'; next.startedAt = now; }
  },

  rankBook(db, uid, a, now) {
    const c = needMember(db, a.chapterId, uid);
    if (!vals(db.reads).some((r) => r.clubId === c.clubId && r.bookId === a.bookId && r.status !== 'next' && membership(db, r.chapterId, uid))) fail('You can rank books this club has read.');
    if (!Object.hasOwn(FEELS, a.feel)) fail('Say how you felt about it first.');
    const id = `${uid}:${c.clubId}`;
    const rest = orderOf(db, uid, c.clubId).filter((e) => e.bookId !== a.bookId);
    const group = rest.filter((e) => e.feel === a.feel);
    const i = Math.max(0, Math.min(group.length, Math.round(Number(a.index)) || 0));
    group.splice(i, 0, { bookId: a.bookId, feel: a.feel, at: now });
    db.ranks[id] = { id, userId: uid, clubId: c.clubId, order: FEEL_ORDER.flatMap((f) => (f === a.feel ? group : rest.filter((e) => e.feel === f))) };
    const nid = `${uid}:${c.clubId}:${a.bookId}`, note = text(a.note, 600);
    if (note) db.notes[nid] = { id: nid, userId: uid, clubId: c.clubId, bookId: a.bookId, text: note, at: now };
    else delete db.notes[nid];
  },
  unrank(db, uid, a) {
    const c = needMember(db, a.chapterId, uid);
    const r = own(db.ranks, `${uid}:${c.clubId}`);
    if (r) r.order = r.order.filter((e) => e.bookId !== a.bookId);
    delete db.notes[`${uid}:${c.clubId}:${a.bookId}`];
  },
};

/** Run one action for one signed-in person. Throws RuleError with a message people can read. */
export function act(db, uid, name, args, now) {
  if (!own(db.users, uid)) fail('Sign in first.');
  if (!Object.hasOwn(actions, name)) fail("That isn't something bookd can do.");
  settle(db, now);
  return actions[name](db, uid, args && typeof args === 'object' ? args : {}, now) || {};
}

export function addUser(db, { username, name }, now) {
  const u = text(username, 30, 'a username').toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(u)) fail('Usernames need 3 to 30 letters, numbers, dots or dashes.');
  if (vals(db.users).some((x) => x.username === u)) fail('That username is taken.');
  const id = newId();
  db.users[id] = { id, username: u, name: text(name, 40, 'your name'), createdAt: now };
  return db.users[id];
}

/* ---------- what one person may see ---------- */
export function view(db, uid, now) {
  const me = own(db.users, uid);
  if (!me) return null;
  const person = (id) => ({ id, name: db.users[id]?.name || 'Former member' });
  const scoreCache = {};
  const scoreOf = (u, clubId) => (scoreCache[`${u}:${clubId}`] ||= scores(orderOf(db, u, clubId)));

  const showRead = (r, people) => {
    const myOrder = orderOf(db, uid, r.clubId);
    const mine = myOrder.find((e) => e.bookId === r.bookId);
    const open = r.status === 'done' || !!mine;
    const rated = people.map((m) => ({ ...person(m.userId), score: scoreOf(m.userId, r.clubId)[r.bookId], note: db.notes[`${m.userId}:${r.clubId}:${r.bookId}`]?.text || '' })).filter((x) => x.score != null).sort((a, b) => b.score - a.score);
    return {
      id: r.id, book: db.books[r.bookId], status: r.status, startedAt: r.startedAt, endedAt: r.endedAt,
      myFeel: mine?.feel || null, myScore: scoreOf(uid, r.clubId)[r.bookId] ?? null, myNote: db.notes[`${uid}:${r.clubId}:${r.bookId}`]?.text || '',
      ratedCount: rated.length,
      clubScore: open && rated.length ? Math.round((rated.reduce((s, x) => s + x.score, 0) / rated.length) * 10) / 10 : null,
      ratings: open ? rated : [],
    };
  };
  const showPoll = (p, people, mod) => {
    const voted = Object.keys(p.ballots).filter((u) => people.some((m) => m.userId === u));
    const mine = p.ballots[uid] || null;
    const seeCounts = !!p.closedAt || !!mine || mod;
    const t = tally(db, p);
    return {
      id: p.id, kind: p.kind, theme: p.theme, note: p.note, multi: p.multi, by: person(p.by), closesAt: p.closesAt, closedAt: p.closedAt, createdAt: p.createdAt,
      voted: p.closedAt ? Object.keys(p.ballots).length : voted.length, eligible: people.length, mine, winnerId: p.winnerId, tied: p.tied,
      options: p.options.map((o) => ({ id: o.id, ...(p.kind === 'book' ? { book: db.books[o.bookId] } : { at: o.at, tz: o.tz, place: o.place }), votes: seeCounts ? t[o.id] : null })),
    };
  };

  const chapters = vals(db.chapters).map((c) => ({ c, role: roleIn(db, c, uid) })).filter((x) => x.role).map(({ c, role }) => {
    const club = db.clubs[c.clubId];
    const people = membersOf(db, c.id).sort((a, b) => a.joinedAt - b.joinedAt);
    const mod = role !== 'member';
    const reads = vals(db.reads).filter((r) => r.chapterId === c.id);
    const polls = vals(db.polls).filter((p) => p.chapterId === c.id).sort((a, b) => b.createdAt - a.createdAt);
    const meetings = vals(db.meetings).filter((m) => m.chapterId === c.id && m.at > now - 4 * 36e5).sort((a, b) => a.at - b.at);
    const myOrder = orderOf(db, uid, club.id);
    return {
      id: c.id, name: c.name, about: c.about, open: c.open, role, joined: people.some((m) => m.userId === uid),
      club: { id: club.id, name: club.name, about: club.about, owner: person(club.ownerId) },
      members: people.map((m) => ({ ...person(m.userId), mod: m.mod, owner: m.userId === club.ownerId, match: m.userId === uid ? null : tasteMatch(myOrder, orderOf(db, m.userId, club.id)) })),
      now: reads.filter((r) => r.status === 'now').map((r) => showRead(r, people))[0] || null,
      next: reads.filter((r) => r.status === 'next').sort((a, b) => a.queuedAt - b.queuedAt).map((r) => showRead(r, people)),
      past: reads.filter((r) => r.status === 'done').sort((a, b) => b.endedAt - a.endedAt).map((r) => showRead(r, people)),
      polls: polls.map((p) => showPoll(p, people, mod)),
      ideas: vals(db.noms).filter((n) => n.chapterId === c.id).sort((a, b) => b.likes.length - a.likes.length || a.createdAt - b.createdAt)
        .map((n) => ({ id: n.id, book: db.books[n.bookId], by: person(n.by), why: n.why, likes: n.likes.length, liked: n.likes.includes(uid) })),
      meetings: meetings.map((m) => ({ ...m, rsvp: undefined, mine: m.rsvp[uid] || null, yes: people.filter((x) => m.rsvp[x.userId] === 'yes').map((x) => person(x.userId)), maybe: people.filter((x) => m.rsvp[x.userId] === 'maybe').length, no: people.filter((x) => m.rsvp[x.userId] === 'no').length })),
      ...(mod ? { shareToken: c.shareToken, invites: vals(db.invites).filter((i) => i.status === 'pending' && (i.chapterId === c.id || (role === 'owner' && i.clubId === club.id && !i.chapterId))).map(({ id, token, kind, to, sent, chapterId }) => ({ id, token, kind, to, sent, chapterId })) } : {}),
    };
  }).sort((a, b) => Number(b.joined) - Number(a.joined));

  const clubIds = [...new Set(chapters.map((c) => c.club.id))];
  return {
    me: { id: me.id, name: me.name, username: me.username },
    chapters,
    // My ranked list in each club, best first.
    ranks: Object.fromEntries(clubIds.map((id) => [id, orderOf(db, uid, id).map((e) => ({ ...e, book: db.books[e.bookId], score: scoreOf(uid, id)[e.bookId] }))])),
    discover: vals(db.chapters).filter((c) => c.open && !roleIn(db, c, uid) && !db.removed[`${c.id}:${uid}`] && !db.removed[`${c.clubId}:${uid}`]).map((c) => {
      const r = vals(db.reads).find((x) => x.chapterId === c.id && x.status === 'now');
      const m = vals(db.meetings).filter((x) => x.chapterId === c.id && x.at > now).sort((a, b) => a.at - b.at)[0];
      return { id: c.id, name: c.name, about: c.about, club: { name: db.clubs[c.clubId].name, about: db.clubs[c.clubId].about }, members: membersOf(db, c.id).length, book: r ? db.books[r.bookId] : null, meets: m ? { at: m.at, tz: m.tz } : null };
    }).sort((a, b) => b.members - a.members),
  };
}
