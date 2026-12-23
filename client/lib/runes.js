// The Runes protocol by hand: names, unlock schedule, runestones. Same rules as ord.
export const START = 840000, INTERVAL = 17500, HALVING = 210000, MAX_U128 = (1n << 128n) - 1n;
export const RESERVED = 6402364363415443603228541259936211926n, MAX_DIVISIBILITY = 38;
const TAG = { body: 0n, div: 1n, flags: 2n, spacers: 3n, rune: 4n, symbol: 5n, premine: 6n, cap: 8n, amount: 10n, hStart: 12n, hEnd: 14n, oStart: 16n, oEnd: 18n, mint: 20n, pointer: 22n };
const KNOWN_EVEN = new Set([2n, 4n, 6n, 8n, 10n, 12n, 14n, 16n, 18n, 20n, 22n]);

export function nameToNumber(letters) { let x = 0n; for (let i = 0; i < letters.length; i++) { if (i) x += 1n; x = x * 26n + BigInt(letters.charCodeAt(i) - 65); } return x; }
export function numberToName(n) { n = BigInt(n) + 1n; let s = ''; while (n > 0n) { s = String.fromCharCode(65 + Number((n - 1n) % 26n)) + s; n = (n - 1n) / 26n; } return s; }

// "DOG•GO" or "dog.go" or "DOG GO" -> letters and the spacer bitfield
export function parseName(input) {
  const up = String(input || '').toUpperCase().trim(); let letters = '', spacers = 0;
  for (const c of up) {
    if (c >= 'A' && c <= 'Z') letters += c;
    else if ('•.· '.includes(c)) { if (!letters) throw new Error('Start the name with a letter'); const bit = 1 << (letters.length - 1); if (spacers & bit) throw new Error('Use one dot between words'); spacers |= bit; }
    else throw new Error('Use the letters A to Z, with dots between words');
  }
  if (!letters) throw new Error('Enter a name');
  if (spacers & (1 << (letters.length - 1))) throw new Error('End the name with a letter');
  if (letters.length > 28 || nameToNumber(letters) > MAX_U128) throw new Error('That name is too long');
  return { letters, spacers, number: nameToNumber(letters), display: spaced(letters, spacers) };
}
export const spaced = (letters, spacers) => [...letters].map((c, i) => c + (i < letters.length - 1 && (Number(spacers) >>> i) & 1 ? '•' : '')).join('');

// The smallest number a name may have if it is etched in the block at `height`.
const step = (len) => nameToNumber('A'.repeat(len));
export function minimumAt(height) {
  const offset = height + 1, end = START + HALVING;
  if (offset < START) return step(13); if (offset >= end) return 0n;
  const progress = offset - START, length = 12 - Math.floor(progress / INTERVAL), hi = step(length + 1), lo = step(length);
  return hi - ((hi - lo) * BigInt(progress % INTERVAL)) / BigInt(INTERVAL);
}
export const isOpen = (number, height) => number >= minimumAt(height) && number < RESERVED;
export function opensAt(number, height) { // first height at which the name can be etched
  if (number >= RESERVED) return null; if (number >= minimumAt(height)) return height;
  let lo = height, hi = START + HALVING; while (lo < hi) { const mid = (lo + hi) >> 1; if (number >= minimumAt(mid)) hi = mid; else lo = mid + 1; } return lo;
}
export function commitment(number) { const out = []; let n = number; while (n > 0n) { out.push(Number(n & 255n)); n >>= 8n; } return Uint8Array.from(out); }

export function varint(n) { n = BigInt(n); const out = []; while (n >> 7n) { out.push(Number(n & 127n) | 128); n >>= 7n; } out.push(Number(n)); return out; }
function varints(bytes) {
  const out = []; let n = 0n, shift = 0n, open = false;
  for (const b of bytes) { if (shift > 126n || (shift === 126n && (b & 124))) throw new Error('varint'); n |= BigInt(b & 127) << shift; open = !!(b & 128); if (open) shift += 7n; else { out.push(n); n = 0n; shift = 0n; } }
  if (open) throw new Error('varint'); return out;
}

export function push(bytes) { // one script push of up to 520 bytes, never collapsed to OP_1..16
  const n = bytes.length; if (n > 520) throw new Error('push');
  return n < 76 ? [n, ...bytes] : n < 256 ? [76, n, ...bytes] : [77, n & 255, n >> 8, ...bytes];
}

