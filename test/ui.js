const { _electron } = require('playwright-core'), path = require('path'), fs = require('fs'), A = require('assert');
const fx = require('./fixture')('/tmp/gon-ui'); const H = (p) => path.join(fx.home, p), X = fs.existsSync;
fx.w('Library/Application Support/com.oldco.Painter/data', 6e6); fx.w('Library/Preferences/com.oldco.Painter.plist', 5000); const t = Date.now() / 1000 - 90 * 86400; for (const p of ['Library/Application Support/com.oldco.Painter', 'Library/Preferences/com.oldco.Painter.plist']) fs.utimesSync(H(p), t, t);
fx.w('Downloads/bao-gia.pdf', 2.4e6, 'bg'); fx.w('Downloads/bao-gia (1).pdf', 2.4e6, 'bg');
const hx = 'ab'.repeat(32); fx.w('.ollama/models/blobs/sha256-' + hx, 3e6); fs.mkdirSync(H('.ollama/models/manifests/registry.ollama.ai/library/gemma'), { recursive: true }); fs.writeFileSync(H('.ollama/models/manifests/registry.ollama.ai/library/gemma/2b'), JSON.stringify({ layers: [{ digest: 'sha256:' + hx }] }));
for (const f of ['History', 'Network/Cookies', 'Login Data', 'Bookmarks']) fx.w('Library/Application Support/Google/Chrome/Default/' + f, 4e5); fx.w('Library/CloudStorage/GoogleDrive-anh@vidu.vn/My Drive/phim.mov', 8e6);
require('child_process').execFileSync('python3', ['-c', `
import sys
from PIL import Image, ImageFilter, ImageDraw
import random
d=sys.argv[1]
def pic(seed):
    r=random.Random(seed); im=Image.new('RGB',(900,600),(r.randint(90,200),r.randint(120,200),r.randint(120,220))); g=ImageDraw.Draw(im)
    for _ in range(40):
        x,y,z=r.randint(0,900),r.randint(0,600),r.randint(30,220); g.ellipse([x-z,y-z,x+z,y+z],fill=tuple(r.randint(0,255) for _ in range(3)))
    return im
import os
os.makedirs(d+'/Pictures/Chup',exist_ok=True)
a=pic(1); a.save(d+'/Pictures/Chup/ho-1.png',compress_level=0); a.filter(ImageFilter.GaussianBlur(5)).save(d+'/Pictures/Chup/ho-2.png',compress_level=0); pic(2).save(d+'/Pictures/Chup/nui.png',compress_level=0)
`, fx.home]);
(async () => {
  fs.rmSync('/tmp/gon-ud', { recursive: true, force: true }); const errs = [];
  const app = await _electron.launch({ args: ['--no-sandbox', '--disable-gpu', '.', '--user-data-dir=/tmp/gon-ud'], cwd: path.join(__dirname, '..'), env: { ...process.env, DD_HOME: fx.home, DD_APPS: fx.apps, DD_FULL: '0', DD_UPDATE: JSON.stringify({ version: '4.2.0', file: 'Don-Dep.dmg', sha256: 'a'.repeat(64), size: 1e8, notes: ['Tìm ảnh giống nhau', 'Sửa lỗi nhỏ'] }) } });
  const w = await app.firstWindow(); w.setDefaultTimeout(6000); w.on('pageerror', (e) => { errs.push(e.message); console.log('LOI', e.stack.slice(0, 300)); }); w.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  const shot = async (n) => { await w.waitForTimeout(250); await w.screenshot({ path: `/tmp/s-${n}.png` }); }, nav = (t) => w.click(`nav button:has-text("${t}")`);
  try {
    await w.waitForSelector('text=Bắt đầu'); await shot('welcome'); await w.click('text=Bắt đầu'); await w.waitForSelector('text=Quét máy'); await shot('start');
    await w.click('text=Quét máy'); await w.waitForSelector('.banner'); await shot('care'); A.equal(await w.locator('.foot .pri').isEnabled(), true);
    await w.click('[aria-label="Xem Cache ứng dụng"]'); await shot('detail'); await w.click('[aria-label="Bỏ qua mãi: pip"]'); await w.click('text=Quay lại kết quả'); await w.click('[aria-label="Tệp tải về bị trùng"]');
    await w.click('.foot .pri'); await w.waitForSelector('.dlg'); await shot('confirm'); await w.keyboard.press('Escape'); A(X(H('Library/Caches/com.notes.Quill')));
    await w.click('.foot .pri'); await w.click('.dlg .pri'); await w.waitForSelector('.banner.ok'); await shot('done');
    A(!X(H('Library/Caches/com.notes.Quill'))); A(X(H('Library/Caches/pip')), 'mục bỏ qua phải còn'); A(X(H('Library/Caches/com.apple.Safari'))); A(X(H('.cache/huggingface'))); A(X(H('Downloads/Quill-3.dmg'))); A.equal([X(H('Downloads/bao-gia.pdf')), X(H('Downloads/bao-gia (1).pdf'))].filter(Boolean).length, 1);
    await nav('Ứng dụng'); await w.click('[aria-label="Chọn Lumen"]'); await w.waitForSelector('.panel .pri:enabled'); await shot('apps'); await w.click('.panel .pri'); await w.click('.dlg .pri'); await w.waitForSelector('.note.ok');
    A(!X(path.join(fx.apps, 'Lumen.app'))); A(X(path.join(fx.apps, 'Lumen Pro.app'))); A(X(H('Library/Application Support/com.studio.Lumen')), 'dữ liệu làm việc phải còn'); A(!X(H('Library/Preferences/com.studio.Lumen.plist')));
    await w.click('text=Sót lại sau khi gỡ'); await w.waitForSelector('[aria-label="Painter"]'); await w.click('.box .link'); await shot('orphans');
    await nav('Tệp cá nhân'); await w.click('main .pri'); await w.waitForSelector('select'); await w.selectOption('[aria-label="Dung lượng"]', '50000000'); await w.waitForSelector('.r'); await shot('large'); await w.click('.seg >> text=Tệp trùng'); await w.click('main .pri'); await w.waitForSelector('text=Chọn các bản thừa'); await w.click('text=Chọn các bản thừa'); await shot('dupes');
    await nav('Bản đồ'); await w.click('main .pri'); await w.waitForSelector('#map button'); await shot('map'); await w.click('#map button >> nth=0'); await w.waitForTimeout(300); await shot('map2');
    await nav('Tăng tốc'); await w.waitForSelector('[aria-label="Thoát Dựng phim"]'); await shot('speed'); await w.click('[aria-label="Thoát Dựng phim"]'); await w.click('.dlg .pri'); await w.waitForSelector('text=Đã thoát Dựng phim'); await w.click('[aria-label="Thoát Trình duyệt"]'); await w.click('.dlg .pri'); await w.waitForSelector('text=chưa thoát'); await shot('force'); await w.keyboard.press('Escape'); A.equal(await w.locator('[aria-label="Thoát node"]').count(), 0);
    await w.click('.seg >> text=Bảo trì'); await w.click('text=Xả DNS'); await w.waitForSelector('text=Đã xong'); await w.click('text=Xóa bản chụp >> nth=-1'); await w.waitForSelector('.dlg'); await w.keyboard.press('Escape'); await shot('maint'); await w.click('.seg >> text=Mở cùng máy'); await w.waitForSelector('.sw'); await w.click('.sw >> nth=0'); await w.waitForTimeout(300); await w.click('text=Đọc danh sách >> nth=-1'); await shot('startup');
    await w.click('.seg >> text=Bảo trì'); await w.click('text=Giải phóng >> nth=-1'); await w.waitForSelector('text=Bộ nhớ đang dùng giảm'); await shot('purge');
    await nav('Tệp cá nhân'); await w.click('.seg >> text=Tải về'); await w.click('main .pri'); await w.waitForSelector('text=Không rõ nguồn'); await w.click('[aria-label="Quill-3.dmg"]'); await w.selectOption('[aria-label="Loại tệp"]', 'doc'); await w.waitForSelector('text=đang bị bộ lọc ẩn'); await shot('downloads'); A(X(H('Downloads/Quill-3.dmg')));
    await w.click('.seg >> text=Tệp trùng'); await w.click('[aria-label^="Giữ bản này"] >> nth=0'); await w.click('.seg >> text=Ảnh giống nhau'); await w.click('main .pri'); await w.waitForSelector('.pic'); await w.waitForTimeout(500); await shot('similar'); A.equal(await w.locator('.pic').count(), 2); await w.click('text=Chọn các ảnh còn lại'); await w.click('.foot .pri'); await w.click('.dlg .pri'); await w.waitForSelector('.note.ok'); A(X(H('Pictures/Chup/ho-1.png',compress_level=0)) && !X(H('Pictures/Chup/ho-2.png',compress_level=0)));
    await w.click('.seg >> text=Model AI'); await w.click('main .pri'); await w.waitForSelector('text=gemma:2b'); await shot('models'); await w.click('[aria-label="gemma:2b"]'); await w.click('.foot .pri'); await w.click('.dlg .pri'); await w.waitForSelector('.note.ok'); A(!X(H('.ollama/models/blobs/sha256-' + hx)));
    await nav('Bảo vệ'); await w.waitForSelector('text=Chưa thể đánh giá'); await shot('protect'); await w.click('.seg >> text=Dấu vết'); await w.waitForSelector('[aria-label="Google Chrome: Cookie"]'); await w.click('[aria-label="Google Chrome: Cookie"]'); await shot('privacy'); await w.click('.foot .pri'); await w.click('.dlg .pri'); await w.waitForSelector('.note.ok'); const B = 'Library/Application Support/Google/Chrome/Default/'; A(!X(H(B + 'Network/Cookies')) && X(H(B + 'History')) && X(H(B + 'Login Data')) && X(H(B + 'Bookmarks')));
    await w.click('.seg >> text=Quyền ứng dụng'); await w.waitForSelector('text=Chưa đọc được'); await shot('perms');
    await nav('Đám mây'); await w.click('main .pri'); await w.waitForSelector('text=phim.mov'); await w.click('[aria-label="phim.mov"]'); await shot('cloud'); await w.click('.foot .pri'); await w.click('.dlg .pri'); await w.waitForSelector('text=Tệp vẫn còn trên đám mây.'); A(X(H('Library/CloudStorage/GoogleDrive-anh@vidu.vn/My Drive/phim.mov')));
    await nav('Ứng dụng'); await w.click('.seg >> text=Đã cài'); await w.click('[aria-label="Chọn Paint"]'); await w.click('.panel [aria-label="Dữ liệu làm việc"]'); await shot('reset'); await w.click('button:has-text("Đặt lại, bỏ")'); await w.click('.dlg .pri'); await w.waitForSelector('.note.ok'); A(X(path.join(fx.apps, 'Studio/Paint.app')));
    await w.click('.seg >> text=Bản mới'); await w.click('main .pri'); await w.waitForSelector('text=2.1 lên 9.0'); await shot('updates');
    await nav('Công cụ'); await w.fill('[aria-label="Bạn cần gì"]', 'máy tôi chậm quá'); await w.waitForTimeout(200); A.equal(await w.locator('.tl').first().innerText().then((t) => t.includes('làm chậm máy')), true); await shot('need'); await w.fill('[aria-label="Bạn cần gì"]', ''); await w.click('[aria-label="Ghim Đám mây"]'); await w.waitForSelector('[aria-label="Bỏ ghim Đám mây"]'); await shot('tools'); await w.click('.seg >> text=Sức khỏe'); await w.waitForSelector('text=Tai nghe'); await shot('health');
    await nav('Lịch sử'); await w.waitForSelector('text=Xem gồm những gì'); await shot('hist'); await w.click('text=Xem gồm những gì >> nth=-1'); await w.waitForSelector('.dlg .r'); await shot('histitems'); await w.keyboard.press('Escape');
    await nav('Cài đặt'); await w.click('text=Kiểm tra bản mới'); await w.waitForSelector('text=Tải bản 4.2.0'); await shot('set'); for (const t of ['Rác, nhật ký và bộ cài', 'Tệp tải về bị trùng', 'Dữ liệu của ứng dụng đã gỡ']) await w.click(`[aria-label="Quét: ${t}"]`); await shot('set2');
    const bad = await w.evaluate(async () => [await dd.careRun(['/etc/hosts', 9e9, null]), await dd.mapTrash([99]), await dd.startupSet(1, false), await dd.quitApp(1, true), await dd.maintain('rm -rf /'), await dd.maintain('constructor')]); const b2 = await w.evaluate(async () => [await dd.cloudEvict([1, 'x']), await dd.privacyTrash([2]), await dd.modelsTrash([3]), await dd.eject('../Users'), await dd.resetApp(1, [1])]); A.equal(b2[0].done.length + b2[1].done.length + b2[2].done.length, 0); A.equal(b2[3], false); A.equal(bad[3].ok || bad[4].ok || bad[5].ok, false); A.equal(bad[0].done.length, 0); A.equal(bad[1], null); A.equal(bad[2].ok, false);
    await w.evaluate(() => dd.setSetting('dark', true)); await w.emulateMedia({ colorScheme: 'dark' }); await nav('Chăm sóc'); await shot('dark');
    await app.evaluate(() => global.__dd.togglePop(null, { x: 700, y: 0, width: 40, height: 22 })); await w.waitForTimeout(1500); const p = app.windows().find((x) => x.url().includes('pop')); if (p) await p.screenshot({ path: '/tmp/s-pop.png' });
    console.log('KQ', errs.length ? errs : 'OK');
  } catch (e) { await w.screenshot({ path: '/tmp/s-FAIL.png' }); console.log('FAIL', e.message.slice(0, 700), errs); }
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {});
})();
