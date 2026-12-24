import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyDb, act, addUser, view, settle, peekInvite, scores, tasteMatch } from '../public/core.js';
import { seed } from '../public/seed.js';

const NOW = Date.parse('2026-12-21T22:00-05:00'), H = 36e5, D = 24 * H;
const bk = (t, extra) => ({ title: t, author: 'A. Writer', blurb: `${t} in a line.`, ...extra });
function world() {
  const db = emptyDb(); const u = {};
  for (const n of ['owner', 'modd', 'ann', 'bob', 'cat']) u[n] = addUser(db, { username: n, name: n }, NOW).id;
  const go = (who, a, args, t = NOW) => act(db, u[who], a, args, t);
  const { chapterId } = go('owner', 'createClub', { name: 'Club', about: 'x', chapterName: 'East', open: true });
  for (const n of ['modd', 'ann', 'bob', 'cat']) go(n, 'join', { chapterId });
  go('owner', 'setMod', { chapterId, userId: u.modd, mod: true });
  const see = (who, t = NOW) => view(db, u[who], t).chapters.find((c) => c.id === chapterId);
  const poll = (extra = {}) => go('modd', 'startPoll', { chapterId, kind: 'book', theme: 'T', closesAt: NOW + D, options: [bk('One'), bk('Two'), bk('Three')], ...extra }).pollId;
  const opt = (id, i) => db.polls[id].options[i].id;
  return { db, u, go, chapterId, see, poll, opt, clubId: db.chapters[chapterId].clubId };
}

