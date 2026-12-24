// The screens. State comes from api.js; every tap runs one entry in `on`, every form one in `forms`.
import { connect } from './api.js';
import { h } from './html.js';
import { cover, face, goose, icon, shelf, wordmark } from './art.js';

const $ = (s, el = document) => el.querySelector(s);
const appEl = $('#app'), sheetEl = $('#sheet'), toastEl = $('#toast');
const TABS = [['you', 'You'], ['tbr', 'TBR'], ['home', 'Reading'], ['history', 'History'], ['club', 'Club']];
const FEEL = { loved: 'Loved it', fine: 'It was fine', nope: 'Not for me' };
const FEELS = Object.keys(FEEL);
const HUES = [['#F6CDBF', '#17211F', 'Peach'], ['#F8DD8B', '#17211F', 'Butter'], ['#A9B9F3', '#17211F', 'Periwinkle'], ['#17211F', '#fff', 'Ink'], ['#2B50C8', '#fff', 'Cobalt'], ['#B63A17', '#fff', 'Rust']];
const DAY = 864e5, HOUR = 36e5;
const S = { api: null, v: null, tab: 'home', ch: null, from: 'all', sort: 'date', list: { tbr: null, read: null }, clubTab: 'votes', hub: false, picks: {}, token: null, invite: null, signup: false, sheet: null, d: null, busy: false };

/* ---------- words and dates ---------- */
const fmt = (at, tz, o) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, ...o }).format(at);
const dayStr = (at, tz) => fmt(at, tz, { weekday: 'long', month: 'long', day: 'numeric' });
const timeStr = (at, tz) => fmt(at, tz, { hour: 'numeric', minute: '2-digit' });
const monthStr = (at) => fmt(at, undefined, { month: 'long', year: 'numeric' });
const plural = (n, w, p = `${w}s`) => `${n.toLocaleString('en-CA')} ${n === 1 ? w : p}`;
const myTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
const input = (ms) => { const d = new Date(ms - new Date(ms).getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 16); };
const evening = (days) => { const d = new Date(Date.now() + days * DAY); d.setHours(20, 0, 0, 0); return d.getTime(); };
function daysTo(at, tz) { const k = (t) => Date.parse(`${fmt(t, tz, { year: 'numeric', month: '2-digit', day: '2-digit' })}T00:00Z`); return Math.round((k(at) - k(Date.now())) / DAY); }
function left(t) { const d = t - Date.now(); return d <= 0 ? 'Closing now' : d < HOUR ? `Closes in ${plural(Math.ceil(d / 6e4), 'minute')}` : d < 2 * DAY ? `Closes in ${plural(Math.round(d / HOUR), 'hour')}` : `Closes in ${plural(Math.round(d / DAY), 'day')}`; }
const first = (n) => n.split(' ')[0];
const facts = (b) => [b.year, b.pages && plural(b.pages, 'page')].filter(Boolean).join(', ');
const sc = (n) => (n == null ? '?' : n.toFixed(1));
const ink = (s) => (s >= 7 ? 'loved' : s >= 4 ? 'fine' : 'nope');
const linkFor = (t) => `${location.href.split('#')[0]}#join-${t}`;

/* ---------- state helpers ---------- */
const chapter = () => S.v.chapters.find((c) => c.id === S.ch) || S.v.chapters[0] || null;
const isMod = (c) => c.role !== 'member';
const readsOf = (c) => [c.now, ...c.next, ...c.past].filter(Boolean);
/** The club side of a book, looking in the chapter on screen first. */
const findRead = (key) => { const cur = chapter(); return [...(cur ? [cur] : []), ...S.v.chapters].flatMap((c) => readsOf(c).map((r) => ({ ...r, c }))).find((r) => r.book.key === key); };
const inHistory = (key) => S.v.history.find((e) => e.key === key);
const inTbr = (key) => S.v.tbr.find((e) => e.key === key);
const listsOf = (kind) => S.v.lists.filter((l) => l.kind === kind);
const ranked = () => S.v.history.filter((e) => e.pos).sort((a, b) => a.pos - b.pos);
const myClubs = () => S.v.chapters.filter((c) => c.joined);
const openPoll = (c, kind) => c.polls.find((p) => p.kind === kind && !p.closedAt);
const canVote = (c, p) => c.joined && !p.closedAt;

/* ---------- drawing ---------- */
function draw(top) {
  const f = document.activeElement, key = f && appEl.contains(f) ? f.outerHTML.slice(0, 90) : null;
  appEl.innerHTML = String(S.v ? shell() : gate());
  if (key) for (const el of appEl.querySelectorAll('button,input')) if (el.outerHTML.startsWith(key.replace(/>.*$/s, ''))) { el.focus({ preventScroll: true }); break; }
  if (top) scrollTo(0, 0);
}
function setView(v) { S.v = v; if (v && !v.chapters.some((c) => c.id === S.ch)) S.ch = v.chapters[0]?.id || null; }
function sheet(fn, d = null) { S.sheet = fn; S.d = d; paint(); if (!sheetEl.open) sheetEl.showModal(); sheetEl.scrollTop = 0; }
function paint() { const y = sheetEl.scrollTop; sheetEl.innerHTML = String(S.sheet()); sheetEl.scrollTop = y; }
function shut() { S.sheet = null; S.d = null; if (sheetEl.open) sheetEl.close(); sheetEl.innerHTML = ''; }
sheetEl.addEventListener('close', () => { if (S.sheet && !sheetEl.open) { S.sheet = null; S.d = null; } });
let tt; function toast(m) { (sheetEl.open ? sheetEl : document.body).append(toastEl); toastEl.offsetWidth; toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove('on'), 3200); }
const frame = (title, body, back) => h`<div class="sh"><header>${back ? h`<button class="icb" data-do="${back}" aria-label="Back">${icon('back')}</button>` : ''}<h2 id="sheet-title">${title}</h2><button class="icb" data-do="shut" aria-label="Close">${icon('x')}</button></header><div class="stack">${body}<p class="err" role="alert"></p></div></div>`;
function oops(e) { const box = sheetEl.open ? $('.err', sheetEl) : $('.gate .err', appEl); if (box) { box.textContent = e.message; box.scrollIntoView({ block: 'nearest' }); } else toast(e.message); if (e.status === 401 && S.v) { shut(); setView(null); draw(true); } if (!e.status && e.constructor.name !== 'RuleError') console.error(e); }
async function run(action, args, msg, keep) {
  if (S.busy) return null; S.busy = true;
  try { const r = await S.api.act(action, args); setView(r.view); if (!keep) shut(); draw(); if (msg) toast(msg); return r.result; } catch (e) { oops(e); return null; } finally { S.busy = false; }
}

/* ---------- gate ---------- */
function gate() {
  const inv = S.invite, pv = S.api.preview;
  const intro = inv ? h`<div class="invited">${inv.chapters[0]?.book ? cover(inv.chapters[0].book, 'mid') : goose()}<div><h1 style="margin:0">${inv.club.name}</h1><p>${inv.invitedBy} invited you to join${inv.chapters.length === 1 ? ` the ${inv.chapters[0].name} chapter` : ''}.${inv.chapters[0]?.book ? ` They're reading ${inv.chapters[0].book.title}.` : ''}</p></div></div>`
    : h`<div class="hero">${goose()}</div><h1>Your book club, all on the same page</h1><p>Pick the book, find the date, argue about the ending.</p>`;
  const samples = S.api.demo ? h`<div class="try">${S.api.demo.map(([u, role, what]) => h`<button data-do="demo" data-u="${u}"><b>${role}</b>${u}<br><span class="soft">${what}</span></button>`)}</div>` : '';
  const lost = S.token && !inv ? h`<p class="err" style="margin-top:18px">That invite link has expired. Ask for a new one.</p>` : '';
  const form = pv
    ? h`<form data-form="signup" class="stack"><label>Or start fresh with your name<input id="su-name" name="name" autocomplete="name" maxlength="40" required placeholder="Your name"></label><p class="err" role="alert"></p><button class="btn butter full">Start as a new member</button></form><p class="note">This is a preview with sample clubs. Everything you do stays in this browser.</p>`
    : S.signup || (inv && S.signup !== 'in')
      ? h`<form data-form="signup" class="stack"><label>Your name<input id="su-name" name="name" autocomplete="name" maxlength="40" required></label><label>Username<input id="su-user" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required minlength="3" maxlength="30"></label><label>Password<input id="su-pw" name="password" type="password" autocomplete="new-password" required minlength="8"><span class="hint">At least 8 characters</span></label><p class="err" role="alert"></p><button class="btn butter full">Create account${inv ? ' and join' : ''}</button></form><button class="link" data-do="gate" data-to="in">I already have an account</button>`
      : h`<form data-form="signin" class="stack"><label>Username<input id="si-user" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required></label><label>Password<input id="si-pw" name="password" type="password" autocomplete="current-password" required></label><p class="err" role="alert"></p><button class="btn butter full">Sign in</button></form><button class="link" data-do="gate" data-to="up">Create an account</button>`;
  return h`<div class="gate blue">${wordmark('huge')}${intro}${lost}${pv ? samples : ''}${form}${pv ? '' : samples && h`<p class="note">Demo mode: tap a sample person to skip the password.</p>${samples}`}</div>`;
}

/* ---------- shell ---------- */
function shell() {
  const c = chapter(), page = { you, tbr: tbrPage, history: historyPage }[S.tab];
  const todo = myClubs().some((x) => x.polls.some((p) => !p.closedAt && !p.mine));
  return h`<main>${page ? page() : S.tab === 'club' ? (S.hub || !c ? hub() : clubPage(c)) : c ? home(c) : nothing()}</main>
  <nav class="tabs" aria-label="Main">${TABS.map(([k, l]) => h`<button class="${k === 'home' ? 'mid' : ''}" data-do="tab" data-to="${k}" ${raw(S.tab === k ? 'aria-current="page"' : '')}>${icon(k)}${l}${k === 'club' && todo ? h`<span class="dot"><span hidden>You have a vote to cast</span></span>` : ''}</button>`)}</nav>`;
}
const raw = (s) => h([s]);
const pressed = (b) => raw(`aria-pressed="${!!b}"`);
const top = (c) => h`<div class="top">${wordmark()}<button class="icb" data-do="tab" data-to="you" aria-label="Your profile">${face(S.v.me)}</button></div>${c ? h`<button class="where" data-do="switcher" aria-label="${c.club.name}, ${c.name}. Switch chapter">${c.club.name} <b>${c.name}</b>${S.v.chapters.length > 1 ? icon('down') : ''}</button>` : ''}`;
const nothing = () => h`<div class="blue" style="padding-bottom:20px">${top()}</div><div class="empty">${goose()}<h2>You're not in a club yet</h2><p>Join one that's open to everyone, or start your own and invite people. Your TBR and history work either way.</p><button class="btn" data-do="hub">Explore clubs</button><button class="btn quiet" data-do="new-club">Start a club</button></div>`;
const heading = (title, button) => h`<div class="blue head"><div class="top">${wordmark()}<button class="icb" data-do="tab" data-to="you" aria-label="Your profile">${face(S.v.me)}</button></div><div class="row between" style="padding:14px 20px 0"><h1>${title}</h1>${button || ''}</div></div>`;

