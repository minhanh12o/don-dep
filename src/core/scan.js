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

const SAFE = new Set(['caches', 'sandbox', 'logs']);
const ignorer = (list = []) => (p) => list.some((i) => p === i || p.startsWith(i + '/'));

function scanJunk({ home, running = [], fullDisk = false, ignore }, progress = () => {}) {
  const out = [], ign = ignorer(ignore); const R = S.junkRoots(home);
  const add = (cat, p, extra = {}) => {
    const st = lstat(p); if (!st || st.isSymbolicLink() || ign(p)) return;
    const size = sizeOf(p); if (size < 4096) return;
    const it = { kind: 'junk', cat, path: p, name: path.basename(p), size, on: true, ident: S.ident(st), ...extra };
    if (!SAFE.has(cat)) it.on = false; // chỉ cache và nhật ký được chọn sẵn
    out.push(it);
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
      add('backups', path.join(R.backups[0], e.name), { on: false, device: String(info['Unique Identifier'] || info['Device Name'] || e.name), when: d ? +new Date(d) : 0, name: info['Device Name'] ? `${info['Device Name']}${d ? ' · ' + new Date(d).toLocaleDateString('vi-VN') : ''}` : e.name });
    }
  }
  // Tệp cài đặt đọc được nhưng sai cấu trúc. Thiếu quyền đọc thì không kết luận là hỏng.
  for (const e of list(R.prefs[0])) if (e.isFile() && e.name.endsWith('.plist') && !/^com\.apple\./i.test(e.name)) {
    const p = path.join(R.prefs[0], e.name), st = lstat(p); if (!st || !st.size || ign(p)) continue; try { fs.accessSync(p, fs.constants.R_OK); } catch { continue; }
    if (readPlist(p) !== null) continue; if (process.platform === 'darwin') { try { require('child_process').execFileSync('/usr/bin/plutil', ['-lint', '-s', p], { stdio: 'ignore', timeout: 5000 }); continue; } catch (x) { if (x.status == null) continue; } }
    out.push({ kind: 'junk', cat: 'prefs', path: p, name: e.name, size: alloc(st), on: false, ident: S.ident(st) });
  }
  // Bản sao lưu mới nhất của TỪNG thiết bị được đánh dấu riêng
  const top = new Map(); for (const i of out) if (i.cat === 'backups' && i.when >= (top.get(i.device)?.when || 0)) top.set(i.device, i); top.forEach((i) => { i.newest = true; });
  progress('Mục khởi động');
  for (const e of list(R.agents[0])) if (e.isFile() && e.name.endsWith('.plist')) {
    const p = path.join(R.agents[0], e.name); const pl = readPlist(p); if (!pl) continue;
    const exe = pl.Program || (Array.isArray(pl.ProgramArguments) && pl.ProgramArguments[0]);
    // Chỉ kết luận "hỏng" khi đường dẫn tuyệt đối, không nằm trên ổ ngoài, và chắc chắn không tồn tại
    if (typeof exe !== 'string' || !exe.startsWith('/') || exe.startsWith('/Volumes/')) continue;
    try { fs.statSync(exe); } catch (err) {
      if (err.code !== 'ENOENT') continue;
      if (ign(p)) continue;
      const st = lstat(p);
      out.push({ kind: 'junk', cat: 'agents', path: p, name: e.name, size: alloc(st), on: false, ident: S.ident(st) });
    }
  }
  return { cats: CATS, items: out.sort((a, b) => b.size - a.size) };
}

