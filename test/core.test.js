// Protocol and signing checks. Vectors are real etchings pulled from Bitcoin mainnet.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { parseName, nameToNumber, numberToName, minimumAt, opensAt, runestone, readRunestone, commitment, toUnits, fromUnits, RESERVED, MAX_U128 } from '../client/lib/runes.js';
import { newKey, quoteEtch, buildEtch, quoteMint, buildMints, recover, readReveal, leafScript, addressScript, checkSpec, reviewSwap } from '../client/lib/etch.js';
import { hex, Transaction, schnorr } from '../client/vendor/btc.js';
const V = new URL('./vectors/', import.meta.url), vec = fs.readdirSync(V).map((f) => JSON.parse(fs.readFileSync(new URL(f, V))));
const ME = 'bc1p50n9sksy5gwe6fgrxxsqfcp6ndsfjhykjqef64m8067hfadd9efqrhpp9k', spec = (x = {}) => ({ destination: ME, feeRate: 2, etching: { ...pick('STANDING•STONE•TEST'), divisibility: 2, symbol: '◆', premine: 100000n, terms: { amount: 500n, cap: 1000n } }, ...x });
const pick = (n) => { const p = parseName(n); return { number: p.number, spacers: p.spacers }; };

test('names match the protocol', () => {
  assert.equal(nameToNumber('A'), 0n); assert.equal(nameToNumber('Z'), 25n); assert.equal(nameToNumber('AA'), 26n); assert.equal(nameToNumber('BCGDENLQRQWDSLRUGSNLBTMFIJAV'), MAX_U128); assert.equal(numberToName(MAX_U128), 'BCGDENLQRQWDSLRUGSNLBTMFIJAV'); assert.equal(nameToNumber('A'.repeat(27)), RESERVED);
  assert.equal(parseName('dog.go to•the•moon').display, 'DOG•GO•TO•THE•MOON');
  for (const b of ['', '1ABC', '•A', 'A•', 'A••B', 'A'.repeat(29)]) assert.throws(() => parseName(b));
});
test('unlock schedule', () => { // values from ord's own test table
  assert.equal(minimumAt(839999), nameToNumber('A'.repeat(13))); assert.equal(minimumAt(840000 + 17500 - 1), nameToNumber('A'.repeat(12))); assert.equal(minimumAt(840000 + 17500 * 2 - 1), nameToNumber('A'.repeat(11))); assert.equal(minimumAt(1050000), 0n);
  const n = nameToNumber('ZECHY'), h = opensAt(n, 840000); assert.ok(n >= minimumAt(h) && n < minimumAt(h - 1)); assert.equal(opensAt(RESERVED, 840000), null);
});
test('mainnet etchings decode and re-encode', () => {
  const names = []; for (const v of vec) { const s = v.outs.map((o) => hex.decode(o)).find((o) => o[1] === 0x5d), r = readRunestone(s); names.push(r.etching.name); assert.ok(!r.cenotaph); const again = runestone({ etching: r.etching, pointer: r.pointer, edicts: r.edicts }); if (r.etching.name === 'TESTINGR') assert.deepEqual(readRunestone(again), r); /* that one spells out optional zero fields */ else assert.equal(hex.encode(again), hex.encode(s), r.etching.name); assert.ok(r.etching.number >= minimumAt(v.height)); assert.ok(v.witness.some((w) => w.includes(hex.encode(commitment(r.etching.number)))), 'commitment is in the witness'); }
  assert.ok(names.includes('DOG•GO•TO•THE•MOON'), names.join());
});
test('runestone round trip with every field', () => {
  const e = { ...pick('A•B•C'), divisibility: 38, symbol: '⧉', premine: 7n, turbo: true, terms: { amount: 1n, cap: MAX_U128, heightStart: 900000n, heightEnd: 900100n, offsetStart: 1n, offsetEnd: 9n } }, r = readRunestone(runestone({ etching: e, mint: '840000:3', pointer: 1, edicts: [{ id: '900:5', amount: 9n, output: 1 }, { id: '900:2', amount: 1n, output: 0 }] }));
  for (const k of ['number', 'spacers', 'divisibility', 'symbol', 'premine', 'turbo']) assert.equal(r.etching[k], e[k]); assert.deepEqual(r.etching.terms, e.terms); assert.equal(r.mint, '840000:3'); assert.equal(r.pointer, 1); assert.deepEqual(r.edicts, [{ id: '900:2', amount: 1n, output: 0 }, { id: '900:5', amount: 9n, output: 1 }]);
  assert.equal(readRunestone(Uint8Array.from([0x6a, 0x5d, 1, 0x80])).cenotaph, true); assert.equal(readRunestone(Uint8Array.from([0x6a, 1, 1])), null);
});
test('units', () => { assert.equal(toUnits('1,000.5', 2), 100050n); assert.equal(fromUnits(100050n, 2), '1,000.5'); assert.equal(fromUnits(5n, 0), '5'); assert.throws(() => toUnits('1.234', 2)); assert.throws(() => toUnits('-1', 0)); });

