// Builds an etching or a run of mints that needs one ordinary Bitcoin payment and no wallet support beyond sending BTC.
// A one-time key is made in this browser. You pay its address, the browser signs the follow-up, and every output of it pays you.
import { Transaction, p2tr, Address, OutScript, schnorr, hex, TaprootControlBlock } from '../vendor/btc.js';
import { runestone, commitment, push, readRunestone } from './runes.js';

export const DUST = 546, MATURITY = 6, MAX_MINTS = 20;
const OPTS = { allowUnknownOutputs: true, allowUnknownInputs: true, disableScriptCheck: true, version: 2 };
const text = (s) => new TextEncoder().encode(s);
export const addressScript = (a) => { try { return OutScript.encode(Address().decode(String(a).trim())); } catch { throw new Error('That is not a Bitcoin mainnet address'); } };
export const isAddress = (a) => { try { addressScript(a); return true; } catch { return false; } };
export const newKey = () => hex.encode(schnorr.utils.randomSecretKey ? schnorr.utils.randomSecretKey() : schnorr.utils.randomPrivateKey());

function cbor(obj) { // a flat map of text to text
  const head = (major, n) => (n < 24 ? [major | n] : n < 256 ? [major | 24, n] : [major | 25, n >> 8, n & 255]), str = (s) => { const b = text(s); return [...head(0x60, b.length), ...b]; };
  const e = Object.entries(obj); return [...head(0xa0, e.length), ...e.flatMap(([k, v]) => [...str(k), ...str(v)])];
}
// The leaf: <key> CHECKSIG, then an unexecuted envelope that carries the name commitment and, if given, the logo and details.
export function leafScript(pub, number, { image, meta } = {}) {
  const s = [...push(pub), 0xac, 0x00, 0x63], tag = (t, b) => s.push(...push([t]), ...push(b)), com = commitment(number), has = meta && Object.keys(meta).length;
  if (image || has) {
    const body = image ? image.bytes : text(JSON.stringify(meta));
    s.push(...push(text('ord'))); tag(1, text(image ? image.type : 'application/json')); tag(13, com);
    if (image && has) { const c = cbor(meta); for (let i = 0; i < c.length; i += 520) tag(5, c.slice(i, i + 520)); }
    s.push(0x00); for (let i = 0; i < body.length; i += 520) for (const b of push(body.subarray(i, i + 520))) s.push(b);
  } else s.push(...push(com));
  s.push(0x68); return Uint8Array.from(s);
}

function etchParts(secret, spec) {
  const pub = schnorr.getPublicKey(hex.decode(secret)), script = leafScript(pub, spec.etching.number, spec), pay = p2tr(pub, { script }, undefined, true);
  return { pub, script, pay, control: TaprootControlBlock.encode(pay.tapLeafScript[0][0]) };
}
const vsize = (tx) => Math.ceil(tx.weight / 4);

function signReveal(secret, spec, parts, utxo, fee) {
  const value = BigInt(utxo.value), out = value - BigInt(fee); if (out < BigInt(DUST)) throw new Error('The payment is smaller than the quote');
  const tx = new Transaction(OPTS);
  tx.addInput({ txid: utxo.txid, index: utxo.vout, sequence: MATURITY - 1, witnessUtxo: { script: parts.pay.script, amount: value } }); // the chain itself refuses this until the commitment has matured
  tx.addOutput({ script: addressScript(spec.destination), amount: out });
  tx.addOutput({ script: runestone({ etching: spec.etching }), amount: 0n });
  const digest = tx.preimageWitnessV1(0, [parts.pay.script], 0, [value], undefined, parts.script, 0xc0);
  tx.updateInput(0, { finalScriptWitness: [schnorr.sign(digest, hex.decode(secret)), parts.script, parts.control] }, true);
  return tx;
}
export function checkSpec(spec) {
  const e = spec.etching, max = (1n << 128n) - 1n, supply = BigInt(e.premine || 0) + (e.terms ? BigInt(e.terms.amount) * BigInt(e.terms.cap) : 0n);
  if (supply <= 0n) throw new Error('Set a supply above zero'); if (supply > max) throw new Error('The total supply is larger than the protocol allows');
  if (e.divisibility < 0 || e.divisibility > 38) throw new Error('Decimals run from 0 to 38');
  addressScript(spec.destination); if (!(spec.feeRate >= 0.1 && spec.feeRate <= 2000)) throw new Error('Set a fee rate');
  const back = readRunestone(runestone({ etching: e })); if (back.cenotaph || back.etching.number !== e.number) throw new Error('The terms did not encode cleanly');
  return supply;
}
export function quoteEtch(secret, spec) {
  checkSpec(spec); const parts = etchParts(secret, spec), dummy = signReveal(secret, spec, parts, { txid: '11'.repeat(32), vout: 0, value: 10_000_000_000 }, 0), size = vsize(dummy), fee = Math.ceil(size * spec.feeRate);
  return { address: parts.pay.address, amount: fee + DUST, fee, size, returned: DUST };
}
export function buildEtch(secret, spec, utxo) { const q = quoteEtch(secret, spec), tx = signReveal(secret, spec, etchParts(secret, spec), utxo, q.fee); return { hex: tx.hex, txid: tx.id, size: vsize(tx) }; }

