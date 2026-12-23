'use strict';
// Dấu vết trình duyệt. Mật khẩu, dấu trang, thẻ thanh toán không bao giờ nằm trong danh sách này.
const path = require('path');
const { list, lstat, sizeOf } = require('./fsx');
const CHROMIUM = [['Google Chrome', 'com.google.Chrome', 'Google/Chrome'], ['Cốc Cốc', 'com.coccoc.Coccoc', 'CocCoc/Browser'], ['Microsoft Edge', 'com.microsoft.edgemac', 'Microsoft Edge'], ['Brave', 'com.brave.Browser', 'BraveSoftware/Brave-Browser'], ['Arc', 'company.thebrowser.Browser', 'Arc/User Data']];
const TYPES = {
  history: { name: 'Lịch sử duyệt web và danh sách tải xuống', why: 'Tệp đã tải vẫn còn. Nếu bạn bật đồng bộ, lịch sử có thể tải lại từ tài khoản.', files: ['History', 'History-journal', 'Visited Links', 'Top Sites', 'Top Sites-journal'] },
  cookies: { name: 'Cookie', why: 'Bạn sẽ bị đăng xuất khỏi hầu hết trang web.', files: ['Network/Cookies', 'Network/Cookies-journal', 'Cookies', 'Cookies-journal'] },
  site: { name: 'Dữ liệu trang web', why: 'Các trang có thể mất thiết lập và bản nháp lưu trong trình duyệt.', files: ['Local Storage', 'IndexedDB', 'Session Storage', 'Service Worker'] },
};
const FF = { cookies: ['cookies.sqlite', 'cookies.sqlite-wal', 'cookies.sqlite-shm'], site: ['storage'] };
const isProfile = (n) => n === 'Default' || /^Profile \d+$/.test(n);
function targets(home) {
  const S = path.join(home, 'Library/Application Support'), out = [];
  for (const [browser, bid, dir] of CHROMIUM) for (const e of list(path.join(S, dir))) if (e.isDirectory() && isProfile(e.name)) for (const t of Object.keys(TYPES)) out.push({ browser, bid, profile: e.name, type: t, files: TYPES[t].files.map((f) => path.join(S, dir, e.name, f)) });
  for (const e of list(path.join(S, 'Firefox/Profiles'))) if (e.isDirectory()) for (const t of Object.keys(FF)) out.push({ browser: 'Firefox', bid: 'org.mozilla.firefox', profile: e.name.replace(/^[^.]+\./, ''), type: t, files: FF[t].map((f) => path.join(S, 'Firefox/Profiles', e.name, f)) });
  out.push({ browser: 'Safari', bid: 'com.apple.Safari', profile: 'Mặc định', type: 'history', files: ['History.db', 'History.db-wal', 'History.db-shm'].map((f) => path.join(home, 'Library/Safari', f)) });
  return out;
}
const allowed = (p, home) => targets(home).some((t) => t.files.includes(p));
function scanPrivacy({ home, running = [], fullDisk }) {
  const items = [];
  for (const t of targets(home)) {
    if (t.browser === 'Safari' && !fullDisk) continue;
    const files = t.files.filter((f) => lstat(f)); if (!files.length) continue;
    items.push({ ...t, files, name: TYPES[t.type].name, why: TYPES[t.type].why, size: files.reduce((a, f) => a + sizeOf(f), 0), running: running.some((r) => r.bid === t.bid) });
  }
  return { items };
}
module.exports = { scanPrivacy, allowed, targets };
