'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, shell, dialog, nativeImage, Notification, screen, session, nativeTheme } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
const { Worker } = require('worker_threads');
const S = require('./core/safety'), R = require('./core/remove'), stats = require('./core/stats'), scan = require('./core/scan'), update = require('./core/update'), speed = require('./core/speed'), { sizeOf, lstat } = require('./core/fsx');

const DEV = !app.isPackaged && process.env.DD_HOME; // chỉ dùng khi chạy thử với thư mục giả
const HOME = DEV || os.homedir();
const APP_DIRS = DEV ? [process.env.DD_APPS] : ['/Applications', path.join(HOME, 'Applications')];
const ctx = { home: HOME, appDirs: APP_DIRS };
const MAC = process.platform === 'darwin', SELF = 'vn.dondep.mac';
const L = path.join(HOME, 'Library'), AGENTS = path.join(L, 'LaunchAgents');
let win, pop, tray, quitting = false, seq = 0, groups = [], mapTree = null, found = null;
const registry = new Map(), jobs = new Map();

// Giao diện không được dùng mạng: tắt dịch vụ nền của Chromium, chặn mọi yêu cầu. Chỉ core/update.js (GitHub) và core/appupdate.js (khi người dùng bấm kiểm tra) dùng mạng.
for (const f of ['disable-background-networking', 'disable-component-update', 'disable-domain-reliability', 'no-pings']) app.commandLine.appendSwitch(f);
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
if (!app.requestSingleInstanceLock()) app.quit();

/* ---------- Lưu trữ ---------- */
const file = (n) => path.join(app.getPath('userData'), n);
const load = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return d; } };
const save = (n, v) => { try { fs.writeFileSync(file(n) + '.tmp', JSON.stringify(v)); fs.renameSync(file(n) + '.tmp', file(n)); } catch {} };
let cfg = { menuText: true, alerts: true, dark: false, welcomed: false, autoUpdate: true, lastCheck: 0, offLogin: [], careOff: ['updates'], fav: [], snooze: 0 }, ignore = [], history = [];
const theme = () => { nativeTheme.themeSource = cfg.dark ? 'system' : 'light'; };
const ignorePaths = () => ignore.map((i) => i.path);
function record(tool, done, failed = []) {
  if (!done.length && !failed.length) return;
  history.unshift({ failed: failed.slice(0, 200).map((f) => ({ name: f.name, why: f.why })), at: Date.now(), tool, count: done.length, bytes: done.reduce((a, i) => a + (i.size || 0), 0), items: done.slice(0, 500).map((i) => ({ name: i.name, from: path.dirname(i.path).replace(HOME, '~'), size: i.size || 0 })) });
  history = history.slice(0, 100); save('history.json', history);
}
const fullDisk = () => { if (DEV) return process.env.DD_FULL !== '0'; try { fs.closeSync(fs.openSync('/Library/Application Support/com.apple.TCC/TCC.db', 'r')); return true; } catch { return false; } };

/* ---------- Quét ở luồng riêng ---------- */
function run(fn, args, sender) {
  if (jobs.has(fn)) jobs.get(fn).cancel();
  return new Promise((resolve, reject) => {
    const w = new Worker(path.join(__dirname, 'core/worker.js'), { workerData: { fn, args } });
    const end = (f, v) => { if (jobs.get(fn)?.w === w) jobs.delete(fn); w.terminate(); f(v); };
    const tell = (m) => { if (!sender.isDestroyed()) sender.send('progress', { fn, ...m }); };
    jobs.set(fn, { w, cancel: () => end(resolve, null) });
    w.on('message', (m) => { if (m.step) tell({ step: m.step, size: m.size }); else if (m.progress) tell({ text: m.progress.replace(HOME, '~') }); else if (m.error) end(reject, new Error(m.error)); else end(resolve, m.result); });
    w.on('error', (e) => end(reject, e));
  });
}
const clear = (scope) => { for (const [k, v] of registry) if (v.scope === scope) registry.delete(k); };
const add = (i, scope) => { const it = { ...i, id: ++seq, scope }; registry.set(it.id, it); return it; };
const register = (items, scope) => { clear(scope); return items.map((i) => add(i, scope)); };
const pub = ({ ident, scope, ...i }) => ({ ...i, dir: path.dirname(i.path).replace(HOME, '~') });
const pick = (ids, scope) => [...new Set(Array.isArray(ids) ? ids : [])].map((id) => registry.get(id)).filter((i) => i && i.scope === scope);