// Mints: a chain of n transactions, each minting once to you and passing the rest along to the next.
function mintChain(secret, { id, count, destination, feeRate }, utxo) {
  if (!/^\d+:\d+$/.test(id)) throw new Error('Pick a Rune'); if (!(count >= 1 && count <= MAX_MINTS)) throw new Error(`Mint 1 to ${MAX_MINTS} at a time`);
  const key = hex.decode(secret), pay = p2tr(schnorr.getPublicKey(key), undefined, undefined, true), to = addressScript(destination), stone = runestone({ mint: id }), txs = [];
  const make = (u, last, change) => { const tx = new Transaction(OPTS); tx.addInput({ txid: u.txid, index: u.vout, witnessUtxo: { script: pay.script, amount: BigInt(u.value) }, tapInternalKey: pay.tapInternalKey, sequence: 0xfffffffd }); tx.addOutput({ script: to, amount: BigInt(last ? change : DUST) }); tx.addOutput({ script: stone, amount: 0n }); if (!last) tx.addOutput({ script: pay.script, amount: BigInt(change) }); tx.sign(key); tx.finalize(); return tx; };
  const probe = { txid: '11'.repeat(32), vout: 0, value: 1e9 }, feeMid = Math.ceil(vsize(make(probe, false, 1e8)) * feeRate), feeEnd = Math.ceil(vsize(make(probe, true, 1e8)) * feeRate), total = (count - 1) * (feeMid + DUST) + feeEnd + DUST;
  if (utxo) { if (utxo.value < total) throw new Error('The payment is smaller than the quote'); let u = utxo; for (let i = 0; i < count; i++) { const last = i === count - 1, change = last ? u.value - feeEnd : u.value - feeMid - DUST, tx = make(u, last, change); txs.push({ hex: tx.hex, txid: tx.id }); u = { txid: tx.id, vout: 2, value: change }; } }
  return { address: pay.address, amount: total, fee: (count - 1) * feeMid + feeEnd, returned: count * DUST, txs };
}
export const quoteMint = (secret, spec) => mintChain(secret, spec);
export const buildMints = (secret, spec, utxo) => mintChain(secret, spec, utxo).txs;

// Take an unused payment back to your own address with the one-time key.
export function recover(secret, kind, spec, utxo, destination, feeRate) {
  const key = hex.decode(secret), pay = kind === 'etch' ? etchParts(secret, spec).pay : p2tr(schnorr.getPublicKey(key), undefined, undefined, true);
  const make = (amount) => { const tx = new Transaction(OPTS); tx.addInput({ txid: utxo.txid, index: utxo.vout, witnessUtxo: { script: pay.script, amount: BigInt(utxo.value) }, tapInternalKey: pay.tapInternalKey, ...(pay.tapMerkleRoot ? { tapMerkleRoot: pay.tapMerkleRoot } : {}) }); tx.addOutput({ script: addressScript(destination), amount: BigInt(amount) }); tx.sign(key); tx.finalize(); return tx; };
  const fee = Math.ceil(vsize(make(DUST)) * feeRate), left = utxo.value - fee; if (left < DUST) throw new Error('What is left would not cover the network fee'); const tx = make(left); return { hex: tx.hex, txid: tx.id, amount: left };
}

// Reads a signed etching back: used by the node before it agrees to watch one.
export function readReveal(raw) {
  const tx = Transaction.fromRaw(hex.decode(raw), OPTS), i = tx.getInput(0), outs = Array.from({ length: tx.outputsLength }, (_, k) => tx.getOutput(k)), stone = outs.map((o) => readRunestone(o.script)).find(Boolean);
  let destination = ''; try { destination = Address().encode(OutScript.decode(outs[0].script)); } catch {}
  return { txid: tx.id, inputs: tx.inputsLength, commit: hex.encode(i.txid), vout: i.index, sequence: i.sequence, witness: i.finalScriptWitness || [], stone, destination, version: tx.version };
}

// What a swap transaction does to your wallet, read from the PSBT itself.
export function reviewSwap(psbt, { mine, side, id }) {
  const bytes = /^[0-9a-f]+$/i.test(psbt) ? hex.decode(psbt) : Uint8Array.from(atob(psbt), (c) => c.charCodeAt(0)), tx = Transaction.fromPSBT(bytes, OPTS), own = new Set(mine.map((a) => hex.encode(addressScript(a)))), sign = [];
  let btcIn = 0n, btcOut = 0n; const outs = [];
  for (let k = 0; k < tx.inputsLength; k++) { const i = tx.getInput(k), prev = i.witnessUtxo || i.nonWitnessUtxo?.outputs[i.index]; if (!prev) throw new Error('This swap hides one of its inputs, so it cannot be checked'); if (own.has(hex.encode(prev.script))) { btcIn += prev.amount; sign.push(k); } }
  for (let k = 0; k < tx.outputsLength; k++) { const o = tx.getOutput(k), me = own.has(hex.encode(o.script)); outs.push(me); if (me) btcOut += o.amount; }
  const stones = Array.from({ length: tx.outputsLength }, (_, k) => readRunestone(tx.getOutput(k).script)).filter(Boolean); let runesIn = 0n;
  if (stones[0]?.cenotaph) throw new Error('This swap carries a malformed runestone'); for (const e of stones[0]?.edicts || []) if (e.id === id && outs[e.output]) runesIn += e.amount;
  return { sign, btc: Number(btcOut - btcIn), runesIn, side, hex: hex.encode(bytes), id: tx.id };
}
