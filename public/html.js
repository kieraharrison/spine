// Tiny templating: everything interpolated is escaped unless it came from h`` itself.
class Safe { constructor(s) { this.s = s; } toString() { return this.s; } }
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const one = (v) => (v == null || v === false || v === true ? '' : v instanceof Safe ? v.s : Array.isArray(v) ? v.map(one).join('') : esc(v));
export const h = (parts, ...vals) => new Safe(parts.reduce((out, p, i) => out + p + (i < vals.length ? one(vals[i]) : ''), ''));
