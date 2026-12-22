'use strict';
const test = require('node:test'), A = require('node:assert'), fs = require('fs'), path = require('path'), http = require('https'), crypto = require('crypto');
const make = require('./fixture'), scan = require('../src/core/scan'), S = require('../src/core/safety'), R = require('../src/core/remove'), U = require('../src/core/update');
const { home, apps, w } = make('/tmp/gon-v3'); const H = (p) => path.join(home, p); const ctx = { home, appDirs: [apps] };
const old = (p) => { const t = Date.now() / 1000 - 90 * 86400; fs.utimesSync(H(p), t, t); };
w('Library/Application Support/com.oldco.Painter/data', 5e6); old('Library/Application Support/com.oldco.Painter');
w('Library/Preferences/com.oldco.Painter.plist', 5000); old('Library/Preferences/com.oldco.Painter.plist');
w('Library/Caches/com.fresh.Tool/x', 5e6); // mới dùng hôm nay
w('Library/Application Support/com.studio.Unknown/x', 5e6); old('Library/Application Support/com.studio.Unknown'); // cùng hãng với Lumen
w('Library/Application Support/com.apple.sharedfilelist/x', 5e6); old('Library/Application Support/com.apple.sharedfilelist');
w('Library/Application Support/My.Notes.v2/x', 5e6); old('Library/Application Support/My.Notes.v2');
w('Library/Containers/com.lost.Box/x', 5e6); old('Library/Containers/com.lost.Box');
w('Downloads/bao-gia.pdf', 4e5, 'bg'); w('Downloads/bao-gia (1).pdf', 4e5, 'bg');
const base = { home, appDirs: [apps] };

