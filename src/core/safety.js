'use strict';
// Rào an toàn: mỗi loại mục chỉ được xóa trong đúng vùng cho phép của nó.
const fs = require('fs');
const path = require('path');

const PACKAGE_EXT = new Set(['.app', '.photoslibrary', '.photolibrary', '.aplibrary', '.musiclibrary', '.tvlibrary',
  '.fcpbundle', '.imovielibrary', '.theater', '.logicx', '.band', '.lrlibrary', '.lrdata', '.lrcat-data', '.cocatalog',
  '.sparsebundle', '.pvm', '.utm', '.vmwarevm', '.xcarchive', '.xcodeproj', '.framework', '.bundle', '.pages', '.numbers',
  '.key', '.rtfd', '.scriv', '.backupbundle', '.dvdmedia', '.sketchbundle']);
// Các gói được liệt kê nguyên khối trong "Tệp lớn"
const UNIT_EXT = new Set(['.fcpbundle', '.imovielibrary', '.sparsebundle', '.pvm', '.utm', '.vmwarevm', '.logicx', '.band', '.xcarchive']);

const LEFTOVER_DIRS = ['Application Support', 'Caches', 'Preferences', 'Preferences/ByHost', 'Saved Application State',
  'Containers', 'Group Containers', 'HTTPStorages', 'WebKit', 'Logs', 'LaunchAgents', 'Application Scripts', 'Cookies'];

const isPackage = (n) => PACKAGE_EXT.has(path.extname(n).toLowerCase());
const inside = (child, root) => child !== root && child.startsWith(root.endsWith('/') ? root : root + '/');

function junkRoots(home) {
  const L = path.join(home, 'Library');
  return {
    caches: [path.join(L, 'Caches')],
    logs: [path.join(L, 'Logs')],
    xcode: [path.join(L, 'Developer/Xcode/DerivedData'), path.join(L, 'Developer/Xcode/iOS DeviceSupport'), path.join(L, 'Developer/CoreSimulator/Caches')],
    dev: [path.join(home, '.npm/_cacache'), path.join(home, '.gradle/caches'), path.join(home, '.cargo/registry/cache'), path.join(home, '.cache')],
    backups: [path.join(L, 'Application Support/MobileSync/Backup')],
    mail: [path.join(L, 'Containers/com.apple.mail/Data/Library/Mail Downloads')],
    installers: [path.join(home, 'Downloads')],
    agents: [path.join(L, 'LaunchAgents')],
    prefs: [path.join(L, 'Preferences')],
  };
}

class Unsafe extends Error {}

