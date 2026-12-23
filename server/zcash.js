// Zcash: where ZEC sits (ZecHub's published pool series) and how the chain is running (Blockchair).
import { getJson, cached } from './util.js';
const Z = (process.env.ZECHUB_URL || 'https://zechub.wiki') + '/data/zcash/', B = process.env.BLOCKCHAIR_URL || 'https://api.blockchair.com';
const day = (s) => { const [m, d, y] = s.split('/'); return `${y}-${m}-${d}`; };
const series = async (n) => { const m = new Map(); for (const r of await getJson(Z + n + '_supply.json', { timeout: 20000 })) m.set(day(r.close), Number(r.supply) || 0); return m; };
export const pools = cached(1800000, async () => {
  const names = ['sprout', 'sapling', 'orchard', 'ironwood', 'shielded', 'total'], got = await Promise.all(names.map((n) => (n === 'ironwood' ? series(n).catch(() => new Map()) : series(n)))), [sprout, sapling, orchard, ironwood, shielded, total] = got;
  const days = [...shielded.keys()].filter((d) => total.get(d)).sort(), last = days.at(-1), at = (m, d) => m.get(d) || 0, carry = (m, d) => { let v = m.get(d); if (v === undefined) { const k = [...m.keys()].filter((x) => x <= d).sort().at(-1); v = k ? m.get(k) : 0; } return v; };
  const history = days.filter((d, i) => i % 7 === (days.length - 1) % 7).map((d) => [d, at(sprout, d), at(sapling, d), at(orchard, d), at(ironwood, d), at(total, d)]);
  return { asOf: last, supply: total.get(last), shielded: shielded.get(last), share: shielded.get(last) / total.get(last), pools: { sprout: carry(sprout, last), sapling: carry(sapling, last), orchard: carry(orchard, last), ironwood: carry(ironwood, last) }, monthAgo: shielded.get(days.at(-31)) || 0, yearAgo: shielded.get(days.at(-366)) || 0, history };
});
export const chain = cached(120000, async () => { const { data: d } = await getJson(B + '/zcash/stats'); return { height: d.best_block_height, blocks24h: d.blocks_24h, txs24h: d.transactions_24h, difficulty: d.difficulty, hashrate: Number(d.hashrate_24h) || 0, mempool: d.mempool_transactions, price: d.market_price_usd || 0 }; });
