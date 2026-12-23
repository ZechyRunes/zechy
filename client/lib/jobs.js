// Launches and mints in progress. Kept in this browser with their one-time keys until Bitcoin has the finished transactions.
import { api, load, save, toast } from './ui.js';
import { buildEtch, buildMints, recover as takeBack } from './etch.js';
const pack = (o) => JSON.parse(JSON.stringify(o, (k, v) => (typeof v === 'bigint' ? { $n: v.toString() } : v instanceof Uint8Array ? { $b: btoa(Array.from(v, (c) => String.fromCharCode(c)).join('')) } : v)));
const unpack = (o) => (o && typeof o === 'object' ? ('$n' in o ? BigInt(o.$n) : '$b' in o ? Uint8Array.from(atob(o.$b), (c) => c.charCodeAt(0)) : Array.isArray(o) ? o.map(unpack) : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, unpack(v)]))) : o);
const subs = new Set(), tell = () => subs.forEach((f) => f());
export const onJobs = (f) => { subs.add(f); return () => subs.delete(f); };
export const jobs = () => load('jobs', []); export const job = (id) => jobs().find((j) => j.id === id);
const put = (j) => { const a = jobs(), i = a.findIndex((x) => x.id === j.id); i < 0 ? a.unshift(j) : (a[i] = j); const ok = save('jobs', a); tell(); return ok; };
export const forget = (id) => { save('jobs', jobs().filter((j) => j.id !== id)); tell(); };
export function start(kind, secret, spec, q, title, extra = {}) { const j = { id: crypto.randomUUID().slice(0, 8), kind, secret, spec: pack(spec), title, address: q.address, amount: q.amount, fee: q.fee, state: 'pay', created: Date.now(), ...extra }; if (!put(j)) { forget(j.id); throw new Error('This browser cannot save the launch, and it must be saved before you pay. Free some storage or leave private browsing.'); } poll(); return j; }
export const backup = (j) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(j, null, 1)], { type: 'application/json' })); a.download = `zechy-${j.kind}-${j.id}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
export function restore(text) { const j = JSON.parse(text); if (!j.id || !j.secret || !j.address || !['etch', 'mint'].includes(j.kind)) throw new Error('That is not a ZECHY backup'); put(j); poll(); return j; }
export async function paymentOf(j) { return (await api('bitcoin/utxos?address=' + j.address)).sort((a, b) => b.value - a.value)[0]; }
export async function recover(j, to, feeRate) { const u = await paymentOf(j); if (!u) throw new Error('There is no unspent payment at this address'); const t = takeBack(j.secret, j.kind, unpack(j.spec), u, to, feeRate); await api('bitcoin/broadcast', { raw: t.hex }); put({ ...j, state: 'returned', result: t.txid, note: '' }); return t; }
async function step(j) {
  if (j.state === 'pay') {
    const u = await paymentOf(j); if (!u) return; if (u.value < j.amount) return put({ ...j, note: `The payment is ${(j.amount - u.value).toLocaleString()} sats short. Take it back and start again.`, short: true });
    const spec = unpack(j.spec); if (j.kind === 'etch') { const t = buildEtch(j.secret, spec, u); j = { ...j, state: 'signed', raw: t.hex, result: t.txid, commit: u.txid, note: '' }; } else j = { ...j, state: 'signed', txs: buildMints(j.secret, spec, u), sent: 0, commit: u.txid, note: '' }; put(j);
  }
  if (j.state === 'signed') {
    try {
      if (j.kind === 'etch') { await api('launch', { raw: j.raw, about: j.about, website: j.website, x: j.x, image: j.image }); put({ ...j, state: 'watched', note: '' }); toast(j.title + ' is signed and being watched'); }
      else { for (let i = j.sent || 0; i < j.txs.length; i++) { await api('bitcoin/broadcast', { raw: j.txs[i].hex }); j = { ...j, sent: i + 1 }; put(j); } put({ ...j, state: 'done', note: '', result: j.txs.at(-1).txid }); toast('Mints sent to Bitcoin'); }
    } catch (e) { put({ ...j, note: e.message }); }
  }
  if (j.state === 'watched') { let l; try { l = await api('launch?id=' + j.result); } catch (e) { if (e.status === 404 && j.raw) return step({ ...j, state: 'signed', live: null }); throw e; } // a node that lost its records gets the signed etching again
    if (l.state !== j.live?.state || l.commitConfs !== j.live?.commitConfs || l.revealConfs !== j.live?.revealConfs || l.note !== j.live?.note) put({ ...j, live: l, state: l.state === 'live' ? 'done' : j.state }); }
}
let busy = false; export async function poll() { if (busy) return; busy = true; try { for (const j of jobs()) if (['pay', 'signed', 'watched'].includes(j.state) && !(j.short && j.state !== 'pay')) await step(j).catch(() => {}); } finally { busy = false; } }
setInterval(() => { if (!document.hidden && jobs().length) poll(); }, 8000); poll();
