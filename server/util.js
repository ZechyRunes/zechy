import fs from 'node:fs';
import path from 'node:path';
export const fail = (m, code = 400) => Object.assign(new Error(m), { code });
export async function getJson(url, { body, headers = {}, timeout = 12000, text } = {}) {
  let r; try { r = await fetch(url, { method: body === undefined ? 'GET' : 'POST', headers: { accept: 'application/json', 'user-agent': 'Mozilla/5.0 (compatible; rune-node)', ...(body === undefined || typeof body === 'string' ? {} : { 'content-type': 'application/json' }), ...headers }, body: body === undefined || typeof body === 'string' ? body : JSON.stringify(body), signal: AbortSignal.timeout(timeout) }); } catch { throw fail('An upstream service did not answer. Try again in a moment.', 503); }
  const t = await r.text(); if (!r.ok) throw Object.assign(fail(t.slice(0, 300) || 'Upstream error', r.status === 404 ? 404 : r.status === 429 ? 503 : 502), { status: r.status, raw: t });
  if (text) return t; try { return JSON.parse(t); } catch { throw fail('An upstream service sent something unreadable', 502); }
}
// Serves the last good answer at once, refreshes behind it, and shares one request between callers.
const SCALE = Number(process.env.CACHE_SCALE || 1);
export function cached(ms, load, max = 500, stale = 20) {
  ms *= SCALE;
  const m = new Map();
  return async (...a) => {
    const k = JSON.stringify(a), now = Date.now(); let e = m.get(k);
    if (e?.value !== undefined && now - e.at < ms) return e.value;
    if (!e) { if (m.size >= max) m.delete(m.keys().next().value); m.set(k, e = { at: 0 }); }
    if (!e.busy) e.busy = Promise.resolve().then(() => load(...a)).then((v) => { e.value = v; e.at = Date.now(); return v; }).catch((x) => { if (e.value === undefined) { m.delete(k); throw x; } e.at = Date.now() - ms + Math.min(ms, 15000); return e.value; }).finally(() => { e.busy = null; });
    if (e.value !== undefined && now - e.at < ms * stale) { e.busy.catch(() => {}); return e.value; }
    return e.busy;
  };
}
export function store(file, blank) {
  let data = structuredClone(blank); try { data = { ...data, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch (e) { if (e.code !== 'ENOENT') { console.error('data file unreadable, keeping a copy', e.message); try { fs.copyFileSync(file, file + '.bad-' + Date.now()); } catch {} } }
  let timer; const write = () => { timer = null; try { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file + '.tmp', JSON.stringify(data)); fs.renameSync(file + '.tmp', file); } catch (e) { console.error('could not save', e.message); } };
  return { data, save: () => { timer ??= setTimeout(write, 200); }, flush: () => { clearTimeout(timer); write(); } };
}