async function toTrash(it) {
  if (DEV) { fs.renameSync(it.path, path.join(HOME, '.Trash', ++seq + '-' + path.basename(it.path))); return; }
  try { await shell.trashItem(it.path); }
  catch (e) {
    if (it.kind !== 'app' || !MAC) throw e;
    // App thuộc quyền quản trị: nhờ Finder, macOS tự hỏi mật khẩu
    await stats.sh('/usr/bin/osascript', ['-e', 'on run argv', '-e', 'tell application "Finder" to delete (POSIX file (item 1 of argv) as alias)', '-e', 'end run', it.path], 120000);
    if (fs.existsSync(it.path)) throw e;
  }
}
function finish(tool, r) {
  record(tool, r.done, r.failed); r.done.forEach((i) => registry.delete(i.id));
  return { done: r.done.map((i) => i.id), bytes: r.done.reduce((a, i) => a + (i.size || 0), 0), failed: r.failed };
}
/** Ứng dụng nằm ngoài thư mục Ứng dụng cũng được tính là còn trên máy. */
async function knownApps() {
  const run_ = await stats.runningApps(); if (!MAC) return { running: run_, extraApps: [], extraIds: [] };
  const out = await stats.sh('/usr/bin/mdfind', ['-0', "kMDItemContentType == 'com.apple.application-bundle'"], 15000);
  return { running: run_, extraApps: out.split('\0').filter((p) => p.endsWith('.app') && !p.includes('/.Trash/')), extraIds: run_.map((r) => r.bid) };
}
const roots_ = (root) => { if (!root) return [HOME]; if (!S.allowedScanRoot(root, HOME)) throw new Error('Thư mục không được phép'); return [root]; };

/* ---------- Mở cùng máy ---------- */
const devOff = new Set();
async function startupList() {
  const uid = process.getuid ? process.getuid() : 0;
  const off = new Set(devOff); if (MAC) for (const m of (await stats.sh('/bin/launchctl', ['print-disabled', 'gui/' + uid])).matchAll(/"([^"]+)"\s*=>\s*(true|disabled)/g)) off.add(m[1]);
  const mine = scan.listAgents(AGENTS).map((a) => ({ ...a, kind: 'agent', on: !off.has(a.label) && !a.offInFile }));
  const sys = MAC ? scan.listAgents('/Library/LaunchAgents').length + scan.listAgents('/Library/LaunchDaemons').length : 5;
  return { items: register(mine, 'startup').map(({ exe, scope, ...i }) => i), system: sys };
}
async function loginItems() {
  const out = MAC ? await stats.sh('/usr/bin/osascript', ['-e', 'set o to ""', '-e', 'tell application "System Events"', '-e', 'repeat with i in login items', '-e', 'set o to o & (name of i) & tab & (path of i) & linefeed', '-e', 'end repeat', '-e', 'end tell', '-e', 'return "ok" & linefeed & o'], 60000) : 'ok\nNghe nhạc\t/Applications/Nghe.app\n';
  if (!out.startsWith('ok')) return { denied: true, items: [] };
  const on = out.split('\n').slice(1).map((l) => l.split('\t')).filter((x) => x.length === 2 && x[1].startsWith('/')).map(([name, p]) => ({ kind: 'login', name, path: p, on: true }));
  const offs = cfg.offLogin.filter((o) => !on.some((x) => x.path === o.path)).map((o) => ({ kind: 'login', ...o, on: false }));
  return { items: register([...on, ...offs], 'login').map(({ scope, ...i }) => i) };
}

