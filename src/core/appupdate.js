'use strict';
// Kiểm tra bản mới của ứng dụng khác, theo đúng kênh mà nhà phát hành khai trong ứng dụng.
const https = require('https');
const parts = (v) => String(v).match(/\d+|[a-z]+/gi) || [];
function cmp(a, b) { const x = parts(a), y = parts(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const p = x[i], q = y[i]; if (p === undefined) { if (!/^\d/.test(q)) return 1; if (+q) return -1; continue; } if (q === undefined) { if (!/^\d/.test(p)) return -1; if (+p) return 1; continue; } const n = /^\d/.test(p), m = /^\d/.test(q); if (n && m) { if (+p !== +q) return +p > +q ? 1 : -1; } else if (n !== m) return n ? 1 : -1; else if (p !== q) return p > q ? 1 : -1; } return 0; }
function appcast(xml, os) {
  let best = null; const get = (s, t) => { const m = new RegExp('<' + t + '[^>]*>\\s*(?:<!\\[CDATA\\[)?([^<\\]]+)').exec(s) || new RegExp('\\s' + t + '="([^"]+)"').exec(s); return m ? m[1].trim() : null; };
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)) { const s = m[0]; if (/<sparkle:channel/.test(s) || /sparkle:os="(?!macos)/i.test(s)) continue; const build = get(s, 'sparkle:version'), short = get(s, 'sparkle:shortVersionString') || build, min = get(s, 'sparkle:minimumSystemVersion'); if (!build || (min && os && cmp(min, os) > 0)) continue; if (!best || cmp(build, best.build) > 0) best = { build, version: short, date: Date.parse(get(s, 'pubDate')) || null }; }
  return best;
}
function get(url, hop = 0) {
  return new Promise((ok, no) => { let u; try { u = new URL(url); } catch { return no(new Error('địa chỉ')); } if (u.protocol === 'http:') u.protocol = 'https:'; if (u.protocol !== 'https:' || hop > 4) return no(new Error('địa chỉ'));
    const q = https.get(u, { timeout: 12000, headers: { 'User-Agent': 'DonDep' } }, (r) => { if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) { r.resume(); return get(new URL(r.headers.location, u).href, hop + 1).then(ok, no); } if (r.statusCode !== 200) { r.resume(); return no(new Error('lỗi ' + r.statusCode)); } let s = ''; r.setEncoding('utf8'); r.on('data', (d) => { s += d; if (s.length > 5e6) r.destroy(new Error('quá lớn')); }); r.on('end', () => ok(s)); r.on('error', no); }); q.on('timeout', () => q.destroy(new Error('quá lâu'))); q.on('error', no); });
}
async function one(a, os, fetch = get) {
  try {
    if (a.store) { const r = JSON.parse(await fetch('https://itunes.apple.com/lookup?country=vn&entity=macSoftware&bundleId=' + encodeURIComponent(a.bid))).results?.[0]; if (!r) return { state: 'none' }; return cmp(r.version, a.version) > 0 ? { state: 'new', to: r.version, date: Date.parse(r.currentVersionReleaseDate) || null, via: 'App Store', url: /^https:\/\/apps\.apple\.com\//.test(r.trackViewUrl) ? r.trackViewUrl : null } : { state: 'same' }; }
    if (!a.feed) return { state: 'none' };
    const b = appcast(await fetch(a.feed), os); if (!b) return { state: 'error' }; return cmp(b.build, a.build || a.version) > 0 && b.version !== a.version ? { state: 'new', to: b.version, date: b.date, via: 'Nhà phát hành' } : { state: 'same' };
  } catch { return { state: 'error' }; }
}
async function all(apps, os, tick = () => {}, fetch) { const out = new Map(), q = [...apps]; let n = 0; await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) { const a = q.shift(); out.set(a.id, await one(a, os, fetch)); tick(++n, apps.length); } })); return out; }
module.exports = { cmp, appcast, one, all };
