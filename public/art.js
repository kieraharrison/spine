// All drawings: the wordmark, Margo the goose, icons, and the covers we draw when there's no photo.
import { h } from './html.js';
import { coverUrl } from './lookup.js';

const hash = (s) => { let n = 7; for (const c of s) n = (n * 31 + c.charCodeAt(0)) >>> 0; return n; };

export const wordmark = (cls = '') => h`<svg class="wordmark ${cls}" viewBox="0 0 302 92" role="img" aria-label="bookd" fill="currentColor" fill-rule="evenodd">
<path d="M4 6 25 3l1 30c5-4 11-5 17-5 15 0 21 13 20 31-1 20-9 29-27 29-11 0-22-1-32-3zM28 50l1 19 9 1 2-19z"/>
<path d="M92 27c20-1 26 11 26 30 0 20-8 32-26 32-19 0-26-12-25-31 0-20 7-30 25-31zM85 49l-1 18 14 1 2-18z"/>
<path d="M148 27c19 0 27 10 27 31 0 19-7 31-26 31s-26-13-26-31c0-20 7-31 25-31zm-6 23 1 18 14-1-1-18z"/>
<path d="m180 5 22-2 1 41 12-15 23 1-18 25 20 32-25 2-12-23-1 22-21-1z"/>
<path transform="translate(9)" d="m266 3 22 3-2 80-20 2-1-6c-4 5-9 7-15 6-13-1-19-13-18-31 1-19 8-29 20-29 5 0 10 2 13 5zm-11 47-1 18 11 1 1-20z"/></svg>`;

export const goose = (cls = '') => h`<svg class="goose ${cls}" viewBox="0 0 230 300" aria-hidden="true">
<g stroke="#DC4A22" stroke-width="7" stroke-linecap="round" fill="none"><path d="M118 236v48M150 234v50"/></g>
<path d="M121 280 94 291q-4 5 3 5h31zM153 280l-27 11q-4 5 3 5h31z" fill="#DC4A22"/>
<path d="M62 188c0-42 42-60 84-52 34 6 62 34 80 58 4 6-2 10-10 9-12 34-46 47-82 46-44-1-72-22-72-61z" fill="#17211F"/>
<path d="M64 180c6-20 22-34 42-39 4 34-8 74-22 92-14-10-23-28-20-53z" fill="#F5F1F0"/>
<path d="M94 172C112 140 74 116 82 66" stroke="#17211F" stroke-width="36" stroke-linecap="round" fill="none"/>
<path d="M52 62c0-20 14-31 31-31s31 13 31 32-13 31-31 31S52 82 52 62z" fill="#17211F"/>
<path d="M76 92c14 3 30-4 35-21-10-5-24-3-31 5-4 5-6 11-4 16z" fill="#F5F1F0"/>
<path d="M56 58 16 70c-5 2-4 7 1 8l40 4z" fill="#DC4A22"/><path d="M20 74l36-2" stroke="#17211F" stroke-width="2.5" fill="none"/>
<circle cx="68" cy="56" r="14" fill="#fff" stroke="#F8DD8B" stroke-width="5"/><circle class="pupil" cx="65" cy="59" r="5" fill="#17211F"/>
<path d="M82 53l24-4" stroke="#F8DD8B" stroke-width="5" stroke-linecap="round"/>
<path d="M66 118c14 9 32 9 45 0l3 19c-15 10-34 10-48 1z" fill="#DC4A22"/><path d="M104 130c10 10 14 24 12 44l-20-2c4-14 2-26-6-36z" fill="#DC4A22"/><path d="M98 160l18 2" stroke="#F8DD8B" stroke-width="4"/>
<path d="M10 176l36 10 38-8 4 44-41 9-37-11z" fill="#2B50C8"/><path d="M14 171l32 11 34-9 3 42-36 9-33-11z" fill="#fff"/><path d="M46 182l1 42M21 183l18 6M22 193l18 6M22 203l12 4M54 189l19-5M55 199l19-5" stroke="#9DADE8" stroke-width="2.5" fill="none"/>
<path d="M190 168c-30-22-74-16-96 12-10 12-20 20-30 24 12 12 40 14 66 6 28-8 48-22 60-42z" fill="#33413E"/><path d="M168 176c-18-8-40-4-54 10M150 194c-10-3-22 0-32 6" stroke="#17211F" stroke-width="3" fill="none" stroke-linecap="round"/></svg>`;

