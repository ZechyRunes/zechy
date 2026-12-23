// Rune swaps through Xverse's aggregated AMM API (DotSwap, RunesDex). Needs XVERSE_API_KEY. The wallet signs; the node only carries.
import { getJson, fail } from './util.js';
const API = process.env.XVERSE_URL || 'https://api.secretkeylabs.io', KEY = process.env.XVERSE_API_KEY || ''; export const open = !!KEY;
const call = async (path, body) => { if (!KEY) throw fail('Swaps are not switched on for this node yet', 503); try { return await getJson(API + path, { body, headers: { 'x-api-key': KEY }, timeout: 20000 }); } catch (e) { if (e.status === 401) throw fail('The swap venue refused this node', 503); throw fail(e.status === 404 ? 'No pool is trading this Rune right now' : e.status === 400 ? 'The pools could not fill that amount' : 'The swap venue did not answer. Try again.', e.status === 404 ? 404 : 502); } };
const pair = (id, side) => { if (!/^\d+:\d+$/.test(id || '')) throw fail('Pick a Rune'); const r = { ticker: id, protocol: 'runes' }, b = { ticker: 'BTC', protocol: 'btc' }; return side === 'sell' ? { from: r, to: b } : { from: b, to: r }; };
export async function quote({ id, side, amount }) {
  if (!/^\d+(\.\d+)?$/.test(String(amount || '')) || !Number(amount)) throw fail('Enter an amount');
  const j = await call('/v1/swaps/get-quotes', { ...pair(id, side), amount: String(amount) }), q = (j.amm || []).filter((x) => Number(x.receiveAmount) > 0).sort((a, b) => Number(b.receiveAmount) - Number(a.receiveAmount));
  if (!q.length) throw fail('No pool is trading this Rune right now', 404); return { expires: Date.now() + 30000, quotes: q.map((x) => ({ provider: x.provider.code, name: x.provider.name, receive: x.receiveAmount, fee: x.feePercentage || '', identifier: x.identifier ?? null })) };
}
export async function place(b) {
  for (const k of ['btcAddress', 'btcPubKey', 'ordAddress', 'ordPubKey', 'provider', 'receive']) if (!b[k] || String(b[k]).length > 200) throw fail('Connect a wallet that can sign swaps');
  const j = await call('/v1/swaps/amm/place-order', { providerCode: b.provider, ...pair(b.id, b.side), sendAmount: String(b.amount), receiveAmount: String(b.receive), slippage: Math.min(5, Math.max(0.1, Number(b.slippage) || 1)), feeRate: Math.min(500, Math.max(1, Number(b.feeRate) || 1)), btcAddress: b.btcAddress, btcPubKey: b.btcPubKey, ordAddress: b.ordAddress, ordPubKey: b.ordPubKey, ...(b.identifier != null ? { identifier: b.identifier } : {}) });
  return { orderId: j.orderId || '', identifier: j.identifier || '', psbt: j.psbt, expires: Date.now() + (j.expiresInMilliseconds || 60000) };
}
export const execute = (b) => call('/v1/swaps/amm/execute-order', { providerCode: b.provider, ...(b.orderId ? { orderId: b.orderId } : {}), psbt: b.psbt, btcAddress: b.btcAddress, btcPubKey: b.btcPubKey, ordAddress: b.ordAddress, ordPubKey: b.ordPubKey, ...(b.identifier ? { identifier: b.identifier } : {}) });
