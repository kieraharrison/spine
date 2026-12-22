// Open Library: search, descriptions and cover art. Works on the server and in the browser.
const OL = 'https://openlibrary.org';
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const coverUrl = (id, size = 'L') => `https://covers.openlibrary.org/b/id/${id}-${size}.jpg?default=false`;

async function getJson(url, fetcher) {
  const r = await fetcher(url, { signal: AbortSignal.timeout(8000), headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error(`Open Library answered ${r.status}`);
  return r.json();
}
const toBook = (d) => ({ title: String(d.title || ''), author: String(d.author_name?.[0] || ''), year: d.first_publish_year || null, pages: d.number_of_pages_median || null, coverId: d.cover_i || null, olKey: d.key || null, blurb: '' });

export async function searchBooks(q, fetcher = fetch, limit = 8) {
  const u = `${OL}/search.json?q=${encodeURIComponent(q)}&limit=${limit}&fields=key,title,author_name,cover_i,first_publish_year,number_of_pages_median`;
  const j = await getJson(u, fetcher);
  return (j.docs || []).map(toBook).filter((b) => b.title && b.author);
}
/** Trim a long description to something that fits on a ballot. */
export function shorten(s, max = 260) {
  const t = String(s || '').split(/\n\s*(?:-{3,}|\(?\[source)/i)[0].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_#]+/g, '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const stop = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  return stop > max * 0.4 ? cut.slice(0, stop + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…`;
}
export async function describe(olKey, fetcher = fetch) {
  if (!/^\/works\/OL\d+W$/.test(olKey)) return '';
  const j = await getJson(`${OL}${olKey}.json`, fetcher);
  return shorten(typeof j.description === 'string' ? j.description : j.description?.value);
}
/** Best match for a book somebody typed in by hand, or null when nothing fits well. */
export async function findMatch(book, fetcher = fetch) {
  const list = await searchBooks(`${book.title} ${book.author}`, fetcher, 5);
  const t = norm(book.title), last = norm(book.author).split(' ').pop();
  const fits = list.filter((b) => { const x = norm(b.title); return (x === t || x.startsWith(`${t} `)) && norm(b.author).includes(last); });
  return fits.find((b) => b.coverId) || fits[0] || null;
}
