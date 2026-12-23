// ZECHY node: the Runes desk and its site in one process, no runtime dependencies.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url';
import { store, fail } from './util.js'; import * as btc from './bitcoin.js'; import * as zec from './zcash.js'; import * as bridge from './bridge.js'; import * as trade from './trade.js';
import { makeLaunches } from './launches.js'; import { makeStake, rpc } from './stake.js'; import { isAddress } from '../client/lib/etch.js';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), CLIENT = path.join(ROOT, 'client'), PORT = Number(process.env.PORT || 8404);
const abs = (u) => { u = (u || '').trim(); return u && !/^https?:\/\//i.test(u) ? 'https://' + u : u; }, SITE = abs(process.env.SITE_URL).replace(/\/$/, ''), X = abs(process.env.X_URL || 'https://x.com/ZechyRunes'), GH = abs(process.env.GH_URL || 'https://github.com/ZechyRunes'), MINT = process.env.TOKEN_MINT || '';
const db = store(process.env.DATA_PATH || path.join(ROOT, 'zechy.dev.json'), { launches: {}, stakers: {} }), launches = makeLaunches(db), stake = makeStake(db, MINT);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.otf': 'font/otf' };
const PAGES = { '/': ['ZECHY: turn your ZEC into Runes', 'The Runes launchpad for Zcash holders. Bridge your ZEC, then launch, mint and follow Runes.'], '/explore': ['Explore Runes', 'Every Rune worth watching, with holders, mint pace and supply.'], '/mints': ['Open mints', 'Runes you can mint right now and how fast they are filling.'], '/launch': ['Launch a Rune', 'Name it, set the supply, pay once. Your browser signs the etching.'], '/bridge': ['Fund with ZEC or SOL', 'Swap ZEC or SOL into native BTC at your own address.'], '/trade': ['Trade Runes', 'Swap BTC and Runes from your own wallet.'], '/zcash': ['Zcash pools', 'Where shielded ZEC sits and how it has moved since 2016.'], '/portfolio': ['Portfolio', 'BTC, Runes, launches and watchlist in one place.'], '/stake': ['Hold and earn points', 'Points for time held. Tokens stay in your wallet.'], '/creators': ['Creators', 'Ranked by etchings confirmed on Bitcoin.'], '/activity': ['Bitcoin activity', 'Blocks, fees and launches as they land.'], '/about': ['How ZECHY works', 'Etching, minting, funding and where the data comes from.'] };
const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
const read = (req) => new Promise((ok, no) => { const b = []; let n = 0; req.on('data', (c) => { n += c.length; if (n > 2_000_000) { no(fail('Too large', 413)); req.destroy(); } else b.push(c); }); req.on('error', no); req.on('end', () => { try { const j = JSON.parse(Buffer.concat(b).toString() || '{}'); ok(j && typeof j === 'object' ? j : {}); } catch { no(fail('Bad request')); } }); });
const hits = new Map(); setInterval(() => hits.clear(), 60e3).unref();
const limit = (req, n, tag = '') => { const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim() + tag, c = (hits.get(ip) || 0) + 1; hits.set(ip, c); if (c > n) throw fail('Slow down a little', 429); };

const GET = {
  '/api/config': () => ({ site: SITE, x: X, github: GH, mint: MINT, trade: trade.open, stake: stake.open }),
  '/api/bitcoin/summary': () => btc.summary(), '/api/bitcoin/tx': (q) => btc.tx(q.get('id')), '/api/bitcoin/utxos': (q) => btc.utxos(q.get('address')), '/api/bitcoin/balance': (q) => btc.balance(q.get('address')),
  '/api/runes': (q) => btc.list(['holders', 'active', 'minting'].includes(q.get('sort')) ? q.get('sort') : 'holders'), '/api/runes/search': (q) => btc.search(String(q.get('q') || '').slice(0, 80)), '/api/runes/holders': (q) => btc.holders(q.get('id')), '/api/runes/balances': (q) => btc.holdings(q.get('address')),
  '/api/rune': async (q) => { const r = await btc.rune(q.get('id')); if (!r) throw fail('No Rune with that name or ID', 404); return { ...r, launch: launches.byRune(r.id) }; },
  '/api/runes/free': async (q) => ({ free: !(await btc.rune(q.get('name'))) }),
  '/api/market': () => btc.market(), '/api/zcash': async () => { const [pools, chain] = await Promise.all([zec.pools(), zec.chain().catch(() => null)]); return { ...pools, chain }; },
  '/api/bridge/status': (q) => bridge.status(q.get('deposit')), '/api/solana/blockhash': async () => ({ blockhash: (await rpc('getLatestBlockhash', [{ commitment: 'finalized' }])).value.blockhash }),
  '/api/launches': () => launches.recent(), '/api/launch': (q) => launches.get(q.get('id')), '/api/creators': () => launches.creators(),
  '/api/stake': (q) => stake.me(q.get('owner')), '/api/stake/nonce': (q) => stake.nonce(q.get('owner')), '/api/stake/board': () => stake.board(),
};
const POST = { '/api/bitcoin/broadcast': async (b) => ({ txid: await btc.broadcast(b.raw) }), '/api/launch': (b) => launches.register(b), '/api/bridge/quote': (b) => bridge.quote(b), '/api/bridge/order': (b) => bridge.order(b, isAddress), '/api/bridge/submit': (b) => bridge.submit(b), '/api/trade/quote': (b) => trade.quote(b), '/api/trade/place': (b) => trade.place(b), '/api/trade/execute': (b) => trade.execute(b), '/api/stake/start': (b) => stake.start(b) };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const HEAD = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://coin-images.coingecko.com; connect-src 'self' wss:; font-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'" };
function shell(req, res, p, code = 200) {
  let [title, about] = PAGES[p] || ['Not found', 'Nothing stands here.']; if (p.startsWith('/rune/')) [title, about] = [decodeSafe(p.slice(6)) + ' on Bitcoin', 'Supply, holders, mint terms and swaps for this Rune.'];
  const origin = SITE || `${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host}`; res.writeHead(code, { ...HEAD, 'content-type': TYPES['.html'], 'cache-control': 'no-cache' });
  res.end(fs.readFileSync(path.join(CLIENT, 'index.html'), 'utf8').replaceAll('{{TITLE}}', esc(p === '/' ? title : title + ' · ZECHY')).replaceAll('{{ABOUT}}', esc(about)).replaceAll('{{URL}}', esc(origin + p)).replaceAll('{{ORIGIN}}', esc(origin)));
}
const decodeSafe = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
const zipped = new Map();
process.on('uncaughtException', (e) => { console.error('uncaught', e?.stack || e); if (e?.code === 'EADDRINUSE' || e?.code === 'EACCES') process.exit(1); }); process.on('unhandledRejection', (e) => console.error('unhandled', e?.stack || e));
const server = http.createServer(async (req, res) => {
  let url; try { url = new URL(req.url, 'http://x'); } catch { res.writeHead(400); return res.end(); }
  const p = url.pathname;
  try {
    if (p === '/health') return json(res, 200, { ok: true });
    const im = p.match(/^\/api\/launch\/([0-9a-f]{64})\/image$/); if (im) { const m = launches.image(im[1]).match(/^data:(image\/[a-z]+);base64,(.+)$/); if (!m) { res.writeHead(404); return res.end(); } res.writeHead(200, { ...HEAD, 'content-type': m[1], 'cache-control': 'public, max-age=86400' }); return res.end(Buffer.from(m[2], 'base64')); }
    if (p.startsWith('/api/')) { const post = req.method === 'POST', f = (post ? POST : GET)[p]; if (!f || !['GET', 'POST'].includes(req.method)) throw fail('Not found', 404); limit(req, post ? 60 : 400, post ? 'p' : ''); return json(res, 200, await f(post ? await read(req) : url.searchParams)); }
    if (PAGES[p] || /^\/rune\/[^/]+$/.test(p)) return shell(req, res, p);
    const fp = path.normalize(path.join(CLIENT, decodeSafe(p))); if (!fp.startsWith(CLIENT + path.sep) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) return shell(req, res, p, 404);
    const ext = path.extname(fp), st = fs.statSync(fp), fixed = /\/(vendor|fonts)\//.test(p), tag = `"${st.size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`, h = { ...HEAD, 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': fixed ? 'public, max-age=604800' : 'no-cache', etag: tag };
    if (req.headers['if-none-match'] === tag) { res.writeHead(304, h); return res.end(); }
    if (/\.(js|css|svg)$/.test(p) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { let z = zipped.get(fp); if (z?.tag !== tag) zipped.set(fp, z = { tag, body: zlib.gzipSync(fs.readFileSync(fp)) }); res.writeHead(200, { ...h, 'content-encoding': 'gzip', vary: 'accept-encoding' }); return res.end(z.body); }
    res.writeHead(200, h); fs.createReadStream(fp).pipe(res);
  } catch (e) { const known = e.code >= 400 && e.code < 600; if (!known) console.error(p, e); if (res.headersSent) res.end(); else json(res, known ? e.code : 500, { error: known ? e.message : 'Something went wrong on our side' }); }
}).listen(PORT, () => console.log(`ZECHY on http://localhost:${PORT}  swaps ${trade.open ? 'on' : 'off'}  points ${stake.open ? 'on' : 'off'}`));
const T = Number(process.env.TICK_MS || 60000); setInterval(() => launches.tick(), T).unref(); setInterval(() => stake.tick(), T).unref();
if (process.env.WARM !== '0') (async () => { for (const s of ['holders', 'minting', 'active']) await btc.list(s).catch(() => {}); zec.pools().catch(() => {}); btc.market().catch(() => {}); })();
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { db.flush(); server.close(); process.exit(0); });
