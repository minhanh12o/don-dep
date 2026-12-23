'use strict';
// Tăng tốc: tìm ứng dụng đang ngốn máy. Chỉ đọc số liệu; việc thoát nằm ở main.js và luôn do người dùng bấm.
const path = require('path');
/** "1-02:03:04", "2:03:04", "12:34.56" → giây */
function secs(t) { const d = /^(?:(\d+)-)?([\d:.]+)$/.exec(t.trim()); if (!d) return 0; return (+d[1] || 0) * 86400 + d[2].split(':').reduce((a, x) => a * 60 + parseFloat(x), 0); }
function parse(text) {
  return text.split('\n').map((l) => /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S+)\s+(\d+)\s+(.+?)\s*$/.exec(l)).filter(Boolean)
    .map((m) => ({ pid: +m[1], ppid: +m[2], uid: +m[3], cpu: secs(m[4]), mem: +m[5] * 1024, exe: m[6] }));
}
const appOf = (exe) => { const m = /^(\/.*?\.app)\/Contents\//.exec(exe); return m ? m[1] : null; };
/** Chỉ ứng dụng người dùng tự mở mới được thoát; phần lõi của macOS thì không bao giờ. */
function canQuit(app, uid, self, home) {
  if (!app.main || app.uid !== uid || app.path === self) return false;
  return ['/Applications/', '/System/Applications/', home + '/'].some((r) => app.path.startsWith(r)) && !app.path.startsWith('/System/Library/');
}
/** So hai lần đo cách nhau dt giây. cpu là % của cả máy. */
function rank(a, b, { dt, cores, total, uid, self, home }) {
  const before = new Map(a.map((p) => [p.pid, p])), apps = new Map(); const mac = { cpu: 0, mem: 0 };
  for (const p of b) {
    const q = before.get(p.pid), used = q && q.exe === p.exe ? Math.max(0, p.cpu - q.cpu) : 0, cpu = 100 * used / dt / cores, k = appOf(p.exe);
    const own = k && !k.startsWith('/System/Library/') ? k : null;
    if (!own && (/^\/(System|usr|sbin|bin|Library\/Apple)\//.test(p.exe) || !p.exe.startsWith('/'))) { mac.cpu += cpu; mac.mem += p.mem; continue; }
    const key = own || p.exe; if (!apps.has(key)) apps.set(key, { path: key, name: path.basename(key).replace(/\.app$/, ''), app: !!own, cpu: 0, mem: 0, count: 0, uid: p.uid, main: null });
    const x = apps.get(key); x.cpu += cpu; x.mem += p.mem; x.count++;
    if (own && p.exe.startsWith(own + '/Contents/MacOS/') && (!x.main || p.pid < x.main.pid)) { x.main = { pid: p.pid, exe: p.exe }; x.uid = p.uid; }
  }
  const list = [...apps.values()].filter((x) => x.path !== self).map((x) => { const hotCpu = x.cpu >= 8, hotMem = x.mem >= Math.max(1.5e9, total * 0.12); return { ...x, hotCpu, hotMem, can: canQuit(x, uid, self, home) }; });
  const score = (x) => x.cpu / 8 + x.mem / (total * 0.12); list.sort((x, y) => (y.hotCpu || y.hotMem) - (x.hotCpu || x.hotMem) || score(y) - score(x));
  return { apps: list.filter((x) => x.hotCpu || x.hotMem || (x.app && (x.cpu > 0.3 || x.mem > 8e7))).slice(0, 40), mac };
}
const parseSwap = (t) => { const m = /used = ([\d.,]+)([KMG])/.exec(t); return m ? parseFloat(m[1].replace(',', '.')) * { K: 1e3, M: 1e6, G: 1e9 }[m[2]] : 0; };
module.exports = { parse, rank, secs, appOf, parseSwap };
