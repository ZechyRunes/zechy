// Watches signed etchings. The node cannot change one: it holds a finished transaction whose only payout is the creator.
import { fail } from './util.js';
import * as btc from './bitcoin.js';
import { readReveal } from '../client/lib/etch.js';
import { commitment, isOpen } from '../client/lib/runes.js';
import { hex } from '../client/vendor/btc.js';
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n), link = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href.slice(0, 200) : ''; } catch { return ''; } };
const imageOk = (d) => typeof d === 'string' && d.length < 700000 && /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(d);

export function makeLaunches(db) {
  const L = db.data.launches, all = () => Object.values(L);
  const view = (l) => ({ id: l.txid, name: l.name, symbol: l.symbol, premine: l.premine, divisibility: l.divisibility, terms: l.terms, creator: l.creator, about: l.about, website: l.website, x: l.x, image: l.image ? `/api/launch/${l.txid}/image` : '', commit: l.commit, state: l.state, commitConfs: Math.max(0, l.commitConfs), revealConfs: Math.max(0, l.revealConfs), runeId: l.runeId, created: l.created, note: l.note || '' });
  async function register(b) {
    let r; try { r = readReveal(String(b.raw || '')); } catch { throw fail('That is not a signed etching'); }
    const e = r.stone?.etching; if (r.inputs !== 1 || !e || r.stone.cenotaph || !e.letters || r.version !== 2 || r.sequence !== 5 || !r.destination) throw fail('That is not a signed etching');
    if (L[r.txid]) return view(L[r.txid]); if (all().filter((l) => !['live', 'failed'].includes(l.state)).length >= 2000) throw fail('The node is watching as many launches as it can', 503);
    const com = hex.encode(commitment(e.number)), script = r.witness[1] && hex.encode(r.witness[1]); if (!script?.includes(com)) throw fail('The etching does not commit to its name');
    const h = await btc.height(); if (!isOpen(e.number, h + 1)) throw fail('That name is not open for etching yet'); const held = await btc.rune(e.letters).catch(() => null); if (held && held.tx !== r.txid) throw fail('That name is already taken');
    const t = await btc.tx(r.commit).catch(() => null); if (!t?.outs[r.vout]) throw fail('Bitcoin has not seen the payment yet. Keep this page open and try again.', 409);
    const x = (v) => (v === undefined ? null : String(v)), img = imageOk(b.image) ? b.image : '';
    const l = L[r.txid] = { txid: r.txid, raw: b.raw, commit: r.commit, name: e.name, letters: e.letters, symbol: e.symbol || '¤', premine: String(e.premine), divisibility: e.divisibility, terms: e.terms && Object.fromEntries(Object.entries(e.terms).map(([k, v]) => [k, x(v)])), creator: r.destination, about: clean(b.about, 1000), website: link(b.website), x: link(b.x), image: img, state: 'maturing', commitConfs: 0, revealConfs: -1, runeId: '', created: Date.now() };
    db.flush(); return view(l); // on disk before the browser hears it is safe to leave
  }
  async function step(l) {
    const before = l.state + l.commitConfs + l.revealConfs; l.checked = Date.now();
    if (l.state === 'maturing') { l.commitConfs = await btc.confirmations(l.commit); if (l.commitConfs >= 5) { try { await btc.broadcast(l.raw); l.state = 'confirming'; l.note = ''; } catch (e) { l.revealConfs = await btc.confirmations(l.txid); if (l.revealConfs >= 0) l.state = 'confirming'; else l.note = e.message; } } else if (l.commitConfs < 0 && Date.now() - l.created > 3 * 86400e3) { l.state = 'failed'; l.note = 'The payment never confirmed'; } }
    else if (l.state === 'confirming') { l.revealConfs = await btc.confirmations(l.txid); if (l.revealConfs < 0) { l.state = 'maturing'; } else if (l.revealConfs >= 6) { const r = await btc.rune(l.letters).catch(() => null); if (r && r.tx === l.txid) { l.runeId = r.id; l.state = 'live'; l.note = ''; } else if (r) { l.state = 'failed'; l.note = 'Another etching of this name confirmed first'; } } }
    if (before !== l.state + l.commitConfs + l.revealConfs) db.save();
  }
  let busy = false; async function tick() { if (busy) return; busy = true; try { for (const l of all().filter((l) => !['live', 'failed'].includes(l.state)).sort((a, b) => (a.checked || 0) - (b.checked || 0)).slice(0, 25)) await step(l).catch((e) => console.error('launch', l.name, e.message)); } finally { busy = false; } }
  const creators = () => { const m = new Map(); for (const l of all().filter((l) => l.state === 'live')) { const c = m.get(l.creator) || { address: l.creator, launches: [], points: 0 }; c.launches.push({ name: l.name, id: l.runeId, created: l.created, symbol: l.symbol }); c.points = Math.min(100, c.launches.length * 10); m.set(l.creator, c); } return [...m.values()].sort((a, b) => b.points - a.points || b.launches.length - a.launches.length); };
  return { register, tick, creators, get: (id) => { const l = L[id]; if (!l) throw fail('No launch with that id', 404); return view(l); }, image: (id) => L[id]?.image || '', recent: () => all().sort((a, b) => b.created - a.created).slice(0, 60).map(view), byRune: (id) => { const l = all().find((l) => l.runeId === id); return l ? view(l) : null; } };
}
