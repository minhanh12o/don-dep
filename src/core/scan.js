'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { list, lstat, alloc, sizeOf, readPlist } = require('./fsx');
const S = require('./safety');

const CATS = [
  { id: 'caches', name: 'Cache ứng dụng', note: 'Ứng dụng tự tạo lại khi cần. Lần mở sau có thể chậm hơn một chút.' },
  { id: 'sandbox', name: 'Cache ứng dụng App Store', note: 'Cache nằm trong vùng riêng của từng ứng dụng.' },
  { id: 'logs', name: 'Nhật ký', note: 'Tệp ghi lỗi và hoạt động cũ.' },
  { id: 'dev', name: 'Cache lập trình', note: 'npm, Gradle, Cargo và ~/.cache. Sẽ tải lại khi cần.' },
  { id: 'xcode', name: 'Rác Xcode', note: 'Dữ liệu build và hỗ trợ thiết bị.' },
  { id: 'installers', name: 'Bộ cài đã tải về', note: 'Tệp .dmg, .pkg, .iso trong Tải về.' },
  { id: 'mail', name: 'Đính kèm Mail đã mở', note: 'Bản sao trên máy. Hãy kiểm tra nếu bạn từng sửa tệp ngay trong Mail.' },
  { id: 'backups', name: 'Bản sao lưu iPhone, iPad', note: 'Xóa rồi thì không khôi phục iPhone từ bản này được nữa.' },
  { id: 'agents', name: 'Mục khởi động hỏng', note: 'Trỏ tới chương trình không còn trên máy.' },
];

/** running: [{bid,name}] các app đang mở */
function isRunning(folder, running) {
  const f = folder.toLowerCase();
  return running.some(({ bid, name }) => {
    const b = (bid || '').toLowerCase(), n = (name || '').toLowerCase();
    return (b && (f === b || f.startsWith(b + '.') || b.startsWith(f + '.'))) || f === n ||
      (f.length >= 4 && b.split('.').includes(f));
  });
}

function scanJunk({ home, running = [], fullDisk = false }, progress = () => {}) {
  const out = []; const R = S.junkRoots(home);
  const add = (cat, p, extra = {}) => {
    const st = lstat(p); if (!st || st.isSymbolicLink()) return;
    const size = sizeOf(p); if (size < 4096) return;
    out.push({ kind: 'junk', cat, path: p, name: path.basename(p), size, on: true, ident: S.ident(st), ...extra });
  };
  progress('Cache ứng dụng');
  for (const e of list(R.caches[0])) {
    if (/^com\.apple\.|^\./i.test(e.name) || /^(CloudKit|FamilyCircle|GeoServices|PassKit|askpermissiond|familycircled)$/i.test(e.name)) continue;
    const run = isRunning(e.name, running);
    add('caches', path.join(R.caches[0], e.name), { on: !run, running: run });
  }
  if (fullDisk) {
    progress('Cache ứng dụng App Store');
    const C = path.join(home, 'Library/Containers');
    for (const c of list(C)) {
      if (!c.isDirectory() || /^com\.apple\./i.test(c.name)) continue;
      const d = path.join(C, c.name, 'Data/Library/Caches');
      const run = isRunning(c.name, running);
      for (const e of list(d)) if (!e.name.startsWith('.')) add('sandbox', path.join(d, e.name), { name: c.name + ' / ' + e.name, on: !run, running: run });
    }
  }
  progress('Nhật ký');
  for (const e of list(R.logs[0])) if (!e.name.startsWith('.')) { const run = isRunning(e.name, running); add('logs', path.join(R.logs[0], e.name), { on: !run, running: run }); }
  progress('Cache lập trình');
  for (const p of R.dev.slice(0, 3)) add('dev', p, { name: path.relative(home, p) });
  // ~/.cache có thể chứa model AI tải rất lâu nên không tự chọn
  for (const e of list(R.dev[3])) if (e.name !== '.DS_Store') add('dev', path.join(R.dev[3], e.name), { name: '.cache/' + e.name, on: false });
  progress('Rác Xcode');
  R.xcode.forEach((d, i) => { for (const e of list(d)) if (!e.name.startsWith('.')) add('xcode', path.join(d, e.name), { on: i !== 1 }); });
  progress('Bộ cài đã tải về');
  for (const e of list(R.installers[0])) if (e.isFile() && /\.(dmg|pkg|mpkg|iso|xip)$/i.test(e.name)) add('installers', path.join(R.installers[0], e.name), { on: false });
  if (fullDisk) {
    progress('Mail và bản sao lưu');
    for (const e of list(R.mail[0])) if (!e.name.startsWith('.')) add('mail', path.join(R.mail[0], e.name), { on: false });
    for (const e of list(R.backups[0])) if (e.isDirectory()) {
      const info = readPlist(path.join(R.backups[0], e.name, 'Info.plist')) || {};
      const d = info['Last Backup Date'];
      add('backups', path.join(R.backups[0], e.name), { on: false, name: info['Device Name'] ? `${info['Device Name']}${d ? ' · ' + new Date(d).toLocaleDateString('vi-VN') : ''}` : e.name });
    }
  }
  progress('Mục khởi động');
  for (const e of list(R.agents[0])) if (e.isFile() && e.name.endsWith('.plist')) {
    const p = path.join(R.agents[0], e.name); const pl = readPlist(p); if (!pl) continue;
    const exe = pl.Program || (Array.isArray(pl.ProgramArguments) && pl.ProgramArguments[0]);
    // Chỉ kết luận "hỏng" khi đường dẫn tuyệt đối, không nằm trên ổ ngoài, và chắc chắn không tồn tại
    if (typeof exe !== 'string' || !exe.startsWith('/') || exe.startsWith('/Volumes/')) continue;
    try { fs.statSync(exe); } catch (err) {
      if (err.code !== 'ENOENT') continue;
      const st = lstat(p);
      out.push({ kind: 'junk', cat: 'agents', path: p, name: e.name, size: alloc(st), on: false, ident: S.ident(st) });
    }
  }
  return { cats: CATS, items: out.sort((a, b) => b.size - a.size) };
}