// etching: {number, spacers, divisibility, symbol, premine, terms:{amount,cap,heightStart,heightEnd,offsetStart,offsetEnd}, turbo}  mint: "840000:1"
export function runestone({ etching, mint, pointer, edicts = [] }) {
  const p = [], put = (t, v) => { p.push(...varint(t), ...varint(v)); }, opt = (t, v) => { if (v !== undefined && v !== null && v !== '') put(t, BigInt(v)); };
  if (etching) {
    const t = etching.terms; put(TAG.flags, 1n | (t ? 2n : 0n) | (etching.turbo ? 4n : 0n));
    opt(TAG.rune, etching.number); if (etching.divisibility) opt(TAG.div, etching.divisibility); if (etching.spacers) opt(TAG.spacers, etching.spacers);
    if (etching.symbol) opt(TAG.symbol, etching.symbol.codePointAt(0)); if (BigInt(etching.premine || 0)) opt(TAG.premine, etching.premine);
    if (t) { opt(TAG.amount, t.amount); opt(TAG.cap, t.cap); opt(TAG.hStart, t.heightStart); opt(TAG.hEnd, t.heightEnd); opt(TAG.oStart, t.offsetStart); opt(TAG.oEnd, t.offsetEnd); }
  }
  if (mint) { const [b, i] = mint.split(':'); put(TAG.mint, b); put(TAG.mint, i); }
  opt(TAG.pointer, pointer);
  if (edicts.length) {
    p.push(...varint(TAG.body)); let pb = 0n, pt = 0n;
    for (const e of edicts.map((e) => ({ ...e, b: BigInt(e.id.split(':')[0]), t: BigInt(e.id.split(':')[1]) })).sort((a, b) => (a.b < b.b ? -1 : a.b > b.b ? 1 : a.t < b.t ? -1 : a.t > b.t ? 1 : 0))) {
      const db = e.b - pb; p.push(...varint(db), ...varint(db ? e.t : e.t - pt), ...varint(e.amount), ...varint(e.output)); pb = e.b; pt = e.t;
    }
  }
  const s = [0x6a, 0x5d]; for (let i = 0; i < p.length; i += 520) s.push(...push(p.slice(i, i + 520)));
  return Uint8Array.from(s);
}

// Reads an output script. Null when it is not a runestone; {cenotaph:true} when it is malformed.
export function readRunestone(script) {
  if (script[0] !== 0x6a || script[1] !== 0x5d) return null;
  const data = []; let i = 2;
  while (i < script.length) { let op = script[i++], n; if (op < 76) n = op; else if (op === 76) n = script[i++]; else if (op === 77) { n = script[i] | (script[i + 1] << 8); i += 2; } else return { cenotaph: true }; if (i + n > script.length) return { cenotaph: true }; for (let k = 0; k < n; k++) data.push(script[i++]); }
  let v; try { v = varints(data); } catch { return { cenotaph: true }; }
  const f = new Map(), edicts = []; let bad = false;
  for (i = 0; i < v.length; i += 2) {
    if (v[i] === TAG.body) { let b = 0n, t = 0n; for (let k = i + 1; k < v.length; k += 4) { if (k + 3 >= v.length) { bad = true; break; } b += v[k]; t = v[k] ? v[k + 1] : t + v[k + 1]; edicts.push({ id: b + ':' + t, amount: v[k + 2], output: Number(v[k + 3]) }); } break; }
    if (i + 1 >= v.length) { bad = true; break; }
    if (!(v[i] & 1n) && !KNOWN_EVEN.has(v[i])) bad = true;
    f.set(v[i], [...(f.get(v[i]) || []), v[i + 1]]);
  }
  const g = (t) => f.get(t)?.[0], flags = g(TAG.flags) || 0n, m = f.get(TAG.mint), out = { edicts, cenotaph: bad || undefined };
  if (flags & 1n) {
    const number = g(TAG.rune), letters = number === undefined ? '' : numberToName(number), spacers = Number(g(TAG.spacers) || 0n);
    out.etching = { number, name: spaced(letters, spacers), letters, spacers, divisibility: Number(g(TAG.div) || 0n), symbol: g(TAG.symbol) ? String.fromCodePoint(Number(g(TAG.symbol))) : '', premine: g(TAG.premine) || 0n, turbo: !!(flags & 4n),
      terms: flags & 2n ? { amount: g(TAG.amount), cap: g(TAG.cap), heightStart: g(TAG.hStart), heightEnd: g(TAG.hEnd), offsetStart: g(TAG.oStart), offsetEnd: g(TAG.oEnd) } : null };
  }
  if (m?.length >= 2) out.mint = m[0] + ':' + m[1];
  if (g(TAG.pointer) !== undefined) out.pointer = Number(g(TAG.pointer));
  return out;
}

// "1,000.5" at 2 decimals -> 100050n, and back
export function toUnits(s, d) { const m = String(s ?? '').replace(/[,\s]/g, '').match(/^(\d+)(?:\.(\d*))?$/); if (!m) throw new Error('Enter a number'); const f = m[2] || ''; if (f.length > d) throw new Error(d ? `Use at most ${d} decimal places` : 'Use a whole number'); return BigInt(m[1] + f.padEnd(d, '0')); }
export function fromUnits(n, d) { const s = BigInt(n).toString().padStart(d + 1, '0'), i = s.slice(0, s.length - d).replace(/\B(?=(\d{3})+$)/g, ','), f = d ? s.slice(-d).replace(/0+$/, '') : ''; return f ? i + '.' + f : i; }

// Elder futhark, with Anglo-Saxon forms where a letter has no counterpart
const FUTHARK = { A: 'ᚨ', B: 'ᛒ', C: 'ᚳ', D: 'ᛞ', E: 'ᛖ', F: 'ᚠ', G: 'ᚷ', H: 'ᚺ', I: 'ᛁ', J: 'ᛃ', K: 'ᚲ', L: 'ᛚ', M: 'ᛗ', N: 'ᚾ', O: 'ᚩ', P: 'ᛈ', Q: 'ᛢ', R: 'ᚱ', S: 'ᛊ', T: 'ᛏ', U: 'ᚢ', V: 'ᚡ', W: 'ᚹ', X: 'ᛪ', Y: 'ᚣ', Z: 'ᛎ' };
export const futhark = (name) => [...String(name).toUpperCase()].map((c) => FUTHARK[c] || (c === '•' || c === '.' ? '᛫' : '')).join('');
