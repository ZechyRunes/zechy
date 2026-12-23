import { $, $$, html, api, copy, toggleWatch, load } from './lib/ui.js';
import { wallet, onWallet, openWallets } from './lib/wallet.js';
import * as V from './views/index.js';
const main = $('#main'), NAV = [['/explore', 'Explore'], ['/mints', 'Mints'], ['/launch', 'Launch'], ['/trade', 'Trade'], ['/bridge', 'Bridge'], ['/zcash', 'Zcash'], ['/stake', 'Stake'], ['/portfolio', 'Portfolio']];
const ROUTES = { '/': V.home, '/explore': V.explore, '/mints': V.mints, '/launch': V.launch, '/trade': V.trade, '/bridge': V.bridge, '/zcash': V.zcash, '/portfolio': V.portfolio, '/stake': V.stake, '/creators': V.creators, '/activity': V.activity, '/about': V.about };
export const state = { config: {}, scene: null, summary: null };
state.carve = (name, o) => { state.carving = name; state.shape = o; state.scene?.carve(name, o); };
const label = () => { const w = wallet(); return html`<span>${w ? html`<span class="hide">${w.ord.slice(0, 6)}</span>…${w.ord.slice(-4)}` : html`Connect<span class="hide"> wallet</span>`}</span>`; };
function chrome() {
  const c = state.config, top = $('#top'); top.innerHTML = html`<a class="logo" href="/"><img src="/favicon.svg" alt="">Zechy</a><nav aria-label="Main">${NAV.map(([h, t]) => html`<a href="${h}">${t}</a>`)}</nav><div class="links">${c.x && html`<a href="${c.x}" target="_blank" rel="noopener" aria-label="ZECHY on X" title="X"><svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.9 1.2h3.7l-8 9.2L24 22.8h-7.4l-5.8-7.6-6.6 7.6H.5l8.6-9.8L0 1.2h7.6l5.2 6.9zM17.6 20.6h2L6.5 3.2H4.3z"/></svg></a>`}${c.github && html`<a href="${c.github}" target="_blank" rel="noopener" aria-label="ZECHY on GitHub" title="GitHub"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.25.45-2.28 1.19-3.08-.12-.3-.52-1.47.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.58.24 2.75.12 3.05.74.8 1.18 1.83 1.18 3.08 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.13v3.16c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5z"/></svg></a>`}</div><button class="btn tiny" data-wallet>${label()}</button><button class="menu" aria-label="Menu" aria-expanded="false"><svg width="27" height="27" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 8h21M3 19h21"/></svg></button>`;
  $('.menu', top).onclick = (e) => { const o = top.classList.toggle('open'); e.currentTarget.setAttribute('aria-expanded', o); };
  $('#foot').innerHTML = html`<div><a href="/about">How it works</a><a href="/activity">Bitcoin activity</a><a href="/creators">Creators</a>${c.x && html`<a href="${c.x}" target="_blank" rel="noopener">X</a>`}${c.github && html`<a href="${c.github}" target="_blank" rel="noopener">GitHub</a>`}<span class="num" id="tip"></span></div>`;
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
onWallet(() => { $('#top [data-wallet]').innerHTML = html`${label()}`; go(); });
async function tip() { try { const s = (state.summary = await api('bitcoin/summary')); $('#tip').textContent = `Block ${s.height.toLocaleString()}, ${s.fees.fastestFee} sat/vB`; state.scene?.blocks(s.blocks); } catch {} }
chrome(); go(); api('config').then((c) => { state.config = c; chrome(); const p = location.pathname; $$('#top nav a').forEach((a) => a.getAttribute('href') === p && a.setAttribute('aria-current', 'page')); if (state.summary) tip(); if (['/trade', '/stake'].includes(p) || p.startsWith('/rune/')) go(); }).catch(() => {}); tip(); setInterval(() => !document.hidden && tip(), 30000);
import('./scene.js').then((m) => m.createScene($('#scene'))).then((s) => { state.scene = s; if (location.search.includes('shot')) window.zechy = s; s.carve(state.carving ?? 'ZECHY', state.shape || {}); if (state.summary) s.blocks(state.summary.blocks); s.labels(state.labels); s.mode(document.body.dataset.scene); }).catch((e) => console.warn('scene unavailable', e.message));
