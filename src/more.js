'use strict';
// Các chức năng thêm từ bản 4.0, nối vào api của main.js
const fs = require('fs'), path = require('path'), os = require('os'), { execFile } = require('child_process');
const { nativeImage, shell, BrowserWindow, screen, powerSaveBlocker } = require('electron');
const S = require('./core/safety'), R = require('./core/remove'), X = require('./core/extra'), P = require('./core/privacy'), Sim = require('./core/similar'), U = require('./core/appupdate'), stats = require('./core/stats'), speed = require('./core/speed'), { lstat, readPlist, list } = require('./core/fsx');
const sh = stats.sh;
const PANES = new Set(Object.values(X.PERM).map((p) => p[1]));

module.exports = function (api, D) {
  const { DEV, MAC, HOME, APP_DIRS, ctx, run, register, pick, pub, registry, toTrash, finish, fullDisk, ignorePaths, tell } = D;
  const stop = new Set(); D.stop = stop; let clam = null, simGroups = [], shade = null;
  const cancelable = (fn) => stop.delete(fn);

  /* ---------- Bảo vệ ---------- */
  const clamPath = () => ['/opt/homebrew/bin/clamscan', '/usr/local/bin/clamscan'].find((p) => lstat(p) || fs.existsSync(p)) || null;
  const onoff = (t, on, off) => (on.test(t) ? true : off.test(t) ? false : null);
  api.protect = async () => {
    if (DEV) return { full: fullDisk(), clam: false, xp: { version: '5312', at: Date.now() - 5 * 864e5 }, gate: true, vault: false, wall: false, sip: true };
    const [g, v, w, c] = await Promise.all([sh('/usr/sbin/spctl', ['--status']), sh('/usr/bin/fdesetup', ['status']), sh('/usr/libexec/ApplicationFirewall/socketfilterfw', ['--getglobalstate']), sh('/usr/bin/csrutil', ['status'])]);
    let xp = null; for (const b of ['/private/var/protected/xprotect/XProtect.bundle', '/Library/Apple/System/Library/CoreServices/XProtect.bundle']) { const f = b + '/Contents/Info.plist', st = lstat(f), i = st && readPlist(f); if (i && (!xp || U.cmp(i.CFBundleShortVersionString, xp.version) > 0)) xp = { version: String(i.CFBundleShortVersionString), at: st.mtimeMs }; }
    return { full: fullDisk(), clam: !!clamPath(), xp, gate: onoff(g, /assessments enabled/, /disabled/), vault: onoff(v, /FileVault is On/, /FileVault is Off/), wall: onoff(w, /enabled|State = [12]/, /disabled|State = 0/), sip: onoff(c, /status: enabled/, /status: disabled/) };
  };
  /** Kết quả "sạch" chỉ có khi ClamAV thoát với mã 0. Mọi mã khác 0 và 1 là chưa kiểm tra được. */
  api.malware = async () => {
    const bin = clamPath(); if (!bin) return { state: 'none' };
    const roots = ['Downloads', 'Desktop', 'Library/LaunchAgents'].map((x) => path.join(HOME, x)).filter(lstat);
    const r = await new Promise((ok) => { clam = execFile(bin, ['-r', '--infected', '--no-summary', ...roots], { timeout: 36e5, maxBuffer: 32 << 20 }, (e, out) => ok({ code: e ? e.code : 0, killed: e?.killed || e?.signal, out: String(out) })); }); clam = null;
    if (r.killed) return { state: 'stop' }; if (r.code !== 0 && r.code !== 1) return { state: 'error' };
    const items = X.parseClam(r.out).map((f) => { const st = lstat(f.path); return st && { kind: 'file', path: f.path, name: path.basename(f.path), threat: f.threat, size: st.size, ident: S.ident(st) }; }).filter(Boolean);
    return { state: 'done', items: register(items, 'malware').map(pub) };
  };
  api.malwareStop = async () => { clam?.kill(); };
  api.malwareTrash = async (e, ids) => finish('Tệp bị nghi là mã độc', await R.trashMany(pick(ids, 'malware'), ctx, toTrash));
  api.privacy = async (e) => { const r = await run('scanPrivacy', { home: HOME, fullDisk: fullDisk(), running: await stats.runningApps() }, e.sender); return r && { full: fullDisk(), items: register(r.items.map((i) => ({ ...i, path: i.files[0], kind: 'trace' })), 'privacy').map(({ files, ...i }) => pub(i)) }; };
  api.privacyTrash = async (e, ids) => {
    const running = await stats.runningApps(), parts = [], failed = [];
    for (const i of pick(ids, 'privacy')) { if (running.some((r) => r.bid === i.bid)) { failed.push({ name: `${i.browser}, ${i.name}`, why: 'Trình duyệt đang mở. Hãy thoát rồi thử lại.' }); continue; } for (const f of i.files) { const st = lstat(f); if (st) parts.push({ kind: 'privacy', path: f, name: `${i.browser}: ${path.basename(f)}`, size: D.sizeOf(f), ident: S.ident(st) }); } }
    const r = await R.trashMany(parts, ctx, toTrash); return finish('Dấu vết duyệt web', { done: r.done, failed: [...failed, ...r.failed] });
  };
  const appNames = () => { const m = new Map(); const add = (d, n) => { for (const x of list(d)) if (x.isDirectory()) { if (x.name.endsWith('.app')) { const i = readPlist(path.join(d, x.name, 'Contents/Info.plist')); if (i?.CFBundleIdentifier) m.set(i.CFBundleIdentifier, x.name.slice(0, -4)); } else if (n) add(path.join(d, x.name), 0); } }; APP_DIRS.forEach((d) => add(d, 1)); return m; };
  api.perms = async () => {
    if (!fullDisk()) return { full: false, groups: [] };
    const q = async (f) => sh('/usr/bin/sqlite3', ['-readonly', '-separator', '\t', f, 'select service, client, auth_value from access'], 15000);
    const t = DEV ? 'kTCCServiceCamera\tcom.studio.Lumen\t2\nkTCCServiceMicrophone\tcom.studio.Lumen\t0\nkTCCServiceAccessibility\tcom.da.go\t2' : (await Promise.all([q(path.join(HOME, 'Library/Application Support/com.apple.TCC/TCC.db')), q('/Library/Application Support/com.apple.TCC/TCC.db')])).join('\n');
    const names = appNames(); return { full: true, read: !!t.trim(), groups: X.parsePerms(t).map((g) => ({ ...g, apps: g.apps.map((a) => ({ ...a, name: names.get(a.id) || (a.id.startsWith('/') ? path.basename(a.id) : a.id.split('.').pop()), gone: !names.has(a.id) && !a.id.startsWith('/') })) })) };
  };
  api.openPane = async (e, p) => { if (PANES.has(p)) shell.openExternal('x-apple.systempreferences:com.apple.preference.security?' + p); };
  api.openSecurity = async () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security');

  /* ---------- Tệp cá nhân ---------- */
  api.models = async (e) => { const r = await run('scanModels', { home: HOME }, e.sender); return r && { ram: os.totalmem(), items: register(r.items.map((m) => ({ ...m, path: m.parts[0].path, kind: 'aimodel' })), 'models').map(({ parts, ...m }) => ({ ...pub(m), shared: m.size > m.own })) }; };
  api.modelsTrash = async (e, ids) => { const c = pick(ids, 'models'); return finish('Model AI', await R.trashMany(X.modelParts(c).map((p) => ({ ...p, kind: 'model', name: p.users.join(', ') })), ctx, toTrash)); };
  api.downloads = async (e) => {
    const mounted = MAC ? [...(await sh('/usr/bin/hdiutil', ['info'], 10000)).matchAll(/^image-path\s*:\s*(.+)$/gm)].map((m) => m[1].trim()) : [];
    const r = await run('scanDownloads', { home: HOME, ignore: ignorePaths(), mounted }, e.sender); if (!r) return null;
    if (MAC) for (let i = 0; i < r.items.length; i += 100) { const b = r.items.slice(i, i + 100), o = (await sh('/usr/bin/mdls', ['-raw', '-name', 'kMDItemWhereFroms', ...b.map((x) => x.path)], 20000)).split('\0'); if (o.length >= b.length) b.forEach((x, n) => { x.from = X.hostOf(o[n]); }); }
    await stats.addLastUsed(r.items); return { items: register(r.items, 'downloads').map(pub) };
  };
  api.downloadsTrash = async (e, ids) => finish('Tải về', await R.trashMany(pick(ids, 'downloads'), ctx, toTrash));
  const pixels = async (p, w) => { let i = null; if (MAC) i = await nativeImage.createThumbnailFromPath(p, { width: w, height: w }); else i = nativeImage.createFromPath(p); return i.isEmpty() ? null : i; };
  api.similar = async (e) => {
    cancelable('similar'); const roots = ['Pictures', 'Desktop', 'Downloads', 'Documents'].map((x) => path.join(HOME, x)).filter(lstat);
    const r = await run('scanImages', { home: HOME, roots, ignore: ignorePaths() }, e.sender); if (!r) return null; const ok = []; let n = 0, bad = 0;
    for (const f of r.items) {
      if (stop.has('similar')) return null; if (n++ % 20 === 0) { tell(e.sender, { fn: 'scanImages', text: `Đã so ${n} trên ${r.items.length} ảnh` }); await new Promise((x) => setImmediate(x)); }
      try { const i = await pixels(f.path, 128); const s = i && i.resize({ width: 64 }); const z = s.getSize(), b = s.toBitmap(), k = Math.round(Math.sqrt(b.length / 4 / (z.width * z.height))); f.print = Sim.print(b, z.width * k, z.height * k); ok.push(f); } catch { bad++; }
    }
    D.clear('similar'); simGroups = Sim.group(ok).map((g) => g.map((f) => D.add(f, 'similar')));
    return { groups: simGroups.map((g) => g.map(({ print, ...f }) => pub(f))), seen: ok.length, bad, more: r.total - r.items.length };
  };
  api.thumb = async (e, id) => { const i = registry.get(id); if (!i || i.scope !== 'similar') return null; try { return (await pixels(i.path, 320)).resize({ height: 150 }).toDataURL(); } catch { return null; } };
  api.similarTrash = async (e, ids) => finish('Ảnh giống nhau', await R.trashDupes(pick(ids, 'similar'), simGroups, ctx, toTrash));

  /* ---------- Ứng dụng ---------- */
  api.resetApp = async (e, id, ids) => {
    const a = registry.get(id); if (!a || a.kind !== 'app') return null;
    if ((await stats.runningApps()).some((r) => r.bid === a.bid)) return { done: [], bytes: 0, failed: [{ id, name: a.name, why: 'Ứng dụng đang mở. Hãy thoát nó rồi thử lại.' }] };
    return finish('Đặt lại ' + a.name, await R.trashMany(pick(ids, 'left'), ctx, toTrash));
  };
  api.appUpdates = async (e) => {
    const apps = [...registry.values()].filter((x) => x.scope === 'apps'); const fake = DEV && (async () => '<item><sparkle:version>9</sparkle:version><sparkle:shortVersionString>9.0</sparkle:shortVersionString></item>');
    if (DEV) apps.forEach((a) => { if (a.name === 'Quill') a.feed = 'https://x'; });
    const r = await U.all(apps.filter((a) => a.store ? !DEV : a.feed), os.release && MAC ? (await sh('/usr/bin/sw_vers', ['-productVersion'])).trim() : '', (n, t) => tell(e.sender, { fn: 'updates', text: `Đã hỏi ${n} trên ${t} ứng dụng` }), fake || undefined);
    const vals = [...r.values()]; for (const a of apps) a.upd = r.get(a.id) || { state: 'none' };
    return { at: Date.now(), offline: vals.length > 0 && vals.every((x) => x.state === 'error'), items: apps.map((a) => ({ id: a.id, ...a.upd, url: undefined })) };
  };
  api.openUpdate = async (e, id) => { const a = registry.get(id); if (!a || a.kind !== 'app') return; if (a.upd?.url) return shell.openExternal(a.upd.url.replace(/^https:/, 'macappstore:')); shell.openPath(a.path); };

  /* ---------- Đám mây: chỉ bỏ bản trên máy ---------- */
  api.cloud = async (e) => { const r = await run('scanCloud', { home: HOME }, e.sender); if (!r) return null; D.clear('cloud'); return { groups: r.groups.map(({ path: root, ...g }) => ({ ...g, items: g.items.map((i) => pub(D.add({ ...i, root }, 'cloud'))) })) }; };
  api.cloudEvict = async (e, ids) => {
    const done = [], failed = [];
    for (const i of pick(ids, 'cloud')) {
      const no = (why) => failed.push({ id: i.id, name: i.name, why }), st = lstat(i.path); let real; try { real = fs.realpathSync(i.path); } catch {}
      if (!st || !real || !i.path.startsWith(i.root + '/') || st.ino !== i.ident.ino || st.size !== i.ident.size || st.mtimeMs !== i.ident.mtimeMs) { no('Tệp đã thay đổi từ lúc quét'); continue; }
      if (DEV) { fs.writeFileSync(i.path, ''); fs.truncateSync(i.path, st.size); } else await sh(...(i.service === 'iCloud Drive' ? ['/usr/bin/brctl', ['evict', i.path]] : ['/usr/bin/fileproviderctl', ['evict', i.path]]), 30000);
      let b = null; for (let k = 0; k < 6; k++) { b = lstat(i.path); if (b && b.blocks === 0) break; await new Promise((x) => setTimeout(x, 400)); }
      if (b && b.blocks === 0) done.push(i); else no('Chưa bỏ được bản trên máy. Có thể tệp chưa tải lên xong. Thử nhấp chuột phải vào tệp trong Finder, chọn Xóa bản tải về.');
    }
    return finish('Đám mây, chỉ giữ trực tuyến', { done, failed });
  };

  /* ---------- Công cụ ---------- */
  api.health = async () => {
    const s = await stats.full(); const vols = [];
    if (MAC) for (const v of list('/Volumes')) if (v.isDirectory() && !v.isSymbolicLink()) { const d = stats.disk('/Volumes/' + v.name); if (d.total) vols.push({ name: v.name, ...d }); }
    const bt = DEV ? [{ name: 'Tai nghe', type: '', levels: [['Trái', '80%'], ['Phải', '75%']] }] : X.parseBt(await sh('/usr/sbin/system_profiler', ['SPBluetoothDataType', '-json'], 15000));
    return { cpu: s.cpu, mem: s.mem, disk: s.disk, batt: s.batt, up: os.uptime(), swap: MAC ? speed.parseSwap(await sh('/usr/sbin/sysctl', ['-n', 'vm.swapusage'])) : 0, vols, bt };
  };
  api.eject = async (e, n) => { if (!MAC || typeof n !== 'string' || n.includes('/') || !list('/Volumes').some((v) => v.name === n && !v.isSymbolicLink())) return false; await sh('/usr/sbin/diskutil', ['eject', '/Volumes/' + n], 60000); return !lstat('/Volumes/' + n); };
  api.wipeScreen = async () => {
    if (shade) return true; const b = screen.getPrimaryDisplay().bounds, pw = powerSaveBlocker.start('prevent-display-sleep');
    shade = new BrowserWindow({ ...b, frame: false, fullscreen: true, alwaysOnTop: true, backgroundColor: '#000000', webPreferences: D.prefs }); shade.loadFile(path.join(__dirname, 'ui/wipe.html'));
    const t = setTimeout(() => shade?.close(), 125000); shade.on('closed', () => { clearTimeout(t); powerSaveBlocker.stop(pw); shade = null; }); return true;
  };
  api.wipeEnd = async () => { shade?.close(); };
  D.busyMore = () => !!clam;
  D.cancelMore = (fn) => { stop.add(fn); if (fn === 'malware') clam?.kill(); };
};
