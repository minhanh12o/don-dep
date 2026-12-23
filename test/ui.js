const { _electron } = require('playwright-core'), path = require('path'), fs = require('fs'), A = require('assert');
const fx = require('./fixture')('/tmp/gon-ui'); const H = (p) => path.join(fx.home, p), X = fs.existsSync;
fx.w('Library/Application Support/com.oldco.Painter/data', 6e6); fx.w('Library/Preferences/com.oldco.Painter.plist', 5000); const t = Date.now() / 1000 - 90 * 86400; for (const p of ['Library/Application Support/com.oldco.Painter', 'Library/Preferences/com.oldco.Painter.plist']) fs.utimesSync(H(p), t, t);
fx.w('Downloads/bao-gia.pdf', 2.4e6, 'bg'); fx.w('Downloads/bao-gia (1).pdf', 2.4e6, 'bg');
(async () => {
  fs.rmSync('/tmp/gon-ud', { recursive: true, force: true }); const errs = [];
  const app = await _electron.launch({ args: ['--no-sandbox', '--disable-gpu', '.', '--user-data-dir=/tmp/gon-ud'], cwd: path.join(__dirname, '..'), env: { ...process.env, DD_HOME: fx.home, DD_APPS: fx.apps, DD_FULL: '0', DD_UPDATE: JSON.stringify({ version: '3.2.0', file: 'Don-Dep.dmg', sha256: 'a'.repeat(64), size: 1e8, notes: ['Tìm ảnh giống nhau', 'Sửa lỗi nhỏ'] }) } });
  const w = await app.firstWindow(); w.setDefaultTimeout(6000); w.on('pageerror', (e) => { errs.push(e.message); console.log('LOI', e.stack.slice(0, 300)); }); w.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const shot = async (n) => { await w.waitForTimeout(250); await w.screenshot({ path: `/tmp/s-${n}.png` }); }, nav = (t) => w.click(`nav button:has-text("${t}")`);
  try {
    await w.waitForSelector('text=Bắt đầu'); await shot('welcome'); await w.click('text=Bắt đầu'); await w.waitForSelector('text=Quét máy'); await shot('start');
    await w.click('text=Quét máy'); await w.waitForSelector('.banner'); await shot('care'); A.equal(await w.locator('.foot .pri').isEnabled(), true);
    await w.click('[aria-label="Xem Cache ứng dụng"]'); await shot('detail'); await w.click('[aria-label="Bỏ qua mãi: pip"]'); await w.click('text=Quay lại kết quả'); await w.click('[aria-label="Tệp tải về bị trùng"]');
    await w.click('.foot .pri'); await w.waitForSelector('.dlg'); await shot('confirm'); await w.keyboard.press('Escape'); A(X(H('Library/Caches/com.notes.Quill')));
    await w.click('.foot .pri'); await w.click('.dlg .pri'); await w.waitForSelector('.banner.ok'); await shot('done');
    A(!X(H('Library/Caches/com.notes.Quill'))); A(X(H('Library/Caches/pip')), 'mục bỏ qua phải còn'); A(X(H('Library/Caches/com.apple.Safari'))); A(X(H('.cache/huggingface'))); A(X(H('Downloads/Quill-3.dmg'))); A.equal([X(H('Downloads/bao-gia.pdf')), X(H('Downloads/bao-gia (1).pdf'))].filter(Boolean).length, 1);
    await nav('Gỡ ứng dụng'); await w.click('[aria-label="Chọn Lumen"]'); await w.waitForSelector('.panel .pri:enabled'); await shot('apps'); await w.click('.panel .pri'); await w.click('.dlg .pri'); await w.waitForSelector('.note.ok');
    A(!X(path.join(fx.apps, 'Lumen.app'))); A(X(path.join(fx.apps, 'Lumen Pro.app'))); A(X(H('Library/Application Support/com.studio.Lumen')), 'dữ liệu làm việc phải còn'); A(!X(H('Library/Preferences/com.studio.Lumen.plist')));
    await w.click('text=Sót lại sau khi gỡ'); await w.waitForSelector('[aria-label="Painter"]'); await w.click('.box .link'); await shot('orphans');
    await nav('Tệp lớn'); await w.click('main .pri'); await w.waitForSelector('select'); await w.selectOption('[aria-label="Dung lượng"]', '50000000'); await w.waitForSelector('.r'); await shot('large'); await w.click('text=Tệp trùng'); await w.click('main .pri'); await w.waitForSelector('text=Chọn các bản thừa'); await w.click('text=Chọn các bản thừa'); await shot('dupes');
    await nav('Bản đồ'); await w.click('main .pri'); await w.waitForSelector('#map button'); await shot('map'); await w.click('#map button >> nth=0'); await w.waitForTimeout(300); await shot('map2');
    await nav('Tăng tốc'); await w.waitForSelector('[aria-label="Thoát Dựng phim"]'); await shot('speed'); await w.click('[aria-label="Thoát Dựng phim"]'); await w.click('.dlg .pri'); await w.waitForSelector('text=Đã thoát Dựng phim'); await w.click('[aria-label="Thoát Trình duyệt"]'); await w.click('.dlg .pri'); await w.waitForSelector('text=chưa thoát'); await shot('force'); await w.keyboard.press('Escape'); A.equal(await w.locator('[aria-label="Thoát node"]').count(), 0);
    await w.click('.seg >> text=Bảo trì'); await w.click('text=Xả DNS'); await w.waitForSelector('text=Đã xong'); await w.click('text=Xóa bản chụp >> nth=-1'); await w.waitForSelector('.dlg'); await w.keyboard.press('Escape'); await shot('maint'); await w.click('.seg >> text=Mở cùng máy'); await w.waitForSelector('.sw'); await w.click('.sw >> nth=0'); await w.waitForTimeout(300); await w.click('text=Đọc danh sách >> nth=-1'); await shot('startup');
    await nav('Lịch sử'); await w.waitForSelector('text=Xem gồm những gì'); await shot('hist'); await w.click('text=Xem gồm những gì >> nth=-1'); await w.waitForSelector('.dlg .r'); await shot('histitems'); await w.keyboard.press('Escape');
    await nav('Cài đặt'); await w.click('text=Kiểm tra bản mới'); await w.waitForSelector('text=Tải bản 3.2.0'); await shot('set');
    const bad = await w.evaluate(async () => [await dd.careRun(['/etc/hosts', 9e9, null]), await dd.mapTrash([99]), await dd.startupSet(1, false), await dd.quitApp(1, true), await dd.maintain('rm -rf /'), await dd.maintain('constructor')]); A.equal(bad[3].ok || bad[4].ok || bad[5].ok, false); A.equal(bad[0].done.length, 0); A.equal(bad[1], null); A.equal(bad[2].ok, false);
    await w.evaluate(() => dd.setSetting('dark', true)); await w.emulateMedia({ colorScheme: 'dark' }); await nav('Dọn nhanh'); await shot('dark');
    await app.evaluate(() => global.__dd.togglePop(null, { x: 700, y: 0, width: 40, height: 22 })); await w.waitForTimeout(1500); const p = app.windows().find((x) => x.url().includes('pop')); if (p) await p.screenshot({ path: '/tmp/s-pop.png' });
    console.log('KQ', errs.length ? errs : 'OK');
  } catch (e) { await w.screenshot({ path: '/tmp/s-FAIL.png' }); console.log('FAIL', e.message.slice(0, 700), errs); }
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
})();
