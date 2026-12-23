// Holding points on Solana. Tokens never move: the node reads the balance and counts minutes held.
import { createPublicKey, verify, randomBytes } from 'node:crypto';
import { getJson, fail } from './util.js';
const RPC = process.env.SOLANA_RPC || 'https://api.mainnet-beta.solana.com', EVERY = Number(process.env.STAKE_EVERY_MS || 600000), A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
export function b58(s) { let n = 0n; for (const c of s) { const i = A.indexOf(c); if (i < 0) throw fail('That is not a Solana address'); n = n * 58n + BigInt(i); } const o = []; while (n) { o.unshift(Number(n & 255n)); n >>= 8n; } for (const c of s) { if (c !== '1') break; o.unshift(0); } return Uint8Array.from(o); }
const owner = (o) => { if (typeof o !== 'string' || o.length > 44 || b58(o).length !== 32) throw fail('That is not a Solana address'); return o; };
export const rpc = async (method, params) => { const j = await getJson(RPC, { body: { jsonrpc: '2.0', id: 1, method, params }, timeout: 15000 }); if (j.error) throw fail('Solana did not answer that', 502); return j.result; };
export function makeStake(db, mint) {
  const S = db.data.stakers, nonces = new Map(), seen = new Map();
  const held = async (o) => { const r = await rpc('getTokenAccountsByOwner', [o, { mint }, { encoding: 'jsonParsed', commitment: 'confirmed' }]); let n = 0n, d = 0; for (const a of r.value) { const t = a.account.data.parsed.info.tokenAmount; n += BigInt(t.amount); d = t.decimals; } return { amount: n.toString(), decimals: d }; };
  const credit = (s, b) => { const now = Date.now(), gap = now - s.at; if (s.active && s.amount !== '0' && b.amount !== '0' && gap > 0 && gap <= EVERY * 3) s.points += gap / 60000; s.amount = b.amount; s.decimals = b.decimals; s.at = now; if (b.amount === '0') s.active = false; };
  const view = (o) => { const s = S[o]; return s ? { active: s.active, points: Math.floor(s.points), amount: s.amount, decimals: s.decimals, since: s.since } : { active: false, points: 0, amount: '0', decimals: 0, since: 0 }; };
  const need = () => { if (!mint) throw fail('Holding points open with the token', 503); };
  return {
    open: !!mint,
    nonce(o) { owner(o); if (nonces.size > 5000) nonces.clear(); const m = `ZECHY: count my holding time\nWallet: ${o}\nCode: ${randomBytes(12).toString('hex')}`; nonces.set(o, { m, at: Date.now() }); return { message: m }; },
    async start({ owner: o, signature }) { need(); owner(o); const n = nonces.get(o); if (!n || Date.now() - n.at > 600000) throw fail('That request expired. Try again.'); let ok = false; try { ok = verify(null, Buffer.from(n.m), createPublicKey({ key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), b58(o)]), format: 'der', type: 'spki' }), Buffer.from(String(signature), 'base64')); } catch {} if (!ok) throw fail('The signature does not match this wallet', 401); nonces.delete(o); const b = await held(o); if (b.amount === '0') throw fail('This wallet holds no $ZECHY'); const s = S[o] ||= { points: 0, since: Date.now(), at: Date.now(), amount: '0', decimals: 0, active: false }; if (!s.active) { s.at = Date.now(); s.since = Date.now(); s.amount = b.amount; s.decimals = b.decimals; } s.active = true; db.save(); return view(o); },
    async me(o) { owner(o); if (mint && Date.now() - (seen.get(o) || 0) > 30000) { if (seen.size > 5000) seen.clear(); seen.set(o, Date.now()); const b = await held(o); if (S[o]) { credit(S[o], b); db.save(); } else return { ...view(o), ...b }; } return view(o); },
    async tick() { if (!mint) return; for (const [o, s] of Object.entries(S)) if (s.active && Date.now() - s.at >= EVERY) { try { credit(s, await held(o)); } catch {} await new Promise((r) => setTimeout(r, 250)); } db.save(); },
    board: () => Object.entries(S).map(([o, s]) => ({ owner: o, points: Math.floor(s.points), active: s.active })).sort((a, b) => b.points - a.points).slice(0, 50),
  };
}
