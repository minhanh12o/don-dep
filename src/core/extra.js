'use strict';
const fs = require('fs'), path = require('path');
const { list, lstat, alloc, sizeOf, readPlist } = require('./fsx');
const S = require('./safety');

/* ---------- Model AI ---------- */
const OLL = (home) => path.join(home, '.ollama/models'), LMS = (home) => [path.join(home, '.lmstudio/models'), path.join(home, '.cache/lm-studio/models')], HF = (home) => path.join(home, '.cache/huggingface/hub');
function modelAllowed(p, home) {
  const o = path.relative(OLL(home), p).split('/');
  if (o[0] === 'blobs') return o.length === 2 && /^sha256-[a-f0-9]{64}$/.test(o[1]);
  if (o[0] === 'manifests') return o.length === 5 && !o.some((x) => x === '..' || x.startsWith('.'));
  if (LMS(home).some((r) => { const x = path.relative(r, p).split('/'); return x.length === 2 && !x.some((y) => y.startsWith('.')); })) return true;
  const h = path.relative(HF(home), p).split('/'); return h.length === 1 && /^models--[\w.-]+$/.test(h[0]);
}
function scanModels({ home }) {
  const items = [], part = (p) => { const st = lstat(p); return st && { path: p, ident: S.ident(st), size: sizeOf(p) }; };
  const M = path.join(OLL(home), 'manifests'), refs = new Map(), raw = [];
  for (const reg of list(M)) for (const ns of list(path.join(M, reg.name))) for (const mo of list(path.join(M, reg.name, ns.name))) for (const tag of list(path.join(M, reg.name, ns.name, mo.name))) {
    if (!tag.isFile() || tag.name.startsWith('.')) continue; const f = path.join(M, reg.name, ns.name, mo.name, tag.name); let j; try { j = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { continue; }
    const ds = [...new Set([j.config, ...(Array.isArray(j.layers) ? j.layers : [])].map((l) => l && l.digest).filter((d) => /^sha256:[a-f0-9]{64}$/.test(d)))];
    const name = (ns.name === 'library' ? '' : ns.name + '/') + mo.name + ':' + tag.name; ds.forEach((d) => refs.set(d, [...(refs.get(d) || []), name])); raw.push({ name, family: mo.name, f, ds });
  }
  for (const r of raw) { const blobs = r.ds.map((d) => ({ ...part(path.join(OLL(home), 'blobs', d.replace(':', '-'))), users: refs.get(d) })).filter((b) => b.path); const size = blobs.reduce((a, b) => a + b.size, 0), own = blobs.filter((b) => b.users.length === 1).reduce((a, b) => a + b.size, 0); items.push({ name: r.name, family: r.family, source: 'Ollama', size, own, parts: [{ ...part(r.f), users: [r.name] }, ...blobs], used: lstat(r.f).mtimeMs }); }
  const dir = (p, name, family, source) => { const x = part(p); if (x && x.size > 1e6) items.push({ name, family, source, size: x.size, own: x.size, parts: [{ ...x, users: [name] }], used: lstat(p).mtimeMs }); };
  for (const r of LMS(home)) for (const a of list(r)) if (a.isDirectory() && !a.name.startsWith('.')) for (const b of list(path.join(r, a.name))) if (b.isDirectory() && !b.name.startsWith('.')) dir(path.join(r, a.name, b.name), b.name, b.name.split(/[-_]/)[0].toLowerCase(), 'LM Studio');
  for (const e of list(HF(home))) if (e.isDirectory() && /^models--/.test(e.name)) dir(path.join(HF(home), e.name), e.name.slice(8).replace(/--/g, '/'), e.name.split('--').pop().split(/[-_]/)[0].toLowerCase(), 'Hugging Face');
  return { items: items.sort((a, b) => a.family.localeCompare(b.family) || b.size - a.size) };
}
/** Phần dùng chung chỉ được bỏ khi mọi model dùng nó đều được chọn. */
function modelParts(chosen) { const names = new Set(chosen.map((m) => m.name)), out = new Map(); for (const m of chosen) for (const p of m.parts) if (p.users.every((u) => names.has(u))) out.set(p.path, p); return [...out.values()]; }

/* ---------- Tải về ---------- */
const DK = [['installer', /\.(dmg|pkg|mpkg|iso|xip)$/i], ['archive', /\.(zip|rar|7z|tar|gz|tgz|bz2|xz)$/i], ['media', /\.(mp4|mov|mkv|avi|m4v|webm|mp3|wav|m4a|flac|aiff?|jpe?g|png|heic|tiff?|webp|gif|psd|raw|cr[23]|nef|arw|dng|raf)$/i], ['doc', /\.(pdf|docx?|xlsx?|pptx?|txt|csv|epub|pages|numbers|key|md|rtf)$/i]];
function scanDownloads({ home, ignore = [], mounted = [] }) {
  const D = path.join(home, 'Downloads'), items = [];
  for (const e of list(D)) {
    if (!e.isFile() || e.name.startsWith('.') || /\.(crdownload|part|partial|download|opdownload|tmp)$/i.test(e.name)) continue; const p = path.join(D, e.name); if (ignore.includes(p) || mounted.includes(p)) continue;
    const st = lstat(p); if (!st) continue; items.push({ kind: 'file', path: p, name: e.name, size: alloc(st), type: (DK.find((k) => k[1].test(e.name)) || ['other'])[0], used: st.mtimeMs, ident: S.ident(st) });
  }
  return { items: items.sort((a, b) => b.size - a.size) };
}
/** Kết quả mdls: ( "https://trang/tep", "https://trang" ) → tên trang */
function hostOf(raw) { for (const m of String(raw).matchAll(/"([a-z]+:\/\/[^"]+)"/g)) { try { const h = new URL(m[1]).hostname.replace(/^www\./, ''); if (h) return h; } catch {} } return null; }

/* ---------- Ảnh ---------- */
function scanImages({ home, roots, ignore = [] }, progress = () => {}) {
  const out = [], stack = [...roots]; let n = 0;
  while (stack.length) { const d = stack.pop(); if (++n % 100 === 0) progress(d); for (const e of list(d)) { if (e.name.startsWith('.')) continue; const p = d + '/' + e.name; if (ignore.some((i) => p === i || p.startsWith(i + '/'))) continue;
    if (e.isDirectory()) { if (!S.isPackage(e.name) && !['node_modules', 'Library'].includes(e.name)) stack.push(p); continue; }
    if (!e.isFile() || !/\.(jpe?g|png|heic|heif|tiff?|webp)$/i.test(e.name) || /^(screenshot|screen shot|ảnh chụp màn hình|ảnh màn hình)/i.test(e.name.normalize('NFC'))) continue;
    const st = lstat(p); if (!st || st.blocks === 0 || st.size < 3e4) continue; out.push({ kind: 'file', path: p, name: e.name, size: alloc(st), type: 'image', used: st.mtimeMs, ident: S.ident(st) }); } }
  return { items: out.sort((a, b) => b.used - a.used).slice(0, 6000), total: out.length };
}

/* ---------- Đám mây ---------- */
function scanCloud({ home, min = 5e6 }, progress = () => {}) {
  const L = path.join(home, 'Library'), roots = [];
  if (lstat(path.join(L, 'Mobile Documents/com~apple~CloudDocs'))) roots.push({ service: 'iCloud Drive', account: '', path: path.join(L, 'Mobile Documents/com~apple~CloudDocs') });
  for (const e of list(path.join(L, 'CloudStorage'))) if (e.isDirectory()) { const i = e.name.indexOf('-'), s = i < 0 ? e.name : e.name.slice(0, i); roots.push({ service: { GoogleDrive: 'Google Drive', OneDrive: 'OneDrive', Dropbox: 'Dropbox' }[s] || s, account: i < 0 ? '' : e.name.slice(i + 1), path: path.join(L, 'CloudStorage', e.name) }); }
  return { groups: roots.map((r) => {
    const items = [], stack = [r.path]; let local = 0, online = 0, files = 0;
    while (stack.length) { const d = stack.pop(); progress(d); for (const e of list(d)) { if (e.name.startsWith('.') || e.isSymbolicLink()) continue; const p = d + '/' + e.name; if (e.isDirectory()) { stack.push(p); continue; } const st = lstat(p); if (!st) continue; files++; if (st.blocks === 0 && st.size > 0) { online++; continue; } const size = alloc(st); local += size; if (size >= min) items.push({ kind: 'cloud', service: r.service, path: p, name: e.name, size, used: st.mtimeMs, ident: S.ident(st) }); } }
    return { ...r, local, online, files, items: items.sort((a, b) => b.size - a.size).slice(0, 1000) };
  }) };
}

/* ---------- Quyền ứng dụng ---------- */
const PERM = { kTCCServiceCamera: ['Camera', 'Privacy_Camera'], kTCCServiceMicrophone: ['Micro', 'Privacy_Microphone'], kTCCServiceScreenCapture: ['Ghi màn hình', 'Privacy_ScreenCapture'], kTCCServiceAccessibility: ['Trợ năng', 'Privacy_Accessibility'], kTCCServiceListenEvent: ['Theo dõi bàn phím', 'Privacy_ListenEvent'], kTCCServiceSystemPolicyAllFiles: ['Toàn bộ ổ đĩa', 'Privacy_AllFiles'], kTCCServiceAppleEvents: ['Điều khiển ứng dụng khác', 'Privacy_Automation'], kTCCServiceAddressBook: ['Danh bạ', 'Privacy_Contacts'], kTCCServiceCalendar: ['Lịch', 'Privacy_Calendars'], kTCCServiceReminders: ['Lời nhắc', 'Privacy_Reminders'], kTCCServicePhotos: ['Ảnh', 'Privacy_Photos'], kTCCServiceSystemPolicyDesktopFolder: ['Màn hình nền', 'Privacy_FilesAndFolders'], kTCCServiceSystemPolicyDocumentsFolder: ['Tài liệu', 'Privacy_FilesAndFolders'], kTCCServiceSystemPolicyDownloadsFolder: ['Tải về', 'Privacy_FilesAndFolders'], kTCCServiceSystemPolicyRemovableVolumes: ['Ổ rời', 'Privacy_FilesAndFolders'], kTCCServiceSystemPolicyNetworkVolumes: ['Ổ mạng', 'Privacy_FilesAndFolders'] };
function parsePerms(text) {
  const g = new Map();
  for (const l of text.split('\n')) { const [s, c, v] = l.split('\t'); if (!PERM[s] || !c || c.startsWith('com.apple.')) continue; if (!g.has(s)) g.set(s, { service: s, name: PERM[s][0], pane: PERM[s][1], apps: new Map() }); const on = v === '2' || v === '3'; g.get(s).apps.set(c, on || g.get(s).apps.get(c) || false); }
  return Object.keys(PERM).filter((k) => g.has(k)).map((k) => ({ ...g.get(k), apps: [...g.get(k).apps].map(([id, on]) => ({ id, on })) }));
}
/** clamscan in ra "đường/dẫn: Tên FOUND" */
const parseClam = (t) => t.split('\n').map((l) => /^(\/.+?): (.+) FOUND$/.exec(l)).filter(Boolean).map((m) => ({ path: m[1], threat: m[2] }));
function parseBt(json) { const out = []; try { for (const c of JSON.parse(json).SPBluetoothDataType || []) for (const d of c.device_connected || []) for (const [name, v] of Object.entries(d)) { const lv = Object.entries(v).filter(([k]) => /battery/i.test(k)).map(([k, x]) => [/left/i.test(k) ? 'Trái' : /right/i.test(k) ? 'Phải' : /case/i.test(k) ? 'Hộp' : 'Pin', String(x)]); out.push({ name, type: v.device_minorType || '', levels: lv }); } } catch {} return out; }
module.exports = { scanModels, modelParts, modelAllowed, scanDownloads, hostOf, scanImages, scanCloud, parsePerms, PERM, parseClam, parseBt };