/* ---------- Tăng tốc ---------- */
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const PS = ['-Axo', 'pid=,ppid=,uid=,time=,rss=,comm='], ps = async () => (DEV ? null : speed.parse(await stats.sh('/bin/ps', PS)));
const SELF_APP = speed.appOf(process.execPath);
async function speedScan() {
  const uid = process.getuid ? process.getuid() : 0, total = os.totalmem(), up = os.uptime(); let r, swap = 0, press = 1;
  if (DEV) r = { mac: { cpu: 6, mem: 3e9 }, apps: [{ name: 'Dựng phim', cpu: 31.4, mem: 4.2e9, count: 5, hotCpu: true, hotMem: true, can: true }, { name: 'Trình duyệt', cpu: 4.1, mem: 3.1e9, count: 22, hotMem: true, can: true }, { name: 'node', cpu: 11, mem: 2e8, count: 1, hotCpu: true, can: false }, { name: 'Ghi chú', cpu: 0.4, mem: 2.1e8, count: 1, can: true }].map((a, i) => ({ path: '/Applications/' + a.name + '.app', app: a.name !== 'node', main: { pid: 90000 + i, exe: 'x' }, ...a })) };
  else {
    const a = await ps(), t = Date.now(); await wait(2500); const b = await ps();
    r = speed.rank(a, b, { dt: (Date.now() - t) / 1000, cores: os.cpus().length || 1, total, uid, self: SELF_APP, home: HOME });
    swap = speed.parseSwap(await stats.sh('/usr/sbin/sysctl', ['-n', 'vm.swapusage'])); press = +(await stats.sh('/usr/sbin/sysctl', ['-n', 'kern.memorystatus_vm_pressure_level'])).trim() || 1;
  }
  return { apps: register(r.apps.map((x) => ({ ...x, kind: 'proc' })), 'speed').map(({ main, uid: u, scope, ...x }) => x), mac: r.mac, swap, press, up, total };
}
const TASKS = {
  dns: "/usr/bin/dscacheutil -flushcache; /usr/bin/killall -HUP mDNSResponder; echo ok",
  purge: '/usr/sbin/purge && echo ok',
  perms: `/usr/sbin/diskutil resetUserPermissions / ${process.getuid ? process.getuid() : 501} >/dev/null 2>&1 && echo ok`,
  spotlight: '/usr/bin/mdutil -E / >/dev/null 2>&1 && echo ok',
  snapshots: "for d in $(/usr/bin/tmutil listlocalsnapshotdates / | /usr/bin/grep -E '^[0-9]{4}-[0-9-]+$'); do /usr/bin/tmutil deletelocalsnapshots $d >/dev/null 2>&1; done; echo ok",
};