test('only moderators start votes, with 2 to 7 described books', () => {
  const w = world(), base = { chapterId: w.chapterId, closesAt: NOW + D };
  assert.throws(() => w.go('ann', 'startPoll', { ...base, options: [bk('1'), bk('2')] }), /moderator/);
  assert.throws(() => w.poll({ options: [bk('1')] }), /between 2 and 7/);
  assert.throws(() => w.poll({ options: Array.from({ length: 8 }, (_, i) => bk(`B${i}`)) }), /between 2 and 7/);
  assert.throws(() => w.poll({ options: [bk('1'), bk('2', { blurb: '' })] }), /description/);
  assert.throws(() => w.poll({ options: [bk('1'), bk('1')] }), /twice/);
  assert.throws(() => w.poll({ closesAt: NOW - 1 }), /future/);
  w.poll({ options: Array.from({ length: 7 }, (_, i) => bk(`B${i}`)) });
  assert.throws(() => w.poll(), /Close the current/);
});
test('counts stay hidden until you vote; votes can change; winner starts reading', () => {
  const w = world(), id = w.poll();
  w.go('ann', 'vote', { pollId: id, picks: [w.opt(id, 1)] });
  assert.equal(w.see('bob').polls[0].options[1].votes, null);
  assert.equal(w.see('bob').polls[0].voted, 1);
  assert.equal(w.see('ann').polls[0].options[1].votes, 1);
  w.go('ann', 'vote', { pollId: id, picks: [w.opt(id, 0)] });
  assert.deepEqual(w.see('ann').polls[0].options.map((o) => o.votes), [1, 0, 0]);
  assert.throws(() => w.go('ann', 'vote', { pollId: id, picks: [w.opt(id, 0), w.opt(id, 1)] }), /just one/);
  assert.throws(() => w.go('ann', 'closePoll', { pollId: id }), /moderator/);
  w.go('modd', 'closePoll', { pollId: id });
  assert.equal(w.see('ann').now.book.title, 'One');
  assert.throws(() => w.go('bob', 'vote', { pollId: id, picks: [w.opt(id, 0)] }), /closed/);
  assert.ok(!JSON.stringify(view(w.db, w.u.ann, NOW)).includes('ballots'));
});
test('the timer closes a vote, and the winner queues behind the current book', () => {
  const w = world();
  w.go('modd', 'setNow', { chapterId: w.chapterId, book: bk('Current') });
  const id = w.poll();
  w.go('bob', 'vote', { pollId: id, picks: [w.opt(id, 2)] });
  assert.equal(settle(w.db, NOW + D - 1), false);
  assert.equal(settle(w.db, NOW + D), true);
  assert.equal(w.see('ann').now.book.title, 'Current');
  assert.equal(w.see('ann').next[0].book.title, 'Three');
  w.go('modd', 'finishRead', { chapterId: w.chapterId }, NOW + 2 * D);
  assert.equal(w.see('ann').now.book.title, 'Three');
  assert.equal(w.see('ann').past[0].book.title, 'Current');
});
test('a late vote is refused even if the timer has not been swept yet', () => {
  const w = world(), id = w.poll();
  assert.throws(() => w.go('bob', 'vote', { pollId: id, picks: [w.opt(id, 0)] }, NOW + D + 1), /closed/);
});
test('ties and empty votes go to the moderator', () => {
  const w = world(), id = w.poll();
  w.go('ann', 'vote', { pollId: id, picks: [w.opt(id, 0)] }); w.go('bob', 'vote', { pollId: id, picks: [w.opt(id, 1)] });
  w.go('modd', 'closePoll', { pollId: id });
  assert.equal(w.see('ann').polls[0].tied.length, 2);
  assert.equal(w.see('ann').now, null);
  assert.throws(() => w.go('modd', 'breakTie', { pollId: id, optionId: w.opt(id, 2) }), /tied/);
  w.go('modd', 'breakTie', { pollId: id, optionId: w.opt(id, 1) });
  assert.equal(w.see('ann').now.book.title, 'Two');
  const e = w.poll({ options: [bk('X'), bk('Y')] }); w.go('modd', 'closePoll', { pollId: e });
  assert.equal(w.see('ann').polls.find((p) => p.id === e).tied.length, 2);
});
test('meeting votes take several picks and create the meeting', () => {
  const w = world();
  const { pollId: id } = w.go('modd', 'startPoll', { chapterId: w.chapterId, kind: 'meet', tz: 'America/Toronto', closesAt: NOW + D, options: [{ at: NOW + 5 * D, place: 'Cafe' }, { at: NOW + 6 * D, place: 'Pub' }] });
  w.go('ann', 'vote', { pollId: id, picks: [w.opt(id, 0), w.opt(id, 1)] }); w.go('bob', 'vote', { pollId: id, picks: [w.opt(id, 1)] });
  w.go('modd', 'closePoll', { pollId: id });
  const m = w.see('ann').meetings[0];
  assert.equal(m.place, 'Pub');
  w.go('ann', 'rsvp', { meetingId: m.id, answer: 'yes' });
  assert.equal(w.see('bob').meetings[0].yes.length, 1);
  w.go('modd', 'setMeeting', { chapterId: w.chapterId, meetingId: m.id, at: NOW + 7 * D, place: 'Pub' });
  assert.equal(w.see('ann').meetings[0].mine, null, 'moving the meeting clears answers');
});
test('ideas pile: nominate, me too, no repeats', () => {
  const w = world();
  w.go('ann', 'nominate', { chapterId: w.chapterId, book: bk('Idea'), why: 'because' });
  assert.throws(() => w.go('bob', 'nominate', { chapterId: w.chapterId, book: bk('  idea ') }), /already in the ideas pile/);
  const n = w.see('bob').ideas[0]; w.go('bob', 'likeNom', { nomId: n.id });
  assert.equal(w.see('bob').ideas[0].likes, 2);
  assert.throws(() => w.go('bob', 'dropNom', { nomId: n.id }), /moderator/);
  const id = w.poll({ options: [bk('Idea'), bk('Other')] });
  w.go('ann', 'vote', { pollId: id, picks: [w.opt(id, 0)] }); w.go('modd', 'closePoll', { pollId: id });
  assert.equal(w.see('ann').ideas.length, 0, 'the winner leaves the pile');
  assert.throws(() => w.go('bob', 'nominate', { chapterId: w.chapterId, book: bk('Idea') }), /already on the reading list/);
});
const me = (w, who, t = NOW) => view(w.db, w.u[who], t);
const titles = (w, who) => me(w, who).history.filter((e) => e.pos).sort((a, b) => a.pos - b.pos).map((e) => e.book.title).join('');
test('one overall ranking across clubs and personal reading', () => {
  const w = world(), ids = [];
  for (const t of ['A', 'B', 'C']) { w.go('modd', 'setNow', { chapterId: w.chapterId, book: bk(t) }); ids.push(w.see('ann').now.book.id); w.go('modd', 'finishRead', { chapterId: w.chapterId }); }
  w.go('ann', 'rankBook', { bookId: ids[0], feel: 'loved', index: 0 });
  w.go('ann', 'rankBook', { bookId: ids[1], feel: 'loved', index: 0, note: 'top' });
  w.go('ann', 'rankBook', { bookId: ids[2], feel: 'nope', index: 9 });
  assert.equal(titles(w, 'ann'), 'BAC');
  w.go('ann', 'rankBook', { bookId: ids[1], feel: 'fine', index: 0 });
  assert.equal(titles(w, 'ann'), 'ABC', 're-ranking moves, never duplicates');
  // a personal book joins the same list, and moves the club score
  const before = w.see('bob').past.find((r) => r.book.title === 'A').clubScore;
  const { bookId } = w.go('ann', 'addRead', { book: bk('P'), readAt: NOW - 40 * D });
  w.go('ann', 'rankBook', { bookId, feel: 'loved', index: 0 });
  assert.equal(titles(w, 'ann'), 'PABC');
  assert.ok(w.see('bob').past.find((r) => r.book.title === 'A').clubScore < before);
  // the same book in a second club is already ranked, and is listed once
  const c2 = w.go('ann', 'createClub', { name: 'Two', chapterName: 'Only' }).chapterId;
  w.go('ann', 'setNow', { chapterId: c2, book: bk('A') });
  assert.ok(me(w, 'ann').chapters.find((c) => c.id === c2).now.myScore >= 7);
  const a = me(w, 'ann').history.filter((e) => e.book.title === 'A');
  assert.equal(a.length, 1); assert.deepEqual(a[0].clubs.map((c) => c.name).sort(), ['Club', 'Two']);
  assert.throws(() => w.go('bob', 'rankBook', { bookId, feel: 'loved', index: 0 }), /gone/, "other people's personal books are out of reach");
});
test('history says where each book was read, and survives leaving the club', () => {
  const w = world();
  for (const t of ['A', 'B']) { w.go('modd', 'setNow', { chapterId: w.chapterId, book: bk(t) }); w.go('modd', 'finishRead', { chapterId: w.chapterId }, NOW + H); }
  w.go('ann', 'addRead', { book: bk('Solo') });
  const h = () => Object.fromEntries(me(w, 'ann').history.map((e) => [e.book.title, e]));
  assert.deepEqual(h().Solo.clubs, []); assert.equal(h().Solo.readAt, null); assert.equal(h().A.clubs[0].name, 'Club');
  w.go('ann', 'setReadDate', { key: h().Solo.key, readAt: NOW + D }); assert.equal(h().Solo.readAt, null, 'no finishing books in the future');
  w.go('ann', 'dropRead', { key: h().B.key }); assert.equal(h().B, undefined, 'marked as not read');
  w.go('ann', 'rankBook', { bookId: h().A.book.id, feel: 'loved', index: 0 });
  assert.ok(!JSON.stringify(me(w, 'bob')).includes('Solo'), 'personal reading stays personal');
  w.go('ann', 'leave', { chapterId: w.chapterId });
  assert.equal(h().A.clubs[0].name, 'Club');
  // someone who joins later does not inherit books they never read
  const nu = addUser(w.db, { username: 'late', name: 'L' }, NOW).id; act(w.db, nu, 'join', { chapterId: w.chapterId }, NOW + 2 * D);
  assert.equal(view(w.db, nu, NOW + 2 * D).history.length, 0);
});
test('TBR: themes, notes, nominate, and leaving the pile once read', () => {
  const w = world();
  const { listId } = w.go('ann', 'saveList', { kind: 'tbr', name: 'Cozy', about: 'Snow', hue: 2 });
  assert.throws(() => w.go('ann', 'saveList', { kind: 'tbr', name: 'cozy ' }), /already have/);
  const { key } = w.go('ann', 'addTbr', { book: bk('Want'), note: 'from Bob', listIds: [listId] });
  assert.throws(() => w.go('ann', 'addTbr', { book: bk('want') }), /already on your TBR/);
  assert.deepEqual(me(w, 'ann').lists[0].keys, [key]);
  assert.equal(me(w, 'bob').tbr.length, 0); assert.equal(me(w, 'bob').lists.length, 0);
  assert.throws(() => w.go('bob', 'saveList', { listId, name: 'Mine now' }), /gone/);
  w.go('bob', 'dropList', { listId }); assert.equal(me(w, 'ann').lists.length, 1);
  w.go('ann', 'nominate', { chapterId: w.chapterId, bookId: me(w, 'ann').tbr[0].book.id, why: 'please' });
  assert.equal(w.see('bob').ideas[0].book.title, 'Want'); assert.ok(!JSON.stringify(me(w, 'bob')).includes('from Bob'), 'the note to self is not shared');
  w.go('bob', 'addTbr', { bookId: w.see('bob').ideas[0].book.id }); assert.equal(me(w, 'bob').tbr.length, 1);
  w.go('ann', 'addRead', { bookId: me(w, 'ann').tbr[0].book.id });
  assert.equal(me(w, 'ann').tbr.length, 0); assert.deepEqual(me(w, 'ann').lists[0].keys, []); assert.equal(me(w, 'ann').history.length, 1);
  const { listId: fav } = w.go('ann', 'saveList', { kind: 'read', name: 'Best endings', key });
  assert.deepEqual(me(w, 'ann').lists.find((l) => l.id === fav).keys, [key]);
  w.go('ann', 'listRead', { key, listIds: [] }); assert.deepEqual(me(w, 'ann').lists.find((l) => l.id === fav).keys, []);
});
test('questions stay a draft until the meeting starts', () => {
  const w = world(), at = NOW + 2 * D;
  w.go('modd', 'setNow', { chapterId: w.chapterId, book: bk('Q') });
  w.go('modd', 'setMeeting', { chapterId: w.chapterId, at, place: 'Cafe' });
  const a = { chapterId: w.chapterId, readId: w.see('modd').now.id }, qs = (who, t) => w.see(who, t).now.questions;
  assert.throws(() => w.go('ann', 'addQuestion', { ...a, text: 'Hi?' }), /moderator/);
  assert.throws(() => w.go('ann', 'suggestQuestion', { ...a, text: 'Hi?' }), /suggestions/);
  w.go('modd', 'addQuestion', { ...a, text: 'SECRET one' }); w.go('modd', 'addQuestion', { ...a, text: 'SECRET two' });
  w.go('modd', 'openQuestions', { ...a, open: true });
  w.go('ann', 'suggestQuestion', { ...a, text: 'From Ann' }); w.go('bob', 'suggestQuestion', { ...a, text: 'From Bob' });
  assert.ok(!JSON.stringify(me(w, 'ann')).includes('SECRET') && !JSON.stringify(me(w, 'ann')).includes('From Bob'), 'members see neither the draft nor each other');
  assert.equal(qs('ann').mine.length, 1); assert.equal(qs('modd').suggested.length, 2);
  const [x, y] = qs('modd').suggested;
  w.go('modd', 'pickQuestion', { ...a, questionId: x.id, in: true }); w.go('modd', 'pickQuestion', { ...a, questionId: y.id, in: false });
  w.go('modd', 'moveQuestion', { ...a, questionId: x.id, up: true });
  assert.equal(settle(w.db, at - 1), false); assert.equal(qs('ann', at - 1).items.length, 0);
  assert.equal(settle(w.db, at), true);
  assert.deepEqual(qs('ann', at).items.map((q) => q.text), ['SECRET one', 'From Ann', 'SECRET two']);
  assert.equal(qs('ann', at).items[1].by.name, 'ann'); assert.ok(!JSON.stringify(me(w, 'ann', at)).includes('From Bob'));
  w.go('modd', 'finishRead', { chapterId: w.chapterId }, at + D);
  assert.equal(w.see('ann', at + D).past[0].questions.items.length, 3, 'still there in history');
});
test('wrapping up before the meeting still publishes that book\'s questions; sharing early works', () => {
  const w = world(), at = NOW + 2 * D;
  w.go('modd', 'setNow', { chapterId: w.chapterId, book: bk('Q1') }); w.go('modd', 'setNow', { chapterId: w.chapterId, book: bk('Q2') });
  w.go('modd', 'setMeeting', { chapterId: w.chapterId, at, place: 'Cafe' });
  w.go('modd', 'addQuestion', { chapterId: w.chapterId, readId: w.see('modd').now.id, text: 'One?' });
  w.go('modd', 'finishRead', { chapterId: w.chapterId }, NOW + D); settle(w.db, at);
  assert.equal(w.see('ann', at).past[0].questions.items.length, 1); assert.equal(w.see('ann', at).now.questions.shared, false);
  const a = { chapterId: w.chapterId, readId: w.see('modd', at).now.id };
  assert.throws(() => w.go('modd', 'shareQuestions', a, at), /at least one/);
  w.go('modd', 'addQuestion', { ...a, text: 'Two?' }, at); w.go('modd', 'shareQuestions', a, at);
  assert.equal(w.see('ann', at).now.questions.items.length, 1);
});
test('the owner can keep books and questions at club level', () => {
  const w = world();
  const { chapterId: west } = w.go('owner', 'addChapter', { clubId: w.clubId, name: 'West', open: true });
  w.go('cat', 'join', { chapterId: west }); w.go('owner', 'setMod', { chapterId: west, userId: w.u.cat, mod: true });
  assert.throws(() => w.go('modd', 'setPerms', { clubId: w.clubId, books: false }), /owner/);
  w.go('owner', 'setPerms', { clubId: w.clubId, books: false, questions: false });
  assert.throws(() => w.poll(), /owner picks/); assert.throws(() => w.go('modd', 'setNow', { chapterId: w.chapterId, book: bk('No') }), /owner picks/);
  const { pollId } = w.go('owner', 'startPoll', { chapterId: w.chapterId, kind: 'book', closesAt: NOW + D, options: [bk('One'), bk('Two')] });
  const seeWest = (who, t = NOW) => me(w, who, t).chapters.find((c) => c.id === west);
  assert.equal(seeWest('cat').polls[0].eligible, 5, 'people in two chapters count once');
  w.go('cat', 'vote', { pollId, picks: [w.opt(pollId, 1)] }); w.go('ann', 'vote', { pollId, picks: [w.opt(pollId, 1)] });
  assert.throws(() => w.go('modd', 'closePoll', { pollId }), /owner/);
  w.go('owner', 'closePoll', { pollId });
  assert.equal(w.see('ann').now.book.title, 'Two'); assert.equal(seeWest('cat').now.book.title, 'Two');
  // one question list, released as each chapter meets
  w.go('modd', 'setMeeting', { chapterId: w.chapterId, at: NOW + 2 * D, place: 'A' }); w.go('cat', 'setMeeting', { chapterId: west, at: NOW + 5 * D, place: 'B' });
  const a = { chapterId: w.chapterId, readId: w.see('owner').now.id };
  assert.throws(() => w.go('modd', 'addQuestion', { ...a, text: 'X?' }), /owner writes/);
  w.go('owner', 'addQuestion', { ...a, text: 'Everyone?' });
  settle(w.db, NOW + 3 * D);
  assert.equal(w.see('ann', NOW + 3 * D).now.questions.items.length, 1); assert.equal(seeWest('cat', NOW + 3 * D).now.questions.items.length, 0);
  settle(w.db, NOW + 5 * D); assert.equal(seeWest('cat', NOW + 5 * D).now.questions.items.length, 1);
  assert.ok(!JSON.stringify(me(w, 'ann')).includes('ballots'));
});
test('Instagram handles are cleaned, checked and public', () => {
  const w = world(), set = (instagram) => w.go('owner', 'editClub', { clubId: w.clubId, name: 'Club', instagram });
  for (const v of ['@club.reads', 'https://www.instagram.com/club.reads/?hl=en', 'club.reads']) { set(v); assert.equal(w.db.clubs[w.clubId].instagram, 'club.reads'); }
  assert.throws(() => set('javascript:alert(1)'), /Instagram/); assert.throws(() => set('two words'), /Instagram/);
  const nu = addUser(w.db, { username: 'seeker', name: 'S' }, NOW).id;
  assert.equal(view(w.db, nu, NOW).discover[0].club.instagram, 'club.reads');
});
test('scores fall with rank and stay in band', () => {
  const s = scores([['a', 'loved'], ['b', 'loved'], ['c', 'fine'], ['d', 'nope']].map(([key, feel]) => ({ key, feel })));
  assert.ok(s.a > s.b && s.b >= 7 && s.c < 7 && s.c >= 4 && s.d < 4);
  const o = (x) => [...x].map((key) => ({ key, feel: 'fine' }));
  assert.equal(tasteMatch(o('abc'), o('abc')), 100); assert.equal(tasteMatch(o('abc'), o('cba')), 0); assert.equal(tasteMatch(o('ab'), o('ab')), null);
});
test('private chapters need an invite; invites are single use; removal sticks', () => {
  const w = world();
  const { chapterId: p } = w.go('owner', 'addChapter', { clubId: w.clubId, name: 'Secret', open: false });
  assert.throws(() => w.go('ann', 'join', { chapterId: p }), /private/);
  assert.ok(!view(w.db, w.u.ann, NOW).discover.some((c) => c.id === p));
  assert.throws(() => w.go('modd', 'invite', { clubId: w.clubId, chapterId: p, to: 'a@b.co' }), /moderator/);
  assert.throws(() => w.go('owner', 'invite', { clubId: w.clubId, chapterId: p, to: 'not-an-address' }), /email or phone/);
  const { inviteIds } = w.go('owner', 'invite', { clubId: w.clubId, chapterId: p, to: 'Dana@Example.com, 416-555-0134' });
  assert.deepEqual(inviteIds.map((i) => w.db.invites[i].to), ['dana@example.com', '+14165550134']);
  const token = w.db.invites[inviteIds[0]].token;
  assert.equal(peekInvite(w.db, token).chapters[0].name, 'Secret');
  w.go('ann', 'joinByToken', { token });
  assert.throws(() => w.go('bob', 'joinByToken', { token }), /expired/);
  w.go('modd', 'kick', { chapterId: w.chapterId, userId: w.u.cat });
  assert.equal(view(w.db, w.u.cat, NOW).chapters.length, 0);
  assert.throws(() => w.go('cat', 'join', { chapterId: w.chapterId }), /new invite/);
  assert.throws(() => w.go('cat', 'joinByToken', { token: w.db.chapters[w.chapterId].shareToken }), /personal invite/);
  assert.throws(() => w.go('modd', 'kick', { chapterId: w.chapterId, userId: w.u.owner }), /owner/);
  w.go('owner', 'kick', { chapterId: p, userId: w.u.ann, wholeClub: true });
  assert.equal(view(w.db, w.u.ann, NOW).chapters.length, 0);
});
test('a club invite lets the person choose a chapter', () => {
  const w = world(); const { chapterId: p } = w.go('owner', 'addChapter', { clubId: w.clubId, name: 'West' });
  assert.throws(() => w.go('modd', 'invite', { clubId: w.clubId, to: 'a@b.co' }), /owner/);
  const { inviteIds } = w.go('owner', 'invite', { clubId: w.clubId, to: 'a@b.co' });
  const nu = addUser(w.db, { username: 'newbie', name: 'N' }, NOW).id, token = w.db.invites[inviteIds[0]].token;
  assert.equal(peekInvite(w.db, token).chapters.length, 2);
  act(w.db, nu, 'joinByToken', { token, chapterId: p }, NOW);
  assert.deepEqual(view(w.db, nu, NOW).chapters.map((c) => c.name), ['West']);
});
test('members never receive moderator data, and spoiler notes stay hidden', () => {
  const db = seed(NOW), id = Object.values(db.users).find((u) => u.username === 'claude-test').id;
  const c = view(db, id, NOW).chapters[0];
  assert.equal(c.shareToken, undefined); assert.equal(c.invites, undefined);
  assert.equal(c.now.book.title, 'The Correspondent');
  assert.equal(c.now.ratedCount, 1); assert.deepEqual(c.now.ratings, []); assert.equal(c.now.clubScore, null);
  assert.equal(new Date(c.meetings[0].at).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' }), '2026-12-24');
  act(db, id, 'rankBook', { chapterId: c.id, bookId: c.now.book.id, feel: 'loved', index: 0 }, NOW);
  assert.equal(view(db, id, NOW).chapters[0].now.ratings.length, 2);
  const d = view(db, id, NOW).discover;
  assert.equal(d.length, 2); assert.ok(d.every((x) => !('place' in (x.meets || {}))));
});
