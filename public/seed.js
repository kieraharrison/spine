// Sample clubs for demo mode. The people, clubs and opinions are invented; the books are real.
import { emptyDb, newId, mine, putBook } from './core.js';

const T = (s) => Date.parse(s);
const B = {
  correspondent: ['The Correspondent', 'Virginia Evans', 2025, 304, "Sybil Van Antwerp, a retired lawyer in her seventies, runs her life by letter. Then someone from her past writes back, and there's one letter she has never been able to send."],
  tomorrow: ['Tomorrow, and Tomorrow, and Tomorrow', 'Gabrielle Zevin', 2022, 416, 'Two friends build video games together over thirty years of love, rivalry and creative fallout.'],
  small: ['Small Things Like These', 'Claire Keegan', 2021, 128, 'Ireland, 1985. A coal merchant makes a delivery to the local convent and finds something the whole town has agreed not to see.'],
  yellowface: ['Yellowface', 'R. F. Kuang', 2023, 336, "A struggling writer steals her dead friend's manuscript, publishes it as her own, and tries to outrun the internet."],
  james: ['James', 'Percival Everett', 2024, 320, "Huckleberry Finn's river journey, retold by Jim, who is far sharper than he lets anyone see."],
  wedding: ['The Wedding People', 'Alison Espach', 2024, 384, "A woman checks into a grand hotel on the worst week of her life and gets swept into a stranger's wedding."],
  station: ['Station Eleven', 'Emily St. John Mandel', 2014, 336, 'Twenty years after a pandemic, a troupe of actors and musicians walks the Great Lakes performing Shakespeare.'],
  woods: ['The God of the Woods', 'Liz Moore', 2024, 496, "A girl vanishes from her family's summer camp in 1975, fourteen years after her brother did the same."],
  orbital: ['Orbital', 'Samantha Harvey', 2023, 144, 'Six astronauts circle the Earth sixteen times in a single day, watching weather, borders and their own lives slide past.'],
  piranesi: ['Piranesi', 'Susanna Clarke', 2020, 272, 'A man lives alone in an endless house of statues and tides, and begins to suspect he has not always lived there.'],
  martyr: ['Martyr!', 'Kaveh Akbar', 2024, 352, 'A newly sober poet, obsessed with meaningful deaths, seeks out an artist who is spending her last days in a museum.'],
  rebecca: ['Rebecca', 'Daphne du Maurier', 1938, 386, "A shy new bride arrives at Manderley and finds the house still belongs to her husband's first wife.", 8238729],
  sweetgrass: ['Braiding Sweetgrass', 'Robin Wall Kimmerer', 2013, 390, 'A botanist and member of the Citizen Potawatomi Nation writes about what plants can teach, in science and in story.'],
  thursday: ['The Thursday Murder Club', 'Richard Osman', 2020, 382, 'Four retirees meet weekly to pick over cold cases, until a warm one turns up on their doorstep.'],
};
const OWN = {
  circe: ['Circe', 'Madeline Miller', 2018, 393, 'The witch from the Odyssey gets the whole story, island exile and all.'],
  pachinko: ['Pachinko', 'Min Jin Lee', 2017, 496, 'Four generations of a Korean family make a life in Japan, starting with one unplanned pregnancy.'],
  normal: ['Normal People', 'Sally Rooney', 2018, 266, 'Two people from the same small Irish town keep finding and losing each other.'],
  gone: ['Gone Girl', 'Gillian Flynn', 2012, 432, 'A wife disappears on her anniversary, and neither half of the marriage is telling the truth.'],
  flatshare: ['The Flatshare', "Beth O'Leary", 2019, 336, 'Two strangers share one bed at different hours and fall for each other through sticky notes.'],
  holidaze: ['In a Holidaze', 'Christina Lauren', 2020, 336, 'A woman relives the same family Christmas at a snowy cabin until she works out who she wants.'],
  patient: ['The Silent Patient', 'Alex Michaelides', 2019, 336, 'A painter shoots her husband and never speaks again. Her new therapist wants to know why.'],
};
Object.assign(B, OWN);
/** Stand-in for Open Library when the preview has no network. */
export const CATALOGUE = Object.values(B).map(([title, author, year, pages, blurb, coverId]) => ({ title, author, year, pages, blurb, coverId }));