/* ---------- reading ---------- */
function home(c) {
  const m = c.meetings[0], r = c.now, book = openPoll(c, 'book'), when = openPoll(c, 'meet');
  const n = m ? daysTo(m.at, m.tz) : null;
  const disc = m ? h`<div class="disc ${n < 1 ? 'word' : ''}">${n < 1 ? h`<b>Tonight</b><span>${timeStr(m.at, m.tz)}</span>` : h`<b>${n}</b><span>${n === 1 ? 'day until we meet' : 'days until we meet'}</span>`}</div>` : h`<div class="disc word"><b>No date</b><span>yet</span></div>`;
  return h`<section class="now blue">${top(c)}${r ? h`<button class="stage" data-do="book" data-key="${r.book.key}" aria-label="About ${r.book.title}">${disc}${cover(r.book, 'big')}<div class="info"><ul>${r.book.pages ? h`<li>${icon('pages')}${plural(r.book.pages, 'page')}</li>` : ''}${r.book.year ? h`<li>${icon('year')}${r.book.year}</li>` : ''}</ul></div></button>
    <div class="who"><h2>${r.book.title}</h2><p>by ${r.book.author}</p><p>${r.book.blurb}</p><div style="margin-top:18px">${!c.joined ? '' : r.myScore != null ? h`<button class="btn" data-do="book" data-key="${r.book.key}">You gave it ${sc(r.myScore)}. See what others said</button>` : h`<button class="btn" data-do="rank" data-key="${r.book.key}">I finished it</button>`}</div></div>`
    : h`<div class="who" style="padding-top:34px"><h2>Nothing on the nightstand</h2><p>${book ? 'The vote is on. Pick what you read next.' : c.can.books ? 'Start a vote, or set a book yourself.' : 'Add a book to the ideas pile while the next vote gets set up.'}</p><div style="margin-top:18px"><button class="btn light" data-do="votes">${book ? 'Go to the vote' : 'See the ideas pile'}</button></div></div>`}</section>
  ${m ? h`<section class="meet"><h2>${dayStr(m.at, m.tz)}</h2><p class="line">${icon('clock')}<span>${timeStr(m.at, m.tz)}</span></p><p class="line">${icon('pin')}<span>${m.place}</span></p>${m.note ? h`<p style="margin-top:10px">${m.note}</p>` : ''}
    ${c.joined ? h`<div class="seg" role="group" aria-label="Are you going?">${[['yes', "I'm in"], ['maybe', 'Maybe'], ['no', "Can't"]].map(([k, l]) => h`<button data-do="rsvp" data-id="${m.id}" data-a="${k}" ${pressed(m.mine === k)}>${l}</button>`)}</div>` : ''}
    <div class="row between wrap" style="margin-top:14px"><div class="row"><span class="faces">${m.yes.slice(0, 5).map((p) => face(p))}</span><span class="small">${m.yes.length ? `${m.yes.length} going` : 'No replies yet'}${m.maybe ? `, ${m.maybe} maybe` : ''}</span></div><a class="link" target="_blank" rel="noopener" href="${gcal(c, m)}">Add to calendar</a></div></section>` : ''}
  ${r ? askSection(c, r) : ''}
  ${when ? teaser(c, when, 'When should we meet?') : ''}${book ? teaser(c, book, 'What should we read next?') : ''}
  ${c.next.length ? h`<section class="pad"><h2>Up next</h2>${c.next.map((x) => h`<button class="book-row" data-do="book" data-key="${x.book.key}">${cover(x.book)}<div><h3>${x.book.title}</h3><p class="soft small">${x.book.author}</p></div>${icon('right')}</button>`)}</section>` : ''}
  ${isMod(c) ? h`<section class="modbar"><h3>Moderator tools</h3><div class="row wrap">${m ? h`<button class="btn small light" data-do="meeting" data-id="${m.id}">Edit meeting</button>` : ''}<button class="btn small light" data-do="meeting">${m ? 'Add another meeting' : 'Set a meeting'}</button>${when ? '' : h`<button class="btn small light" data-do="new-meet">Vote on a date</button>`}${r ? h`<button class="btn small light" data-do="wrap">Wrap up this book</button>` : c.can.books ? h`<button class="btn small light" data-do="set-now">Set the book</button>` : ''}</div></section>` : ''}`;
}
/* Discussion questions, under the meeting */
function askSection(c, r) {
  const g = r.questions, when = g.opensAt ? `${timeStr(g.opensAt.at, g.opensAt.tz)} on ${dayStr(g.opensAt.at, g.opensAt.tz)}` : '', wait = g.suggested?.filter((x) => !x.out).length || 0;
  if (g.shared) return g.items.length || g.canEdit ? h`<section class="ask"><h2>Discussion questions</h2>${asked(g.items)}${g.canEdit ? h`<button class="btn small quiet" data-do="ask" data-id="${r.id}">Edit questions</button>` : ''}</section>` : '';
  if (g.canEdit) return h`<section class="ask"><h2>Discussion questions</h2><p>${g.items.length ? `${plural(g.items.length, 'question')} in the draft.` : 'Nothing written yet.'} ${when ? `Only ${g.byMods ? 'moderators' : 'you'} can see the draft. Members get it when the meeting starts at ${when}.` : 'Set a meeting and the draft goes out to members when it starts.'}</p>${wait ? h`<p style="font-weight:600;color:var(--rust)">${plural(wait, 'suggestion')} waiting for you</p>` : ''}<button class="btn small" data-do="ask" data-id="${r.id}">${g.items.length ? 'Edit questions' : 'Write questions'}</button></section>`;
  if (!g.open && !isMod(c)) return '';
  return h`<section class="ask"><h2>Discussion questions</h2><p>${when ? `They open here when the meeting starts at ${when}.` : 'They open here when the meeting starts.'}</p>${g.mine.length ? h`<ul class="mineq">${g.mine.map((q) => h`<li>You suggested: ${q.text}</li>`)}</ul>` : ''}${g.open && c.joined ? h`<button class="btn small quiet" data-do="suggest" data-id="${r.id}">Suggest a question</button>` : ''}</section>`;
}
const asked = (list) => h`<ol class="qs">${list.map((q) => h`<li><p>${q.text}</p>${q.by ? h`<p class="small soft">From ${q.by.name}</p>` : ''}</li>`)}</ol>`;
const teaser = (c, p, title) => h`<button class="teaser butter" data-do="votes"><h2>${title}</h2><p>${left(p.closesAt)}. ${p.mine ? "You've voted." : canVote(c, p) ? "You haven't voted yet." : ''}</p>${p.kind === 'book' ? h`<div class="fan">${p.options.slice(0, 5).map((o, i) => h`<span style="--r:${[-4, 3, -2, 4, -3][i]}deg;display:contents">${cover(o.book)}</span>`)}</div>` : ''}<div class="small" style="margin-top:16px">${p.voted} of ${p.eligible} have voted</div>${turnout(p)}</button>`;
const turnout = (p) => h`<div class="turn"><i style="width:${Math.min(100, (p.voted / Math.max(1, p.eligible)) * 100)}%"></i></div>`;
const gcal = (c, m) => { const z = (t) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ''); return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: `${c.club.name}: ${c.now?.book.title || 'book club'}`, dates: `${z(m.at)}/${z(m.at + 2 * HOUR)}`, location: m.place, details: m.note })}`; };

/* ---------- votes ---------- */
function votes(c) {
  const open = c.polls.filter((p) => !p.closedAt), ties = c.polls.filter((p) => p.tied), done = c.polls.filter((p) => p.winnerId);
  return h`${ties.map((p) => tie(c, p))}${open.map((p) => ballot(c, p))}
  ${!open.length && !ties.length ? h`<div class="empty">${goose()}<h2>No vote running</h2><p>${c.can.books ? `Pick 2 to 7 books and let the ${c.club.perms.books ? 'chapter' : 'whole club'} decide.` : 'Add to the ideas pile below so there is plenty to choose from.'}</p></div>` : ''}
  ${isMod(c) ? h`<div class="modbar"><h3>Moderator tools</h3><div class="row wrap">${openPoll(c, 'book') || !c.can.books ? '' : h`<button class="btn small" data-do="new-poll">Start a book vote</button>`}${openPoll(c, 'meet') ? '' : h`<button class="btn small light" data-do="new-meet">Vote on a date</button>`}${openPoll(c, 'book') && openPoll(c, 'meet') ? h`<p class="small">Both votes are running.</p>` : ''}</div>${c.can.books ? '' : h`<p class="small" style="margin-top:10px">${first(c.club.owner.name)} picks the books for every chapter.</p>`}</div>` : ''}
  <section class="pad"><div class="row between"><h2>Ideas pile</h2>${c.joined ? h`<button class="btn small quiet" data-do="nominate">${icon('plus')}Nominate</button>` : ''}</div><p class="soft" style="margin-top:4px">Books people want to read. Moderators build votes from here.</p>
  ${c.ideas.length ? c.ideas.map((n) => h`<div class="idea"><button data-do="idea" data-id="${n.id}" aria-label="About ${n.book.title}">${cover(n.book)}</button><div><h3>${n.book.title}</h3><p class="soft small" style="margin-top:2px">${n.book.author}</p>${n.why ? h`<p>${first(n.by.name)}: ${n.why}</p>` : h`<p class="soft">From ${first(n.by.name)}</p>`}</div><button class="like" data-do="like" data-id="${n.id}" ${pressed(n.liked)} aria-label="Me too, ${n.likes} so far" ${raw(c.joined ? '' : 'disabled')}>${icon('up')}${n.likes}</button></div>`) : h`<p style="padding:18px 0">The pile is empty. Be the first to nominate something.</p>`}</section>
  ${done.length ? h`<section class="pad" style="padding-top:0"><h2>Past votes</h2>${done.map((p) => { const w = p.options.find((o) => o.id === p.winnerId); return h`<button class="won" data-do="result" data-id="${p.id}">${w.book ? cover(w.book, 'mini') : h`<span class="day"><b>${fmt(w.at, w.tz, { day: 'numeric' })}</b>${fmt(w.at, w.tz, { month: 'short' })}</span>`}<div class="grow"><h3>${w.book ? w.book.title : dayStr(w.at, w.tz)}</h3><p class="soft small">${p.theme ? `${p.theme}, ` : ''}won with ${plural(w.votes, 'vote')}</p></div>${icon('right')}</button>`; })}</section>` : ''}`;
}
const optLine = (o) => (o.book ? h`${cover(o.book)}<div><h3>${o.book.title}</h3><div class="by">${o.book.author}</div><div class="by">${facts(o.book)}</div><p>${o.book.blurb}</p></div>` : h`<span class="day">${fmt(o.at, o.tz, { month: 'short' })}<b>${fmt(o.at, o.tz, { day: 'numeric' })}</b>${fmt(o.at, o.tz, { weekday: 'short' })}</span><div><h3>${timeStr(o.at, o.tz)}</h3><p style="margin-top:2px">${o.place}</p></div>`);
const bar = (o, max) => (o.votes == null ? '' : h`<div class="count ${o.votes && o.votes === max ? 'lead' : ''}"><span><i style="width:${max ? (o.votes / max) * 100 : 0}%"></i></span>${plural(o.votes, 'vote')}</div>`);
function ballot(c, p) {
  const picks = S.picks[p.id] || p.mine || [], max = Math.max(...p.options.map((o) => o.votes || 0));
  const same = p.mine && picks.length === p.mine.length && picks.every((x) => p.mine.includes(x));
  const names = picks.map((x) => p.options.find((o) => o.id === x)).map((o) => (o.book ? o.book.title : fmt(o.at, o.tz, { weekday: 'long' })));
  return h`<section class="poll"><header><h2>${p.theme || (p.kind === 'book' ? 'What should we read next?' : 'When should we meet?')}</h2>${p.note ? h`<blockquote>${face(p.by)}<p>${p.note}</p></blockquote>` : ''}
    <p class="meta">${left(p.closesAt)}, ${p.voted} of ${p.eligible} voted${p.wide ? ' across the whole club' : ''}</p>${turnout(p)}</header>
    <div class="opts ${p.multi ? 'sq' : ''}"><p class="small soft" style="padding:12px 0 0">${p.kind === 'meet' ? 'Tick every time that works for you.' : p.multi ? "Tick every book you'd happily read." : 'Pick one.'} ${p.options[0].votes == null ? 'Counts show once you vote.' : 'Your own vote stays private.'}</p>
    <div role="${p.multi ? 'group' : 'radiogroup'}" aria-label="Options">${p.options.map((o) => h`<button class="opt ${o.book ? '' : 'when'}" role="${p.multi ? 'checkbox' : 'radio'}" aria-checked="${String(!!(picks.includes(o.id)))}" data-do="pick" data-poll="${p.id}" data-o="${o.id}" ${raw(canVote(c, p) ? '' : 'disabled')}>${optLine(o)}<span class="pick">${icon('check')}</span>${bar(o, max)}</button>`)}</div>
    ${p.canRun ? h`<div class="row wrap" style="padding:16px 0"><button class="btn small" data-do="close-poll" data-id="${p.id}">End vote now</button><button class="btn small quiet" data-do="extend" data-id="${p.id}">Change end time</button><button class="btn small quiet" data-do="share-poll" data-id="${p.id}">Share</button><button class="link" data-do="cancel-poll" data-id="${p.id}">Delete vote</button></div>` : ''}</div>
    ${canVote(c, p) && picks.length && !same ? h`<div class="cast"><button class="btn red full" data-do="cast" data-id="${p.id}">${p.mine ? 'Change my vote to' : 'Vote for'} ${names.length > 1 ? `${names.length} options` : names[0]}</button></div>` : same ? h`<p class="opts" style="border-radius:0;padding-block:14px 20px">You voted for ${names.join(' and ')}. You can change it until voting ends.</p>` : h`<div class="opts" style="border-radius:0;height:8px"></div>`}</section>`;
}
const tie = (c, p) => h`<section class="poll"><header><h2>${p.voted ? "It's a tie" : 'Nobody voted'}</h2><p style="margin-top:8px">${p.canRun ? 'You make the call.' : `${p.wide ? 'The club owner' : 'Your moderator'} picks from these.`} ${p.theme}</p></header><div class="opts">${p.options.filter((o) => p.tied.includes(o.id)).map((o) => h`<div class="opt ${o.book ? '' : 'when'}">${optLine(o)}<span></span>${bar(o, 0)}${p.canRun ? h`<button class="btn small" style="grid-column:2/-1;justify-self:start" data-do="tie" data-id="${p.id}" data-o="${o.id}">Choose this one</button>` : ''}</div>`)}</div></section>`;

/* ---------- lists of books: themes on the TBR, favourites in history ---------- */
const tag = (l) => h`<span class="tag" style="background:${HUES[l.hue][0]};color:${HUES[l.hue][1]}">${l.name}</span>`;
function tiles(kind, books) {
  const sel = S.list[kind], all = listsOf(kind);
  return h`<div class="tiles">${all.map((l) => { const b = l.keys.map((k) => books.find((e) => e.key === k)).filter(Boolean); return h`<button class="tile" data-do="list" data-kind="${kind}" data-id="${l.id}" ${pressed(sel === l.id)} style="background:${HUES[l.hue][0]};color:${HUES[l.hue][1]}"><b>${l.name}</b><span class="small">${plural(b.length, 'book')}</span><span class="pile">${b.slice(0, 3).map((e) => cover(e.book, 'mini'))}</span></button>`; })}<button class="tile new" data-do="list-form" data-kind="${kind}">${icon('plus')}<b>${kind === 'tbr' ? 'New theme' : 'New list'}</b><span class="small">${kind === 'tbr' ? 'Cozy romance, thrillers, beach reads' : 'Favourites, comfort rereads, best endings'}</span></button></div>`;
}
const listHead = (l) => h`<div class="listhead"><div class="row between"><h2>${l.name}</h2><button class="btn small quiet" data-do="list" data-kind="${l.kind}" data-id="">Show all</button></div>${l.about ? h`<p>${l.about}</p>` : ''}<button class="link" data-do="list-form" data-kind="${l.kind}" data-id="${l.id}">Edit this ${l.kind === 'tbr' ? 'theme' : 'list'}</button></div>`;

/* ---------- TBR ---------- */
const nominated = (key) => myClubs().find((c) => c.ideas.some((n) => n.book.key === key));
function tbrPage() {
  const l = listsOf('tbr').find((x) => x.id === S.list.tbr), all = S.v.tbr, show = l ? all.filter((e) => l.keys.includes(e.key)) : all;
  return h`${heading('To be read', h`<button class="btn small" data-do="add-tbr">${icon('plus')}Add a book</button>`)}
  ${all.length || listsOf('tbr').length ? h`${tiles('tbr', all)}<section class="pad" style="padding-top:6px">${l ? listHead(l) : h`<h2>${plural(all.length, 'book')} waiting</h2>`}
  ${show.length ? show.map((e) => { const nom = nominated(e.key), r = findRead(e.key), on = listsOf('tbr').filter((x) => x.keys.includes(e.key)); return h`<div class="want"><button class="wantmain" data-do="book" data-key="${e.key}">${cover(e.book)}<span><b class="t">${e.book.title}</b><span class="soft small">${e.book.author}</span>${e.note ? h`<span class="small nt">${e.note}</span>` : ''}${on.length ? h`<span class="tags">${on.map(tag)}</span>` : ''}</span></button>${!myClubs().length ? '' : r && r.status !== 'done' ? h`<span class="small soft st">${r.status === 'now' ? `${r.c.club.name} is reading it` : `Up next at ${r.c.club.name}`}</span>` : nom ? h`<span class="small st" style="color:var(--deep)">${icon('check')}Nominated</span>` : h`<button class="btn small quiet st" data-do="nom-tbr" data-key="${e.key}">Nominate</button>`}</div>`; }) : h`<p style="padding:18px 0">${l ? 'No books here yet. Open any book on your TBR to add it to this theme.' : 'Your pile is empty. Search for something you want to read.'}</p>`}</section>`
    : h`<div class="empty">${goose()}<h2>Start your pile</h2><p>Save books you want to read, and group them by mood so you remember why.</p><button class="btn" data-do="add-tbr">Add a book</button><button class="btn quiet" data-do="list-form" data-kind="tbr">Make a theme</button></div>`}`;
}

/* ---------- history ---------- */
const whence = (e) => h`<span class="whence ${e.clubs.length ? 'club' : ''}">${icon(e.clubs.length ? 'club' : 'you')}${e.clubs.length ? e.clubs.map((c) => c.name).join(', ') : 'On your own'}</span>`;
function historyPage() {
  const all = S.v.history, l = listsOf('read').find((x) => x.id === S.list.read), todo = all.filter((e) => !e.pos);
  const show = all.filter((e) => (S.from === 'all' || (S.from === 'club' ? e.clubs.length : !e.clubs.length)) && (!l || l.keys.includes(e.key)));
  const row = (e, n) => h`<button class="ranked ${n ? '' : 'plain'}" data-do="book" data-key="${e.key}">${n ? h`<span class="n ${n > 99 ? 'long' : ''}">${n}</span>` : ''}${cover(e.book)}<div><h3>${e.book.title}</h3><p class="soft small">${e.book.author}</p><p class="small">${whence(e)}${n ? '' : h`<span class="soft">${e.readAt ? fmt(e.readAt, undefined, { month: 'short', year: 'numeric' }) : 'No date'}</span>`}</p></div>${e.pos ? h`<span class="score ${e.feel}">${sc(e.score)}</span>` : h`<span class="score club" aria-label="Not ranked yet">?</span>`}</button>`;
  const order = show.filter((e) => e.pos).sort((a, b) => a.pos - b.pos);
  return h`${heading('History', h`<button class="btn small" data-do="add-read">${icon('plus')}Add a book</button>`)}
  ${todo.length ? h`<button class="nudge" data-do="rank" data-key="${todo[0].key}">${cover(todo[0].book)}<div class="grow"><h3>Where does ${todo[0].book.title} land?</h3><p class="small">Rank it against everything you've read.</p></div>${icon('right')}</button>` : ''}
  ${all.length ? h`${tiles('read', all)}<section class="pad" style="padding-top:6px">${l ? listHead(l) : ''}
  <div class="seg" role="group" aria-label="Show books from" style="margin:6px 0 10px">${[['all', 'All'], ['club', 'Book club'], ['own', 'Personal']].map(([k, t]) => h`<button data-do="from" data-to="${k}" ${pressed(S.from === k)}>${t}</button>`)}</div>
  <div class="row between"><p class="small soft">${plural(show.length, 'book')}</p><div class="chips" role="group" aria-label="Order">${[['date', 'Latest'], ['rank', 'Ranking']].map(([k, t]) => h`<button data-do="sort" data-to="${k}" ${pressed(S.sort === k)}>${t}</button>`)}</div></div>
  ${!show.length ? h`<p style="padding:18px 0">${l ? 'Nothing here yet. Open a book from your history to add it to this list.' : S.from === 'own' ? 'Books you add yourself show up here.' : 'Finished club books show up here.'}</p>`
    : S.sort === 'date' ? show.map((e) => row(e)) : order.length ? h`${FEELS.map((f) => { const g = order.filter((e) => e.feel === f); return g.length ? h`<p class="feelhead">${FEEL[f]}</p>${g.map((e) => row(e, e.pos))}` : ''; })}<p class="soft small" style="padding-top:16px">Numbers are the place on your overall list, across every club and your own reading.</p>` : h`<p style="padding:18px 0">None of these are ranked yet. Open one to place it.</p>`}</section>`
    : h`<div class="empty">${goose()}<h2>Nothing finished yet</h2><p>Club books land here when they wrap up. Add anything you read on your own.</p><button class="btn" data-do="add-read">Add a book</button></div>`}`;
}

/* ---------- club ---------- */
const insta = (n) => (n ? h`<a class="link insta" target="_blank" rel="noopener" href="https://www.instagram.com/${n}/">${icon('insta')}@${n}</a>` : '');
/** Above any one club: the ones you're in, and the ones you could join. */
function hub() {
  const v = S.v, joined = myClubs(), owned = v.chapters.filter((c) => !c.joined);
  return h`${heading('Clubs', h`<button class="btn small" data-do="new-club">${icon('plus')}Start a club</button>`)}
  <section class="pad"><h2>${joined.length === 1 ? 'Your club' : 'Your clubs'}</h2>${joined.length ? '' : h`<p style="padding:12px 0">None yet. Join an open one below, or start your own.</p>`}${joined.map(clubCard)}${owned.length ? h`<p class="feelhead">Chapters you own</p>${owned.map(clubCard)}` : ''}</section>
  <section class="pad" style="background:#fff"><h2>Explore open clubs</h2>${v.discover.length > 4 ? h`<label style="margin-top:12px"><span hidden>Search clubs</span><input id="disc-q" data-filter placeholder="Search clubs and books"></label>` : ''}${v.discover.length ? v.discover.map((d) => h`<div class="found" data-text="${`${d.club.name} ${d.name} ${d.about} ${d.book?.title || ''}`.toLowerCase()}">${d.book ? cover(d.book) : h`<span class="none">${icon('home')}</span>`}<div><h3><span style="font-weight:300">${d.club.name}</span> ${d.name}</h3><p class="small" style="margin-top:4px">${d.club.about}</p><p class="small soft" style="margin-top:6px">${plural(d.members, 'member')}${d.book ? `, reading ${d.book.title}` : ''}${d.meets ? `, meets ${fmt(d.meets.at, d.meets.tz, { month: 'short', day: 'numeric' })}` : ''}</p><div class="row wrap" style="margin-top:10px"><button class="btn small" style="margin:0" data-do="join" data-id="${d.id}">Join</button>${insta(d.club.instagram)}</div></div></div>`) : h`<p style="padding-top:10px">You've joined every open club. Start one of your own?</p>`}</section>`;
}
function clubPage(c) {
  const due = c.joined && c.polls.some((p) => !p.closedAt && !p.mine);
  return h`<div class="blue head"><div class="top"><button class="up" data-do="hub">${icon('back')}All clubs</button><button class="icb" data-do="tab" data-to="you" aria-label="Your profile">${face(S.v.me)}</button></div><button class="where" data-do="switcher" aria-label="${c.club.name}, ${c.name}. Switch chapter">${c.club.name} <b>${c.name}</b>${S.v.chapters.length > 1 ? icon('down') : ''}</button>
  <div class="sub" role="group" aria-label="In this club">${[['votes', 'Votes'], ['books', 'Books'], ['people', 'People']].map(([k, l]) => h`<button data-do="ctab" data-to="${k}" ${pressed(S.clubTab === k)}>${l}${k === 'votes' && due ? h`<i class="pip"></i>` : ''}</button>`)}</div></div>
  ${{ votes, books: clubBooks, people }[S.clubTab](c)}`;
}
const clubBooks = (c) => h`<section class="pad"><h2>What we've read</h2>${c.past.length ? c.past.map((r) => h`<button class="book-row" data-do="book" data-key="${r.book.key}">${cover(r.book)}<div><h3>${r.book.title}</h3><p class="soft small">${r.book.author}</p><p class="soft small">${monthStr(r.endedAt)}</p></div><div class="scores"><div>${r.myScore != null ? h`<span class="score ${r.myFeel}">${sc(r.myScore)}</span>` : h`<span class="score club">?</span>`}You</div><div><span class="score club">${sc(r.clubScore)}</span>Club</div></div></button>`) : h`<p style="padding:20px 0">Finished books land here, with everyone's scores.</p>`}</section>`;
function people(c) {
  const owner = c.role === 'owner', all = S.v.chapters.filter((x) => x.club.id === c.club.id);
  const perm = (k, on, title, yes, no) => h`<button class="switch" role="switch" aria-checked="${String(on)}" data-do="perm" data-k="${k}"><span><b style="font-weight:500">${title}</b><br><span class="small soft">${on ? yes : no}</span></span><i></i></button>`;
  return h`<section class="about">${c.club.about ? h`<p>${c.club.about}</p>` : ''}${c.about ? h`<p>${c.about}</p>` : ''}<div class="row wrap" style="gap:4px 18px"><span class="small row">${icon(c.open ? 'club' : 'lock')}${c.open ? 'Open to anyone' : 'Private, by invite only'}</span>${insta(c.club.instagram)}</div>${owner ? h`<button class="btn small quiet" style="margin-top:12px" data-do="club-form">Edit club details</button>` : ''}</section>
  ${isMod(c) ? h`<section class="modbar"><button class="btn full" data-do="invite">Invite people</button><button class="switch" style="margin-top:8px" role="switch" aria-checked="${String(!!(c.open))}" data-do="open"><span><b style="font-weight:500">Anyone can join</b><br><span class="small">${c.open ? 'Listed under Explore' : 'Only people with an invite'}</span></span><i></i></button>
    ${c.invites.length ? h`<h3 style="margin:14px 0 2px">Waiting on ${plural(c.invites.length, 'invite')}</h3>${c.invites.map((i) => h`<div class="row between" style="min-height:52px"><span class="grow" style="overflow-wrap:anywhere">${i.to}<br><span class="small soft">${i.sent ? 'Sent' : 'Not sent yet'}${i.chapterId ? '' : ', any chapter'}</span></span><button class="btn small light" data-do="send" data-id="${i.id}">${i.sent ? 'Resend' : 'Send'}</button><button class="icb" data-do="unvite" data-id="${i.id}" aria-label="Cancel invite to ${i.to}">${icon('x')}</button></div>`)}` : ''}</section>` : ''}
  <section class="pad"><h2>${plural(c.members.length, 'member')}</h2>${c.members.map((p) => h`<div class="person">${face(p, 'lg')}<div><b style="font-weight:500">${p.name}${p.id === S.v.me.id ? ' (you)' : ''}</b><p class="small soft">${[p.owner ? 'Club owner' : p.mod ? 'Moderator' : '', p.match != null ? `${p.match}% taste match with you` : ''].filter(Boolean).join(', ')}</p></div>${isMod(c) && !p.owner && p.id !== S.v.me.id && (owner || !p.mod) ? h`<button class="icb" data-do="person" data-id="${p.id}" aria-label="Manage ${p.name}">${icon('more')}</button>` : ''}</div>`)}</section>
  ${owner ? h`<section class="pad" style="background:#fff"><div class="row between"><h2>Chapters</h2><button class="btn small quiet" data-do="chapter-form">${icon('plus')}Add chapter</button></div>${all.map((x) => h`<div class="person" style="grid-template-columns:1fr auto auto"><div><b style="font-weight:500">${x.name}</b><p class="small soft">${plural(x.members.length, 'member')}, ${x.open ? 'open' : 'private'}${x.members.some((p) => p.mod) ? `, run by ${x.members.filter((p) => p.mod).map((p) => first(p.name)).join(' and ')}` : ', no moderator yet'}</p></div>${x.id === c.id ? h`<span class="small soft">Viewing</span>` : h`<button class="link" data-do="go" data-id="${x.id}">Open</button>`}<button class="icb" data-do="chapter-form" data-id="${x.id}" aria-label="Edit ${x.name}">${icon('more')}</button></div>`)}
    ${all.length > 1 ? h`<h3 style="margin:26px 0 4px">What moderators can decide</h3>${perm('books', c.club.perms.books, 'Their own books', 'Each chapter picks its own', 'You pick for every chapter, or run one club-wide vote')}${perm('questions', c.club.perms.questions, 'Their own discussion questions', 'Each chapter writes its own', 'You write one list, shared as each chapter meets')}` : ''}</section>` : ''}
  <div class="pad" style="padding-top:12px">${c.joined ? h`<button class="link" data-do="leave">Leave this chapter</button>` : h`<button class="btn" data-do="join" data-id="${c.id}">Join this chapter as a reader</button>`}</div>`;
}

