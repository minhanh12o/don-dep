'use strict';
const { app, BrowserWindow, Tray, Menu, ipcMain, shell, dialog, nativeImage, Notification, screen, session, nativeTheme } = require('electron');
const path = require('path'), fs = require('fs'), os = require('os');
const { Worker } = require('worker_threads');
const S = require('./core/safety'), R = require('./core/remove'), stats = require('./core/stats'), { sizeOf } = require('./core/fsx');

const DEV = !app.isPackaged && process.env.DD_HOME; // chỉ dùng khi chạy thử với thư mục giả
const HOME = DEV || os.homedir();
const APP_DIRS = DEV ? [process.env.DD_APPS] : ['/Applications', path.join(HOME, 'Applications')];
const ctx = { home: HOME, appDirs: APP_DIRS };
const MAC = process.platform === 'darwin';
let win, pop, tray, quitting = false, seq = 0;
const registry = new Map(); let groups = [];
const jobs = new Map();

// Dọn Dẹp không dùng mạng: tắt các dịch vụ nền của Chromium và chặn mọi yêu cầu ra ngoài
for (const f of ['disable-background-networking', 'disable-component-update', 'disable-domain-reliability', 'no-pings']) app.commandLine.appendSwitch(f);
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
if (!app.requestSingleInstanceLock()) app.quit();

/* ---------- Cài đặt ---------- */
const cfgFile = () => path.join(app.getPath('userData'), 'settings.json');
let cfg = { menuText: true, alerts: true, dark: false, welcomed: false };
const theme = () => { nativeTheme.themeSource = cfg.dark ? 'system' : 'light'; }; // mặc định luôn sáng
const loadCfg = () => { try { cfg = { ...cfg, ...JSON.parse(fs.readFileSync(cfgFile(), 'utf8')) }; } catch {} };
const saveCfg = () => { try { fs.writeFileSync(cfgFile(), JSON.stringify(cfg)); } catch {} };

const fullDisk = () => { if (DEV) return true; try { fs.closeSync(fs.openSync('/Library/Application Support/com.apple.TCC/TCC.db', 'r')); return true; } catch { return false; } };

/* ---------- Chạy quét ở luồng riêng ---------- */
function run(fn, args, sender) {
  if (jobs.has(fn)) jobs.get(fn).cancel();
  return new Promise((resolve, reject) => {
    const w = new Worker(path.join(__dirname, 'core/worker.js'), { workerData: { fn, args } });
    const end = (f, v) => { if (jobs.get(fn)?.w === w) jobs.delete(fn); w.terminate(); f(v); };
    jobs.set(fn, { w, cancel: () => end(resolve, null) });
    w.on('message', (m) => { if (m.progress) { if (!sender.isDestroyed()) sender.send('progress', { fn, text: m.progress.replace(HOME, '~') }); } else if (m.error) end(reject, new Error(m.error)); else end(resolve, m.result); });
    w.on('error', (e) => end(reject, e));
  });
}
function register(items, scope) {
  for (const [k, v] of registry) if (v.scope === scope) registry.delete(k);
  return items.map((i) => { const it = { ...i, id: ++seq, scope }; registry.set(it.id, it); return it; });
}
const pub = ({ ident, ...i }) => ({ ...i, dir: path.dirname(i.path).replace(HOME, '~') });
const pick = (ids, scope) => (Array.isArray(ids) ? ids : []).map((id) => registry.get(id)).filter((i) => i && i.scope === scope);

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
function finish(r) {
  r.done.forEach((i) => registry.delete(i.id));
  return { done: r.done.map((i) => i.id), bytes: r.done.reduce((a, i) => a + (i.size || 0), 0), failed: r.failed };
}

