// Nhánh phụ: có quyền toàn ổ đĩa, tắt hết phần quét, lau màn hình
const { _electron } = require('playwright-core'), path = require('path'), fs = require('fs'), A = require('assert'); const fx = require('./fixture')('/tmp/gon-ui2');
(async () => {
  fs.rmSync('/tmp/gon-ud2', { recursive: true, force: true }); const errs = [];
  const app = await _electron.launch({ args: ['--no-sandbox', '--disable-gpu', '.', '--user-data-dir=/tmp/gon-ud2'], cwd: path.join(__dirname, '..'), env: { ...process.env, DD_HOME: fx.home, DD_APPS: fx.apps, DD_FULL: '1' } });
  const w = await app.firstWindow(); w.setDefaultTimeout(6000); w.on('pageerror', (e) => errs.push(e.message)); const nav = (t) => w.click(`nav button:has-text("${t}")`);
  try {
    await w.click('text=Bắt đầu'); await nav('Bảo vệ'); await w.click('.seg >> text=Quyền ứng dụng'); await w.waitForSelector('text=Trợ năng'); A.equal(await w.locator('text=Đã từ chối').count(), 1); await w.screenshot({ path: '/tmp/s2-perms.png' });
    await w.selectOption('[aria-label="Cách xem"]', 'app'); await w.waitForSelector('text=Camera, Micro (đã từ chối)');
    await nav('Cài đặt'); for (const t of ['Rác, nhật ký và bộ cài', 'Tệp tải về bị trùng', 'Dữ liệu của ứng dụng đã gỡ', 'Ứng dụng làm chậm máy', 'Các lớp bảo vệ của macOS']) { await w.click(`[aria-label="Quét: ${t}"]`); await w.waitForTimeout(150); }
    await nav('Chăm sóc'); await w.waitForSelector('text=Mọi phần kiểm tra đang tắt'); await nav('Cài đặt'); await w.click('[aria-label="Quét: Bản mới của ứng dụng"]'); await nav('Chăm sóc'); await w.click('text=Quét máy'); await w.waitForSelector('text=1 bản mới'); await w.screenshot({ path: '/tmp/s2-care.png' }); A.equal(await w.locator('text=Đã tắt').count(), 2);
    await nav('Công cụ'); await w.click('[aria-label="Mở Lau màn hình"]'); const [b] = await Promise.all([app.waitForEvent('window'), w.click('.dlg .pri')]); await b.waitForSelector('#x'); await b.waitForTimeout(1500); await b.screenshot({ path: '/tmp/s2-wipe.png' });
    const c = await b.locator('#x').boundingBox(); await b.mouse.move(c.x + 20, c.y + 10); await b.mouse.down(); await new Promise((r) => setTimeout(r, 1400)); A(b.isClosed(), 'giữ 1 giây phải thoát'); A(!w.isClosed());
    console.log('KQ2', errs.length ? errs : 'OK');
  } catch (e) { await w.screenshot({ path: '/tmp/s2-FAIL.png' }); console.log('FAIL', e.message.slice(0, 500), errs); }
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
})();
