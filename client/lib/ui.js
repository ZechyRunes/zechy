// Small shared pieces: escaping templates, fetch, storage, numbers.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
class Raw { constructor(s) { this.s = s; } toString() { return this.s; } }
export const raw = (s) => new Raw(String(s));
const val = (v) => (Array.isArray(v) ? v.map(val).join('') : v instanceof Raw ? v.s : v === false || v === null || v === undefined ? '' : esc(v));
export const html = (s, ...v) => new Raw(s.reduce((a, x, i) => a + x + (i < v.length ? val(v[i]) : ''), ''));
export const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
export async function api(path, body) {
  let r; try { r = await fetch('/api/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined); } catch { throw new Error('No connection. Check your network and try again.'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw Object.assign(new Error(j.error || 'Something went wrong. Try again.'), { status: r.status }); return j;
}
const mem = new Map();
export const load = (k, d) => { try { const v = localStorage.getItem('zechy.' + k); return v === null ? (mem.get(k) ?? d) : JSON.parse(v); } catch { return mem.get(k) ?? d; } };
export const save = (k, v) => { mem.set(k, v); try { localStorage.setItem('zechy.' + k, JSON.stringify(v)); return true; } catch { return false; } };
export const n = (x, d = 0) => Number(x || 0).toLocaleString('en-US', { maximumFractionDigits: d });
export const short = (x) => { const v = Number(x || 0); return v >= 1e15 ? v.toExponential(1).replace('e+', 'e') : v >= 1e4 ? Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: v >= 1e6 ? 2 : 1 }).format(v) : n(v, 2); };
export const btc = (sats) => (Number(sats) / 1e8).toFixed(8); export const usd = (x, d) => { const v = Number(x || 0); return '$' + (d === undefined && Math.abs(v) < 0.01 && v ? v.toPrecision(3) : v.toLocaleString('en-US', { minimumFractionDigits: d ?? 2, maximumFractionDigits: d ?? 2 })); };
export const clip = (s, a = 8, b = 6) => (s && s.length > a + b + 1 ? s.slice(0, a) + '…' + s.slice(-b) : s || '');
export const ago = (t) => { const s = Math.max(0, (Date.now() - t) / 1000); return s < 90 ? 'just now' : s < 5400 ? Math.round(s / 60) + ' min ago' : s < 129600 ? Math.round(s / 3600) + ' hours ago' : Math.round(s / 86400) + ' days ago'; };
let tt; export function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }
export async function copy(s) { try { await navigator.clipboard.writeText(s); } catch { const t = document.createElement('textarea'); t.value = s; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); } toast('Copied'); }
export const waiting = (k = 5) => raw('<div class="wait"></div>'.repeat(k));
export const txUrl = (id) => 'https://mempool.space/tx/' + id, blockUrl = (id) => 'https://mempool.space/block/' + id;
export const ext = (href, label) => html`<a href="${href}" target="_blank" rel="noopener">${label}</a>`;
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 6 6.5.6-4.9 4.3 1.5 6.4L12 16.9l-5.8 3.4 1.5-6.4L2.8 9.6l6.5-.6z"/></svg>';
export const watched = (id) => load('watch', []).some((w) => w.id === id);
export const star = (r) => html`<button class="star" data-star="${r.id}" data-name="${r.name}" aria-pressed="${watched(r.id)}" aria-label="Watch ${r.name}">${raw(STAR)}</button>`;
export function toggleWatch(id, name) { let w = load('watch', []); const on = w.some((x) => x.id === id); w = on ? w.filter((x) => x.id !== id) : [...w, { id, name }]; save('watch', w); toast(on ? 'Removed from your watchlist' : 'Added to your watchlist'); return !on; }