/* ---------- you ---------- */
function you() {
  const v = S.v, joined = myClubs(), owned = v.chapters.filter((c) => !c.joined);
  const books = v.history.filter((e) => e.pos), year = new Date().getFullYear(), thisYear = v.history.filter((e) => e.readAt && new Date(e.readAt).getFullYear() === year);
  const current = [...new Map(joined.filter((c) => c.now && !c.now.myFeel).map((c) => [c.now.book.key, { key: c.now.book.key, book: c.now.book, feel: 'now' }])).values()];
  const best = ranked()[0], own = thisYear.filter((e) => !e.clubs.length).length;
  const twin = joined.flatMap((c) => c.members).filter((m) => m.match != null).sort((a, b) => b.match - a.match)[0];
  const hr = new Date().getHours(), hi = hr < 5 ? 'Up late' : hr < 12 ? 'Morning' : hr < 18 ? 'Afternoon' : 'Evening';
  return h`<section class="you"><div class="top" style="color:var(--cobalt)">${wordmark()}<button class="icb" data-do="me" aria-label="Your account">${icon('more')}</button></div>
    <h1>${hi}, ${first(v.me.name)}</h1><p class="say">${current.length ? `${current[0].book.title} is on the go. Margo is judging your pace.` : 'Margo kept your spot on the shelf.'}</p>
    <div class="scene"><span class="sun"></span>${shelf([...current, ...books.slice(0, 40)])}${goose()}</div>
    ${books.length ? h`<div class="key">${[['#B63A17', 'Loved'], ['#2B50C8', 'Fine'], ['#17211F', 'Not for me'], ['#F8DD8B', 'Reading']].map(([c, l]) => h`<span style="--c:${c}">${l}</span>`)}</div><p class="facts">You've finished <b>${plural(thisYear.length, 'book')}</b> this year, about <b>${plural(thisYear.reduce((s, b) => s + (b.book.pages || 0), 0), 'page')}</b>${own && own < thisYear.length ? h`, <b>${own}</b> of them on your own` : ''}.${best ? h` <b>${best.book.title}</b> sits on top.` : ''}${twin ? h` Your closest reading twin is <b>${first(twin.name)}</b>, at ${twin.match}%.` : ''}</p>` : h`<p class="facts">Your shelf fills up as you rank books. Thicker spines are longer books.</p>`}</section>
  <section class="pad"><h2>${joined.length === 1 ? 'Your club' : 'Your clubs'}</h2>${joined.length ? '' : h`<p style="padding:12px 0">None yet.</p>`}${joined.map(clubCard)}${owned.length ? h`<p class="feelhead">Chapters you own</p>${owned.map(clubCard)}` : ''}<button class="btn quiet" style="margin-top:18px" data-do="hub">Explore clubs</button></section>
  ${S.api.preview ? h`<p class="pv">Preview with sample clubs and invented people. Changes stay in this browser. <button class="link" data-do="reset">Reset the preview</button></p>` : ''}`;
}
const clubCard = (c) => { const m = c.meetings[0], p = c.polls.find((x) => !x.closedAt && !x.mine && c.joined); return h`<button class="clubcard" data-do="go" data-id="${c.id}">${c.now ? cover(c.now.book) : h`<span class="none">${icon('home')}</span>`}<div><h3><span style="font-weight:300">${c.club.name}</span> ${c.name}</h3><p class="small soft">${c.now ? `Reading ${c.now.book.title}` : 'Choosing a book'}</p>${m ? h`<p class="small soft">Meets ${fmt(m.at, m.tz, { weekday: 'short', month: 'short', day: 'numeric' })}</p>` : ''}${p ? h`<p class="small" style="color:var(--rust);font-weight:600">Your vote is needed</p>` : ''}</div>${icon('right')}</button>`; };

/* ---------- sheets: books ---------- */
const chosen = (kind, on) => h`<div class="chips">${listsOf(kind).map((l) => h`<button type="button" data-do="tog" data-id="${l.id}" ${pressed(on.includes(l.id))}>${l.name}</button>`)}</div>`;
const listIds = (kind, key) => listsOf(kind).filter((l) => l.keys.includes(key)).map((l) => l.id);
/** One sheet for a book, wherever it was tapped: your score, your lists, and what the club said. */
const bookSheet = (book, extra) => () => {
  const { key } = book, r = findRead(key), e = inHistory(key), t = inTbr(key), readIt = e || (r?.c.joined && r.status !== 'next'), on = e ? listsOf('read').filter((l) => l.keys.includes(key)) : [];
  return frame(book.title, h`<div class="row" style="align-items:flex-start;gap:18px">${cover(book, 'mid')}<div><p>by ${book.author}</p><p class="soft small">${facts(book)}</p>${e ? h`<p class="small" style="margin-top:8px">${whence(e)}<span class="soft">${e.readAt ? monthStr(e.readAt) : ''}</span></p>` : ''}${e?.pos ? h`<div class="row" style="margin-top:12px"><span class="score ${e.feel}">${sc(e.score)}</span><span class="small">Number ${e.pos} of ${ranked().length} on your overall list</span></div>` : ''}</div></div><p>${book.blurb || 'No description yet.'}</p>
  ${readIt ? h`<div class="row wrap"><button class="btn" data-do="rank" data-key="${key}">${e?.pos ? 'Rank it again' : 'Rank this book'}</button>${e ? h`<button class="btn quiet" data-do="read-edit" data-key="${key}">Lists and date</button>` : ''}</div>${on.length ? h`<div class="tags">${on.map(tag)}</div>` : ''}` : ''}
  ${t && !e ? h`${t.note ? h`<p>Your note: ${t.note}</p>` : ''}<div class="tags">${listsOf('tbr').filter((l) => l.keys.includes(key)).map(tag)}</div><div class="row wrap">${myClubs().length && !nominated(key) && !(r && r.status !== 'done') ? h`<button class="btn" data-do="nom-tbr" data-key="${key}">Nominate for a vote</button>` : ''}<button class="btn quiet" data-do="tbr-edit" data-key="${key}">Themes and note</button></div><button class="btn line full" data-do="did-read" data-key="${key}">I've read it</button>` : ''}
  ${!t && !e && (!r || r.status === 'next') ? h`<button class="btn quiet" data-do="keep" data-id="${book.id}">${icon('plus')}Add to my TBR</button>` : ''}
  ${r?.ratings.length ? h`<h3 style="margin-top:10px">${r.c.club.name} gave it ${sc(r.clubScore)}</h3><div><div class="strip">${spread(r.ratings).map((p) => h`<span style="--x:${((p.score - 1) / 9) * 100}%;--y:${p.y}px;display:contents">${face(p)}</span>`)}</div><div class="ends"><span>1</span><span>10</span></div></div>${r.ratings.map((p) => h`<div class="said">${face(p, 'lg')}<div><b style="font-weight:500">${p.id === S.v.me.id ? 'You' : p.name}</b>${p.note ? h`<p>${p.note}</p>` : ''}</div><span class="score ${ink(p.score)}">${sc(p.score)}</span></div>`)}` : r && r.status === 'now' && r.ratedCount ? h`<p class="soft">${plural(r.ratedCount, 'person has', 'people have')} finished. Rank it to see scores and notes, so nothing gets spoiled.</p>` : e?.note ? h`<p>Your note: ${e.note}</p>` : ''}
  ${r?.status === 'done' && r.questions.shared && r.questions.items.length ? h`<h3 style="margin-top:10px">What we discussed</h3>${asked(r.questions.items)}` : ''}${extra || ''}`);
};
const readEdit = () => { const d = S.d, e = inHistory(d.key); return frame(e.book.title, h`<div class="lab">Your lists${chosen('read', d.on)}<button type="button" class="link" data-do="list-form" data-kind="read" data-key="${d.key}">New list</button></div><label>Finished on<input id="rd-at" type="date" data-k="date" max="${input(Date.now()).slice(0, 10)}" value="${d.date}"></label><button class="btn full" data-do="save-read">Save</button><button class="link" data-do="drop-read">${e.clubs.length ? "I didn't read this one" : 'Remove from my history'}</button>`); };
const tbrEdit = () => { const d = S.d, t = inTbr(d.key); return frame(t.book.title, h`<div class="lab">Themes${chosen('tbr', d.on)}<button type="button" class="link" data-do="list-form" data-kind="tbr" data-key="${d.key}">New theme</button></div><label>Note to self<textarea id="tb-n" data-k="note" maxlength="280" placeholder="Who recommended it, or when to read it">${d.note}</textarea></label><button class="btn full" data-do="save-tbr">Save</button><button class="link" data-do="drop-tbr">Take off my TBR</button>`); };
function listForm() {
  const { kind, id, hue } = S.d, l = S.v.lists.find((x) => x.id === id), t = kind === 'tbr';
  return frame(l ? `Edit ${l.name}` : t ? 'New theme' : 'New list', h`<form data-form="list" class="stack">${field('ls-n', 'name', t ? 'Theme' : 'List name', l?.name, 50, true, t ? 'Cozy holiday romance' : 'Best endings')}<label>${t ? "What's the vibe?" : "What's it for?"}<textarea id="ls-a" name="about" maxlength="200" placeholder="${t ? 'Snow, banter, a happy ending' : 'Optional'}">${l?.about || ''}</textarea></label><div class="lab">Colour<div class="hues" role="group">${HUES.map(([bg, , n], i) => h`<button type="button" data-do="hue" data-n="${i}" ${pressed(hue === i)} aria-label="${n}" style="background:${bg}"></button>`)}</div></div><button class="btn full">${l ? 'Save changes' : t ? 'Make theme' : 'Make list'}</button></form>${l ? h`<button class="link" data-do="drop-list">Delete this ${t ? 'theme' : 'list'}</button><p class="small soft">The books stay ${t ? 'on your TBR' : 'in your history'}.</p>` : ''}`);
}
const nomSheet = () => { const d = S.d, cs = myClubs(); return frame('Nominate for a vote', h`<div class="row">${cover(d.book)}<div><h3>${d.book.title}</h3><p class="soft small">${d.book.author}</p></div></div><form data-form="nom" class="stack">${cs.length > 1 ? h`<label>Which club?<select id="nm-c" name="chapterId">${cs.map((c) => h`<option value="${c.id}" ${raw(c.id === S.ch ? 'selected' : '')}>${c.club.name} ${c.name}</option>`)}</select></label>` : h`<input type="hidden" name="chapterId" value="${cs[0].id}"><p>It goes on the ideas pile for ${cs[0].club.name} ${cs[0].name}, ready for the next vote.</p>`}<label>Why this one?<textarea id="nm-w" name="why" maxlength="280" placeholder="Optional. Make your case."></textarea></label><button class="btn full">Nominate</button></form>`); };

/* ---------- sheets: discussion questions ---------- */
const askRead = () => readsOf(chapter()).find((r) => r.id === S.d.id);
function askSheet() {
  const c = chapter(), r = askRead(), g = r.questions, wait = g.suggested || [];
  const box = (q, i) => (S.d.edit === q.id ? h`<form data-form="q-edit" class="stack"><textarea id="q-e" name="text" maxlength="400" required aria-label="Question">${q.text}</textarea><div class="row"><button class="btn small">Save</button><button type="button" class="link" data-do="q-stop">Cancel</button></div></form>` : h`<p>${q.text}</p>${q.by ? h`<p class="small soft">From ${q.by.name}</p>` : ''}<div class="row qtools"><button class="icb" data-do="q-move" data-id="${q.id}" data-up="1" aria-label="Move up" ${raw(i ? '' : 'disabled')}>${icon('arrowup')}</button><button class="icb" data-do="q-move" data-id="${q.id}" aria-label="Move down" ${raw(i < g.items.length - 1 ? '' : 'disabled')}>${icon('arrowdown')}</button><button class="link" data-do="q-open" data-id="${q.id}">Edit</button><button class="link" data-do="q-drop" data-id="${q.id}">Remove</button></div>`);
  return frame('Discussion questions', h`<p>${g.shared ? `Members of ${c.name} can see these.` : g.opensAt ? `A draft for ${r.book.title}. ${g.byMods ? 'Members see' : 'Each chapter sees'} it when ${g.byMods ? 'the' : 'its own'} meeting starts${g.byMods ? ` at ${timeStr(g.opensAt.at, g.opensAt.tz)} on ${dayStr(g.opensAt.at, g.opensAt.tz)}` : ''}.` : 'A draft. It goes out when the next meeting starts, so set one when you have a date.'}</p>
  ${g.items.length ? h`<ol class="qs">${g.items.map((q, i) => h`<li>${box(q, i)}</li>`)}</ol>` : ''}
  <form data-form="q-add" class="stack"><label>Add a question<textarea id="q-n" name="text" maxlength="400" required placeholder="What did you make of the ending?"></textarea></label><button class="btn">${icon('plus')}Add question</button></form>
  ${g.shared ? '' : h`<button class="switch" role="switch" aria-checked="${String(g.open)}" data-do="q-invite"><span>Let members suggest questions<br><span class="small soft">You choose which ones make the list</span></span><i></i></button>`}
  ${wait.length ? h`<h3>Suggested by members</h3>${wait.map((q) => h`<div class="slot"><p>${q.text}</p><p class="small soft">${q.by.name}${q.out ? ', left out' : ''}</p><div class="row" style="margin-top:10px"><button class="btn small" data-do="q-pick" data-id="${q.id}" data-in="1">Include</button>${q.out ? '' : h`<button class="btn small quiet" data-do="q-pick" data-id="${q.id}">Leave out</button>`}</div></div>`)}` : ''}
  ${g.shared || !g.items.length ? '' : h`<button class="link" data-do="q-share">Share with ${c.name} now instead</button>`}`);
}
const suggestSheet = () => frame('Suggest a question', h`<form data-form="q-suggest" class="stack"><label>Your question<textarea id="q-s" name="text" maxlength="400" required placeholder="Something you want to hear the group on"></textarea></label><button class="btn full">Send suggestion</button><p class="small soft">It goes to whoever is writing the questions, with your name. They decide what makes the list.</p></form>`);
function spread(list) { const at = []; return [...list].sort((a, b) => a.score - b.score).map((p) => { const lane = at.findIndex((x) => p.score - x > 1); const l = lane < 0 ? (at.length < 2 ? at.length : 0) : lane; at[l] = p.score; return { ...p, y: l ? 0 : 32 }; }); }

/* ---------- sheets: ranking ---------- */
function rankSheet() {
  const d = S.d;
  if (d.step === 'feel') return frame(d.book.title, h`<div class="row">${cover(d.book, 'mid')}<p style="font:300 24px/1.200 var(--serif)">How was it?</p></div><div class="feels"><button style="background:var(--rust)" data-do="feel" data-f="loved">Loved it</button><button style="background:var(--cobalt)" data-do="feel" data-f="fine">It was fine</button><button style="background:var(--ink)" data-do="feel" data-f="nope">Not for me</button></div>`);
  if (d.step === 'versus') { const o = d.group[(d.lo + d.hi) >> 1].book; return frame('Which did you like more?', h`<div class="versus"><button data-do="more" data-w="new">${cover(d.book)}<b>${d.book.title}</b></button><button data-do="more" data-w="old">${cover(o)}<b>${o.title}</b></button></div><button class="btn line full" data-do="more" data-w="same">Too close to call</button>`, 'feel-back'); }
  const rest = ranked().filter((e) => e.key !== d.book.key), total = rest.length + 1, before = rest.filter((e) => FEELS.indexOf(e.feel) < FEELS.indexOf(d.feel)).length;
  return frame(d.book.title, h`<div class="placed"><div class="big-n">${before + d.lo + 1}</div><p style="margin-top:10px">${total === 1 ? 'The first book on your list' : `out of ${total} books you've ranked`}</p></div><label>What did you think?<textarea id="rk-note" data-k="note" maxlength="600" placeholder="Optional. Clubs you read it with can see this.">${d.note}</textarea></label><button class="btn full" data-do="save-rank">Save ranking</button>`, 'feel-back');
}

/* ---------- sheets: finding a book ---------- */
function pickSheet() {
  const p = S.d.find, title = { nominate: 'Nominate a book', poll: 'Add a book', now: 'Set the current book', tbr: 'Add to your TBR', read: 'Add a book you’ve read' }[p.for];
  if (!p.book) return frame(title, h`<form data-form="search" class="row"><input id="bk-q" name="q" value="${p.q}" placeholder="Title or author" aria-label="Title or author" enterkeyhint="search" required><button class="btn icb" style="width:48px;padding:0" aria-label="Search">${icon('search')}</button></form>${p.wait ? h`<p role="status">Looking through the shelves</p>` : ''}${p.msg ? h`<p class="soft">${p.msg}</p>` : ''}<div>${(p.list || []).map((b, i) => h`<button class="hit" data-do="hit" data-i="${i}">${cover(b, 'mini')}<div><b style="font-weight:500">${b.title}</b><p class="small soft">${b.author}${b.year ? `, ${b.year}` : ''}</p></div></button>`)}</div><button class="link" data-do="type-in">Type it in myself</button>`, p.for === 'poll' ? 'poll-back' : null);
  const b = p.book, need = p.for === 'poll';
  return frame(title, h`<form data-form="book" class="stack"><div class="row" style="align-items:flex-start;gap:16px">${cover({ ...b, title: b.title || 'Title', author: b.author || 'Author' }, 'mid')}<div class="stack grow"><label>Title<input id="bk-t" name="title" value="${b.title}" required maxlength="200"></label><label>Author<input id="bk-a" name="author" value="${b.author}" required maxlength="120"></label></div></div>
  <div class="row"><label class="grow">Year published<input id="bk-y" name="year" inputmode="numeric" value="${b.year || ''}" placeholder="Optional"></label><label class="grow">Pages<input id="bk-p" name="pages" inputmode="numeric" value="${b.pages || ''}" placeholder="Optional"></label></div>
  <label>Short description<textarea id="bk-b" name="blurb" maxlength="600" ${raw(need ? 'required' : '')} placeholder="${p.wait ? 'Fetching a description' : need ? 'A line or two so people can choose' : 'Optional'}">${b.blurb}</textarea></label>${p.for === 'nominate' ? h`<label>Why this one?<textarea id="bk-w" name="why" maxlength="280" placeholder="Optional. Make your case."></textarea></label>` : ''}${p.for === 'tbr' ? h`${listsOf('tbr').length ? h`<div class="lab">Themes${chosen('tbr', S.d.on)}</div>` : ''}<label>Note to self<textarea id="bk-n" name="note" maxlength="280" placeholder="Optional. Who recommended it, or when to read it"></textarea></label>` : ''}${p.for === 'read' ? h`<label>Finished on<input id="bk-d" name="date" type="date" max="${input(Date.now()).slice(0, 10)}"><span class="hint">Leave it empty if you don't remember.</span></label>` : ''}<button class="btn full">${{ nominate: 'Add to the ideas pile', poll: 'Add to the vote', now: 'Start reading', tbr: 'Add to my TBR', read: 'Add and rank it' }[p.for]}</button></form>`, 'find-back');
}
const finder = (kind) => ({ for: kind, q: '', list: null, book: null, msg: '' });

/* ---------- sheets: votes ---------- */
const ENDS = [[1, '1 day'], [3, '3 days'], [7, '1 week']];
const endPicker = (d) => h`<div class="lab">Voting ends<div class="chips">${ENDS.map(([n, l]) => h`<button type="button" data-do="ends" data-n="${n}" ${pressed(d.ends === n)}>${l}</button>`)}</div><input id="ends-at" type="datetime-local" data-k="closes" value="${d.closes}" aria-label="Exact end time"></div>`;
function pollSheet() {
  const d = S.d, c = chapter(), pool = [...new Map((c.club.perms.books ? [c] : S.v.chapters.filter((x) => x.club.id === c.club.id)).flatMap((x) => x.ideas).map((n) => [n.book.key, n])).values()], ideas = pool.filter((n) => !d.opts.some((o) => o.title === n.book.title));
  if (d.find) return pickSheet();
  return frame('Start a book vote', h`${c.club.perms.books ? '' : h`<p>Everyone in ${c.club.name} votes, and the winner goes to every chapter.</p>`}<label>Theme<input id="pl-theme" data-k="theme" maxlength="80" value="${d.theme}" placeholder="For example: Short and strange"></label><label>Note to the chapter<textarea id="pl-note" data-k="note" maxlength="500" placeholder="Why these books? Anything to know first?">${d.note}</textarea></label>
  <h3>${d.opts.length ? `${plural(d.opts.length, 'book')} on the ballot` : 'Books on the ballot'}</h3><p class="soft small" style="margin-top:-8px">Choose 2 to 7.</p>
  ${d.opts.map((o, i) => h`<div class="slot"><div class="row">${cover(o)}<div class="grow"><h3>${o.title}</h3><p class="small soft">${o.author}${facts(o) ? `, ${facts(o)}` : ''}</p></div><button class="icb" data-do="opt-x" data-i="${i}" aria-label="Remove ${o.title}">${icon('x')}</button></div><label style="margin-top:10px">Description<textarea id="pl-b${i}" data-k="opts.${i}.blurb" maxlength="600">${o.blurb}</textarea></label></div>`)}
  ${d.opts.length < 7 ? h`<button class="btn quiet full" data-do="opt-add">${icon('plus')}Find a book</button>${ideas.length ? h`<div><p class="lab">From the ideas pile</p>${ideas.map((n) => h`<button class="hit" data-do="opt-idea" data-id="${n.id}">${cover(n.book, 'mini')}<div class="row between"><div><b style="font-weight:500">${n.book.title}</b><p class="small soft">${plural(n.likes, 'person wants', 'people want')} this</p></div>${icon('plus')}</div></button>`)}</div>` : ''}` : ''}
  <button class="switch" role="switch" aria-checked="${String(!!(d.multi))}" data-do="multi"><span>Let people pick more than one<br><span class="small soft">Helps when you have lots of options</span></span><i></i></button>${endPicker(d)}<button class="btn red full" data-do="start-poll" ${raw(d.opts.length < 2 ? 'disabled' : '')}>Start the vote</button>`);
}
function meetPollSheet() {
  const d = S.d;
  return frame('Vote on a date', h`<label>Note<textarea id="mp-note" data-k="note" maxlength="500" placeholder="Optional">${d.note}</textarea></label>${d.opts.map((o, i) => h`<div class="slot stack"><div class="row between"><h3>Option ${i + 1}</h3>${d.opts.length > 2 ? h`<button class="icb" data-do="opt-x" data-i="${i}" aria-label="Remove option ${i + 1}">${icon('x')}</button>` : ''}</div><label>Date and time<input id="mp-t${i}" type="datetime-local" data-k="opts.${i}.when" value="${o.when}"></label><label>Place<input id="mp-p${i}" data-k="opts.${i}.place" maxlength="140" value="${o.place}" placeholder="Someone's place, a cafe"></label></div>`)}${d.opts.length < 7 ? h`<button class="btn quiet full" data-do="slot-add">${icon('plus')}Add another option</button>` : ''}${endPicker(d)}<button class="btn red full" data-do="start-meet">Start the vote</button>`);
}
const resultSheet = (p) => () => { const w = p.options.find((o) => o.id === p.winnerId), max = Math.max(...p.options.map((o) => o.votes)); return frame(w.book ? `${w.book.title} won` : `${dayStr(w.at, w.tz)} won`, h`<p>${plural(p.voted, 'person', 'people')} voted. Closed ${fmt(p.closedAt, undefined, { month: 'long', day: 'numeric' })}.${p.theme ? ` The theme was ${p.theme}.` : ''}</p><div>${[...p.options].sort((a, b) => b.votes - a.votes).map((o) => h`<div class="opt ${o.book ? '' : 'when'}">${optLine(o)}<span></span>${bar(o, max)}</div>`)}</div>${shareBtn(p)}`); };
const shareBtn = (p) => h`<button class="btn full" data-do="share-poll" data-id="${p.id}">${icon('share')}Share to the group chat</button>`;
const confirmSheet = (title, text, label, go) => sheet(() => frame(title, h`<p>${text}</p><button class="btn red full" data-do="yes">${label}</button><button class="btn quiet full" data-do="shut">Never mind</button>`), { go });
const shareSheet = (title, text, extra) => sheet(() => frame(title, h`<div class="sharebox">${text}</div><button class="btn full" data-do="copy">Copy</button><a class="btn quiet full" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(text)}">Open in WhatsApp</a>${extra || ''}`), { text });
const localNote = () => (S.api.preview ? h`<p class="soft small">This preview isn't shared, so invite links won't work for other people.</p>` : '');