const api = {
  overview: async () => ({ disk: stats.disk(HOME), full: fullDisk(), trash: fullDisk() ? sizeOf(path.join(HOME, '.Trash')) : null, name: os.hostname().replace(/\.local$/, '') }),
  junk: async (e) => {
    const r = await run('scanJunk', { home: HOME, running: await stats.runningApps(), fullDisk: fullDisk() }, e.sender); if (!r) return null;
    return { cats: r.cats, items: register(r.items, 'junk').map(pub), full: fullDisk() };
  },
  junkTrash: async (e, ids) => finish(await R.trashMany(pick(ids, 'junk'), ctx, toTrash)),
  large: async (e, o = {}) => {
    const roots = roots_(o.root); const r = await run('scanLarge', { home: HOME, roots, min: Math.max(1e6, +o.min || 1e8) }, e.sender); if (!r) return null;
    await stats.addLastUsed(r.items); return { items: register(r.items, 'large').map(pub) };
  },
  largeTrash: async (e, ids) => finish(await R.trashMany(pick(ids, 'large'), ctx, toTrash)),
  dupes: async (e, o = {}) => {
    const r = await run('scanDupes', { home: HOME, roots: roots_(o.root), min: 1e6 }, e.sender); if (!r) return null;
    const flat = register(r.groups.flatMap((g, i) => g.map((f) => ({ ...f, g: i }))), 'dupes');
    groups = r.groups.map(() => []); flat.forEach((f) => groups[f.g].push(f));
    return { groups: groups.map((g) => g.map(pub)) };
  },
  dupesTrash: async (e, ids) => finish(await R.trashDupes(pick(ids, 'dupes'), groups, ctx, toTrash)),
  apps: async (e) => {
    const r = await run('scanApps', { appDirs: APP_DIRS, running: await stats.runningApps(), selfId: 'vn.dondep.mac' }, e.sender); if (!r) return null;
    return { apps: register(r.apps, 'apps').map(pub) };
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
    return finish(await R.uninstall(a, pick(ids, 'left'), ctx, toTrash));
  },
  emptyTrash: async () => {
    if (DEV) { for (const n of fs.readdirSync(path.join(HOME, '.Trash'))) fs.rmSync(path.join(HOME, '.Trash', n), { recursive: true }); return { ok: true }; }
    const out = await stats.sh('/usr/bin/osascript', ['-e', 'tell application "Finder"', '-e', 'if (count of items of trash) > 0 then empty trash', '-e', 'return "ok"', '-e', 'end tell'], 600000);
    return { ok: /ok/.test(out) };
  },
  cancel: async (e, fn) => { jobs.get(fn)?.cancel(); },
  reveal: async (e, id) => { const i = registry.get(id); if (i) shell.showItemInFolder(i.path); },
  pickFolder: async () => {
    const r = await dialog.showOpenDialog(win, { properties: ['openDirectory'], defaultPath: HOME, buttonLabel: 'Quét thư mục này' });
    if (r.canceled) return null; const p = r.filePaths[0];
    return S.allowedScanRoot(p, HOME) ? { path: p, name: p.replace(HOME, '~') } : { error: 'Dọn Dẹp không quét thư mục hệ thống. Hãy chọn thư mục cá nhân hoặc ổ ngoài.' };
  },
  openPrivacy: async () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_AllFiles'),
  relaunch: async () => { app.relaunch(); quitting = true; app.quit(); },
  settings: async () => ({ ...cfg, login: app.getLoginItemSettings().openAtLogin, full: fullDisk(), version: app.getVersion() }),
  setSetting: async (e, k, v) => { v = !!v; if (k === 'login') app.setLoginItemSettings({ openAtLogin: v }); else if (k in cfg) { cfg[k] = v; saveCfg(); theme(); tick(); } return api.settings(); },
  stats: async () => stats.full(),
  showMain: async () => { pop?.hide(); showMain(); },
  quit: async () => { quitting = true; app.quit(); },
};
function roots_(root) {
  if (root) { if (!S.allowedScanRoot(root, HOME)) throw new Error('Thư mục không được phép'); return [root]; }
  return [HOME];
}
const trusted = (e) => e.senderFrame?.url.startsWith('file://' + encodeURI(path.join(__dirname, 'ui')));
for (const k of Object.keys(api)) ipcMain.handle(k, (e, ...a) => { if (!trusted(e)) throw new Error('từ chối'); return api[k](e, ...a); });

