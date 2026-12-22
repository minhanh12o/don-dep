'use strict';
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v;
    else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter((x) => x != null && x !== false)); return e;
}
const num = (n, d = 1) => n.toLocaleString('vi-VN', { maximumFractionDigits: d });
function size(b) { if (!b) return '0 KB'; const u = ['KB', 'MB', 'GB', 'TB']; let v = b / 1e3, i = 0; while (v >= 999.5 && i < 3) { v /= 1e3; i++; } return num(v, i > 1 ? 1 : 0) + ' ' + u[i]; }
function ago(ms) { const d = (Date.now() - ms) / 864e5; return d < 1 ? 'hôm nay' : d < 31 ? `${Math.floor(d)} ngày trước` : d < 365 ? `${Math.floor(d / 30.4)} tháng trước` : `${num(d / 365, 1)} năm trước`; }
const ICONS = {
  home: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z', junk: 'M5 7h14M10 4h4M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5', apps: 'M4 5.5A1.5 1.5 0 0 1 5.500 4H10v6H4zM14 4h4.500A1.500 1.500 0 0 1 20 5.500V10h-6zM4 14h6v6H5.500A1.500 1.500 0 0 1 4 18.500zM14 17h6', large: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9', dupes: 'M9 8h11v12H9zM15 8V4H4v12h5', set: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  cpu: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4', ram: 'M3 8h18v8H3zM7 11v2M12 11v2M17 11v2M6 16v3M12 16v3M18 16v3', disk: 'M4 13l3-8h10l3 8v6H4zM4 13h16M16 16h1', batt: 'M3 8h15v8H3zM21 11v2M6 11v2M9 11v2', net: 'M8 20V5M4.500 8.500 8 5l3.500 3.500M16 4v15M12.500 15.500 16 19l3.500-3.500',
  ok: 'M5 12.500l4.500 4.500L19 7.500', next: 'M9 5l7 7-7 7', file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', store: 'M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0', code: 'M8 7l-5 5 5 5M16 7l5 5-5 5', tool: 'M14 6l4 4-9 9-4 1 1-4zM12 8l4 4', down: 'M12 4v11M7.500 11 12 15.500 16.500 11M5 20h14', mail: 'M3 6h18v12H3zM3 7l9 7 9-7', phone: 'M8 3h8v18H8zM11 18h2', bolt: 'M13 3 6 13h5l-1 8 7-10h-5z', lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10.500 21h3', moon: 'M19 14.500A8 8 0 1 1 9.500 5a6.500 6.500 0 0 0 9.500 9.500z', menu: 'M3 5h18v14H3zM3 9h18' };
function ic(n) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'i'); s.setAttribute('aria-hidden', 'true'); const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', ICONS[n] || ICONS.file); s.append(p); return s; }
const art = (n) => h('img', { src: `art/${n}.${n === 'icon' ? 'png' : 'webp'}`, alt: '', draggable: false });