const P = {
  home: '<path d="M4 5.5C7 4 10 4.300 12 6c2-1.700 5-2 8-.5V19c-3-1.500-6-1.200-8 .5C10 17.800 7 17.500 4 19zM12 6v13.500"/>',
  votes: '<path d="M4 13h16v7H4zM8 13V5h8v8M10 9l1.500 1.500L14.500 7.500"/>',
  tbr: '<path d="M7 4h10v16l-5-4-5 4z"/>',
  insta: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.600"/><path d="M16.500 7.500h.01" stroke-width="2.600"/>',
  arrowup: '<path d="M12 19V5M6 11l6-6 6 6"/>', arrowdown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  history: '<path d="M4 20h16M6 20V6h3v14M11 20V4h3v16M16.500 20l2.200-12 1.800.4"/>',
  club: '<circle cx="9" cy="8.500" r="3"/><path d="M3.500 19c.5-3.500 2.500-5 5.500-5s5 1.500 5.500 5M15 6a2.800 2.800 0 0 1 0 5.500M17 14.300c2 .6 3.200 2.100 3.500 4.700"/>',
  you: '<circle cx="12" cy="8" r="3.500"/><path d="M5 20c.7-4 3.200-6 7-6s6.300 2 7 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>', right: '<path d="m9 6 6 6-6 6"/>', back: '<path d="M20 12H5M11 6l-6 6 6 6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4 4"/>', more: '<path d="M6 12h.01M12 12h.01M18 12h.01" stroke-width="3"/>',
  pages: '<path d="M7 4h9l2 2v14H7zM10 9h5M10 13h5"/>', year: '<path d="M5 6h14v14H5zM5 10h14M9 4v4M15 4v4"/>', pin: '<path d="M12 21s6-6 6-11a6 6 0 1 0-12 0c0 5 6 11 6 11z"/><circle cx="12" cy="10" r="2"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>', up: '<path d="M7 20V11l4-7c2 0 2.500 1.500 2 3l-.7 3H18c1.500 0 2 1 1.700 2.300l-1.300 6c-.3 1.200-1 1.700-2 1.700zM4 11v9"/>', share: '<path d="M12 15V4M8 7.500 12 4l4 3.500M5 12v8h14v-8"/>', clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>', lock: '<path d="M6 11h12v9H6zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>',
};
const icons = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v]));
const raw = (s) => h([s]);
export const icon = (n) => h`<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${raw(icons[n])}</svg>`;