/** Ném lỗi nếu item không được phép xóa. Trả về lstat nếu hợp lệ. */
function check(item, { home, appDirs }) {
  const p = item.path;
  const bad = (why) => { throw new Unsafe(why); };
  if (typeof p !== 'string' || !path.isAbsolute(p) || p.includes('\0') || path.normalize(p) !== p || p.endsWith('/')) bad('Đường dẫn không hợp lệ');
  let st;
  try { st = fs.lstatSync(p); } catch { bad('Mục này không còn tồn tại'); }
  if (item.ident) {
    const i = item.ident;
    if (st.dev !== i.dev || st.ino !== i.ino) bad('Mục đã bị thay thế sau khi quét');
    if (st.isFile() && (st.size !== i.size || st.mtimeMs !== i.mtimeMs)) bad('Tệp đã thay đổi sau khi quét');
  } else bad('Thiếu dấu nhận dạng');

  // Thư mục cha thật (đã giải symlink) phải đúng bằng thư mục cha đã khai báo.
  const realHome = fs.realpathSync(home);
  const parent = path.dirname(p);
  const realParent = fs.realpathSync(parent);
  const expected = parent === home || inside(parent, home) ? realHome + parent.slice(home.length) : parent;
  if (realParent !== expected) bad('Đường dẫn đi qua liên kết tượng trưng');

  if (item.kind === 'junk') {
    const roots = junkRoots(home)[item.cat];
    if (item.cat === 'sandbox') {
      const rel = path.relative(path.join(home, 'Library/Containers'), p).split('/');
      if (!(rel.length === 5 && rel[0] !== '..' && !/^com\.apple\./i.test(rel[0]) && rel.slice(1, 4).join('/') === 'Data/Library/Caches')) bad('Ngoài vùng được dọn');
    } else {
      if (!roots) bad('Loại rác không xác định');
      // Chỉ con trực tiếp của vùng rác, hoặc chính cache của npm/gradle/cargo.
      const direct = roots.includes(parent);
      const whole = item.cat === 'dev' && roots.includes(p) && path.basename(p) !== '.cache';
      if (!direct && !whole) bad('Ngoài vùng được dọn');
      if (item.cat === 'caches' && /^com\.apple\./i.test(path.basename(p))) bad('Cache của macOS được giữ nguyên');
      if (item.cat === 'installers' && !(st.isFile() && /\.(dmg|pkg|mpkg|iso|xip)$/i.test(p))) bad('Không phải tệp cài đặt');
      if (item.cat === 'prefs' && !(st.isFile() && p.endsWith('.plist') && !/^com\.apple\./i.test(path.basename(p)))) bad('Không phải tệp cài đặt của ứng dụng');
      if (item.cat === 'agents' && !(st.isFile() && p.endsWith('.plist'))) bad('Không phải mục khởi động');
    }
  } else if (item.kind === 'app') {
    if (!p.endsWith('.app') || !st.isDirectory()) bad('Không phải ứng dụng');
    const root = appDirs.find((d) => inside(p, d));
    if (!root || path.relative(root, p).split('/').length > 2) bad('Ngoài thư mục Ứng dụng');
    if (path.relative(root, p).split('/').slice(0, -1).some(isPackage)) bad('Nằm trong ứng dụng khác');
  } else if (item.kind === 'leftover') {
    const rel = path.relative(path.join(home, 'Library'), parent);
    if (!LEFTOVER_DIRS.includes(rel)) bad('Ngoài vùng tệp sót lại');
    if (/^(group\.)?com\.apple\./i.test(path.basename(p))) bad('Thuộc về macOS');
    if (path.basename(p) === 'ByHost') bad('Thư mục hệ thống');
  } else if (item.kind === 'file') {
    if (!allowedUserPath(p, home)) bad('Ngoài vùng tệp cá nhân');
    if (parent.split('/').some(isPackage)) bad('Nằm bên trong một gói dữ liệu');
    if (!(st.isFile() || (st.isDirectory() && UNIT_EXT.has(path.extname(p).toLowerCase())))) bad('Không phải tệp');
  } else if (item.kind === 'privacy') {
    if (!require('./privacy').allowed(p, home)) bad('Ngoài vùng dữ liệu duyệt web');
  } else if (item.kind === 'model') {
    if (!require('./extra').modelAllowed(p, home)) bad('Ngoài vùng chứa model');
  } else bad('Loại mục không xác định');
  return st;
}

/** Vùng tệp cá nhân: trong home (trừ Library và thư mục ẩn) hoặc ổ ngoài. */
function allowedUserPath(p, home) {
  if (inside(p, home)) {
    const rel = path.relative(home, p).split('/');
    return rel[0] !== 'Library' && !rel.some((s) => s.startsWith('.'));
  }
  if (inside(p, '/Volumes')) {
    const rel = path.relative('/Volumes', p).split('/');
    return rel.length >= 2 && !rel.some((s) => s.startsWith('.')) && !rel.some((s) => s === 'Backups.backupdb');
  }
  return false;
}

/** Thư mục do người dùng chọn để quét. */
function allowedScanRoot(p, home) {
  let real; try { real = fs.realpathSync(p); } catch { return false; }
  const realHome = fs.realpathSync(home);
  if (real !== p && !(p === home || inside(p, home)) ) return false;
  if (real === realHome || p === home) return true;
  if (/^\/Volumes\/[^/.][^/]*$/.test(real)) return true;
  const q = inside(real, realHome) ? home + real.slice(realHome.length) : real;
  return q === p && allowedUserPath(q, home) && !q.split('/').some(isPackage);
}

const ident = (st) => ({ dev: st.dev, ino: st.ino, size: st.size, mtimeMs: st.mtimeMs });
module.exports = { check, junkRoots, isPackage, UNIT_EXT, LEFTOVER_DIRS, inside, allowedUserPath, allowedScanRoot, ident, Unsafe };