const api = {
  speed: speedScan,
  /** Thoát như khi bấm Cmd+Q: ứng dụng vẫn kịp hỏi lưu. force chỉ dùng sau khi người dùng xác nhận lần hai. */
  quitApp: async (e, id, force) => {
    const a = registry.get(id); if (!a || a.scope !== 'speed' || !a.can || !a.main) return { ok: false, why: 'Không thoát được mục này' };
    if (DEV) return { ok: a.name !== 'Trình duyệt' || !!force, asking: true };
    const alive = async () => (await ps()).some((p) => p.pid === a.main.pid && p.exe === a.main.exe);
    if (!await alive()) return { ok: true };
    await stats.sh('/usr/bin/osascript', ['-l', 'JavaScript', '-e', 'ObjC.import("AppKit"); function run(v) { const a = $.NSRunningApplication.runningApplicationWithProcessIdentifier(parseInt(v[0], 10)); if (a.isNil()) return "no"; return String(v[1] === "1" ? a.forceTerminate : a.terminate); }', String(a.main.pid), force === true ? '1' : '0'], 10000);
    for (let i = 0; i < 12; i++) { await wait(500); if (!await alive()) return { ok: true }; } return { ok: false, asking: true };
  },
  openMonitor: async () => stats.sh('/usr/bin/open', ['-a', 'Activity Monitor']),
  snapshots: async () => (MAC ? (await stats.sh('/usr/bin/tmutil', ['listlocalsnapshotdates', '/'])).split('\n').filter((l) => /^\d{4}-[\d-]+$/.test(l.trim())).length : 3),
  maintain: async (e, t) => {
    if (!Object.hasOwn(TASKS, t)) return { ok: false }; if (!MAC) return { ok: true, before: 6e9, after: 5e9 };
    const before = t === 'purge' ? (await stats.light()).mem.used : 0;
    const out = await stats.sh('/usr/bin/osascript', ['-e', 'on run argv', '-e', 'do shell script (item 1 of argv) with administrator privileges', '-e', 'end run', TASKS[t]], 300000); return { ok: /ok/.test(out), before, after: before ? (await stats.light()).mem.used : 0 };
  },
  /* Dọn nhanh */
  home: async () => ({ disk: stats.disk(HOME), full: fullDisk(), last: history[0] || null, update: found }),
  care: async (e) => {
    const k = await knownApps(); const r = await run('scanCare', { home: HOME, appDirs: APP_DIRS, fullDisk: fullDisk(), ignore: ignorePaths(), off: cfg.careOff, ...k }, e.sender); if (!r) return null;
    clear('care'); groups = [];
    const out = r.groups.map((g) => ({ ...g, items: g.items.map((i) => { const it = add(i, 'care'); if (g.id === 'dupes') (groups[i.g] ||= []).push(it); return pub(it); }) }));
    return { groups: out, full: fullDisk() };
  },
  careRun: async (e, ids) => {
    const all = pick(ids, 'care'), d = all.filter((i) => 'keep' in i), rest = all.filter((i) => !('keep' in i));
    const a = await R.trashMany(rest, ctx, toTrash), b = await R.trashDupes(d, groups.filter(Boolean), ctx, toTrash);
    return finish('Chăm sóc máy', { done: [...a.done, ...b.done], failed: [...a.failed, ...b.failed] });
  },
  /* Tệp */
  large: async (e, o = {}) => {
    const r = await run('scanLarge', { home: HOME, roots: roots_(o.root), min: Math.max(1e6, +o.min || 1e8), ignore: ignorePaths() }, e.sender); if (!r) return null;
    await stats.addLastUsed(r.items); return { items: register(r.items, 'large').map(pub) };
  },
  largeTrash: async (e, ids) => finish('Tệp lớn', await R.trashMany(pick(ids, 'large'), ctx, toTrash)),
  dupes: async (e, o = {}) => {
    const r = await run('scanDupes', { home: HOME, roots: roots_(o.root), min: 1e6, ignore: ignorePaths() }, e.sender); if (!r) return null;
    clear('dupes'); api.dg = r.groups.map((g) => g.map((f) => add(f, 'dupes'))); return { groups: api.dg.map((g) => g.map(pub)) };
  },
  dupesTrash: async (e, ids) => finish('Tệp trùng', await R.trashDupes(pick(ids, 'dupes'), api.dg || [], ctx, toTrash)),
  /* Ứng dụng */
  apps: async (e) => {
    const r = await run('scanApps', { appDirs: APP_DIRS, running: await stats.runningApps(), selfId: SELF }, e.sender); if (!r) return null;
    await stats.addLastUsed(r.apps); return { apps: register(r.apps, 'apps').map(pub) };
  },
  icon: async (e, id) => { const a = registry.get(id); if (!a || a.kind !== 'app') return null; try { return (await app.getFileIcon(a.path, { size: 'normal' })).toDataURL(); } catch { return null; } },
  leftovers: async (e, id) => {
    const a = registry.get(id); if (!a || a.kind !== 'app') return null;
    const r = await run('findLeftovers', { home: HOME, app: a, others: [...registry.values()].filter((x) => x.scope === 'apps') }, e.sender);
    return r && { shared: r.shared, items: register(r.items, 'left').map(pub) };
  },
  uninstall: async (e, id, ids) => {
    const a = registry.get(id); if (!a || a.kind !== 'app') return null;
    if ((await stats.runningApps()).some((r) => r.bid === a.bid)) return { done: [], bytes: 0, failed: [{ id, name: a.name, why: 'Ứng dụng đang mở. Hãy thoát nó rồi thử lại.' }] };
    return finish('Gỡ ' + a.name, await R.uninstall(a, pick(ids, 'left'), ctx, toTrash));
  },
  orphans: async (e) => {
    const r = await run('scanOrphans', { home: HOME, appDirs: APP_DIRS, fullDisk: fullDisk(), ignore: ignorePaths(), ...(await knownApps()) }, e.sender); if (!r) return null;
    clear('orphans'); return { groups: r.groups.map((g) => ({ ...g, items: g.items.map((i) => pub(add(i, 'orphans'))) })) };
  },
  orphansTrash: async (e, ids) => finish('Dữ liệu sót lại', await R.trashMany(pick(ids, 'orphans'), ctx, toTrash)),
  /* Bản đồ */
  map: async (e) => {
    const full = fullDisk(), P = (...a) => a.map((x) => path.join(HOME, x)), known = P('Pictures', 'Movies', 'Documents', 'Desktop', 'Downloads', 'Music', 'Library', '.Trash', 'Applications');
    const others = fs.readdirSync(HOME, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(HOME, d.name)).filter((p) => !known.includes(p));
    const skip = full ? [] : [...P('Library/Containers', 'Library/Group Containers', 'Library/Mail', 'Library/Messages', 'Library/Safari', 'Library/Calendars', 'Library/Application Support/AddressBook', 'Library/Application Support/MobileSync', 'Library/Application Support/CallHistoryDB', 'Library/Metadata', 'Library/HomeKit', 'Library/Suggestions', 'Library/Biome', 'Library/CloudStorage', 'Pictures/Photos Library.photoslibrary')];
    const tops = [{ name: 'Ứng dụng', tone: 'a', paths: APP_DIRS }, { name: 'Ảnh và video', tone: 'b', paths: P('Pictures', 'Movies') }, { name: 'Tài liệu', tone: 'c', paths: P('Documents', 'Desktop') }, { name: 'Tải về', tone: 'd', paths: P('Downloads') }, { name: 'Nhạc', tone: 'e', paths: P('Music') }, { name: 'Dữ liệu ứng dụng', tone: 'f', paths: P('Library') }, { name: 'Thư mục khác', tone: 'e', paths: others }];
    const r = await run('scanMap', { tops, skip }, e.sender); if (!r) return null;
    const d = stats.disk(HOME), used = d.total - d.free, sum = r.tops.reduce((a, t) => a + t.size, 0);
    mapTree = { name: 'Ổ đĩa của bạn', size: used, kids: [...r.tops.filter((t) => t.size > 1e6), ...(!DEV && used > sum ? [{ name: full ? 'macOS và phần hệ thống' : 'macOS và phần chưa đọc được', tone: 'z', size: used - sum, sys: true }] : [])], rest: 0 };
    return { disk: d, full, node: mapNode(mapTree) };
  },
  mapOpen: async (e, trail) => { let n = mapTree; for (const i of Array.isArray(trail) ? trail : []) n = n?.kids?.[i]; return n ? mapNode(n) : null; },
  mapTrash: async (e, trail) => {
    let n = mapTree, chain = [mapTree]; for (const i of Array.isArray(trail) ? trail : []) { n = n?.kids?.[i]; chain.push(n); }
    if (!n || !n.leaf) return null; const r = finish('Bản đồ ổ đĩa', await R.trashMany([{ kind: 'file', ...n, id: 0 }], ctx, toTrash));
    if (r.done.length) { chain.slice(0, -1).forEach((c) => { c.size -= n.size; }); const up = chain[chain.length - 2]; up.kids = up.kids.filter((k) => k !== n); } return r;
  },
  mapReveal: async (e, trail) => { let n = mapTree; for (const i of Array.isArray(trail) ? trail : []) n = n?.kids?.[i]; if (n?.path) shell.showItemInFolder(n.path); },
  /* Mở cùng máy */
  startup: startupList, loginItems,
  startupSet: async (e, id, on) => {
    const it = registry.get(id); if (!it || (it.scope !== 'startup' && it.scope !== 'login')) return { ok: false }; on = !!on;
    if (it.kind === 'agent') {
      if (path.dirname(it.path) !== AGENTS) return { ok: false }; const dom = 'gui/' + (process.getuid ? process.getuid() : 0);
      if (!MAC) { on ? devOff.delete(it.label) : devOff.add(it.label); return { ok: true }; }
      await stats.sh('/bin/launchctl', [on ? 'enable' : 'disable', dom + '/' + it.label]);
      await stats.sh('/bin/launchctl', on ? ['bootstrap', dom, it.path] : ['bootout', dom + '/' + it.label]);
      const now = (await startupList()).items.find((x) => x.label === it.label); return { ok: now?.on === on, reload: true };
    }
    if (on) { await stats.sh('/usr/bin/osascript', ['-e', 'on run argv', '-e', 'tell application "System Events" to make login item at end with properties {path:item 1 of argv, hidden:false}', '-e', 'end run', it.path], 60000); cfg.offLogin = cfg.offLogin.filter((o) => o.path !== it.path); }
    else { cfg.offLogin = [...cfg.offLogin.filter((o) => o.path !== it.path), { name: it.name, path: it.path }]; await stats.sh('/usr/bin/osascript', ['-e', 'on run argv', '-e', 'tell application "System Events" to delete (every login item whose path is (item 1 of argv))', '-e', 'end run', it.path], 60000); }
    save('settings.json', cfg); const now = (await loginItems()).items.find((x) => x.path === it.path); return { ok: MAC ? now?.on === on : true, reload: true };
  },
  openLogin: async () => shell.openExternal('x-apple.systempreferences:com.apple.LoginItems-Settings.extension'),
  /* Bỏ qua, lịch sử, Thùng rác */
  ignoreAdd: async (e, ids) => { for (const id of ids || []) { const i = registry.get(id); if (i?.path && !ignore.some((x) => x.path === i.path)) ignore.push({ path: i.path, name: i.name, at: Date.now() }); } save('ignore.json', ignore); return true; },
  ignoreList: async () => ignore.map((i, n) => ({ n, name: i.name, dir: path.dirname(i.path).replace(HOME, '~') })),
  ignoreRemove: async (e, n) => { ignore.splice(+n, 1); save('ignore.json', ignore); return api.ignoreList(); },
  history: async () => history.map(({ items, failed, ...h }) => ({ ...h, bad: failed?.length || 0 })),
  historyItems: async (e, n) => ({ items: history[+n]?.items || [], failed: history[+n]?.failed || [] }),
  historyClear: async () => { history = []; save('history.json', history); },
  trashSize: async () => (fullDisk() ? sizeOf(path.join(HOME, '.Trash')) : null),
  openTrash: async () => { if (DEV) return; if (fullDisk()) shell.openPath(path.join(HOME, '.Trash')); else stats.sh('/usr/bin/osascript', ['-e', 'tell application "Finder"', '-e', 'activate', '-e', 'open trash', '-e', 'end tell'], 60000); },
  emptyTrash: async () => {
    if (DEV) { for (const n of fs.readdirSync(path.join(HOME, '.Trash'))) fs.rmSync(path.join(HOME, '.Trash', n), { recursive: true }); return { ok: true }; }
    return { ok: /ok/.test(await stats.sh('/usr/bin/osascript', ['-e', 'tell application "Finder"', '-e', 'if (count of items of trash) > 0 then empty trash', '-e', 'return "ok"', '-e', 'end tell'], 600000)) };
  },
  cancel: async (e, fn) => { jobs.get(fn)?.cancel(); D.cancelMore(fn); },
  reveal: async (e, id) => { const i = registry.get(id); if (i) shell.showItemInFolder(i.path); },
  pickFolder: async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'], defaultPath: HOME, buttonLabel: 'Quét thư mục này' }); if (r.canceled) return null; const p = r.filePaths[0];
    return S.allowedScanRoot(p, HOME) ? { path: p, name: p.replace(HOME, '~') } : { error: 'Dọn Dẹp không quét thư mục hệ thống. Hãy chọn thư mục cá nhân hoặc ổ ngoài.' };
  },
  /* Cập nhật */
  updateCheck: async () => checkUpdate(),
  updateGet: async (e) => {
    if (!found) throw new Error('Hãy kiểm tra bản mới trước'); const dir = file('update'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    await update.download(found, path.join(dir, found.file), (p) => { if (!e.sender.isDestroyed()) e.sender.send('progress', { fn: 'update', pct: p }); }); return true;
  },
  updateOpen: async () => { const p = found && path.join(file('update'), found.file); if (!p || !lstat(p)) return false; if (await shell.openPath(p)) return false; setTimeout(() => { quitting = true; app.quit(); }, 1200); return true; },
  /* Chung */
  openPrivacy: async () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles'),
  relaunch: async () => { app.relaunch(); quitting = true; app.quit(); },
  settings: async () => ({ menuText: cfg.menuText, alerts: cfg.alerts, dark: cfg.dark, welcomed: cfg.welcomed, autoUpdate: cfg.autoUpdate, lastCheck: cfg.lastCheck, careOff: cfg.careOff, fav: cfg.fav, snooze: cfg.snooze, login: app.getLoginItemSettings().openAtLogin, full: fullDisk(), version: app.getVersion(), ignored: ignore.length, update: found }),
  setSetting: async (e, k, v) => { v = !!v; if (k === 'login') app.setLoginItemSettings({ openAtLogin: v }); else if (['menuText', 'alerts', 'dark', 'welcomed', 'autoUpdate'].includes(k)) { cfg[k] = v; save('settings.json', cfg); theme(); tick(); } return api.settings(); },
  setCare: async (e, k, on) => { if (['junk', 'dupes', 'orphans', 'protect', 'speed', 'updates'].includes(k)) { cfg.careOff = cfg.careOff.filter((x) => x !== k); if (!on) cfg.careOff.push(k); save('settings.json', cfg); } return api.settings(); },
  setFav: async (e, k, on) => { k = String(k).slice(0, 20); cfg.fav = cfg.fav.filter((x) => x !== k); if (on) cfg.fav.push(k); save('settings.json', cfg); return api.settings(); },
  setSnooze: async (e, d) => { cfg.snooze = [1, 3, 7].includes(d) ? Date.now() + d * 864e5 : 0; save('settings.json', cfg); return api.settings(); },
  stats: async () => stats.full(),
  showMain: async () => { pop?.hide(); showMain(); },
  quit: async () => app.quit(),
};
function mapNode(n) { return { name: n.name, size: n.size, rest: n.rest || 0, path: n.path ? n.path.replace(HOME, '~') : null, kids: (n.kids || []).map((k, i) => ({ i, name: k.name, size: k.size, tone: k.tone, sys: k.sys, leaf: k.leaf, open: !!(k.kids && k.kids.length), can: !!(k.leaf && k.path && canTrash(k)) })) }; }
const canTrash = (k) => { try { S.check({ kind: 'file', ...k }, ctx); return true; } catch { return false; } };
async function checkUpdate() {
  if (DEV && process.env.DD_UPDATE) found = JSON.parse(process.env.DD_UPDATE);
  else { const i = await update.check(); found = update.newer(i.version, app.getVersion()) ? i : null; }
  cfg.lastCheck = Date.now(); save('settings.json', cfg); return { update: found, at: cfg.lastCheck };
}
async function autoCheck() {
  if (!cfg.autoUpdate || !cfg.welcomed || DEV || Date.now() - cfg.lastCheck < 864e5) return; const had = found?.version;
  try { await checkUpdate(); } catch { return; }
  if (found && found.version !== had) { const n = new Notification({ title: `Có Dọn Dẹp ${found.version}`, body: 'Mở Cài đặt để cập nhật.' }); n.on('click', () => goPage('set')); n.show(); win?.webContents.send('go', null); }
}
const prefs = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false };
const D = { DEV, MAC, HOME, APP_DIRS, ctx, run, register, pick, pub, add, clear, registry, toTrash, finish, fullDisk, ignorePaths, sizeOf, prefs, tell: (s, m) => { if (!s.isDestroyed()) s.send('progress', m); } };
require('./more')(api, D);
let removing = 0;
const trusted = (e) => e.senderFrame?.url.startsWith('file://' + encodeURI(path.join(__dirname, 'ui')));
for (const k of Object.keys(api)) if (typeof api[k] === 'function') ipcMain.handle(k, (e, ...a) => { if (!trusted(e)) throw new Error('từ chối'); const w = /Trash$|^careRun$|^uninstall$|^resetApp$|^cloudEvict$|^maintain$/.test(k); if (w) removing++; return Promise.resolve(api[k](e, ...a)).finally(() => { if (w) removing--; }); });