/* ---------- Tệp cá nhân ---------- */
const SKIP_DIR = new Set(['node_modules', 'Library', 'Backups.backupdb']);
function* walkFiles(roots, home, progress) {
  const stack = [...roots]; const seen = new Set(); let n = 0;
  while (stack.length) {
    const d = stack.pop(); if (seen.has(d)) continue; seen.add(d);
    if (++n % 200 === 0) progress(d);
    for (const e of list(d)) {
      if (e.name.startsWith('.')) continue;
      const p = d === '/' ? '/' + e.name : d + '/' + e.name;
      if (e.isDirectory()) {
        if (S.isPackage(e.name)) { if (S.UNIT_EXT.has(path.extname(e.name).toLowerCase())) yield { p, unit: true }; continue; }
        if (SKIP_DIR.has(e.name)) continue;
        stack.push(p);
      } else if (e.isFile()) yield { p, unit: false };
    }
  }
}
const KINDS = { video: /\.(mp4|mov|mkv|avi|m4v|mts|m2ts|webm|mxf|braw|r3d)$/i, image: /\.(jpe?g|png|heic|tiff?|psd|psb|raw|cr[23]|nef|arw|dng|raf|orf|webp|ai|gif)$/i, audio: /\.(mp3|wav|aiff?|flac|m4a|aac|ogg)$/i, archive: /\.(zip|rar|7z|tar|gz|tgz|bz2|xz|dmg|iso|pkg|xip)$/i, doc: /\.(pdf|docx?|xlsx?|pptx?|txt|csv|epub|pages|numbers|key)$/i };
const kindOf = (p) => Object.keys(KINDS).find((k) => KINDS[k].test(p)) || 'other';

function scanLarge({ home, roots, min = 100e6 }, progress = () => {}) {
  const items = [];
  for (const { p, unit } of walkFiles(roots, home, progress)) {
    const st = lstat(p); if (!st) continue;
    const size = unit ? sizeOf(p) : alloc(st); // tệp iCloud chưa tải về chiếm 0 byte nên tự bị loại
    if (size < min) continue;
    items.push({ kind: 'file', path: p, name: path.basename(p), size, type: unit ? 'project' : kindOf(p), used: st.mtimeMs, ident: S.ident(st) });
  }
  return { items: items.sort((a, b) => b.size - a.size).slice(0, 2000) };
}