test('dữ liệu sót: chỉ nhận mục chắc chắn không còn chủ', () => {
  let g = scan.scanOrphans(base).groups; A.deepEqual(g.map((x) => x.bid), ['com.oldco.Painter']); A.equal(g[0].items.length, 2); A.ok(g[0].items.every((i) => !i.on));
  g[0].items.forEach((i) => S.check(i, ctx));
  A.deepEqual(scan.scanOrphans({ ...base, fullDisk: true }).groups.map((x) => x.bid).sort(), ['com.lost.Box', 'com.oldco.Painter']);
  A.equal(scan.scanOrphans({ ...base, extraIds: ['com.oldco.Other'] }).groups.length, 0); // app cùng hãng đang chạy
  A.equal(scan.scanOrphans({ ...base, ignore: [H('Library/Application Support/com.oldco.Painter'), H('Library/Preferences/com.oldco.Painter.plist')] }).groups.length, 0);
});
test('mã app nằm lồng bên trong vẫn được tính là đã cài', () => {
  const p = path.join(apps, 'Lumen.app/Contents/Library/LoginItems/Aid.app/Contents'); fs.mkdirSync(p, { recursive: true }); fs.writeFileSync(p + '/Info.plist', require('plist').build({ CFBundleIdentifier: 'com.oldco.Painter' }));
  A.equal(scan.scanOrphans(base).groups.length, 0); fs.rmSync(path.join(apps, 'Lumen.app/Contents/Library'), { recursive: true });
});
test('dọn nhanh: chỉ cache và nhật ký được chọn sẵn; bỏ qua có tác dụng', () => {
  const r = scan.scanCare({ ...base, fullDisk: true }); const by = (id) => r.groups.find((g) => g.id === id);
  for (const g of r.groups) for (const i of g.items) { if (i.on) A.equal(g.level, 'safe'); S.check(i, ctx); }
  A.ok(by('caches').items.some((i) => i.on)); A.ok(by('caches').items.some((i) => i.cat === 'sandbox')); A.equal(by('dupes').items.filter((i) => i.keep).length, 1); A.equal(by('dupes').items.length, 2);
  const r2 = scan.scanCare({ ...base, ignore: [H('Library/Caches/pip'), H('Downloads')] }); A.ok(!r2.groups.some((g) => g.items.some((i) => i.path.startsWith(H('Library/Caches/pip')) || i.path.startsWith(H('Downloads')))));
});
test('gỡ app: dữ liệu làm việc không chọn sẵn', () => {
  const a = scan.scanApps({ appDirs: [apps] }).apps; const l = scan.findLeftovers({ home, app: a[0], others: a }).items;
  A.ok(l.some((i) => i.work)); A.ok(l.filter((i) => i.work).every((i) => !i.on)); A.ok(l.some((i) => i.on));
});
test('bản đồ: tổng khớp, gói là một khối', () => {
  const t = scan.scanMap({ tops: [{ name: 'Phim', paths: [H('Movies')] }, { name: 'TL', paths: [H('Documents'), H('Desktop')] }] }).tops;
  A.ok(Math.abs(t[0].size - 125e6) < 1e6); A.ok(t[0].kids.find((k) => k.name === 'Du an.fcpbundle').leaf); A.equal(Math.round(t[0].kids.reduce((a, k) => a + k.size, t[0].rest)), Math.round(t[0].size));
  A.equal(scan.scanMap({ tops: [{ name: 'x', paths: [H('Movies')] }], skip: [H('Movies/phim-da-lat.mov')] }).tops[0].kids.some((k) => /phim/.test(k.name)), false);
});
test('mục mở cùng máy: nhận ra mục hỏng', () => { const a = scan.listAgents(H('Library/LaunchAgents')); A.equal(a.length, 2); A.deepEqual(a.map((x) => x.broken).sort(), [false, true]); });
test('cập nhật: so phiên bản và từ chối dữ liệu lạ', () => {
  A.ok(U.newer('3.1', '3.0.9')); A.ok(U.newer('3.0.10', '3.0.9')); A.ok(!U.newer('3.0', '3.0.0')); A.ok(!U.newer('2.9', '3.0')); A.ok(!U.newer('abc', '1.0'));
  const ok = { version: '3.1.0', file: 'Don-Dep.dmg', sha256: 'a'.repeat(64), size: 9, notes: ['x'] }; A.equal(U.parse(JSON.stringify(ok)).version, '3.1.0');
  for (const bad of [{ file: '../x.dmg' }, { file: 'https://la.com/x.dmg' }, { file: 'x.sh' }, { sha256: 'zz' }, { size: 0 }, { version: '3' + 'a' }]) A.throws(() => U.parse(JSON.stringify({ ...ok, ...bad })));
});
test('cập nhật: tệp sai mã bị xóa', async () => {
  const { execFileSync } = require('child_process'); const d = '/tmp/gon-up'; fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d);
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', d + '/k', '-out', d + '/c', '-days', '2', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'], { stdio: 'ignore' });
  const body = crypto.randomBytes(3e5), sha = crypto.createHash('sha256').update(body).digest('hex'); http.globalAgent.options.ca = fs.readFileSync(d + '/c');
  const s = http.createServer({ key: fs.readFileSync(d + '/k'), cert: fs.readFileSync(d + '/c') }, (q, r) => (q.url === '/A.dmg' ? r.end(body) : (r.statusCode = 404, r.end()))); await new Promise((r) => s.listen(0, r)); const b = `https://localhost:${s.address().port}/`;
  await U.download({ file: 'A.dmg', size: body.length, sha256: sha }, d + '/ok.dmg', () => {}, b); A.ok(fs.readFileSync(d + '/ok.dmg').equals(body));
  await A.rejects(U.download({ file: 'A.dmg', size: body.length, sha256: 'b'.repeat(64) }, d + '/sai.dmg', () => {}, b), /không khớp/); A.ok(!fs.existsSync(d + '/sai.dmg'));
  await A.rejects(U.download({ file: 'A.dmg', size: 1000, sha256: sha }, d + '/to.dmg', () => {}, b), /không khớp/); A.ok(!fs.existsSync(d + '/to.dmg'));
  await A.rejects(U.check(b), /Chưa có/); s.closeAllConnections(); s.close();
});