/* ---------- Cửa sổ ---------- */
const ground = () => (nativeTheme.shouldUseDarkColors ? '#1b1f27' : '#ffffff');
app.on('web-contents-created', (_, c) => { c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-navigate', (e) => e.preventDefault()); });
function showMain() {
  if (win) { win.show(); win.focus(); return; }
  win = new BrowserWindow({ width: 1180, height: 780, minWidth: 940, minHeight: 620, title: 'Dọn Dẹp', titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 20, y: 20 }, backgroundColor: ground(), show: false, webPreferences: prefs });
  win.loadFile(path.join(__dirname, 'ui/index.html')); win.once('ready-to-show', () => win.show());
  win.on('close', (e) => { if (!quitting && MAC) { e.preventDefault(); win.hide(); } }); win.on('closed', () => { win = null; });
}
function goPage(k) { showMain(); const f = () => win.webContents.send('go', k); win.webContents.isLoading() ? win.webContents.once('did-finish-load', f) : f(); }
function togglePop(_, b) {
  if (!pop) {
    pop = new BrowserWindow({ width: 320, height: 476, frame: false, resizable: false, movable: false, show: false, skipTaskbar: true, alwaysOnTop: true, fullscreenable: false, backgroundColor: ground(), webPreferences: prefs });
    pop.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true }); pop.loadFile(path.join(__dirname, 'ui/pop.html')); pop.on('blur', () => pop.hide());
  }
  if (pop.isVisible()) return pop.hide();
  const d = screen.getDisplayNearestPoint({ x: b.x, y: b.y }).workArea;
  pop.setPosition(Math.round(Math.min(Math.max(d.x + 8, b.x + b.width / 2 - 160), d.x + d.width - 328)), Math.round(b.y + b.height + 4)); pop.show();
}
const lastAlert = {};
function alert(key, title, body) { if (!cfg.alerts || Date.now() < cfg.snooze || Date.now() - (lastAlert[key] || 0) < 6 * 3600e3) return; lastAlert[key] = Date.now(); const n = new Notification({ title, body }); n.on('click', showMain); n.show(); }
let ticks = 0;
async function tick() {
  if (!tray) return; const s = await stats.light();
  if (MAC) tray.setTitle(cfg.menuText ? ` ${s.cpu}%` : '', { fontType: 'monospacedDigit' });
  tray.setToolTip(`Dọn Dẹp · CPU ${s.cpu}% · RAM ${Math.round(100 * s.mem.used / s.mem.total)}%`);
  if (s.disk.total && s.disk.free < 10e9) alert('disk', 'Ổ đĩa sắp đầy', `Chỉ còn ${(s.disk.free / 1e9).toFixed(1).replace('.', ',')} GB trống. Mở Dọn Dẹp để dọn.`);
  if (ticks++ % 12 === 0 && MAC && (await stats.sh('/usr/sbin/sysctl', ['-n', 'kern.memorystatus_vm_pressure_level'])).trim() === '4') alert('ram', 'Bộ nhớ đang quá tải', 'Hãy thoát bớt ứng dụng nặng.');
}
app.on('second-instance', () => showMain()); app.on('activate', () => showMain()); app.on('before-quit', (e) => {
  if (!quitting && (removing || jobs.size || D.busyMore())) {
    const a = dialog.showMessageBoxSync({ type: 'warning', buttons: ['Ở lại', 'Vẫn thoát'], defaultId: 0, cancelId: 0, message: removing ? 'Dọn Dẹp đang dọn dở' : 'Dọn Dẹp đang quét', detail: removing ? 'Thoát lúc này thì phần đã dọn vẫn nằm trong Thùng rác, phần còn lại giữ nguyên.' : 'Thoát lúc này sẽ mất kết quả đang quét. Chưa có gì bị xóa.' });
    if (a === 0) { e.preventDefault(); return; }
  }
  quitting = true;
}); app.on('window-all-closed', () => { if (!MAC) app.quit(); });
app.whenReady().then(() => {
  cfg = { ...cfg, ...load('settings.json', {}) }; ignore = load('ignore.json', []); history = load('history.json', []); if (!Array.isArray(ignore)) ignore = []; if (!Array.isArray(history)) history = []; theme();
  fs.rm(file('update'), { recursive: true, force: true }, () => {});
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(file|data|devtools):/.test(d.url) }));
  session.defaultSession.setPermissionRequestHandler((_, __, cb) => cb(false));
  app.setAboutPanelOptions({ applicationName: 'Dọn Dẹp', applicationVersion: app.getVersion(), copyright: 'clone app by Minhanh12o. Bản dùng cá nhân.' });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Dọn Dẹp', submenu: [{ role: 'about', label: 'Giới thiệu Dọn Dẹp' }, { label: 'Kiểm tra bản mới…', click: () => goPage('set') }, { type: 'separator' }, { label: 'Cài đặt…', accelerator: 'Cmd+,', click: () => goPage('set') }, { type: 'separator' }, { role: 'hide', label: 'Ẩn Dọn Dẹp' }, { role: 'hideOthers', label: 'Ẩn ứng dụng khác' }, { type: 'separator' }, { role: 'quit', label: 'Thoát Dọn Dẹp' }] },
    { label: 'Sửa', submenu: [{ role: 'copy', label: 'Sao chép' }, { role: 'paste', label: 'Dán' }, { role: 'selectAll', label: 'Chọn tất cả' }] },
    { label: 'Xem', submenu: [['care', 'Chăm sóc máy'], ['speed', 'Tăng tốc'], ['protect', 'Bảo vệ'], ['apps', 'Ứng dụng'], ['files', 'Tệp cá nhân'], ['map', 'Bản đồ ổ đĩa'], ['cloud', 'Đám mây'], ['tools', 'Công cụ'], ['hist', 'Lịch sử']].map(([k, label], i) => ({ label, accelerator: 'Cmd+' + (i + 1), click: () => goPage(k) })) },
    { label: 'Cửa sổ', submenu: [{ role: 'minimize', label: 'Thu nhỏ' }, { role: 'close', label: 'Đóng' }] }]));
  const img = nativeImage.createFromPath(path.join(__dirname, 'ui/trayTemplate.png')); img.setTemplateImage(true);
  try { tray = new Tray(img); tray.on('click', togglePop); tray.on('right-click', togglePop); setInterval(tick, 5000); tick(); } catch (e) { console.error(e); }
  if (!(MAC && app.getLoginItemSettings().wasOpenedAtLogin)) showMain();
  setTimeout(autoCheck, 20000); setInterval(autoCheck, 6 * 3600e3);
  if (DEV) global.__dd = { togglePop };
});
