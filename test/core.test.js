'use strict';
const test = require('node:test'), A = require('node:assert'), fs = require('fs'), path = require('path');
const make = require('./fixture'), scan = require('../src/core/scan'), S = require('../src/core/safety'), R = require('../src/core/remove'), st = require('../src/core/stats');
const fx = make('/tmp/gon-test'); const { home, apps } = fx; const ctx = { home, appDirs: [apps] };
let n = 0; const withId = (a) => a.map((x) => ({ ...x, id: ++n }));
const trash = async (i) => fs.renameSync(i.path, path.join(home, '.Trash', (++n) + '-' + path.basename(i.path)));
const it = (p, kind, cat) => { const s = fs.lstatSync(p); return { path: p, kind, cat, name: path.basename(p), id: ++n, ident: S.ident(s) }; };
const refuses = (i) => A.throws(() => S.check(i, ctx), S.Unsafe);
const H = (p) => path.join(home, p);

test('rác: đúng mục, bỏ qua macOS, app đang mở không tự chọn', () => {
  const r = scan.scanJunk({ home, fullDisk: true, running: [{ bid: 'com.google.Chrome', name: 'Google Chrome' }] }).items;
  const f = (n) => r.find((i) => i.name === n);
  A.ok(f('com.studio.Lumen').on); A.ok(!f('com.apple.Safari')); A.equal(f('Google').on, false); A.ok(f('Google').running);
  A.equal(f('.cache/huggingface').on, false); A.equal(f('Quill-3.dmg').on, false); A.ok(f('com.gone.helper.plist')); A.ok(!f('com.ok.plist'));
  A.ok(f('com.store.Paint / tmp')); A.ok(r.every((i) => i.path.startsWith(home)));
  for (const i of r) S.check(i, ctx); // mọi thứ quét ra đều qua được rào
  A.ok(scan.scanJunk({ home }).items.every((i) => !['mail', 'backups', 'sandbox'].includes(i.cat)));
});
test('rào an toàn: từ chối vùng cấm', () => {
  for (const c of ['caches', 'logs', 'dev', 'installers', 'agents', undefined, 'bịa']) { refuses(it(H('.ssh'), 'junk', c)); refuses(it(H('Library/Keychains'), 'junk', c)); refuses(it(home, 'junk', c)); refuses(it('/usr/bin', 'junk', c)); }
  refuses(it(H('Library/Caches'), 'junk', 'caches')); refuses(it(H('.cache'), 'junk', 'dev')); refuses(it(H('Library/Caches/com.apple.Safari'), 'junk', 'caches'));
  refuses(it(H('Downloads/anh.jpg'), 'junk', 'installers'));
  refuses(it(H('Library/Application Support/huge.bin'), 'file')); refuses(it(H('.ssh/id_ed25519'), 'file')); refuses(it(H('Documents'), 'file')); refuses(it(H('Pictures/Photos Library.photoslibrary/originals/a.jpg'), 'file')); refuses(it(H('Pictures/Photos Library.photoslibrary'), 'file'));
  refuses(it('/etc/hosts', 'file')); refuses(it(apps, 'app')); refuses(it(H('Library/Preferences'), 'leftover')); refuses(it(H('Library/Keychains/login.keychain-db'), 'leftover'));
  refuses({ ...it(H('Downloads/anh.jpg'), 'file'), path: home + '/Downloads/../.ssh/id_ed25519' });
  refuses(it(H('Downloads/lien-ket') + '/id_ed25519', 'file')); // qua symlink
  const x = it(H('Downloads/anh.jpg'), 'file'); delete x.ident; refuses(x);
  A.ok(!S.allowedScanRoot('/', home)); A.ok(!S.allowedScanRoot(H('Library'), home)); A.ok(!S.allowedScanRoot('/etc', home)); A.ok(S.allowedScanRoot(home, home)); A.ok(S.allowedScanRoot(H('Pictures'), home)); A.ok(!S.allowedScanRoot(H('Downloads/lien-ket'), home));
});
test('tệp lớn: bỏ Library, thư viện Ảnh, node_modules; gói dự án tính nguyên khối', () => {
  const r = scan.scanLarge({ home, roots: [home], min: 20e6 }).items.map((i) => i.name).sort();
  A.deepEqual(r, ['Du an.fcpbundle', 'ban-nhap.mov', 'ban-nhap.mov', 'phim-da-lat.mov']);
});
test('tệp đổi sau khi quét thì không xóa', async () => {
  const p = fx.w('Documents/sua.bin', 9000); const i = it(p, 'file'); fs.appendFileSync(p, 'x');
  const r = await R.trashMany([i], ctx, trash); A.equal(r.done.length, 0); A.ok(fs.existsSync(p));
});
test('tệp trùng: đúng nhóm, luôn giữ một bản', async () => {
  const g = scan.scanDupes({ home, roots: [home] }).groups.map(withId);
  A.equal(g.length, 2); const anh = g.find((x) => x[0].name.startsWith('anh')); A.equal(anh.length, 3); A.equal(anh[0].path, H('Pictures/Dalat/anh.jpg'));
  let r = await R.trashDupes(anh, g, ctx, trash); A.equal(r.done.length, 0); A.equal(r.failed.length, 3);
  fs.appendFileSync(anh[0].path, 'đã sửa'); // bản giữ lại bị sửa → không còn là bản giống
  r = await R.trashDupes(anh.slice(1), g, ctx, trash); A.equal(r.done.length, 0);
  const v = g.find((x) => x[0].name.startsWith('ban')); r = await R.trashDupes([v[1]], g, ctx, trash); A.equal(r.done.length, 1); A.ok(fs.existsSync(v[0].path));
});
test('gỡ app: không đụng app khác có mã gần giống', async () => {
  const r = scan.scanApps({ appDirs: [apps], selfId: 'x' }).apps; A.deepEqual(r.map((a) => a.name), ['Lumen', 'Lumen Pro', 'Paint', 'Quill']);
  const app = { ...r[0], id: ++n }; const l = withId(scan.findLeftovers({ home, app, others: r }).items); const names = l.map((x) => x.where + '/' + x.name);
  A.ok(names.includes('Preferences/com.studio.Lumen.plist')); A.ok(names.includes('Group Containers/ABCDE12345.com.studio.Lumen')); A.ok(!names.some((x) => /Lumen\.pro|Lumen2/.test(x)));
  A.equal(l.find((x) => x.name === 'Lumen' && x.where === 'Application Support').on, false);
  let k = await R.uninstall(app, l, ctx, async () => { throw new Error('EPERM'); }); A.equal(k.done.length, 0); A.ok(fs.existsSync(l[0].path));
  k = await R.uninstall(app, l.filter((x) => x.on), ctx, trash); A.equal(k.failed.length, 0); A.ok(!fs.existsSync(app.path)); A.ok(fs.existsSync(H('Library/Preferences/com.studio.Lumen.pro.plist')));
  A.ok(scan.findLeftovers({ home, app: r[1], others: [...r, { ...r[1], path: '/khác' }] }).shared);
});
test('đọc số liệu macOS', () => {
  A.equal(st.parseVmStat('Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages wired down:   100.\nPages purgeable:  10.\nAnonymous pages:  200.\nPages occupied by compressor:  50.\n'), 340 * 16384);
  A.deepEqual(st.parseBatt("Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t83%; discharging; 5:12 remaining present: true"), { pct: 83, ac: false, charging: false, left: '5:12' });
  A.ok(st.parseBatt("Now drawing from 'AC Power'\n -InternalBattery-0\t70%; charging; 1:00 remaining").charging); A.equal(st.parseBatt("Now drawing from 'AC Power'\n"), null);
  A.deepEqual(st.parseIoreg('"CycleCount" = 12\n"DesignCapacity" = 6000\n"AppleRawMaxCapacity" = 5700\n"MaxCapacity" = 100'), { cycles: 12, health: 95 });
  A.deepEqual(st.parseNet('Name Mtu Network Address Ipkts Ierrs Ibytes Opkts Oerrs Obytes Coll\nen0 1500 <Link#11> aa:bb 10 0 1000 5 0 500 0\nen0 1500 192.168.1 192.168.1.4 10 - 1000 5 - 500 -\nlo0 16384 <Link#1> 1 0 9 1 0 9 0'), { rx: 1000, tx: 500 });
  A.deepEqual(st.parsePs('%CPU RSS COMM\n 12.5 2048 Google Chrome Helper\n')[0], { cpu: 12.5, mem: 2097152, name: 'Google Chrome Helper' });
  A.deepEqual(st.parseLsapp(' 1) "Finder" ASN:0x0:\n    bundleID="com.apple.finder"\n 2) "Google Chrome" ASN\n    bundleID="com.google.Chrome"\n').map((x) => x.bid), ['com.apple.finder', 'com.google.Chrome']);
});