function hashFile(p, size, full) {
  const fd = fs.openSync(p, 'r'); const h = crypto.createHash('sha256');
  try {
    if (!full) {
      const n = Math.min(65536, size), b = Buffer.alloc(n);
      h.update(b.subarray(0, fs.readSync(fd, b, 0, n, 0)));
      h.update(b.subarray(0, fs.readSync(fd, b, 0, n, Math.max(0, size - n))));
    } else { const b = Buffer.alloc(4 << 20); let r; while ((r = fs.readSync(fd, b, 0, b.length, null)) > 0) h.update(b.subarray(0, r)); }
  } finally { fs.closeSync(fd); }
  return h.digest('hex');
}
function regroup(groups, key) {
  const out = [];
  for (const g of groups) {
    const m = new Map();
    for (const f of g) { let k; try { k = key(f); } catch { continue; } if (!m.has(k)) m.set(k, []); m.get(k).push(f); }
    for (const v of m.values()) if (v.length > 1) out.push(v);
  }
  return out;
}
/** Bản nên giữ: không nằm trong Tải về, tên không có dạng "copy"/"(1)", rồi tới bản cũ nhất. */
function keepScore(f) { return (/\/(Downloads|Desktop)\//.test(f.path) ? 2 : 0) + (/( copy| bản sao|\(\d+\)|[ -]\d)\.[^.]+$/i.test(f.path) ? 1 : 0); }

function scanDupes({ home, roots, min = 1e6 }, progress = () => {}) {
  const bySize = new Map(), inodes = new Set();
  for (const { p, unit } of walkFiles(roots, home, progress)) {
    if (unit) continue;
    const st = lstat(p); if (!st || st.size < min) continue;
    if (st.blocks === 0) continue; // chưa tải từ iCloud: đọc sẽ kích hoạt tải về
    const k = st.dev + ':' + st.ino; if (inodes.has(k)) continue; inodes.add(k);
    if (!bySize.has(st.size)) bySize.set(st.size, []);
    bySize.get(st.size).push({ kind: 'file', path: p, name: path.basename(p), size: alloc(st), type: kindOf(p), used: st.mtimeMs, born: st.birthtimeMs || st.mtimeMs, ident: S.ident(st) });
  }
  let groups = [...bySize.values()].filter((g) => g.length > 1);
  groups = regroup(groups, (f) => { progress(f.path); return hashFile(f.path, f.ident.size, false); });
  groups = regroup(groups, (f) => { progress(f.path); return hashFile(f.path, f.ident.size, true); });
  groups.forEach((g) => g.sort((a, b) => keepScore(a) - keepScore(b) || a.born - b.born || a.path.length - b.path.length));
  groups.sort((a, b) => b[0].size * (b.length - 1) - a[0].size * (a.length - 1));
  return { groups: groups.slice(0, 1000) };
}

/* ---------- Ứng dụng ---------- */
function scanApps({ appDirs, running = [], selfId }) {
  const apps = [];
  const visit = (d, depth) => {
    for (const e of list(d)) {
      const p = path.join(d, e.name);
      if (e.isSymbolicLink() || !e.isDirectory()) continue;
      if (e.name.endsWith('.app')) {
        const i = readPlist(path.join(p, 'Contents/Info.plist')) || {};
        const bid = i.CFBundleIdentifier || '';
        if (/^com\.apple\./i.test(bid) || bid === selfId) continue;
        const st = lstat(p); if (!st) continue;
        const name = e.name.slice(0, -4);
        apps.push({ kind: 'app', path: p, name, bid, version: String(i.CFBundleShortVersionString || i.CFBundleVersion || ''), size: sizeOf(p), store: !!lstat(path.join(p, 'Contents/_MASReceipt')), running: running.some((r) => r.bid && r.bid === bid), ident: S.ident(st) });
      } else if (depth < 1) visit(p, depth + 1);
    }
  };
  appDirs.forEach((d) => visit(d, 0));
  return { apps: apps.sort((a, b) => a.name.localeCompare(b.name, 'vi')) };
}

function findLeftovers({ home, app, others }) {
  const bid = (app.bid || '').toLowerCase(), name = app.name.toLowerCase(); const out = [];
  const okBid = /^[a-z0-9-]+(\.[a-z0-9_-]+)+$/i.test(app.bid || '');
  const otherIds = others.map((o) => (o.bid || '').toLowerCase()).filter((b) => b && b !== bid);
  const sharesId = others.some((o) => o.path !== app.path && (o.bid || '').toLowerCase() === bid);
  if (sharesId) return { items: [], shared: true }; // có bản cài khác dùng chung dữ liệu
  const claimed = (s) => otherIds.some((o) => o.length > bid.length && o.startsWith(bid + '.') && (s === o || s.startsWith(o + '.')));
  const L = path.join(home, 'Library');
  for (const dir of S.LEFTOVER_DIRS) for (const e of list(path.join(L, dir))) {
    const n = e.name.toLowerCase(); let match = null;
    if (/^(group\.)?com\.apple\./.test(n) || e.isSymbolicLink()) continue;
    if (okBid && !claimed(n)) {
      if (n === bid || n.startsWith(bid + '.')) match = 'id';
      else if (dir === 'Group Containers') {
        // group.<bid> hoặc TEAMID.<bid>
        const rest = n.startsWith('group.') ? n.slice(6) : /^[a-z0-9]{10}\./.test(n) ? n.slice(11) : null;
        if (rest && (rest === bid || rest.startsWith(bid + '.')) && !claimed(rest)) match = 'id';
      }
    }
    if (!match && (dir === 'Application Support' || dir === 'Logs' || dir === 'Caches') && n === name && !others.some((o) => o.path !== app.path && o.name.toLowerCase() === name)) match = 'name';
    if (!match) continue;
    const p = path.join(L, dir, e.name), st = lstat(p); if (!st) continue;
    out.push({ kind: 'leftover', path: p, name: e.name, where: dir, size: sizeOf(p), on: match === 'id', match, ident: S.ident(st) });
  }
  return { items: out.sort((a, b) => b.size - a.size), shared: false };
}

module.exports = { CATS, scanJunk, scanLarge, scanDupes, scanApps, findLeftovers, isRunning };