/* ---------- Tệp cá nhân ---------- */
const SKIP_DIR = new Set(['node_modules', 'Library', 'Backups.backupdb']);
function* walkFiles(roots, home, progress, ign = () => false) {
  const stack = [...roots]; const seen = new Set(); let n = 0;
  while (stack.length) {
    const d = stack.pop(); if (seen.has(d)) continue; seen.add(d);
    if (++n % 200 === 0) progress(d);
    for (const e of list(d)) {
      if (e.name.startsWith('.')) continue;
      const p = d === '/' ? '/' + e.name : d + '/' + e.name;
      if (ign(p)) continue;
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

function scanLarge({ home, roots, min = 100e6, ignore }, progress = () => {}) {
  const items = [];
  for (const { p, unit } of walkFiles(roots, home, progress, ignorer(ignore))) {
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

function scanDupes({ home, roots, min = 1e6, ignore }, progress = () => {}) {
  const bySize = new Map(), inodes = new Set();
  for (const { p, unit } of walkFiles(roots, home, progress, ignorer(ignore))) {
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
        apps.push({ kind: 'app', path: p, name, bid, used: 0, feed: typeof i.SUFeedURL === 'string' ? i.SUFeedURL : null, build: String(i.CFBundleVersion || ''), version: String(i.CFBundleShortVersionString || i.CFBundleVersion || ''), size: sizeOf(p), store: !!lstat(path.join(p, 'Contents/_MASReceipt')), running: running.some((r) => r.bid && r.bid === bid), ident: S.ident(st) });
      } else if (depth < 1) visit(p, depth + 1);
    }
  };
  appDirs.forEach((d) => visit(d, 0));
  return { apps: apps.sort((a, b) => a.name.localeCompare(b.name, 'vi')) };
}

// Nơi có thể chứa dự án, tài liệu của người dùng: không bao giờ chọn sẵn
const WORK = new Set(['Application Support', 'Containers', 'Group Containers']);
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
    out.push({ kind: 'leftover', path: p, name: e.name, where: dir, size: sizeOf(p), on: match === 'id' && !WORK.has(dir), work: WORK.has(dir), match, ident: S.ident(st) });
  }
  return { items: out.sort((a, b) => b.size - a.size), shared: false };
}

/* ---------- Dữ liệu của ứng dụng đã gỡ ---------- */
const TLD = new Set('com org net io app co dev me vn de fr jp us ai so tv uk eu ch nl ru cn kr it es se no dk at be ca au in br pl cz xyz tech cc sh pro studio'.split(' '));
const cleanId = (n) => n.replace(/\.(plist|savedState|binarycookies)$/i, '');
const vendor = (id) => id.toLowerCase().split('.').slice(0, 2).join('.');

/** Mọi mã ứng dụng còn trên máy, kể cả phần phụ nằm bên trong ứng dụng. */
function installedIds(appDirs, extra = []) {
  const ids = new Set(), seen = new Set();
  const read = (p, depth) => {
    if (seen.has(p)) return; seen.add(p);
    const i = readPlist(path.join(p, 'Contents/Info.plist')); if (i && i.CFBundleIdentifier) ids.add(String(i.CFBundleIdentifier).toLowerCase());
    if (depth > 2) return;
    for (const sub of ['Library/LoginItems', 'PlugIns', 'XPCServices', 'Helpers', 'Frameworks', 'Library/SystemExtensions'])
      for (const e of list(path.join(p, 'Contents', sub))) if (/\.(app|appex|xpc|systemextension)$/.test(e.name)) read(path.join(p, 'Contents', sub, e.name), depth + 1);
  };
  const visit = (d, depth) => { for (const e of list(d)) { const p = path.join(d, e.name); if (e.name.endsWith('.app')) read(p, 0); else if (e.isDirectory() && depth < 2) visit(p, depth + 1); } };
  appDirs.forEach((d) => visit(d, 0)); extra.forEach((p) => read(p, 0));
  return ids;
}

function scanOrphans({ home, appDirs, extraApps = [], extraIds = [], fullDisk = false, ignore, now = Date.now() }, progress = () => {}) {
  progress('Dữ liệu của ứng dụng đã gỡ');
  const ids = installedIds(appDirs, extraApps), ign = ignorer(ignore), L = path.join(home, 'Library');
  extraIds.forEach((i) => i && ids.add(i.toLowerCase()));
  // Còn bất kỳ ứng dụng nào cùng hãng thì coi như dữ liệu vẫn có thể được dùng
  const vendors = new Set([...ids].map(vendor));
  for (const d of [path.join(L, 'LaunchAgents'), '/Library/LaunchAgents', '/Library/LaunchDaemons', '/Library/PrivilegedHelperTools', '/Library/Application Support', '/Library/Extensions', '/Library/PreferencePanes'])
    for (const e of list(d)) if (e.name.split('.').length > 2) vendors.add(vendor(e.name));
  const groups = new Map();
  for (const dir of S.LEFTOVER_DIRS) {
    if (dir === 'LaunchAgents' || dir === 'Logs' || dir === 'Preferences/ByHost' || dir === 'Group Containers') continue;
    if (!fullDisk && (dir === 'Containers' || dir === 'Application Scripts')) continue;
    for (const e of list(path.join(L, dir))) {
      const id = cleanId(e.name), seg = id.split('.');
      if (e.isSymbolicLink() || seg.length < 3 || !TLD.has(seg[0].toLowerCase()) || !/^[A-Za-z0-9._-]+$/.test(id) || /^com\.apple\./i.test(id)) continue;
      if (vendors.has(vendor(id))) continue;
      const p = path.join(L, dir, e.name), st = lstat(p); if (!st || ign(p)) continue;
      const key = seg.slice(0, 3).join('.').toLowerCase();
      if (!groups.has(key)) groups.set(key, { bid: seg.slice(0, 3).join('.'), name: seg[2], last: 0, items: [] });
      const g = groups.get(key); g.last = Math.max(g.last, st.mtimeMs);
      g.items.push({ kind: 'leftover', cat: 'orphans', path: p, name: e.name, where: dir, size: sizeOf(p), on: false, ident: S.ident(st) });
    }
  }
  // Dữ liệu vừa thay đổi trong 30 ngày nghĩa là còn thứ gì đó đang dùng
  const out = [...groups.values()].filter((g) => now - g.last > 30 * 864e5);
  out.forEach((g) => { g.size = g.items.reduce((a, i) => a + i.size, 0); g.items.forEach((i) => { i.owner = g.name; }); });
  return { groups: out.sort((a, b) => b.size - a.size) };
}

/* ---------- Dọn nhanh: một lần quét cho mọi nhóm ---------- */
const CARE = [
  { id: 'caches', level: 'safe', name: 'Cache ứng dụng', why: 'Tệp tạm để mở nhanh hơn. Dọn xong, ứng dụng tự tạo lại, lần mở đầu có thể chậm một chút.' },
  { id: 'logs', level: 'safe', name: 'Nhật ký cũ', why: 'Ghi chép hoạt động của ứng dụng, không ảnh hưởng dữ liệu của bạn.' },
  { id: 'installers', level: 'review', name: 'Bộ cài đã tải về', why: 'Tệp dùng để cài ứng dụng. Ứng dụng đã cài rồi vẫn chạy bình thường.' },
  { id: 'dupes', level: 'review', name: 'Tệp tải về bị trùng', why: 'Những bản giống hệt nhau trong Tải về. Luôn giữ lại một bản.' },
  { id: 'orphans', level: 'review', name: 'Dữ liệu của ứng dụng đã gỡ', why: 'Không còn ứng dụng nào trên máy khớp với các mục này. Hãy bỏ qua nếu bạn định cài lại.' },
  { id: 'dev', level: 'review', name: 'Cache lập trình', why: 'npm, Gradle, Cargo và ~/.cache, có thể gồm model AI. Sẽ phải tải lại khi cần.' },
  { id: 'xcode', level: 'review', name: 'Rác Xcode', why: 'Dữ liệu build và hỗ trợ thiết bị. Lần build sau sẽ lâu hơn.' },
  { id: 'agents', level: 'review', name: 'Mục khởi động hỏng', why: 'Trỏ tới chương trình không còn trên máy.' },
  { id: 'prefs', level: 'review', name: 'Tệp cài đặt hỏng', why: 'Ứng dụng không đọc được các tệp này. Dọn rồi, thiết lập của ứng dụng đó trở về mặc định.' },
  { id: 'mail', level: 'review', name: 'Đính kèm Mail đã mở', why: 'Bản sao trên máy. Kiểm tra lại nếu bạn từng sửa tệp ngay trong Mail.' },
  { id: 'backups', level: 'review', name: 'Bản sao lưu iPhone, iPad', why: 'Dọn rồi thì không khôi phục iPhone từ bản này được nữa.' },
];
function scanCare(a, progress = () => {}) {
  const step = progress.step || (() => {}); const sum = (l) => l.reduce((t, i) => t + i.size, 0);
  const off = new Set(a.off || []), none = { groups: [] };
  step('junk'); const junk = off.has('junk') ? [] : scanJunk(a, progress).items; junk.forEach((i) => { if (i.cat === 'sandbox') i.cat2 = 'caches'; });
  step('dupes', sum(junk)); const d = off.has('dupes') ? none : scanDupes({ home: a.home, roots: [path.join(a.home, 'Downloads')], min: 1e5, ignore: a.ignore }, progress);
  step('orphans', d.groups.reduce((t, g) => t + sum(g.slice(1)), 0)); const o = off.has('orphans') ? none : scanOrphans(a, progress);
  step('done', o.groups.reduce((t, g) => t + g.size, 0));
  const groups = CARE.map((c) => ({ ...c, items: c.id === 'dupes' ? d.groups.flatMap((g, k) => g.map((f, n) => ({ ...f, g: k, keep: n === 0, on: false }))) : c.id === 'orphans' ? o.groups.flatMap((g) => g.items) : junk.filter((i) => (i.cat2 || i.cat) === c.id) })).filter((c) => c.items.length);
  return { groups };
}

/* ---------- Bản đồ dung lượng ---------- */
function scanMap({ tops, skip = [] }, progress = () => {}) {
  const skipSet = new Set(skip), inode = new Set(); let n = 0;
  const build = (p, depth) => {
    if (++n % 300 === 0) progress(p);
    const kids = []; let size = 0, rest = 0, count = 0;
    for (const e of list(p)) {
      const q = p + '/' + e.name; if (e.isSymbolicLink() || skipSet.has(q)) continue;
      let k;
      if (e.isDirectory() && !S.isPackage(e.name)) k = build(q, depth + 1);
      else { const st = lstat(q); if (!st) continue; k = { name: e.name, path: q, size: e.isDirectory() ? sizeOf(q, inode) : st.nlink > 1 && inode.has(st.dev + ':' + st.ino) ? 0 : alloc(st), leaf: true, ident: S.ident(st) }; if (st.nlink > 1) inode.add(st.dev + ':' + st.ino); }
      size += k.size; if (depth < 7) kids.push(k); count++;
    }
    kids.sort((a, b) => b.size - a.size);
    const keep = kids.filter((k, i) => i < 24 && k.size > 1e6 && k.size > size * 0.004); rest = size - keep.reduce((t, k) => t + k.size, 0);
    return { name: path.basename(p), path: p, size, count, kids: keep, rest };
  };
  return { tops: tops.map((t) => { const parts = t.paths.filter((p) => lstat(p)).map((p) => build(p, 0)); return parts.length === 1 ? { ...parts[0], name: t.name, tone: t.tone } : { name: t.name, tone: t.tone, path: null, size: parts.reduce((a, k) => a + k.size, 0), kids: parts.filter((k) => k.size > 1e6), rest: 0 }; }) };
}

/* ---------- Mục mở cùng máy ---------- */
function listAgents(dir) {
  return list(dir).filter((e) => e.isFile() && e.name.endsWith('.plist') && !/^com\.apple\./i.test(e.name)).map((e) => {
    const p = path.join(dir, e.name), pl = readPlist(p); if (!pl || typeof pl.Label !== 'string' || !/^[A-Za-z0-9._ -]+$/.test(pl.Label)) return null;
    const exe = String(pl.Program || (Array.isArray(pl.ProgramArguments) && pl.ProgramArguments[0]) || '');
    const app = /\/([^/]+)\.app\//.exec(exe); let broken = false;
    if (exe.startsWith('/') && !exe.startsWith('/Volumes/')) try { fs.statSync(exe); } catch (x) { broken = x.code === 'ENOENT'; }
    const seg = pl.Label.split('.'); const nice = app ? app[1] : seg.length > 2 ? seg.slice(1).join(' ') : pl.Label;
    return { label: pl.Label, name: nice.charAt(0).toUpperCase() + nice.slice(1), path: p, exe, broken, offInFile: pl.Disabled === true };
  }).filter(Boolean);
}

module.exports = { CATS, CARE, scanJunk, scanLarge, scanDupes, scanApps, findLeftovers, isRunning, installedIds, scanOrphans, scanCare, scanMap, listAgents, ignorer };