export const DEMO_PEOPLE = [
  ['claude-test', 'Member', 'Reads, votes, ranks'],
  ['mara', 'Moderator', 'Runs a chapter'],
  ['june', 'Owner', 'Runs the whole club'],
];

export function seed(now = Date.now()) {
  const db = emptyDb();
  const put = (coll, o) => { o.id ||= newId(); db[coll][o.id] = o; return o; };
  const P = {};
  for (const [u, n] of [['claude-test', 'Claude Test'], ['june', 'June Okafor'], ['mara', 'Mara Lindqvist'], ['theo', 'Theo Marchetti'], ['kai', 'Kai Nakamura'], ['priya', 'Priya Raman'], ['otis', 'Otis Bell'], ['wren', 'Wren Gallagher'], ['sol', 'Sol Duarte'], ['ines', 'Inès Fortier']])
    P[u] = put('users', { username: u, name: n, createdAt: T('2026-01-04T12:00-05:00') }).id;

  const club = (name, about, owner, instagram = '') => put('clubs', { name, about, instagram, ownerId: P[owner], createdAt: T('2026-01-05T12:00-05:00') });
  const chapter = (c, name, about, open, people, mods = []) => {
    const ch = put('chapters', { clubId: c.id, name, about, open, shareToken: newId(22), createdAt: c.createdAt });
    people.forEach((u, i) => put('members', { id: `${ch.id}:${P[u]}`, chapterId: ch.id, clubId: c.id, userId: P[u], mod: mods.includes(u), joinedAt: c.createdAt + i * 864e5 }));
    return ch;
  };
  const book = (c, k) => {
    const [title, author, year, pages, blurb, coverId] = B[k];
    const key = `${title} ${author}`; // lookup only
    const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    return Object.values(db.books).find((b) => b.clubId === c.id && b.title === title) || put('books', { clubId: c.id, key: `${norm(title)}|${norm(author)}`, title, author, year, pages, blurb, coverId, olKey: null });
  };
  const read = (ch, k, status, a, b) => put('reads', { chapterId: ch.id, clubId: ch.clubId, bookId: book({ id: ch.clubId }, k).id, status, queuedAt: T(a), startedAt: T(a), endedAt: b ? T(b) : null });
  /* Everyone has one ranked list. A book read with a club remembers which one. */
  const has = (u, k, when, clubs = []) => {
    const [title, author, year, pages, blurb, coverId] = B[k], b = putBook(db, mine(P[u]), { title, author, year, pages, blurb, coverId });
    const id = `${P[u]}:${b.key}`;
    if (!db.shelf[id]) put('shelf', { id, userId: P[u], key: b.key, bookId: b.id, clubs, personal: !clubs.length, readAt: T(when), skip: false });
    return b.key;
  };
  const DONE = { station: '2026-05-28', yellowface: '2026-06-25', small: '2026-07-30', james: '2026-09-24', tomorrow: '2026-10-29', wedding: '2026-11-26', correspondent: '2026-12-18', circe: '2026-03-14', pachinko: '2026-08-22', normal: '2026-02-08' };
  const rank = (c, u, str) => put('ranks', { id: P[u], userId: P[u], order: str.split('|').flatMap((g, i) => g.trim().split(/\s+/).filter(Boolean).map((k) => ({ key: has(u, k, `${DONE[k]}T12:00-04:00`, k in OWN ? [] : [{ id: c.id, name: c.name }]), feel: ['loved', 'fine', 'nope'][i], at: T('2026-11-20T12:00-05:00') }))) });
  const note = (u, k, text) => { const key = book({ id: porch.id }, k).key; put('notes', { id: `${P[u]}:${key}`, userId: P[u], key, text, at: T('2026-11-20T12:00-05:00') }); };
  const nom = (ch, k, u, why, likes) => put('noms', { chapterId: ch.id, bookId: book({ id: ch.clubId }, k).id, by: P[u], why, likes: likes.map((x) => P[x]), createdAt: T('2026-12-02T12:00-05:00') });

  /* The main sample club */
  const porch = club('Porch Light', 'Neighbours who read. Come for the book, stay for the snacks. Finishing is encouraged, not enforced.', 'june', 'porchlight.sample');
  const ronces = chapter(porch, 'Roncesvalles', 'Last Thursday of the month, somewhere with good chairs.', true, ['june', 'mara', 'claude-test', 'theo', 'kai', 'priya', 'otis', 'wren'], ['mara']);
  const leslie = chapter(porch, 'Leslieville', 'The east-end table. Small, loud, always out of cheese.', false, ['june', 'sol', 'ines'], ['sol']);

  read(ronces, 'station', 'done', '2026-04-30T12:00-04:00', '2026-05-28T21:00-04:00');
  read(ronces, 'yellowface', 'done', '2026-05-29T12:00-04:00', '2026-06-25T21:00-04:00');
  read(ronces, 'small', 'done', '2026-06-26T12:00-04:00', '2026-07-30T21:00-04:00');
  read(ronces, 'james', 'done', '2026-07-31T12:00-04:00', '2026-09-24T21:00-04:00');
  read(ronces, 'tomorrow', 'done', '2026-09-25T12:00-04:00', '2026-10-29T21:00-04:00');
  read(ronces, 'wedding', 'done', '2026-10-30T12:00-04:00', '2026-11-26T21:00-05:00');
  read(ronces, 'correspondent', 'now', '2026-11-27T09:00-05:00');

  rank(porch, 'claude-test', 'pachinko james circe small station | tomorrow normal | yellowface');
  rank(porch, 'june', 'small james tomorrow | wedding station | yellowface');
  rank(porch, 'mara', 'tomorrow station james | small wedding yellowface |');
  rank(porch, 'theo', 'yellowface james | station wedding | small tomorrow');
  rank(porch, 'kai', 'station tomorrow | james yellowface | wedding');
  rank(porch, 'priya', 'wedding small james correspondent | tomorrow | station yellowface');
  rank(porch, 'otis', 'james | small station tomorrow wedding |');
  note('june', 'small', 'I read it in one sitting and then sat there for a while.');
  note('claude-test', 'james', 'The code-switching scenes alone made it our best discussion.');
  note('theo', 'tomorrow', 'I know I am alone on this one. Too long by a hundred pages.');
  note('mara', 'tomorrow', 'Theo is wrong and I will be taking questions.');
  note('priya', 'wedding', 'Funny, then suddenly not, then funny again.');
  note('priya', 'correspondent', 'Bring tissues for the last forty pages.');

  // The sample meeting is December 24, 2026. Once that has passed, it moves on a week at a time.
  let meets = T('2026-12-24T19:00-05:00');
  while (meets + 4 * 36e5 < now) meets += 7 * 864e5;
  put('meetings', { chapterId: ronces.id, at: meets, tz: 'America/Toronto', place: "Mara's place, 2nd floor", note: 'Potluck. Bring something you would write home about.', rsvp: { [P.june]: 'yes', [P.mara]: 'yes', [P.priya]: 'yes', [P.kai]: 'maybe', [P.otis]: 'no' } });

  const opts = ['woods', 'orbital', 'piranesi', 'martyr'].map((k) => ({ id: newId(6), bookId: book(porch, k).id }));
  put('polls', { chapterId: ronces.id, clubId: porch.id, kind: 'book', theme: 'Strange places', note: "January is long, so let's go somewhere odd. Orbital is the short one if the holidays ate your month.", multi: false, options: opts, closesAt: now + 2 * 864e5 + 5 * 36e5, closedAt: null, ballots: { [P.june]: [opts[2].id], [P.mara]: [opts[0].id], [P.theo]: [opts[1].id], [P.priya]: [opts[2].id], [P.kai]: [opts[0].id] }, winnerId: null, tied: null, by: P.mara, createdAt: now - 2 * 864e5 });
  nom(ronces, 'rebecca', 'wren', 'Perfect for February. Fog, secrets, a terrible housekeeper.', ['wren', 'june', 'priya', 'otis']);
  nom(ronces, 'sweetgrass', 'otis', 'We have not done non-fiction all year.', ['otis', 'kai']);
  nom(ronces, 'thursday', 'theo', 'Something light, please.', ['theo']);

  read(leslie, 'yellowface', 'now', '2026-12-01T09:00-05:00');

  /* Mara's draft questions for the meeting, with one suggestion waiting */
  const letters = book(porch, 'correspondent').id;
  put('guides', { id: `${ronces.id}:${letters}`, clubId: porch.id, chapterId: ronces.id, bookId: letters, open: true, items: [
    ...['Which letter would you most want to receive, and which would you never open?', 'What does Sybil tell strangers that she keeps from her family?', 'Would this story work as emails?'].map((text) => ({ id: newId(6), text, by: P.mara, in: true })),
    { id: newId(6), text: 'Did anyone else start writing a letter halfway through?', by: P.theo, in: false, suggested: true }] });

  /* claude-test's own TBR and lists */
  const want = (k, text, day) => { const [title, author, year, pages, blurb, coverId] = B[k], b = putBook(db, mine(P['claude-test']), { title, author, year, pages, blurb, coverId }); put('tbr', { id: `${P['claude-test']}:${b.key}`, userId: P['claude-test'], key: b.key, bookId: b.id, note: text, addedAt: T(`2026-12-${day}T12:00-05:00`) }); return b.key; };
  const list = (kind, name, about, hue, keys, i) => put('lists', { userId: P['claude-test'], kind, name, about, hue, keys, createdAt: T('2026-12-01T12:00-05:00') + i });
  const [ho, fl, go, si] = [want('holidaze', 'For the train home', '14'), want('flatshare', '', '12'), want('gone', 'Theo keeps bringing it up', '10'), want('patient', '', '08'), want('sweetgrass', 'Slowly, one chapter at a time', '05')];
  list('tbr', 'Cozy holiday romance', 'Snow, banter, a guaranteed happy ending', 0, [ho, fl], 1);
  list('tbr', 'Thriller', 'For when I want to stay up too late', 3, [go, si], 2);
  const of = (k) => { const [t, a] = B[k]; return Object.values(db.books).find((b) => b.clubId === mine(P['claude-test']) && b.title === t && b.author === a).key; };
  list('read', 'Would press into your hands', 'The ones I keep buying for people', 1, [of('pachinko'), of('small'), of('james')], 3);

  /* Open clubs to discover */
  const second = club('Second Helpings', 'We only read books somebody in the room has already read twice.', 'sol');
  const ken = chapter(second, 'Kensington', 'Sunday mornings, pastries mandatory.', true, ['sol', 'wren', 'ines'], []);
  read(ken, 'piranesi', 'now', '2026-12-06T09:00-05:00');
  put('meetings', { chapterId: ken.id, at: T('2027-01-10T10:30-05:00'), tz: 'America/Toronto', place: 'The back table at the bakery', note: '', rsvp: {} });
  const murder = club('Murder Before Supper', 'Whodunits, read quickly and argued about slowly.', 'theo');
  const annex = chapter(murder, 'The Annex', 'Guess the killer on a slip of paper before chapter ten.', true, ['theo', 'otis'], []);
  read(annex, 'thursday', 'now', '2026-12-10T09:00-05:00');
  return db;
}
