// Bitcoin through an esplora/mempool API, and Runes through UniSat's public index.
import { getJson, cached, fail } from './util.js';
const M = (process.env.MEMPOOL_URL || 'https://mempool.space').replace(/\/$/, ''), U = (process.env.UNISAT_URL || 'https://open-api.unisat.io').replace(/\/$/, '') + '/v1/indexer', KEY = process.env.UNISAT_API_KEY || '';
const GAP = Number(process.env.UNISAT_GAP_MS || (KEY ? 210 : 1150)), isTx = (t) => /^[0-9a-f]{64}$/.test(t || ''), isAddr = (a) => /^(bc1[a-z0-9]{20,80}|[13][a-km-zA-HJ-NP-Z1-9]{25,40})$/.test(a || '');

export const summary = cached(20000, async () => {
  const [blocks, fees, price, pool] = await Promise.all([getJson(M + '/api/v1/blocks'), getJson(M + '/api/v1/fees/recommended'), getJson(M + '/api/v1/prices').catch(() => ({})), getJson(M + '/api/mempool').catch(() => ({}))]);
  return { height: blocks[0].height, fees, price: price.USD || 0, mempool: pool.count || 0, blocks: blocks.slice(0, 12).map((b) => ({ height: b.height, id: b.id, time: b.timestamp, txs: b.tx_count, size: b.size, miner: b.extras?.pool?.name || '', feeRate: b.extras?.medianFee || 0 })) };
});
export const height = async () => (await summary()).height;
export const tx = cached(15000, async (id) => { if (!isTx(id)) throw fail('That is not a transaction id'); const t = await getJson(`${M}/api/tx/${id}`); return { txid: t.txid, fee: t.fee, size: t.weight / 4, confirmed: t.status.confirmed, height: t.status.block_height || 0, time: t.status.block_time || 0, outs: t.vout.map((o) => ({ address: o.scriptpubkey_address || '', script: o.scriptpubkey, value: o.value })) }; });
export async function confirmations(id) { try { const t = await getJson(`${M}/api/tx/${id}/status`); return t.confirmed ? Math.max(1, (await height()) - t.block_height + 1) : 0; } catch (e) { if (e.status === 404 || e.status === 400) return -1; throw e; } }
export async function utxos(address) { if (!isAddr(address)) throw fail('That is not a Bitcoin address'); return (await getJson(`${M}/api/address/${address}/utxo`)).map((u) => ({ txid: u.txid, vout: u.vout, value: u.value, confirmed: u.status.confirmed })); }
export const balance = cached(15000, async (address) => { if (!isAddr(address)) throw fail('That is not a Bitcoin address'); const a = await getJson(`${M}/api/address/${address}`), n = (s) => s.funded_txo_sum - s.spent_txo_sum; return { address, confirmed: n(a.chain_stats), pending: n(a.mempool_stats), txs: a.chain_stats.tx_count }; });
export async function broadcast(raw) {
  if (!/^([0-9a-f]{2}){60,400000}$/.test(raw || '')) throw fail('That is not a transaction');
  try { return (await getJson(M + '/api/tx', { body: raw, text: true, timeout: 20000 })).trim(); } catch (e) { const m = String(e.raw || e.message); if (/already in|txn-already-known|already known/i.test(m)) return 'known'; throw fail(/non-BIP68-final/.test(m) ? 'The commitment has not matured yet' : /min relay fee|mempool min fee/.test(m) ? 'The network is asking for a higher fee right now' : 'Bitcoin did not accept the transaction: ' + (m.match(/"message":"([^"]+)"/)?.[1] || m).slice(0, 160)); }
}

// UniSat allows one call a second without a key, so every call takes a place in one line.
let line = Promise.resolve(), waiting = 0;
function uni(path) {
  if (waiting > 25) throw fail('The Runes index is busy. Try again in a moment.', 503); waiting++;
  const run = line.then(async () => { for (let i = 0; ; i++) { const j = await getJson(U + path, { headers: KEY ? { authorization: 'Bearer ' + KEY } : {} }).catch((e) => { if (e.status === 429 && i < 2) return null; throw e; }); if (j && j.code === 0) return j.data; if (j && j.code !== -2005) throw fail('The Runes index could not answer that', 502); if (i >= 2) throw fail('The Runes index is busy. Try again in a moment.', 503); await new Promise((r) => setTimeout(r, GAP)); } });
  line = run.catch(() => {}).then(() => new Promise((r) => setTimeout(r, GAP))); return run.finally(() => { waiting--; });
}
const shape = (r) => r && ({ id: r.runeid, name: r.spacedRune, letters: r.rune, symbol: r.symbol || '¤', number: r.number, height: r.height, time: r.timestamp || 0, divisibility: r.divisibility, tx: /^0+$/.test(r.etching) ? '' : r.etching, premine: r.premine, supply: r.supply, burned: r.burned, mints: r.mints, holders: r.holders, transactions: r.transactions, pendingMints: r.pendingMints || 0,
  terms: r.terms && { amount: r.terms.amount, cap: r.terms.cap, start: r.start, end: r.end }, mintable: !!r.mintable, hour: r.anHourMints || 0, sixHours: r.sixHourMints || 0, day: r.oneDayMints || 0, week: r.sevenDayMints || 0, progress: r.terms ? r.progress : 1 });
const page = (q) => uni('/runes/info-list?' + new URLSearchParams(q)).then((d) => d.detail.map(shape));
const lists = { holders: () => page({ start: 0, limit: 100, sort: 'holders' }), active: () => page({ start: 0, limit: 100, sort: 'transactions' }), minting: async () => (await page({ start: 0, limit: 200, sort: 'transactions', complete: 'no' })).filter((r) => r.mintable).sort((a, b) => b.day - a.day || b.week - a.week) };
export const list = cached(120000, (sort) => (lists[sort] || lists.holders)());
const byName = cached(30000, async (letters) => shape(await uni(`/runes/${letters}/info`)) || null, 500, 1) /* never stale: people pay on this answer */, byId = cached(60000, async (id) => shape(await uni(`/runes/${id}/info`)) || null);
export async function rune(key) { // "840000:3" or any spelling of the name
  if (/^\d{1,8}:\d{1,6}$/.test(key || '')) return byId(key);
  const letters = String(key || '').toUpperCase().replace(/[•.\s]/g, ''); if (!/^[A-Z]{1,28}$/.test(letters)) throw fail('Search by name, Rune ID or etching transaction'); return byName(letters);
}
export const search = cached(60000, async (q) => {
  q = q.trim(); if (/^[0-9a-f]{64}$/i.test(q)) { const { readRunestone } = await import('../client/lib/runes.js'), t = await tx(q.toLowerCase()), e = t.outs.map((o) => readRunestone(Buffer.from(o.script, 'hex'))).find(Boolean)?.etching; if (!e?.letters) return []; const r = await byName(e.letters); return r ? [r] : []; }
  if (/^\d+:\d+$/.test(q)) { const r = await byId(q); return r ? [r] : []; }
  const letters = q.toUpperCase().replace(/[^A-Z]/g, ''); if (!letters) throw fail('Search by name, Rune ID or etching transaction'); return page({ rune: letters, start: 0, limit: 40, sort: 'holders' });
}, 300);
export const holders = cached(300000, async (id) => { if (!/^\d+:\d+$/.test(id)) throw fail('Unknown Rune'); const d = await uni(`/runes/${id}/holders?start=0&limit=20`); return { total: d.total, top: d.detail }; });
export const holdings = cached(30000, async (address) => { if (!isAddr(address)) throw fail('That is not a Bitcoin address'); const d = await uni(`/address/${address}/runes/balance-list?start=0&limit=100`); return d.detail.map((b) => ({ id: b.runeid, name: b.spacedRune, symbol: b.symbol, amount: b.amount, divisibility: b.divisibility, pending: b.pendingBalance })); });

const CG = process.env.COINGECKO_URL || 'https://api.coingecko.com';
export const market = cached(180000, async () => (await getJson(CG + '/api/v3/coins/markets?vs_currency=usd&category=runes&per_page=50&sparkline=true')).filter((c) => c.current_price).map((c) => ({ key: c.id, name: c.name, symbol: c.symbol.toUpperCase(), price: c.current_price, cap: c.market_cap || 0, volume: c.total_volume || 0, change: c.price_change_percentage_24h || 0, spark: (c.sparkline_in_7d?.price || []).filter((_, i) => i % 6 === 0) })));