/* ---------- sheets: people, chapters, meetings ---------- */
function inviteSheet() {
  const c = chapter(), url = linkFor(c.shareToken);
  return frame('Invite people', h`<form data-form="invite" class="stack"><label>Emails or phone numbers<textarea id="iv-to" name="to" required placeholder="dana@example.com, 416 555 0134"></textarea><span class="hint">Separate them with commas or new lines. Each person gets their own link.</span></label>${c.role === 'owner' && S.v.chapters.filter((x) => x.club.id === c.club.id).length > 1 ? h`<label>Join which chapter?<select id="iv-ch" name="chapterId"><option value="${c.id}">${c.name}</option><option value="">Let them choose</option></select></label>` : ''}<button class="btn full">Create invites</button></form><h3 style="margin-top:8px">One link for the group chat</h3><p class="small soft" style="margin-top:-6px">Anyone with this link can join ${c.name}.</p><div class="sharebox small">${url}</div><div class="row wrap"><button class="btn small quiet" data-do="share-link">Share link</button><button class="link" data-do="reset-link">Replace this link</button></div>${localNote()}`);
}
const inviteText = (i) => `${S.v.me.name} invited you to join ${chapter().club.name} on bookd. Join here: ${linkFor(i.token)}`;
const sendSheet = (ids) => () => {
  const list = chapter().invites.filter((i) => ids.includes(i.id)), sent = list.filter((i) => i.sent);
  return frame(sent.length === list.length ? 'Invites sent' : 'Send the invites', h`${sent.length === list.length ? '' : h`<p>Each button opens your own mail or messages app with the invite written. You press send.</p>`}${list.map((i) => h`<div class="slot"><b style="font-weight:500;overflow-wrap:anywhere">${i.to}</b><div class="row wrap" style="margin-top:10px">${i.sent ? h`<span>Sent</span>` : h`<a class="btn small" href="${i.kind === 'email' ? `mailto:${encodeURIComponent(i.to)}?subject=${encodeURIComponent(`Join ${chapter().club.name}`)}&body=${encodeURIComponent(inviteText(i))}` : `sms:${i.to}?&body=${encodeURIComponent(inviteText(i))}`}">${i.kind === 'email' ? 'Open email' : 'Open messages'}</a>`}<button class="btn small quiet" data-do="copy" data-text="${inviteText(i)}">Copy invite</button></div></div>`)}${localNote()}`);
};
const openSwitch = (on) => h`<label class="row between" style="display:flex;min-height:48px"><span>Anyone can join<br><span class="hint">Shows up under Explore. Leave off for invite only.</span></span><input id="f-open" name="open" type="checkbox" style="width:26px;min-height:26px;flex:none" ${raw(on ? 'checked' : '')}></label>`;
const field = (id, name, label, v = '', max = 60, req = true, ph = '') => h`<label>${label}<input id="${id}" name="${name}" value="${v}" maxlength="${max}" placeholder="${ph}" ${raw(req ? 'required' : '')}></label>`;
const area = (id, name, label, v = '', ph = 'Optional') => h`<label>${label}<textarea id="${id}" name="${name}" maxlength="300" placeholder="${ph}">${v}</textarea></label>`;
const newClub = () => frame('Start a club', h`<form data-form="club" class="stack">${field('c-n', 'name', 'Club name')}${area('c-a', 'about', 'What is it about?')}${field('c-i', 'instagram', 'Instagram', '', 60, false, '@yourclub')}<h3>First chapter</h3><p class="soft small" style="margin-top:-8px">A chapter is one group that meets together. You can add more later.</p>${field('c-cn', 'chapterName', 'Chapter name', '', 40, true, 'A neighbourhood or a day works well')}${area('c-ca', 'chapterAbout', 'About this chapter')}${openSwitch(false)}<button class="btn full">Create club</button></form>`);
const editClub = () => { const c = chapter(); return frame('Edit club', h`<form data-form="edit-club" class="stack">${field('c-n', 'name', 'Club name', c.club.name)}${area('c-a', 'about', 'What is it about?', c.club.about)}${field('c-i', 'instagram', 'Instagram', c.club.instagram, 60, false, '@yourclub')}<button class="btn full">Save changes</button></form>`); };
const chapterForm = () => { const x = S.v.chapters.find((c) => c.id === S.d.id), n = S.v.chapters.filter((c) => c.club.id === chapter().club.id).length; return frame(x ? `Edit ${x.name}` : 'Add a chapter', h`<form data-form="chapter" class="stack">${field('ch-n', 'name', 'Chapter name', x?.name, 40)}${area('ch-a', 'about', 'About this chapter', x?.about)}${openSwitch(x?.open)}<button class="btn full">${x ? 'Save changes' : 'Add chapter'}</button></form>${x ? h`<p class="soft small">To set moderators, open the chapter and tap a member.</p>${n > 1 ? h`<button class="link" data-do="del-chapter">Delete this chapter</button>` : ''}` : ''}`); };
const meetingForm = () => { const m = chapter().meetings.find((x) => x.id === S.d.id); return frame(m ? 'Edit meeting' : 'Set a meeting', h`<form data-form="meeting" class="stack"><label>Date and time<input id="m-at" name="at" type="datetime-local" required value="${input(m ? m.at : evening(14) - HOUR)}"></label>${field('m-p', 'place', 'Place', m?.place, 140)}${area('m-n', 'note', 'Note', m?.note, 'What to bring, how to get in')}<button class="btn full">${m ? 'Save changes' : 'Set meeting'}</button></form>${m ? h`<p class="soft small">Changing the time clears everyone's replies.</p><button class="link" data-do="del-meeting">Cancel this meeting</button>` : ''}`); };

/* ---------- taps ---------- */
const poll = (id) => chapter().polls.find((p) => p.id === id);
const joinWith = async (args, name) => { const r = await run('chapterId' in args && !args.token ? 'join' : 'joinByToken', args); if (r) { S.ch = r.chapterId; S.hub = false; S.token = S.invite = null; goTab('home'); toast(`Welcome to ${name || chapter().club.name}`); } };
const goVotes = () => { S.hub = false; S.clubTab = 'votes'; goTab('club'); };
const dayAt = (d) => (d ? Math.min(Date.parse(`${d}T12:00`), Date.now() - 1000) : null);
/** Change the question list and keep the sheet open. */
const ask = async (action, args, msg) => { const r = await run(action, { chapterId: chapter().id, readId: S.d.id, ...args }, msg, true); if (r) { S.d.edit = null; paint(); } return r; };
function goTab(t) { S.tab = t; try { history.replaceState(null, '', `#${t}`); } catch { /* sandboxed */ } draw(true); }
function pollText(p) {
  const c = chapter(), w = p.options.find((o) => o.id === p.winnerId), nm = (o) => (o.book ? `${o.book.title} by ${o.book.author}` : `${dayStr(o.at, o.tz)}, ${timeStr(o.at, o.tz)}, ${o.place}`);
  return w ? `${c.club.name} ${c.name} has decided: ${nm(w)}, with ${plural(w.votes, 'vote')}.` : `${c.club.name} ${c.name}: ${p.theme || 'time to vote'}\n\n${p.options.map((o) => `• ${nm(o)}`).join('\n')}\n\n${left(p.closesAt)}. Vote on bookd: ${location.href.split('#')[0]}#votes`;
}
async function afterClose(id, r) { if (!r) return; const p = poll(id); if (p?.winnerId) sheet(resultSheet(p)); else if (p?.tied) toast(p.voted ? "It's a tie. Pick the winner." : 'Nobody voted. Pick one yourself.'); }
const startPoll = async (args) => { const r = await run('startPoll', { chapterId: chapter().id, closesAt: Date.parse(S.d.closes), ...args }); if (r) { goVotes(); shareSheet('The vote is on', pollText(poll(r.pollId))); } };

const on = {
  shut, tab: (e) => { if (e.to === 'club') S.hub = false; goTab(e.to); },
  hub: () => { S.hub = true; goTab('club'); }, ctab: (e) => { S.clubTab = e.to; draw(); }, votes: () => goVotes(),
  from: (e) => { S.from = e.to; draw(); }, sort: (e) => { S.sort = e.to; draw(); }, list: (e) => { S.list[e.kind] = S.list[e.kind] === e.id ? null : e.id || null; draw(); },
  tog: (e, b) => { const { on: l } = S.d, i = l.indexOf(e.id); if (i < 0) l.push(e.id); else l.splice(i, 1); b.setAttribute('aria-pressed', String(i < 0)); },
  hue: (e, b) => { S.d.hue = +e.n; b.parentNode.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); },
  'add-tbr': () => { sheet(pickSheet, { find: finder('tbr'), on: S.list.tbr ? [S.list.tbr] : [] }); $('#bk-q')?.focus(); },
  'add-read': () => { sheet(pickSheet, { find: finder('read') }); $('#bk-q')?.focus(); },
  keep: (e) => run('addTbr', { bookId: e.id }, 'On your TBR'),
  'nom-tbr': (e) => sheet(nomSheet, { book: inTbr(e.key).book }),
  'tbr-edit': (e) => sheet(tbrEdit, { key: e.key, on: listIds('tbr', e.key), note: inTbr(e.key).note }),
  'save-tbr': () => run('editTbr', { key: S.d.key, note: S.d.note, listIds: S.d.on }, 'Saved'),
  'drop-tbr': () => run('dropTbr', { key: S.d.key }, 'Taken off your TBR'),
  'did-read': async (e) => { if (await run('addRead', { bookId: inTbr(e.key).book.id, readAt: Date.now() - 1000 }, 'Moved to your history')) on.rank(e); },
  'read-edit': (e) => { const x = inHistory(e.key); sheet(readEdit, { key: e.key, bookId: x.book.id, on: listIds('read', e.key), date: x.readAt ? input(x.readAt).slice(0, 10) : '', was: x.readAt }); },
  'save-read': async () => { const d = S.d; if (!(await run('listRead', { key: d.key, bookId: d.bookId, listIds: d.on }, null, true))) return; const was = d.was ? input(d.was).slice(0, 10) : ''; if (d.date !== was) await run('setReadDate', { key: d.key, readAt: dayAt(d.date) }, 'Saved'); else { shut(); toast('Saved'); } },
  'drop-read': () => run('dropRead', { key: S.d.key }, 'Taken out of your history'),
  'list-form': (e) => { const l = S.v.lists.find((x) => x.id === e.id); sheet(listForm, { kind: e.kind, id: e.id, key: e.key, hue: l ? l.hue : listsOf(e.kind).length % HUES.length }); },
  'drop-list': async () => { const { id, kind } = S.d; if (await run('dropList', { listId: id }, 'Deleted')) { S.list[kind] = null; draw(); } },
  perm: (e) => { const { club } = chapter(), now = !club.perms[e.k]; run('setPerms', { clubId: club.id, ...club.perms, [e.k]: now }, now ? 'Moderators decide for their chapters' : 'You decide for the whole club'); },
  ask: (e) => sheet(askSheet, { id: e.id }), suggest: (e) => sheet(suggestSheet, { id: e.id }),
  'q-open': (e) => { S.d.edit = e.id; paint(); $('#q-e')?.focus(); }, 'q-stop': () => { S.d.edit = null; paint(); },
  'q-move': (e) => ask('moveQuestion', { questionId: e.id, up: !!e.up }), 'q-drop': (e) => ask('dropQuestion', { questionId: e.id }),
  'q-pick': (e) => ask('pickQuestion', { questionId: e.id, in: !!e.in }, e.in ? 'On the list' : 'Left out'),
  'q-invite': () => ask('openQuestions', { open: !askRead().questions.open }),
  'q-share': () => { const { id } = S.d, c = chapter(); confirmSheet('Share the questions now?', `Everyone in ${c.name} sees them straight away. You can still edit them, but you can't make them a draft again.`, 'Share now', () => run('shareQuestions', { chapterId: c.id, readId: id }, 'Questions shared')); }, gate: (e) => { S.signup = e.to === 'up' ? true : 'in'; draw(); },
  demo: async (e) => { try { setView(await S.api.demoIn(e.u)); await entered(); } catch (x) { oops(x); } },
  reset: () => confirmSheet('Reset the preview?', 'This puts the sample clubs back how they started.', 'Reset the preview', async () => { S.api.reset(); shut(); setView(null); S.picks = {}; draw(true); }),
  yes: () => S.d.go(),
  me: () => sheet(() => frame('Your account', h`<form data-form="me" class="stack">${field('me-n', 'name', 'Your name', S.v.me.name, 40)}<p class="soft small">Username: ${S.v.me.username}</p><button class="btn full">Save name</button></form><button class="link" data-do="signout">Sign out</button>`)),
  signout: async () => { await S.api.signOut(); shut(); setView(null); S.tab = 'home'; S.hub = false; S.list = { tbr: null, read: null }; S.picks = {}; draw(true); },
  switcher: () => (S.v.chapters.length > 1 ? sheet(() => frame('Your chapters', h`<div>${S.v.chapters.map(clubCard)}</div>`)) : on.hub()),
  go: (e) => { S.ch = e.id; S.hub = false; shut(); goTab(S.tab === 'club' ? 'club' : 'home'); },
  book: (e) => { const x = inHistory(e.key) || findRead(e.key) || inTbr(e.key); if (x) sheet(bookSheet(x.book)); },
  idea: (e) => { const n = chapter().ideas.find((x) => x.id === e.id); sheet(bookSheet(n.book, h`${n.why ? h`<p>${n.by.name}: ${n.why}</p>` : ''}${n.by.id === S.v.me.id || isMod(chapter()) ? h`<button class="link" data-do="drop" data-id="${n.id}">Remove from the pile</button>` : ''}`)); },
  drop: (e) => run('dropNom', { nomId: e.id }, 'Removed'),
  like: (e) => run('likeNom', { nomId: e.id }),
  rsvp: (e) => run('rsvp', { meetingId: e.id, answer: e.a }, { yes: "You're in", maybe: 'Marked as maybe', no: "You'll be missed" }[e.a]),
  join: (e) => joinWith({ chapterId: e.id }),
  'join-token': (e) => joinWith({ token: S.token, chapterId: e.id }),
  leave: () => { const c = chapter(); confirmSheet(`Leave ${c.name}?`, `${c.open ? 'You can rejoin any time.' : "It's private, so you'd need a new invite to come back."} Your rankings are kept.`, 'Leave chapter', () => run('leave', { chapterId: c.id }, `You left ${c.name}`)); },

  pick: (e) => { const p = poll(e.poll), now = S.picks[p.id] || p.mine || []; S.picks[p.id] = p.multi ? (now.includes(e.o) ? now.filter((x) => x !== e.o) : [...now, e.o]) : [e.o]; draw(); },
  cast: async (e) => { if (await run('vote', { pollId: e.id, picks: S.picks[e.id] }, 'Vote counted')) { delete S.picks[e.id]; draw(); } },
  'close-poll': (e) => { const p = poll(e.id); confirmSheet('End the vote now?', `${p.voted} of ${p.eligible} have voted. The option in front wins, and nobody can vote after this.`, 'End vote', async () => afterClose(e.id, await run('closePoll', { pollId: e.id }))); },
  tie: async (e) => afterClose(e.id, await run('breakTie', { pollId: e.id, optionId: e.o })),
  'cancel-poll': (e) => confirmSheet('Delete this vote?', "All votes in it are lost and nothing wins. This can't be undone.", 'Delete vote', () => run('cancelPoll', { pollId: e.id }, 'Vote deleted')),
  extend: (e) => sheet(() => frame('Change end time', h`<form data-form="extend" class="stack"><label>Voting ends<input id="ex-at" name="at" type="datetime-local" required value="${input(poll(e.id).closesAt)}"></label><button class="btn full">Save end time</button></form>`), { id: e.id }),
  result: (e) => sheet(resultSheet(poll(e.id))),
  'share-poll': (e) => shareSheet('Share to the group chat', pollText(poll(e.id))),
  copy: async (e) => { try { await navigator.clipboard.writeText(e.text || S.d.text); toast('Copied'); } catch { toast('Press and hold the text to copy it'); } },

  'new-poll': () => sheet(pollSheet, { theme: '', note: '', opts: [], multi: false, ends: 3, closes: input(evening(3)), find: null }),
  'new-meet': () => sheet(meetPollSheet, { note: '', opts: [21, 22].map((n) => ({ when: input(evening(n) - HOUR), place: '' })), ends: 3, closes: input(evening(3)) }),
  ends: (e) => { S.d.ends = +e.n; S.d.closes = input(evening(+e.n)); paint(); },
  multi: () => { S.d.multi = !S.d.multi; paint(); },
  'opt-x': (e) => { S.d.opts.splice(+e.i, 1); paint(); },
  'opt-add': () => { S.d.find = finder('poll'); paint(); sheetEl.scrollTop = 0; $('#bk-q')?.focus(); },
  'opt-idea': (e) => { S.d.opts.push({ blurb: '', ...S.v.chapters.flatMap((c) => c.ideas).find((n) => n.id === e.id).book }); paint(); },
  'slot-add': () => { S.d.opts.push({ when: S.d.opts.at(-1).when, place: S.d.opts.at(-1).place }); paint(); },
  'poll-back': () => { S.d.find = null; paint(); },
  'start-poll': () => startPoll({ kind: 'book', theme: S.d.theme, note: S.d.note, multi: S.d.multi, options: S.d.opts }),
  'start-meet': () => startPoll({ kind: 'meet', note: S.d.note, tz: myTz, options: S.d.opts.map((o) => ({ at: Date.parse(o.when), place: o.place })) }),

  nominate: () => { sheet(pickSheet, { find: finder('nominate') }); $('#bk-q')?.focus(); },
  'set-now': () => { sheet(pickSheet, { find: finder('now') }); $('#bk-q')?.focus(); },
  'type-in': () => { S.d.find.book = { title: S.d.find.q, author: '', blurb: '' }; paint(); },
  'find-back': () => { S.d.find.book = null; paint(); },
  hit: async (e) => {
    const f = S.d.find, b = (f.book = { ...f.list[+e.i] }); f.wait = !b.blurb && !!b.olKey; paint(); sheetEl.scrollTop = 0;
    if (!f.wait) return;
    const t = await S.api.describe(b.olKey).catch(() => ''); f.wait = false;
    const box = $('#bk-b', sheetEl); if (S.d?.find?.book === b && box) { box.placeholder = 'Add a line or two'; if (!box.value) box.value = t; }
  },

  rank: (e) => { const x = inHistory(e.key) || findRead(e.key); sheet(rankSheet, { step: 'feel', book: x.book, note: x.note || x.myNote || '' }); },
  feel: (e) => { const d = S.d; d.feel = e.f; d.group = ranked().filter((x) => x.feel === e.f && x.key !== d.book.key); d.lo = 0; d.hi = d.group.length; d.step = d.hi ? 'versus' : 'done'; paint(); },
  'feel-back': () => { S.d.step = 'feel'; paint(); },
  more: (e) => { const d = S.d, mid = (d.lo + d.hi) >> 1; if (e.w === 'new') d.hi = mid; else d.lo = mid + 1; if (e.w === 'same') d.hi = d.lo; if (d.lo >= d.hi) d.step = 'done'; paint(); },
  'save-rank': async () => { const d = S.d; if (await run('rankBook', { bookId: d.book.id, feel: d.feel, index: d.lo, note: d.note }, 'Ranked')) sheet(bookSheet(inHistory(d.book.key).book)); },

  open: () => { const c = chapter(); run('editChapter', { chapterId: c.id, open: !c.open }, c.open ? 'Now invite only' : 'Now open to anyone'); },
  invite: () => sheet(inviteSheet),
  send: (e) => sheet(sendSheet([e.id])),
  unvite: (e) => run('revokeInvite', { inviteId: e.id }, 'Invite cancelled'),
  'share-link': () => { const c = chapter(); shareSheet('Share invite link', `Join ${c.club.name} ${c.name} on bookd${c.now ? `. We're reading ${c.now.book.title}` : ''}: ${linkFor(c.shareToken)}`, localNote()); },
  'reset-link': () => { const c = chapter(); confirmSheet('Replace the link?', 'The old link stops working straight away.', 'Replace link', async () => { if (await run('resetLink', { chapterId: c.id }, 'New link ready', true)) sheet(inviteSheet); }); },
  person: (e) => { const c = chapter(), p = c.members.find((m) => m.id === e.id), own = c.role === 'owner'; sheet(() => frame(p.name, h`<div class="menu">${own ? h`<button data-do="mod">${p.mod ? 'Remove as moderator' : 'Make moderator'}</button>` : ''}<button class="danger" data-do="kick">Remove from ${c.name}</button>${own ? h`<button class="danger" data-do="kick" data-all="1">Remove from the whole club</button>` : ''}</div>`), { p }); },
  mod: () => { const { p } = S.d; run('setMod', { chapterId: chapter().id, userId: p.id, mod: !p.mod }, p.mod ? `${first(p.name)} is no longer a moderator` : `${first(p.name)} is now a moderator`); },
  kick: (e) => { const { p } = S.d, c = chapter(); confirmSheet(`Remove ${p.name}?`, `They lose access to ${e.all ? `every ${c.club.name} chapter` : c.name} and need a new personal invite to come back.`, `Remove ${first(p.name)}`, () => run('kick', { chapterId: c.id, userId: p.id, wholeClub: !!e.all }, `${first(p.name)} was removed`)); },
  'new-club': () => sheet(newClub), 'club-form': () => sheet(editClub), 'chapter-form': (e) => sheet(chapterForm, { id: e.id }),
  'del-chapter': () => { const x = S.v.chapters.find((c) => c.id === S.d.id); confirmSheet(`Delete ${x.name}?`, `Its members, votes, meetings and history go with it. This can't be undone.`, 'Delete chapter', () => run('deleteChapter', { chapterId: x.id }, `${x.name} was deleted`)); },
  meeting: (e) => sheet(meetingForm, { id: e.id }),
  'del-meeting': () => { const { id } = S.d; confirmSheet('Cancel this meeting?', 'It disappears for everyone. bookd does not message people yet, so let the group know.', 'Cancel meeting', () => run('cancelMeeting', { meetingId: id }, 'Meeting cancelled')); },
  wrap: () => { const c = chapter(); confirmSheet(`Wrap up ${c.now.book.title}?`, c.next.length ? `It moves to History, and ${c.next[0].book.title} becomes the current book.` : 'It moves to History. You can start a vote for the next one.', 'Wrap up', () => run('finishRead', { chapterId: c.id }, 'Moved to History')); },
};
const forms = {
  signin: async (f) => { setView(await S.api.signIn(f.username, f.password)); await entered(); },
  signup: async (f) => { setView(await S.api.signUp(S.api.preview ? { name: f.name, username: `guest-${Math.random().toString(36).slice(2, 8)}` } : f)); await entered(true); },
  me: (f) => run('editProfile', f, 'Name saved'),
  search: async (f) => {
    const d = S.d?.find; Object.assign(d, { q: f.q, list: null, msg: '', wait: true }); paint();
    try { const r = await S.api.search(f.q); d.list = r.books; d.msg = r.limited ? `This preview can't reach Open Library, so it searches ${r.books.length ? 'a short sample list' : 'a short sample list and found nothing'}. You can type any book in.` : r.books.length ? '' : 'No matches. Try fewer words, or type it in.'; } catch (e) { d.msg = e.message; }
    d.wait = false; if (S.d?.find === d && !d.book) { paint(); $('#bk-q')?.focus(); }
  },
  book: async (f) => {
    const p = S.d.find, book = { ...p.book, title: f.title, author: f.author, year: f.year, pages: f.pages, blurb: f.blurb };
    if (p.for === 'poll') { S.d.opts.push(book); S.d.find = null; paint(); return; }
    if (p.for === 'nominate') await run('nominate', { chapterId: chapter().id, book, why: f.why }, 'Added to the ideas pile');
    else if (p.for === 'tbr') await run('addTbr', { book, note: f.note, listIds: S.d.on }, 'On your TBR');
    else if (p.for === 'read') { const r = await run('addRead', { book, readAt: dayAt(f.date) }); if (r) on.rank({ key: r.key }); }
    else await run('setNow', { chapterId: chapter().id, book }, 'Happy reading');
  },
  nom: async (f) => { if (await run('nominate', { chapterId: f.chapterId, bookId: S.d.book.id, why: f.why }, 'Nominated for the next vote')) { S.ch = f.chapterId; draw(); } },
  list: async (f) => { const { kind, id, key, hue } = S.d, r = await run('saveList', { kind, listId: id, key, name: f.name, about: f.about, hue }, id ? 'Saved' : kind === 'tbr' ? 'Theme ready' : 'List ready'); if (r && !key) { S.list[kind] = r.listId; draw(); } },
  'q-add': async (f) => { if (await ask('addQuestion', { text: f.text })) $('#q-n')?.focus(); },
  'q-edit': (f) => ask('editQuestion', { questionId: S.d.edit, text: f.text }),
  'q-suggest': (f) => run('suggestQuestion', { chapterId: chapter().id, readId: S.d.id, text: f.text }, 'Suggestion sent'),
  extend: (f) => run('extendPoll', { pollId: S.d.id, closesAt: Date.parse(f.at) }, 'End time changed'),
  invite: async (f) => { const c = chapter(), r = await run('invite', { clubId: c.club.id, chapterId: 'chapterId' in f ? f.chapterId || null : c.id, to: f.to }, null, true); if (r) sheet(sendSheet(r.inviteIds)); },
  club: async (f) => { const r = await run('createClub', { ...f, open: !!f.open }, 'Your club is ready. Invite some readers.'); if (r) { S.ch = r.chapterId; S.hub = false; S.clubTab = 'people'; goTab('club'); } },
  'edit-club': (f) => run('editClub', { clubId: chapter().club.id, ...f }, 'Changes saved'),
  chapter: async (f) => { const id = S.d.id, r = id ? await run('editChapter', { chapterId: id, ...f, open: !!f.open }, 'Changes saved') : await run('addChapter', { clubId: chapter().club.id, ...f, open: !!f.open }, 'Chapter added'); if (r && !id) { S.ch = r.chapterId; draw(true); } },
  meeting: (f) => run('setMeeting', { chapterId: chapter().id, meetingId: S.d.id, at: Date.parse(f.at), tz: myTz, place: f.place, note: f.note }, 'Meeting saved'),
};

document.addEventListener('click', (ev) => { const b = ev.target.closest('[data-do]'); if (!b || b.disabled) { if (ev.target === sheetEl) shut(); return; } Promise.resolve(on[b.dataset.do]?.(b.dataset, b)).catch(oops); });
document.addEventListener('submit', async (ev) => { ev.preventDefault(); const f = ev.target, btn = $('button:not([type=button])', f); const err = $('.err', f.closest('dialog') || f); if (err) err.textContent = ''; if (btn) btn.disabled = true; try { await forms[f.dataset.form](Object.fromEntries(new FormData(f))); } catch (e) { oops(e); } finally { if (btn) btn.disabled = false; } });
document.addEventListener('input', (ev) => {
  const el = ev.target;
  if ('filter' in el.dataset) { const q = el.value.toLowerCase(); appEl.querySelectorAll('[data-text]').forEach((x) => { x.hidden = !x.dataset.text.includes(q); x.style.display = x.hidden ? 'none' : ''; }); }
  if (!el.dataset.k || !S.d) return;
  const path = el.dataset.k.split('.'), last = path.pop(); path.reduce((o, k) => o[k], S.d)[last] = el.value;
  if (last === 'closes') { S.d.ends = 0; sheetEl.querySelectorAll('[data-do=ends]').forEach((b) => b.setAttribute('aria-pressed', 'false')); }
});
// A cover photo that fails to load reveals the drawn one underneath.
document.addEventListener('error', (ev) => { if (ev.target.matches?.('.cover img')) ev.target.remove(); }, true);

/* ---------- start ---------- */
async function entered() {
  S.tab = 'home';
  if (S.token) await offer(); else if (!S.v.chapters.length) S.tab = 'club';
  draw(true);
}
async function offer() {
  const inv = S.invite; if (!inv) { if (!S.v.chapters.length) S.tab = 'club'; toast('That invite link has expired. Ask for a new one.'); S.token = null; return; }
  if (inv.chapters.length === 1) return joinWith({ token: S.token, chapterId: inv.chapters[0].id }, inv.club.name);
  sheet(() => frame(`Join ${inv.club.name}`, h`<p>Pick the chapter you'll go to.</p>${inv.chapters.map((c) => h`<div class="slot"><h3>${c.name}</h3><p class="small">${c.about}</p><p class="small soft">${plural(c.members, 'member')}</p><button class="btn small" style="margin-top:10px" data-do="join-token" data-id="${c.id}">Join ${c.name}</button></div>`)}`));
}
async function route() {
  const x = location.hash.slice(1), t = /^join-(\w+)$/.exec(x)?.[1];
  if (t) { S.token = t; S.invite = await S.api.invite(t).catch(() => null); if (S.v) await offer(); }
  else if (x === 'votes') { S.tab = 'club'; S.hub = false; S.clubTab = 'votes'; }
  else if (TABS.some(([k]) => k === x)) S.tab = x;
}
async function refresh() {
  if (!S.v || S.busy || sheetEl.open || document.hidden || appEl.contains(document.activeElement) && document.activeElement.matches('input,textarea')) return;
  try { const v = await S.api.refresh(); if (JSON.stringify(v) !== JSON.stringify(S.v)) { setView(v); draw(); } } catch (e) { if (e.status === 401) { setView(null); draw(true); } }
}
S.api = await connect(); setView(S.api.first); await route(); draw();
addEventListener('hashchange', async () => { await route(); draw(true); });
document.addEventListener('visibilitychange', refresh); setInterval(refresh, 20000);
