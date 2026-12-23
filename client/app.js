import { $, $$, html, api, copy, toggleWatch, load } from './lib/ui.js';
import { wallet, onWallet, openWallets } from './lib/wallet.js';
import * as V from './views/index.js';
const main = $('#main'), NAV = [['/explore', 'Explore'], ['/mints', 'Mints'], ['/launch', 'Launch'], ['/trade', 'Trade'], ['/bridge', 'Bridge'], ['/zcash', 'Zcash'], ['/stake', 'Stake'], ['/portfolio', 'Portfolio']];
const ROUTES = { '/': V.home, '/explore': V.explore, '/mints': V.mints, '/launch': V.launch, '/trade': V.trade, '/bridge': V.bridge, '/zcash': V.zcash, '/portfolio': V.portfolio, '/stake': V.stake, '/creators': V.creators, '/activity': V.activity, '/about': V.about };
export const state = { config: {}, scene: null, summary: null };
state.carve = (name, o) => { state.carving = name; state.shape = o; state.scene?.carve(name, o); };
const label = () => { const w = wallet(); return w ? w.ord.slice(0, 6) + '…' + w.ord.slice(-4) : 'Connect wallet'; };
function chrome() {
  const top = $('#top'); top.innerHTML = html`<a class="logo" href="/"><img src="/favicon.svg" alt="">Zechy</a><nav aria-label="Main">${NAV.map(([h, t]) => html`<a href="${h}">${t}</a>`)}</nav><button class="btn tiny" data-wallet>${label()}</button><button class="menu" aria-label="Menu" aria-expanded="false"><svg width="27" height="27" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8h21M3 19h21"/></svg></button>`;
  $('.menu', top).onclick = (e) => { const o = top.classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', o); };
  const c = state.config; $('#foot').innerHTML = html`<div><a href="/about">How it works</a><a href="/activity">Bitcoin activity</a><a href="/creators">Creators</a>${c.x && html`<a href="${c.x}" target="_blank" rel="noopener">X</a>`}${c.github && html`<a href="${c.github}" target="_blank" rel="noopener">GitHub</a>`}<span class="num" id="tip"></span></div>`;
}
let leave = null, token = 0;
async function go() {
  const path = location.pathname, my = ++token, view = path.startsWith('/rune/') ? V.rune : ROUTES[path] || V.missing; leave?.(); leave = null; $('#top').classList.remove('open'); $$('#top nav a').forEach((a) => (a.getAttribute('href') === path ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const off = [], ctx = { state, q: new URLSearchParams(location.search), key: decodeURIComponent(path.slice(6)), alive: () => my === token, off: (f) => off.push(f), every: (ms, f) => { const t = setInterval(() => !document.hidden && f(), ms); off.push(() => clearInterval(t)); }, go: nav, title: (t) => { document.title = t + ' · ZECHY'; } }; leave = () => off.forEach((f) => f());
  const sc = view.scene || 'off'; document.body.dataset.scene = sc; state.scene?.mode(sc); main.innerHTML = view.html(ctx); if (view.title) ctx.title(view.title); else if (path === '/') document.title = 'ZECHY: carve your name into Bitcoin'; await view.mount?.(main, ctx);
}
export function nav(to, replace) { history[replace ? 'replaceState' : 'pushState']({}, '', to); scrollTo(0, 0); go(); main.focus({ preventScroll: true }); }
addEventListener('popstate', go);
document.addEventListener('click', (e) => {
  const s = e.target.closest('[data-star]'); if (s) { e.preventDefault(); e.stopPropagation(); s.setAttribute('aria-pressed', toggleWatch(s.dataset.star, s.dataset.name)); return; }
  const c = e.target.closest('[data-copy]'); if (c) return copy(c.dataset.copy); if (e.target.closest('[data-wallet]')) return openWallets();
  const a = e.target.closest('a[href]'), row = !a && !e.target.closest('button,input') && e.target.closest('tr[data-href]'); if (row) return nav(row.dataset.href);
  if (a && a.origin === location.origin && !a.target && !e.metaKey && !e.ctrlKey && !e.shiftKey && !a.hasAttribute('download') && !a.getAttribute('href').startsWith('#')) { e.preventDefault(); if (a.href !== location.href) nav(a.getAttribute('href')); }
});
$('#dialog').addEventListener('click', (e) => { if (e.target.id === 'dialog') e.target.close(); });
onWallet(() => { $('#top [data-wallet]').textContent = label(); go(); });
async function tip() { try { const s = (state.summary = await api('bitcoin/summary')); $('#tip').textContent = `Block ${s.height.toLocaleString()}, ${s.fees.fastestFee} sat/vB`; state.scene?.blocks(s.blocks); } catch {} }
chrome(); go(); api('config').then((c) => { state.config = c; chrome(); const p = location.pathname; $$('#top nav a').forEach((a) => a.getAttribute('href') === p && a.setAttribute('aria-current', 'page')); if (state.summary) tip(); if (['/trade', '/stake'].includes(p) || p.startsWith('/rune/')) go(); }).catch(() => {}); tip(); setInterval(() => !document.hidden && tip(), 30000);
import('./scene.js').then((m) => m.createScene($('#scene'))).then((s) => { state.scene = s; if (location.search.includes('shot')) window.zechy = s; s.carve(state.carving ?? 'ZECHY', state.shape || {}); if (state.summary) s.blocks(state.summary.blocks); s.labels(state.labels); s.mode(document.body.dataset.scene); }).catch((e) => console.warn('scene unavailable', e.message));