/* ---------- Cửa sổ ---------- */
const prefs = { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false };
app.on('web-contents-created', (_, c) => { c.setWindowOpenHandler(() => ({ action: 'deny' })); c.on('will-navigate', (e) => e.preventDefault()); });
function showMain() {
  if (win) { win.show(); win.focus(); return; }
  win = new BrowserWindow({ width: 1080, height: 720, minWidth: 900, minHeight: 600, title: 'Dọn Dẹp', titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 20, y: 20 }, backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1f26' : '#ffffff', show: false, webPreferences: prefs });
  win.loadFile(path.join(__dirname, 'ui/index.html'));
  win.once('ready-to-show', () => win.show());
  win.on('close', (e) => { if (!quitting && MAC) { e.preventDefault(); win.hide(); } });
  win.on('closed', () => { win = null; });
}
function goPage(k) { showMain(); const f = () => win.webContents.send('go', k); win.webContents.isLoading() ? win.webContents.once('did-finish-load', f) : f(); }
function togglePop(_, b) {
  if (!pop) {
    pop = new BrowserWindow({ width: 320, height: 476, frame: false, resizable: false, movable: false, show: false, skipTaskbar: true, alwaysOnTop: true, fullscreenable: false, backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1f26' : '#ffffff', webPreferences: prefs });
    pop.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true, skipTransformProcessType: true });
    pop.loadFile(path.join(__dirname, 'ui/pop.html')); pop.on('blur', () => pop.hide());
  }
  if (pop.isVisible()) return pop.hide();
  const d = screen.getDisplayNearestPoint({ x: b.x, y: b.y }).workArea;
  pop.setPosition(Math.round(Math.min(Math.max(d.x + 8, b.x + b.width / 2 - 160), d.x + d.width - 328)), Math.round(b.y + b.height + 4));
  pop.show();
}
const lastAlert = {};
function alert(key, title, body) {
  if (!cfg.alerts || Date.now() - (lastAlert[key] || 0) < 6 * 3600e3) return; lastAlert[key] = Date.now();
  const n = new Notification({ title, body }); n.on('click', showMain); n.show();
}
let ticks = 0;
async function tick() {
  if (!tray) return; const s = await stats.light();
  if (MAC) tray.setTitle(cfg.menuText ? ` ${s.cpu}%` : '', { fontType: 'monospacedDigit' });
  tray.setToolTip(`Dọn Dẹp · CPU ${s.cpu}% · RAM ${Math.round(100 * s.mem.used / s.mem.total)}%`);
  if (s.disk.total && s.disk.free < 10e9) alert('disk', 'Ổ đĩa sắp đầy', `Chỉ còn ${(s.disk.free / 1e9).toFixed(1).replace('.', ',')} GB trống. Mở Dọn Dẹp để dọn.`);
  if (ticks++ % 12 === 0 && MAC && (await stats.sh('/usr/sbin/sysctl', ['-n', 'kern.memorystatus_vm_pressure_level'])).trim() === '4') alert('ram', 'Bộ nhớ đang quá tải', 'Hãy thoát bớt ứng dụng nặng.');
}

app.on('second-instance', () => showMain());
app.on('activate', () => showMain());
app.on('before-quit', () => { quitting = true; });
app.on('window-all-closed', () => { if (!MAC) app.quit(); });
app.whenReady().then(() => {
  loadCfg(); theme();
  app.setAboutPanelOptions({ applicationName: 'Dọn Dẹp', applicationVersion: app.getVersion(), copyright: 'clone app by Minhanh12o. Bản dùng cá nhân. Không kết nối mạng, không thu thập dữ liệu.' });
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(file|data|devtools):/.test(d.url) }));
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'Dọn Dẹp', submenu: [{ role: 'about', label: 'Giới thiệu Dọn Dẹp' }, { type: 'separator' }, { label: 'Cài đặt…', accelerator: 'Cmd+,', click: () => goPage('set') }, { type: 'separator' }, { role: 'hide', label: 'Ẩn Dọn Dẹp' }, { role: 'hideOthers', label: 'Ẩn ứng dụng khác' }, { type: 'separator' }, { role: 'quit', label: 'Thoát Dọn Dẹp' }] },
    { label: 'Sửa', submenu: [{ role: 'copy', label: 'Sao chép' }, { role: 'paste', label: 'Dán' }, { role: 'selectAll', label: 'Chọn tất cả' }] },
    { label: 'Xem', submenu: [['home', 'Tổng quan'], ['junk', 'Dọn rác'], ['apps', 'Gỡ ứng dụng'], ['large', 'Tệp lớn và cũ'], ['dupes', 'Tệp trùng']].map(([k, label], i) => ({ label, accelerator: 'Cmd+' + (i + 1), click: () => goPage(k) })) },
    { label: 'Cửa sổ', submenu: [{ role: 'minimize', label: 'Thu nhỏ' }, { role: 'close', label: 'Đóng' }] }]));
  const img = nativeImage.createFromPath(path.join(__dirname, 'ui/trayTemplate.png')); img.setTemplateImage(true);
  try { tray = new Tray(img); tray.on('click', togglePop); tray.on('right-click', togglePop); setInterval(tick, 5000); tick(); } catch (e) { console.error(e); }
  if (!(MAC && app.getLoginItemSettings().wasOpenedAtLogin)) showMain();
  if (DEV) global.__dd = { togglePop };
});