/* ---------- drawn covers ---------- */
const PAL = [['#8FA2E6', '#17211F', '#F8DD8B', '#17211F'], ['#DC4A22', '#17211F', '#F5F1F0', '#fff'], ['#F8DD8B', '#2B50C8', '#DC4A22', '#17211F'], ['#17211F', '#F8DD8B', '#DC4A22', '#fff'], ['#C9D3F7', '#2B50C8', '#DC4A22', '#17211F'], ['#17211F', '#8FA2E6', '#DC4A22', '#fff'], ['#F3D9CF', '#DC4A22', '#17211F', '#17211F']];
// Each motif fills the lower half of a 200 x 300 cover.
const MOTIF = {
  letter: (a, b, c) => `<path d="M24 168l152-10 8 106-152 8z" fill="${c}"/><path d="M24 168l84 62 68-72" fill="none" stroke="${a}" stroke-width="7"/><circle cx="106" cy="228" r="17" fill="${b}"/>`,
  moon: (a, b, c) => `<circle cx="100" cy="210" r="66" fill="${b}"/><ellipse cx="100" cy="212" rx="112" ry="26" fill="none" stroke="${a}" stroke-width="6" transform="rotate(-18 100 212)"/><circle cx="168" cy="160" r="9" fill="${a}"/>`,
  woods: (a, b) => `<circle cx="138" cy="176" r="30" fill="${b}"/>` + [10, 48, 92, 128, 164].map((x, i) => `<path d="M${x + 14} ${150 + (i % 3) * 22}l24 150h-48z" fill="${a}"/>`).join(''),
  waves: (a, b, c) => `<circle cx="100" cy="190" r="44" fill="${b}"/>` + [0, 1, 2].map((i) => `<path d="M0 ${214 + i * 28}q25-22 50 0t50 0 50 0 50 0v90H0z" fill="${i % 2 ? c : a}"/>`).join(''),
  arch: (a, b, c) => `<path d="M34 300V204a66 66 0 0 1 132 0v96z" fill="${a}"/><path d="M58 300v-92a42 42 0 0 1 84 0v92z" fill="${c}"/><path d="M82 300v-86a18 18 0 0 1 36 0v86z" fill="${b}"/>`,
  leaf: (a, b, c) => `<path d="M100 300V150" stroke="${a}" stroke-width="5"/>` + [0, 1, 2].map((i) => `<path d="M100 ${290 - i * 42}q-62-6-70-50 56-2 70 50z" fill="${a}"/><path d="M100 ${274 - i * 42}q60-10 66-52-54 2-66 52z" fill="${i % 2 ? c : b}"/>`).join(''),
  stairs: (a, b, c) => [0, 1, 2, 3, 4].map((i) => `<path d="M${i * 40} ${276 - i * 28}h40V300h-40z" fill="${[a, c, b][i % 3]}"/>`).join(''),
  sun: (a, b, c) => `<circle cx="146" cy="196" r="38" fill="${b}"/><path d="M0 262l52-60 38 36 40-20 70 60v22H0z" fill="${a}"/><path d="M0 284q60-26 200 0v16H0z" fill="${c}"/>`,
  river: (a, b, c) => `<circle cx="50" cy="176" r="24" fill="${b}"/><path d="M130 140q-90 40-20 84t-40 76h130V140z" fill="${a}"/><path d="M150 140q-66 40-6 84t-20 76h40q-20-40 6-76t20-84z" fill="${c}"/>`,
};
const HINTS = [[/letter|correspond|post/i, 'letter'], [/orbit|astronaut|moon|star|station/i, 'moon'], [/wood|forest|camp/i, 'woods'], [/river|huck/i, 'river'], [/sea|tide|manderley|water/i, 'waves'], [/house|hotel|convent/i, 'arch'], [/plant|grass|garden|botan/i, 'leaf']];
function drawn(b) {
  const n = hash(b.title), [bg, a, m, ink] = PAL[n % PAL.length];
  const kind = HINTS.find(([re]) => re.test(b.title))?.[1] || HINTS.find(([re]) => re.test(b.blurb || ''))?.[1] || Object.keys(MOTIF)[(n >>> 4) % 9];
  const longest = Math.max(...b.title.split(/\s+/).map((w) => w.length));
  const size = Math.min(17, 78 / Math.max(longest * 0.58, 1), 60 / Math.sqrt(b.title.length));
  return h`<svg viewBox="0 0 200 300" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0h200v300H0z" fill="${bg}"/>${raw(MOTIF[kind](a, m, bg === '#F5F1F0' ? a : '#F5F1F0'))}</svg><span class="ct" style="color:${ink};font-size:${size.toFixed(1)}cqw">${b.title}<small>${b.author}</small></span>`;
}
/** The drawn cover sits underneath; a real one covers it as soon as it loads. */
export const cover = (b, cls = '') => h`<span class="cover ${cls}" role="img" aria-label="Cover of ${b.title}">${drawn(b)}${b.coverId ? h`<img src="${coverUrl(b.coverId, /big|mid/.test(cls) ? 'L' : 'M')}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}</span>`;

const HUES = ['#2B50C8', '#DC4A22', '#17211F', '#F8DD8B', '#8FA2E6', '#B63A17'];
export const face = (p, cls = '') => { const c = HUES[hash(p.id) % 6]; return h`<span class="face ${cls}" style="background:${c};color:${c === '#F8DD8B' || c === '#8FA2E6' ? '#17211F' : '#fff'}" title="${p.name}">${p.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}</span>`; };

/** The profile shelf: one spine per book. Thicker means longer, colour is how you felt. */
export function shelf(books) {
  const fill = { loved: ['#DC4A22', '#fff'], fine: ['#2B50C8', '#fff'], nope: ['#17211F', '#fff'], now: ['#F8DD8B', '#17211F'] };
  return h`<div class="spines">${books.map((b) => { const [bg, fg] = fill[b.feel]; const n = hash(b.book.title); return h`<button class="spine" data-do="book" data-key="${b.key}" aria-label="${b.book.title}${b.feel === 'now' ? ', reading now' : ''}" style="--w:${Math.round(17 + Math.min(b.book.pages || 280, 700) / 20)}px;--t:${70 + (n % 28)}%;background:${bg};color:${fg}"><span>${b.book.title}</span></button>`; })}</div>`;
}