const utxo = (value) => ({ txid: 'ab'.repeat(32), vout: 1, value });
const second = await import('../_build/node_modules/bitcoinjs-lib/src/esm/index.js').catch(() => null), ecc = second && await import('../_build/node_modules/@bitcoinerlab/secp256k1/dist/index.js');
function independent(raw, script, value, leaf) { // recompute the digest with bitcoinjs-lib and check the signature against it
  const { Transaction: T, crypto } = second, tx = T.fromHex(raw), w = tx.ins[0].witness, leafHash = leaf ? crypto.taggedHash('TapLeaf', Uint8Array.from([0xc0, ...(leaf.length < 253 ? [leaf.length] : [253, leaf.length & 255, leaf.length >> 8]), ...leaf])) : undefined;
  const digest = tx.hashForWitnessV1(0, [script], [BigInt(value)], 0, leafHash); return { digest, w, tx, ok: (pub) => (ecc.verifySchnorr || ecc.default.verifySchnorr)(digest, pub, w[0]) };
}
for (const [label, extra] of [['bare', {}], ['details', { meta: { description: 'A stone — with ünïcode', website: 'https://example.com' } }], ['logo', { image: { type: 'image/png', bytes: new Uint8Array(3000).fill(7) }, meta: { description: 'x'.repeat(900) } }]]) test('etching: ' + label, () => {
  const k = newKey(), s = spec(extra), q = quoteEtch(k, s), u = utxo(q.amount), b = buildEtch(k, s, u), r = readReveal(b.hex);
  assert.equal(b.size, q.size); assert.equal(r.commit, u.txid); assert.equal(r.vout, 1); assert.equal(r.sequence, 5); assert.equal(r.version, 2); assert.equal(r.destination, ME); assert.equal(r.stone.etching.name, 'STANDING•STONE•TEST'); assert.equal(r.txid, b.txid);
  const pub = schnorr.getPublicKey(hex.decode(k)), leaf = leafScript(pub, s.etching.number, s), i = independent(b.hex, addressScript(q.address), q.amount, leaf); assert.ok(i.ok(pub)); assert.equal(hex.encode(i.w[1]), hex.encode(leaf)); assert.equal(i.tx.outs[0].value, 546n); assert.equal(i.tx.virtualSize(), q.size); assert.equal(i.tx.getId(), b.txid);
  // the control block opens the address that was paid
  const cb = i.w[2], th = second.crypto.taggedHash('TapLeaf', Uint8Array.from([0xc0, ...(leaf.length < 253 ? [leaf.length] : [253, leaf.length & 255, leaf.length >> 8]), ...leaf])), tw = second.crypto.taggedHash('TapTweak', Uint8Array.from([...pub, ...th])), out = (ecc.xOnlyPointAddTweak || ecc.default.xOnlyPointAddTweak)(pub, tw);
  assert.equal(hex.encode(cb.slice(1)), hex.encode(pub)); assert.equal(cb[0] & 1, out.parity); assert.equal(q.address.length, 62); assert.equal(hex.encode(addressScript(q.address)), '5120' + hex.encode(out.xOnlyPubkey));
});
test('an overpayment goes back to the owner, a short one is refused', () => { const k = newKey(), s = spec(), q = quoteEtch(k, s), raw = buildEtch(k, s, utxo(q.amount + 5000)).hex; assert.equal(Transaction.fromRaw(hex.decode(raw), { allowUnknownOutputs: true, disableScriptCheck: true }).getOutput(0).amount, 5546n); assert.throws(() => buildEtch(k, s, utxo(q.amount - 1000))); });
test('bad terms are refused', () => { assert.throws(() => checkSpec(spec({ destination: 'bc1qnope' }))); assert.throws(() => checkSpec(spec({ etching: { ...pick('ABC'), premine: 0n } }))); assert.throws(() => checkSpec(spec({ etching: { ...pick('ABC'), premine: MAX_U128, terms: { amount: 1n, cap: 1n } } }))); assert.throws(() => checkSpec(spec({ feeRate: 0 }))); });
test('mint chains link up, sign cleanly and spend everything', () => { for (const count of [1, 2, 20]) { const k = newKey(), m = { id: '1:0', count, destination: ME, feeRate: 1.5 }, q = quoteMint(k, m), txs = buildMints(k, m, utxo(q.amount)); assert.equal(txs.length, count); let script = addressScript(q.address), value = q.amount, prev = 'ab'.repeat(32), fees = 0; for (const t of txs) { const i = independent(t.hex, script, value); assert.ok(i.ok(script.slice(2))); assert.equal(hex.encode(Uint8Array.from(i.tx.ins[0].hash).reverse()), prev); assert.equal(readRunestone(i.tx.outs[1].script).mint, '1:0'); assert.equal(hex.encode(i.tx.outs[0].script), hex.encode(addressScript(ME))); const sum = Number(i.tx.outs.reduce((a, o) => a + o.value, 0n)), fee = value - sum; assert.ok(fee / i.tx.virtualSize() >= 1.49, 'fee rate'); fees += fee; prev = t.txid; value = Number(i.tx.outs[2]?.value || 0n); } assert.equal(value, 0); assert.equal(fees, q.fee); } });
test('an unused payment can be taken back', () => { for (const kind of ['etch', 'mint']) { const k = newKey(), s = kind === 'etch' ? spec() : { id: '1:0', count: 1, destination: ME, feeRate: 2 }, addr = (kind === 'etch' ? quoteEtch : quoteMint)(k, s).address, r = recover(k, kind, s, utxo(9000), ME, 2), i = independent(r.hex, addressScript(addr), 9000); assert.ok(i.ok(addressScript(addr).slice(2)), kind); } });
test('swap review reads what leaves and what arrives', () => { const other = addressScript('bc1plzs2lltvv29k603w5m0aqma5e8w0n3pc77dt89l5w9hurmdfgd0swdhspn'), mine = addressScript(ME), tx = new Transaction({ allowUnknownOutputs: true }); tx.addInput({ txid: '22'.repeat(32), index: 0, witnessUtxo: { script: mine, amount: 100000n } }); tx.addInput({ txid: '33'.repeat(32), index: 0, witnessUtxo: { script: other, amount: 546n } }); tx.addOutput({ script: mine, amount: 546n }); tx.addOutput({ script: other, amount: 50000n }); tx.addOutput({ script: runestone({ edicts: [{ id: '840000:3', amount: 777n, output: 0 }] }), amount: 0n }); tx.addOutput({ script: mine, amount: 49000n }); const r = reviewSwap(hex.encode(tx.toPSBT()), { mine: [ME], side: 'buy', id: '840000:3' }); assert.deepEqual(r.sign, [0]); assert.equal(r.btc, -50454); assert.equal(r.runesIn, 777n); });
