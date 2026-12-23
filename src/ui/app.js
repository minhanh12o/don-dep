'use strict';
const $ = (s) => document.querySelector(s), main = $('#main');
const NAV = [['care', 'Chăm sóc máy'], ['speed', 'Tăng tốc'], ['protect', 'Bảo vệ'], ['apps', 'Ứng dụng'], ['files', 'Tệp cá nhân'], ['map', 'Bản đồ ổ đĩa'], ['cloud', 'Đám mây'], ['tools', 'Công cụ'], ['hist', 'Lịch sử']];
const FN = { care: 'scanCare', large: 'scanLarge', dupes: 'scanDupes', apps: 'scanApps', orphans: 'scanOrphans', map: 'scanMap' };
const TOOL = Object.fromEntries(Object.entries(FN).map(([a, b]) => [b, a]));
const st = { page: 'care', busy: {}, err: {}, res: {}, now: {}, sel: { care: new Set(), large: new Set(), dupes: new Set(), orphans: new Set() }, group: null, tabA: 'apps', tabS: 'run', task: {}, tabF: 'large', f: { min: 1e8, type: '', sort: 'size', q: '', asort: 'name' }, root: {}, trail: [], lim: {}, open: {} };
const sum = (a) => a.reduce((t, i) => t + i.size, 0);
const btn = (t, f, c = '', x = {}) => h('button', { className: 'btn ' + c, onclick: f, ...x }, t);
const tag = (t, c = '') => h('span', { className: 'tag ' + c }, t);
const name = (b, s, one) => h('div', { className: 'nm' }, h('b', { title: b }, b), s != null && h('small', { className: one ? 'one' : '', title: one ? s : '' }, s));
const head = (t, d, ...act) => h('div', { className: 'hd' }, h('div', {}, h('h1', {}, t), d && h('p', {}, d)), act.some(Boolean) && h('div', { className: 'act' }, act));
const box = (...k) => h('div', { className: 'box' }, k);
const pg = (...k) => h('div', { className: 'pg' }, k);
const foot = (n, count, act, label = 'mục đã chọn, sẽ vào Thùng rác') => h('div', { className: 'foot' }, h('div', {}, h('b', {}, size(n)), ` trong ${num(count)} ${label}`), act);
const errBox = (k) => st.err[k] && h('div', { className: 'note bad', role: 'alert' }, h('div', {}, h('b', {}, 'Chưa xong'), h('div', { className: 'sm' }, st.err[k])));
const sel = (v, o, f, l) => h('select', { 'aria-label': l, onchange: (e) => f(e.target.value) }, o.map(([a, b]) => h('option', { value: a, selected: String(a) === String(v) }, b)));
const seg = (v, o, f) => h('div', { className: 'seg' }, o.map(([a, b]) => h('button', { 'aria-pressed': String(a === v), onclick: () => f(a) }, b)));
const hero = (img, ...k) => h('div', { className: 'pg fix' }, h('div', { className: 'hero grow' }, h('div', {}, k), art(img)));

function nav() {
  const b = ([id, t]) => h('button', { 'aria-current': st.page === id ? 'page' : null, onclick: () => go(id) }, h('span', {}, t), id === 'set' && st.home?.update ? h('i', { className: 'dot', title: 'Có bản mới' }) : busyOn(id) ? h('small', {}, 'đang quét') : null);
  $('#nav').replaceChildren(h('div', { className: 'brand' }, art('icon'), 'Dọn Dẹp'), ...NAV.map(b), h('div', { className: 'sp' }), b(['set', 'Cài đặt']), h('div', { className: 'by' }, 'clone app by Minhanh12o'));
}
const busyOn = (id) => ({ care: ['care'], apps: ['apps', 'orphans', 'updates'], files: ['large', 'dupes', 'downloads', 'similar', 'models'], map: ['map'], speed: ['speed'], cloud: ['cloud'], protect: ['privacy', 'malware'] }[id] || []).some((k) => st.busy[k]);
function render() {
  if (st.welcome) return; nav(); const old = $('.pg, .scr'), y = old?.scrollTop || 0, y2 = $('.scr')?.scrollTop || 0, key = st.page + st.tabA + st.tabF + st.tabS + st.tabP + st.tabT + st.tabC + (st.group || ''), same = main.dataset.p === key; main.dataset.p = key;
  main.replaceChildren(...[PAGES[st.page]()].flat(9).filter(Boolean)); if (same) { if ($('.pg')) $('.pg').scrollTop = y; if ($('.scr')) $('.scr').scrollTop = y2; } if (st.page === 'map') drawMap();
}
async function go(p) { if (p) { if (p !== st.page) st.group = null; st.page = p; } render(); st.home = await dd.home(); st.set = await dd.settings(); if (st.page === 'protect' && !st.prot && !st.busy.protect) loadProtect(); if (st.page === 'hist') { st.hist = await dd.history(); st.trash = await dd.trashSize(); } if (st.page === 'speed') { if (!st.start) st.start = await dd.startup(); if (st.snaps == null) st.snaps = await dd.snapshots(); } render(); if (st.page === 'speed' && !st.speed && !st.busy.speed) measure(); if (st.page === 'apps' && st.tabA === 'apps' && !st.apps && !st.busy.apps) scan('apps'); if (st.page === 'apps' && st.tabA === 'orphans' && !st.orphans && !st.busy.orphans) scan('orphans'); }

async function scan(k) {
  st.busy[k] = true; st.err[k] = null; st.res[k] = null; st.now[k] = ''; if (k === 'care') { st.steps = {}; st.group = null; } render();
  try {
    const r = await (k === 'large' || k === 'dupes' ? dd[k]({ root: st.root[k]?.path, min: st.f.min }) : dd[k]());
    if (r) {
      if (k === 'care') { st.care = r; st.sel.care = new Set(r.groups.flatMap((g) => g.items).filter((i) => i.on).map((i) => i.id)); const off = st.set?.careOff || []; if (!off.includes('speed')) measure(); if (!off.includes('protect')) loadProtect(); if (!off.includes('updates')) checkApps(); }
      else if (k === 'map') { st.map = r; st.trail = []; st.node = r.node; st.crumbs = [r.node.name]; }
      else { st[k] = r.items || r.groups || r.apps; st.sel[k]?.clear(); if (k === 'apps') { st.app = null; st.upd = null; icons(); } }
      st.lim[k] = 200;
    }
  } catch (e) { st.err[k] = String(e.message || e).replace(/^.*?Error: /, ''); }
  st.busy[k] = false; render();
}
async function icons() { for (const a of st.apps) { a.ico = await dd.icon(a.id); if (a.ico) document.querySelectorAll('[data-i="' + a.id + '"]').forEach((e) => e.replaceWith(ico(a))); } }
const ico = (a) => (a.ico ? h('img', { className: 'ico', src: a.ico, alt: '', 'data-i': a.id }) : h('div', { className: 'ico', 'data-i': a.id }, a.name[0]));
dd.onGo((k) => go(k));
dd.onProgress((m) => {
  if (m.fn === 'update') { st.pct = m.pct; const i = $('#upbar'); if (i) i.style.width = m.pct + '%'; return; }
  const k = TOOL[m.fn]; if (!k) return; if (m.step) { const o = ['junk', 'dupes', 'orphans', 'done'], n = o.indexOf(m.step); st.steps[m.step] = 'run'; if (n > 0) st.steps[o[n - 1]] = m.size || 0; if (st.page === 'care' && st.busy.care) render(); }
  if (m.text) { st.now[k] = m.text; const e = $('.now[data-k="' + k + '"]'); if (e) e.textContent = m.text; }
});
const working = (k, t, img = 'junk') => hero(img, h('h1', {}, t), h('div', { className: 'load in' }, h('i')), h('div', { className: 'now', 'data-k': k }, st.now[k] || ''), btn('Dừng', () => dd.cancel(FN[k])));

/* ---------- Hộp thoại ---------- */
function modal(title, text, body, okText, img = 'junk') {
  return new Promise((res) => {
    const back = document.activeElement, end = (v) => { document.removeEventListener('keydown', key); $('#modal').replaceChildren(); $('#nav').inert = main.inert = false; back?.focus?.(); res(v); };
    const key = (e) => { if (e.key === 'Escape') end(false); }; document.addEventListener('keydown', key);
    const no = btn(okText ? 'Hủy' : 'Đóng', () => end(false)); $('#nav').inert = main.inert = true;
    $('#modal').replaceChildren(h('div', { className: 'dlg', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { className: 'top' }, img && art(img), h('div', {}, h('h2', {}, title), text && h('p', {}, text))), body && h('div', { className: 'ls' }, body), h('div', { className: 'end' }, no, okText && btn(okText, () => end(true), 'pri')))); no.focus();
  });
}
const preview = (c) => box(c.slice(0, 8).map((i) => h('div', { className: 'r' }, name(nice(i.name), i.dir, true), h('span', { className: 'sz' }, size(i.size)))), c.length > 8 && h('div', { className: 'r sm' }, `và ${num(c.length - 8)} mục nữa`));
async function trash(k, list, call, img = 'junk') {
  if (!list.length) return false; const nb = list.filter((i) => i.newest), heavy = nb.length ? ` Lưu ý: có bản sao lưu MỚI NHẤT của ${nb.map((i) => i.device || i.name).join(', ')}.` : list.some((i) => i.cat === 'backups') ? ' Trong đó có bản sao lưu iPhone hoặc iPad.' : '';
  if (!await modal(`Chuyển ${num(list.length)} mục vào Thùng rác?`, `Khoảng ${size(sum(list))}. Bạn vẫn lấy lại được cho đến khi dọn Thùng rác.${heavy}`, preview(list), 'Chuyển vào Thùng rác', img)) return false;
  const r = await call(list.map((i) => i.id)); st.res[k] = r; r.done.forEach((i) => st.sel[k]?.delete(i)); return r;
}
const result = (k) => { const r = st.res[k]; return r && [r.done.length > 0 && h('div', { className: 'note ok', role: 'status' }, h('div', {}, h('b', {}, `Đã chuyển ${num(r.done.length)} mục, khoảng ${size(r.bytes)}, vào Thùng rác`), h('div', { className: 'sm' }, 'Ổ đĩa trống thêm sau khi dọn Thùng rác.')), btn('Dọn Thùng rác…', emptyTrash)), failed(r)]; };
const failed = (r) => r.failed.length > 0 && h('div', { className: 'note bad' }, h('div', {}, h('b', {}, `${num(r.failed.length)} mục giữ nguyên`), r.failed.slice(0, 4).map((f) => h('div', { className: 'sm' }, `${f.name}: ${f.why}`)), r.failed.length > 4 && h('div', { className: 'sm' }, `và ${num(r.failed.length - 4)} mục khác`)));
async function emptyTrash() {
  if (!await modal('Dọn Thùng rác?', 'Mọi thứ trong Thùng rác sẽ bị xóa hẳn, kể cả tệp bạn bỏ vào từ trước. Không lấy lại được.', null, 'Xóa hẳn')) return;
  const r = await dd.emptyTrash(); st.res = {}; if (r.ok) st.emptied = true; else await modal('Chưa dọn được', 'Hãy cho phép Dọn Dẹp điều khiển Finder khi macOS hỏi, hoặc dọn Thùng rác trong Finder.', null, null); go();
}
function check(k, ids, label) { const n = ids.filter((i) => st.sel[k].has(i)).length; return h('input', { type: 'checkbox', checked: n > 0 && n === ids.length, indeterminate: n > 0 && n < ids.length, 'aria-label': label, onchange: (e) => { ids.forEach((i) => (e.target.checked ? st.sel[k].add(i) : st.sel[k].delete(i))); render(); } }); }
// "com.hang.Ten" hiện thành "Ten", còn tên đầy đủ nằm ở dòng đường dẫn
const nice = (n) => { const m = /^[a-z]{2,12}\.[\w-]+\.([\w .-]+?)(\.plist|\.savedState|\.binarycookies)?$/.exec(n); return m && !/\.(dmg|pkg|zip|log)$/i.test(n) ? m[1][0].toUpperCase() + m[1].slice(1) : n; };
const row = (k, i, sub, ...x) => h('div', { className: 'r' }, h('label', {}, check(k, [i.id], i.name), name(nice(i.name), sub ?? (nice(i.name) === i.name ? i.dir : `${i.dir}/${i.name}`), true)), x, h('span', { className: 'sz' }, size(i.size)), btn('Hiện', () => dd.reveal(i.id), 'link', { 'aria-label': 'Hiện trong Finder: ' + i.name }), btn('Bỏ qua mãi', () => skip(k, i), 'link', { 'aria-label': 'Bỏ qua mãi: ' + i.name }));
async function skip(k, i) { await dd.ignoreAdd([i.id]); st.sel[k].delete(i.id); drop(k, new Set([i.id])); render(); }
function drop(k, d) {
  if (k === 'care') { st.care.groups.forEach((g) => { g.items = g.items.filter((i) => !d.has(i.id)); if (g.id === 'dupes') { const c = {}; g.items.forEach((i) => { c[i.g] = (c[i.g] || 0) + 1; }); g.items = g.items.filter((i) => c[i.g] > 1); } }); st.care.groups = st.care.groups.filter((g) => g.items.length); if (!st.care.groups.some((g) => g.id === st.group)) st.group = null; }
  else if (k === 'dupes') st.dupes = st.dupes.map((g) => g.filter((i) => !d.has(i.id))).filter((g) => g.length > 1);
  else if (k === 'orphans') st.orphans = st.orphans.map((g) => ({ ...g, items: g.items.filter((i) => !d.has(i.id)) })).filter((g) => g.items.length).map((g) => ({ ...g, size: sum(g.items) }));
  else st[k] = st[k].filter((i) => !d.has(i.id));
}
const more = (k, n) => n > st.lim[k] && btn(`Hiện thêm, còn ${num(n - st.lim[k])}`, () => { st.lim[k] += 300; render(); }, 'link');
const where = (k) => btn(st.root[k] ? 'Trong ' + st.root[k].name : 'Chọn thư mục khác', async () => { const r = await dd.pickFolder(); if (!r) return; if (r.error) { st.err[k] = r.error; return render(); } st.root[k] = r; scan(k); });
const real = (g) => g.items.filter((i) => !i.keep); // bản được giữ không tính vào dung lượng dọn được

async function measure() { st.busy.speed = true; render(); try { st.speed = await dd.speed(); st.err.speed = null; } catch (e) { st.err.speed = 'Không đọc được danh sách ứng dụng đang chạy.'; } st.busy.speed = false; render(); }
const hot = () => (st.speed?.apps || []).filter((a) => a.hotCpu || a.hotMem);
async function quit(a) {
  if (!await modal(`Thoát ${a.name}?`, 'Giống như bấm Cmd + Q. Nếu còn việc chưa lưu, ứng dụng sẽ tự hỏi bạn.', null, 'Thoát ứng dụng', 'apps')) return;
  st.quitting = a.id; render(); let r = await dd.quitApp(a.id); st.quitting = null; render();
  if (!r.ok && r.asking && await modal(`${a.name} chưa thoát`, 'Có thể nó đang hỏi bạn lưu tệp, hoặc đã bị treo. Hãy xem cửa sổ của nó trước. Buộc thoát sẽ làm mất phần chưa lưu.', null, 'Buộc thoát', 'apps')) { st.quitting = a.id; render(); r = await dd.quitApp(a.id, true); st.quitting = null; }
  st.err.speed = r.ok || r.asking ? null : r.why; if (r.ok) st.speedDone = `Đã thoát ${a.name}, trả lại khoảng ${size(a.mem)} bộ nhớ.`; measure();
}
const TASK = [['dns', 'net', 'Xả bộ nhớ đệm DNS', 'Dùng khi trang web không mở được dù mạng vẫn chạy.', 'Xả DNS', null], ['spotlight', 'file', 'Lập lại chỉ mục Spotlight', 'Dùng khi tìm kiếm thiếu tệp hoặc sai. Máy có thể chậm vài giờ trong lúc lập lại.', 'Lập lại', 'Trong vài giờ tới, tìm kiếm sẽ thiếu kết quả và máy có thể nóng hơn. Chỉ nên làm khi Spotlight đang bị lỗi.'], ['snapshots', 'disk', 'Xóa bản chụp Time Machine trên máy', '', 'Xóa bản chụp', 'Xóa hẳn các bản chụp lưu tạm trên máy này, không lấy lại được. Bản sao lưu ở ổ ngoài không bị động tới.']];
TASK.push(['perms', 'lock', 'Sửa quyền thư mục cá nhân', 'Dùng khi không lưu hoặc không xóa được tệp của chính mình.', 'Sửa quyền', 'macOS đặt lại quyền cho thư mục cá nhân của bạn. Có thể mất vài phút.'], ['purge', 'ram', 'Giải phóng bộ nhớ', 'Bỏ dữ liệu lưu tạm trong bộ nhớ. Muốn nhẹ máy lâu dài, hãy thoát ứng dụng nặng.', 'Giải phóng', null]);
async function task(id, title, warn) { if (warn && !await modal(title + '?', warn, null, 'Tiếp tục', 'large')) return; st.task[id] = 'run'; render(); const r = await dd.maintain(id); st.task[id] = r.ok ? 'ok' : 'bad'; if (id === 'purge' && r.ok) st.purged = r.before - r.after > 5e7 ? `Bộ nhớ đang dùng giảm từ ${size(r.before)} xuống ${size(r.after)}.` : 'Đã chạy, nhưng bộ nhớ đang dùng gần như không đổi.'; if (id === 'snapshots') st.snaps = await dd.snapshots(); render(); }

/** Năm trạng thái khác nhau, không dùng chung một dấu "xong": đang xem, đã tắt, chưa kiểm tra, không mạng, có kết quả. */
function cards() {
  const off = st.set?.careOff || [], P = st.prot, w = weak(), H = hot(), n = newApps(), V = P && ['gate', 'sip', 'vault', 'wall'].filter((k) => P[k] === null).length;
  const c = (k, t, busy, has, text, warn, f, act) => { const o = off.includes(k) && !has; return h('div', { className: 'r' }, name(t, busy ? 'Đang xem…' : has ? text : o ? (k === 'updates' ? 'Chưa kiểm tra. Bấm Kiểm tra khi bạn muốn.' : 'Bạn đã tắt phần này trong Cài đặt.') : 'Chưa kiểm tra được.'), busy ? null : has ? tag(...warn) : tag(o && k !== 'updates' ? 'Đã tắt' : 'Chưa kiểm tra'), btn(act || 'Xem', f, 'link', { 'aria-label': 'Xem ' + t })); };
  return h('div', { className: 'sec' }, h('h2', {}, 'Tình trạng máy'), box(
    c('speed', 'Tăng tốc', st.busy.speed, !!st.speed, H.length ? H.slice(0, 3).map((a) => a.name).join(', ') + ' đang ngốn máy' : 'Không có ứng dụng nào ngốn máy bất thường', H.length ? [`${num(H.length)} ứng dụng nặng`, 'y'] : ['Ổn', 'g'], () => { st.tabS = 'run'; go('speed'); }),
    c('protect', 'Bảo vệ', st.busy.protect, !!P, w.length ? w.map((x) => x[1]).join(', ') + ' đang tắt' : V ? 'Có lớp bảo vệ chưa đọc được' : 'Các lớp bảo vệ của macOS đang bật. Chưa quét mã độc.', w.length ? ['Cần xem', 'y'] : V ? ['Chưa rõ'] : ['Đang bật', 'g'], () => { st.tabP = 'status'; go('protect'); }),
    c('updates', 'Bản mới của ứng dụng', st.busy.updates || (st.busy.apps && !st.upd), !!st.upd, st.upd?.offline ? 'Không có mạng nên chưa hỏi được' : n.length ? n.slice(0, 3).map((i) => i.app.name).join(', ') : 'Không thấy bản mới', st.upd?.offline ? ['Không có mạng', 'y'] : n.length ? [`${num(n.length)} bản mới`, 'y'] : ['Mới nhất', 'g'], () => { if (!st.upd) checkApps(); st.tabA = 'updates'; go('apps'); }, st.upd ? 'Xem' : 'Kiểm tra')));
}
const PAGES = {
  speed() {
    const k = st.tabS, H = hot(), s = st.speed, tabs = seg(k, [['run', 'Đang chạy'], ['start', 'Mở cùng máy'], ['care', 'Bảo trì']], (t) => { st.tabS = t; render(); });
    if (k === 'start') return PAGES.start(tabs);
    if (k === 'care') return pg(head('Tăng tốc', 'Chỉ chạy khi máy có đúng triệu chứng. Làm thường xuyên không giúp máy nhanh hơn.'), tabs,
      box(TASK.map(([id, i, t, d, b, w]) => h('div', { className: 'r' }, h('div', { className: 'ico' }, ic(i)), name(t, id === 'snapshots' ? (st.snaps ? `Đang có ${num(st.snaps)} bản. macOS tự xóa khi cần chỗ, chỉ nên xóa tay khi ổ đĩa quá đầy.` : 'Không có bản chụp nào trên máy.') : id === 'purge' && st.purged ? st.purged : d), st.task[id] === 'ok' && tag('Đã xong', 'g'), st.task[id] === 'bad' && tag('Chưa làm được', 'y'), btn(st.task[id] === 'run' ? 'Đang chạy…' : b, () => task(id, t, w), '', { disabled: st.task[id] === 'run' || (id === 'snapshots' && !st.snaps) })))),
      h('div', { className: 'sm' }, 'macOS sẽ hỏi mật khẩu máy cho các việc này. Dọn Dẹp không thấy và không lưu mật khẩu.'));
    if (!s) return st.err.speed ? pg(head('Tăng tốc'), tabs, errBox('speed'), btn('Thử lại', measure)) : pg(head('Tăng tốc', 'Đang đo xem ứng dụng nào dùng nhiều máy nhất…'), tabs, h('div', { className: 'load in' }, h('i')));
    const line = (a) => h('div', { className: 'r' }, h('div', { className: 'ico' }, a.name[0].toUpperCase()), name(a.name, `${num(a.cpu, a.cpu < 10 ? 1 : 0)}% CPU, khoảng ${size(a.mem)} bộ nhớ${a.count > 1 ? `, ${num(a.count)} tiến trình` : ''}`), a.hotCpu && tag('Ngốn CPU', 'y'), a.hotMem && tag('Ngốn bộ nhớ', 'y'), a.can ? btn(st.quitting === a.id ? 'Đang thoát…' : 'Thoát', () => quit(a), '', { 'aria-label': 'Thoát ' + a.name, disabled: !!st.quitting }) : btn('Xem', () => dd.openMonitor(), 'link', { 'aria-label': `Xem ${a.name} trong Giám sát hoạt động`, title: 'Mở Giám sát hoạt động' }));
    const rest = s.apps.filter((a) => !H.includes(a)), tight = s.press >= 2 || s.swap > 4e9, days = Math.floor(s.up / 86400);
    return pg(h('div', { className: 'banner' + (H.length || tight ? '' : ' ok') }, h('div', {}, h('h1', {}, H.length ? `${num(H.length)} ứng dụng đang ngốn máy` : tight ? 'Bộ nhớ đang chật' : 'Không có gì làm chậm máy'), h('p', {}, H.length ? 'Thoát những ứng dụng bạn không dùng tới để máy nhẹ hơn ngay.' : tight ? 'Thoát bớt vài ứng dụng bên dưới sẽ giúp máy mượt hơn.' : 'Số liệu đo trong vài giây vừa rồi.')), art('apps')), tabs, errBox('speed'), st.speedDone && h('div', { className: 'note ok', role: 'status' }, st.speedDone),
      h('div', { className: 'tools' }, btn(st.busy.speed ? 'Đang đo…' : 'Đo lại', () => { st.speedDone = null; measure(); }, '', { disabled: !!st.busy.speed })),
      H.length > 0 && h('div', { className: 'sec' }, h('h2', { className: 'y' }, 'Đang làm chậm máy'), box(H.map(line))), rest.length > 0 && h('div', { className: 'sec' }, h('h2', {}, 'Đang mở, dùng ít hơn'), box(rest.map(line))),
      tight && h('div', { className: 'note' }, h('div', {}, h('b', {}, 'macOS đang phải dùng ổ đĩa thay cho bộ nhớ'), h('div', { className: 'sm' }, `Khoảng ${size(s.swap)}. Đây thường là lý do máy ì khi mở nhiều ứng dụng.`))), days >= 14 && h('div', { className: 'note' }, h('div', {}, h('b', {}, `Máy đã chạy ${num(days)} ngày chưa khởi động lại`), h('div', { className: 'sm' }, 'Khởi động lại một lần thường giúp máy nhẹ hơn.'))),
      h('div', { className: 'sm' }, `macOS tự dùng ${num(s.mac.cpu, 0)}% CPU. Phần này Dọn Dẹp không đụng tới.`));
  },
  care() {
    if (st.busy.care) { const s = st.steps || {}, L = [['junk', 'Rác, nhật ký và bộ cài'], ['dupes', 'Tệp tải về bị trùng'], ['orphans', 'Dữ liệu của ứng dụng đã gỡ']].filter(([k]) => !st.set?.careOff.includes(k)); const d = L.filter(([k]) => typeof s[k] === 'number').length;
      return hero('junk', h('div', {}, h('h1', {}, 'Đang xem máy có gì dọn được'), h('p', {}, 'Bạn cứ dùng máy bình thường. Chưa có gì bị xóa.')), h('div', { className: 'load' }, h('i', { style: `width:${12 + d * 30}%` })), box(L.map(([k, t]) => h('div', { className: 'r' }, name(t, typeof s[k] === 'number' ? size(s[k]) : s[k] ? 'Đang tìm' : 'Chờ tới lượt'), typeof s[k] === 'number' ? tag('Xong', 'g') : s[k] ? tag('Đang làm') : null))), h('div', { className: 'now', 'data-k': 'care' }, st.now.care || ''), btn('Dừng', () => dd.cancel('scanCare'))); }
    if (st.after) { const r = st.after; return pg(h('div', { className: 'banner ok' }, h('div', {}, h('h1', {}, r.done.length ? `Đã chuyển ${size(r.bytes)} vào Thùng rác` : 'Chưa dọn được mục nào'), h('p', {}, st.emptied ? 'Thùng rác đã được dọn.' : r.done.length ? 'Ổ đĩa trống thêm sau khi bạn dọn Thùng rác.' : 'Các mục vẫn nằm nguyên chỗ cũ.'), h('div', { className: 'rowb' }, r.done.length > 0 && !st.emptied && btn('Dọn Thùng rác…', emptyTrash, 'pri'), btn(st.care?.groups.length ? 'Xem phần còn lại' : 'Xong', () => { st.after = null; render(); }))), art('broom')), failed(r)); }
    const o = st.home;
    if (!st.care && st.set?.careOff.length === 6) return hero('broom', h('h1', {}, 'Mọi phần kiểm tra đang tắt'), h('p', {}, 'Bật lại ít nhất một phần trong Cài đặt để quét.'), btn('Mở Cài đặt', () => go('set'), 'pri'));
    if (!st.care) return hero('broom', errBox('care'), h('div', {}, h('h1', {}, 'Dọn máy trong một lần quét'), h('p', {}, 'Dọn Dẹp tìm tệp thừa rồi đưa bạn xem. Không có gì bị xóa khi bạn chưa bấm dọn.')), btn('Quét máy', () => scan('care'), 'pri big'), o && h('div', { className: 'sm' }, `Ổ đĩa còn trống ${size(o.disk.free)} trên ${size(o.disk.total)}.`, o.last ? ` Lần dọn gần nhất: ${ago(o.last.at)}.` : ''));
    const G = st.care.groups, all = G.flatMap((g) => g.items), pick = all.filter((i) => st.sel.care.has(i.id));
    const run = async () => { const r = await trash('care', pick, dd.careRun); if (!r) return; st.res.care = null; st.emptied = false; drop('care', new Set(r.done)); st.after = r; st.group = null; go(); };
    const g = G.find((x) => x.id === st.group);
    if (g) { const c = g.items.filter((i) => st.sel.care.has(i.id));
      return [pg(h('div', {}, btn('‹ Quay lại kết quả', () => { st.group = null; render(); }, 'link')), head(g.name, g.why, tag(g.level === 'safe' ? 'An toàn' : 'Nên xem', g.level === 'safe' ? 'g' : 'y')),
        g.id === 'dupes' && h('div', {}, btn('Chọn các bản thừa', () => { g.items.forEach((i) => (i.keep ? st.sel.care.delete(i.id) : st.sel.care.add(i.id))); render(); })),
        box(g.items.slice(0, 400).map((i) => row('care', i, i.owner ? `${i.dir}/${i.name}` : null, i.running && tag('Đang mở', 'y'), i.newest && tag('Mới nhất', 'y'), i.keep && tag('Giữ', 'g')))), g.items.some((i) => i.running) && h('div', { className: 'sm' }, 'Ứng dụng đang mở không được chọn sẵn. Hãy thoát nó trước nếu muốn dọn.')), foot(sum(c), c.length, btn('Xong', () => { st.group = null; render(); }, 'pri'), 'mục đã chọn')]; }
    const safe = sum(G.filter((x) => x.level === 'safe').flatMap((x) => x.items).filter((i) => i.on)), rev = sum(G.filter((x) => x.level !== 'safe').flatMap(real));
    const line = (x) => h('div', { className: 'r' }, h('label', {}, check('care', (x.id === 'dupes' ? real(x) : x.items).map((i) => i.id), x.name), name(x.name, x.why)), h('span', { className: 'sz' }, size(sum(real(x)))), btn('Xem', () => { st.group = x.id; render(); }, 'link', { 'aria-label': 'Xem ' + x.name }));
    const S1 = G.filter((x) => x.level === 'safe'), S2 = G.filter((x) => x.level !== 'safe');
    if (!G.length) return pg(h('div', { className: 'banner ok' }, h('div', {}, h('h1', {}, 'Máy đang gọn'), h('p', {}, 'Không còn gì đáng dọn trong các phần đã quét.')), art('broom')), cards(), h('div', {}, btn('Quét lại', () => scan('care'))));
    return [pg(h('div', { className: 'banner' }, h('div', {}, h('h1', {}, safe ? `Có thể dọn ngay ${size(safe)}` : 'Không còn rác an toàn để dọn'), rev > 0 && h('p', {}, `${safe ? 'Thêm ' : 'Còn '}${size(rev)} nữa nếu bạn xem qua vài mục bên dưới.`)), art('broom')),
      cards(),
      S1.length > 0 && h('div', { className: 'sec' }, h('h2', { className: 'g' }, 'An toàn, đã chọn sẵn'), box(S1.map(line))), S2.length > 0 && h('div', { className: 'sec' }, h('h2', { className: 'y' }, 'Nên xem trước khi dọn'), box(S2.map(line)))),
    h('div', { className: 'foot' }, h('div', {}, h('b', {}, size(sum(pick))), ' đã chọn, sẽ vào Thùng rác'), btn('Quét lại', () => scan('care')), btn(pick.length ? `Dọn ${size(sum(pick))}` : 'Dọn', run, 'pri', { disabled: !pick.length }))];
  },
  apps() {
    const tabs = seg(st.tabA, [['apps', st.apps ? `Đã cài, ${num(st.apps.length)}` : 'Đã cài'], ['orphans', st.orphans ? `Sót lại sau khi gỡ, ${num(st.orphans.length)}` : 'Sót lại sau khi gỡ'], ['updates', newApps().length ? `Bản mới, ${num(newApps().length)}` : 'Bản mới']], (t) => { st.tabA = t; render(); if (t === 'orphans' && !st.orphans && !st.busy.orphans) scan('orphans'); if (t === 'apps' && !st.apps && !st.busy.apps) scan('apps'); });
    if (st.tabA === 'updates') return PAGES.updates(tabs);
    if (st.tabA === 'orphans') {
      if (st.busy.orphans || !st.orphans) return st.err.orphans ? pg(tabs, errBox('orphans'), btn('Thử lại', () => scan('orphans'))) : working('orphans', 'Đang tìm dữ liệu sót lại', 'apps');
      const l = st.orphans.flatMap((g) => g.items), c = l.filter((i) => st.sel.orphans.has(i.id));
      return [pg(head('Ứng dụng', 'Dữ liệu của những ứng dụng không còn trên máy. Không có gì được chọn sẵn.', btn('Quét lại', () => scan('orphans'))), tabs, result('orphans'),
        l.length ? box(st.orphans.map((g) => [h('div', { className: 'r' }, h('label', {}, check('orphans', g.items.map((i) => i.id), g.name), name(g.name, `${g.bid}, đổi lần cuối ${ago(g.last)}`, true)), h('span', { className: 'sz' }, size(g.size)), btn(st.open[g.bid] ? 'Ẩn' : 'Xem', () => { st.open[g.bid] = !st.open[g.bid]; render(); }, 'link')), st.open[g.bid] && g.items.map((i) => row('orphans', i))])) : h('div', { className: 'note' }, art('apps'), h('div', {}, h('b', {}, 'Không thấy dữ liệu sót nào chắc chắn'), h('div', { className: 'sm' }, 'Dọn Dẹp chỉ liệt kê khi trên máy không còn ứng dụng nào cùng hãng và dữ liệu đã nằm yên hơn 30 ngày.')))),
      foot(sum(c), c.length, btn('Chuyển vào Thùng rác', async () => { const r = await trash('orphans', c, dd.orphansTrash, 'apps'); if (r) { drop('orphans', new Set(r.done)); render(); } }, 'pri', { disabled: !c.length }))];
    }
    if (st.busy.apps || !st.apps) return st.err.apps ? pg(errBox('apps'), btn('Thử lại', () => scan('apps'))) : working('apps', 'Đang đọc danh sách ứng dụng', 'apps');
    const used = (a) => (a.running ? 'Đang mở' : a.used ? 'Mở ' + ago(a.used) : 'Chưa rõ lần mở cuối');
    const list = h('div', { className: 'box scr' }), draw = () => list.replaceChildren(...st.apps.filter((a) => a.name.toLowerCase().includes(st.f.q.toLowerCase())).sort((a, b) => (st.f.asort === 'size' ? b.size - a.size : st.f.asort === 'old' ? (a.used || 1e15) - (b.used || 1e15) : a.name.localeCompare(b.name, 'vi'))).map((a) => h('button', { className: 'r' + (st.app?.id === a.id ? ' sel' : ''), 'aria-label': 'Chọn ' + a.name, onclick: () => choose(a) }, ico(a), name(a.name, used(a)), h('span', { className: 'sz' }, size(a.size))))); draw();
    return h('div', { className: 'pg fix' }, head('Ứng dụng', 'Gỡ hẳn, hoặc đặt lại như mới. Ứng dụng của macOS không hiện ở đây.', btn('Quét lại', () => scan('apps'))), tabs, result('apps'),
      h('div', { className: 'split grow' }, h('div', { className: 'lft' }, h('div', { className: 'tools', style: 'flex-wrap:nowrap' }, h('input', { type: 'search', placeholder: 'Tìm ứng dụng', 'aria-label': 'Tìm ứng dụng', value: st.f.q, oninput: (e) => { st.f.q = e.target.value; draw(); } }), sel(st.f.asort, [['name', 'Theo tên'], ['old', 'Lâu chưa mở'], ['size', 'Nặng nhất']], (v) => { st.f.asort = v; draw(); }, 'Sắp xếp')), list), panel(used)));
  },
  files() {
    const k = st.tabF, tabs = seg(k, [['large', 'Tệp lớn'], ['downloads', 'Tải về'], ['dupes', 'Tệp trùng'], ['similar', 'Ảnh giống nhau'], ['models', 'Model AI']], (t) => { st.tabF = t; render(); }); if (!['large', 'dupes'].includes(k)) return PAGES[k](tabs);
    if (st.busy[k]) return working(k, k === 'large' ? 'Đang tìm tệp lớn' : 'Đang so nội dung tệp', k);
    if (!st[k]) return h('div', { className: 'pg fix' }, head('Tệp cá nhân', 'Không có gì được chọn sẵn, vì đây là tệp của bạn.'), tabs, errBox(k), h('div', { className: 'hero grow' }, h('div', {}, h('div', {}, h('h1', {}, k === 'large' ? 'Tệp nào đang chiếm chỗ?' : 'Tìm các bản giống hệt nhau'), h('p', {}, k === 'large' ? 'Quét thư mục cá nhân, trừ thư viện Ảnh. macOS có thể hỏi quyền đọc Tải về, Tài liệu và Màn hình nền.' : 'So toàn bộ nội dung các tệp từ 1 MB, không chỉ so tên. Mỗi nhóm luôn giữ lại một bản.')), h('div', { className: 'tools' }, btn('Quét', () => scan(k), 'pri big'), where(k))), art(k)));
    if (k === 'dupes') { const g = st.dupes, c = g.flat().filter((i) => st.sel.dupes.has(i.id));
      return [pg(head('Tệp cá nhân', g.length ? `${num(g.length)} nhóm trùng, bớt được khoảng ${size(g.reduce((a, x) => a + sum(x.slice(1)), 0))}.` : 'Các tệp từ 1 MB đều khác nhau.', where(k), btn('Quét lại', () => scan(k))), tabs, errBox(k), result(k), g.length > 0 && h('div', { className: 'tools' }, btn('Chọn các bản thừa', () => { st.sel.dupes = new Set(g.flatMap((x) => x.slice(1)).map((i) => i.id)); render(); }), btn('Bỏ chọn', () => { st.sel.dupes.clear(); render(); })),
        g.slice(0, st.lim.dupes).map((x) => h('div', { className: 'sec' }, x.every((i) => st.sel.dupes.has(i.id)) && h('span', { className: 'warn' }, 'Hãy chừa lại ít nhất một bản'), box(x.map((i, n) => row('dupes', i, null, n === 0 ? tag('Giữ', 'g') : btn('Giữ bản này', () => { x.splice(n, 1); x.unshift(i); st.sel.dupes.delete(i.id); render(); }, 'link', { 'aria-label': 'Giữ bản này: ' + i.dir + '/' + i.name })))))), more('dupes', g.length)), foot(sum(c), c.length, btn('Chuyển vào Thùng rác', async () => { const r = await trash('dupes', c, dd.dupesTrash, 'dupes'); if (r) { drop('dupes', new Set(r.done)); render(); } }, 'pri', { disabled: !c.length }))]; }
    const f = st.f, l = st.large.filter((i) => !f.type || i.type === f.type).sort((a, b) => (f.sort === 'old' ? a.used - b.used : b.size - a.size)); const c = st.large.filter((i) => st.sel.large.has(i.id));
    return [pg(head('Tệp cá nhân', `${num(l.length)} tệp, tổng ${size(sum(l))}. Không có gì được chọn sẵn.`, where(k), btn('Quét lại', () => scan(k))), tabs, errBox(k), result(k),
      h('div', { className: 'tools' }, sel(f.min, [[5e7, 'Từ 50 MB'], [1e8, 'Từ 100 MB'], [5e8, 'Từ 500 MB'], [1e9, 'Từ 1 GB']], (v) => { f.min = +v; scan('large'); }, 'Dung lượng'), sel(f.type, [['', 'Mọi loại'], ['video', 'Video'], ['image', 'Ảnh'], ['audio', 'Âm thanh'], ['archive', 'Tệp nén, bộ cài'], ['doc', 'Tài liệu'], ['project', 'Dự án, máy ảo'], ['other', 'Khác']], (v) => { f.type = v; render(); }, 'Loại tệp'), sel(f.sort, [['size', 'Nặng nhất trước'], ['old', 'Lâu chưa mở trước']], (v) => { f.sort = v; render(); }, 'Sắp xếp')),
      l.length ? box(l.slice(0, st.lim.large).map((i) => row('large', i, `${i.dir}, mở ${ago(i.used)}`))) : h('div', { className: 'note' }, h('div', {}, h('b', {}, 'Không có tệp nào khớp'), h('div', { className: 'sm' }, 'Thử hạ mức dung lượng hoặc đổi loại tệp.'))), more('large', l.length)), foot(sum(c), c.length, btn('Chuyển vào Thùng rác', async () => { const r = await trash('large', c, dd.largeTrash, 'large'); if (r) { drop('large', new Set(r.done)); render(); } }, 'pri', { disabled: !c.length }), hiddenNote(c, l))];
  },
  map() {
    if (st.busy.map) return working('map', 'Đang đo từng thư mục', 'large');
    if (!st.map) return hero('large', errBox('map'), h('div', {}, h('h1', {}, 'Dung lượng nằm ở đâu?'), h('p', {}, 'Vẽ ổ đĩa thành các ô to nhỏ theo dung lượng. Bấm vào ô để đi vào bên trong.')), btn('Vẽ bản đồ', () => scan('map'), 'pri big'));
    const n = st.node; return h('div', { className: 'pg fix' }, head(st.trail.length ? `${n.name}, ${size(n.size)}` : `${size(n.size)} đang dùng nằm ở đâu`, n.path || (st.trail.length ? null : 'Bấm vào một ô để đi vào bên trong.'), btn('Quét lại', () => scan('map'))), result('map'),
      h('div', { className: 'crumbs', 'aria-label': 'Vị trí' }, st.crumbs.map((c, i) => [i > 0 && h('span', { className: 'sm' }, '›'), i === st.crumbs.length - 1 ? h('b', {}, c) : btn(c, () => dive(st.trail.slice(0, i), st.crumbs.slice(0, i + 1)), 'link')]), !st.trail.length && h('span', { className: 'sm' }, `Còn trống ${size(st.map.disk.free)} trên ${size(st.map.disk.total)}${st.map.full ? '' : '. Mail, Tin nhắn và dữ liệu riêng của app chưa được đo.'}`)), h('div', { className: 'map grow', id: 'map' }));
  },
  start(tabs) {
    const s = st.start; if (!s) return pg(head('Tăng tốc', 'Đang đọc…'), tabs); const L = st.login;
    const flip = (i) => async (e) => { e.target.disabled = true; const r = await dd.startupSet(i.id, e.target.checked); if (r.reload || r.ok) { if (i.kind === 'login') st.login = await dd.loginItems(); else st.start = await dd.startup(); } st.err.start = r.ok ? null : `macOS không cho Dọn Dẹp đổi “${i.name}”. Hãy đổi trong Cài đặt hệ thống.`; render(); };
    const line = (i, d) => h('label', { className: 'r' }, h('div', { className: 'ico' }, i.name[0]), name(i.name, d, true), i.broken && tag('Hỏng', 'y'), h('input', { type: 'checkbox', className: 'sw', role: 'switch', checked: i.on, 'aria-label': i.name, onchange: flip(i) })); const on = s.items.filter((i) => i.on).length;
    return pg(head('Tăng tốc', 'Tắt bớt để máy khởi động nhanh hơn. Tắt không xóa ứng dụng, bật lại lúc nào cũng được.'), tabs, errBox('start'),
      h('div', { className: 'sec' }, h('h2', {}, `Chạy nền, ${num(on)} mục đang bật`), s.items.length ? box(s.items.map((i) => line(i, i.broken ? 'Chương trình này không còn trên máy' : i.label))) : h('div', { className: 'note' }, 'Không có mục chạy nền nào của ứng dụng bạn cài.')),
      h('div', { className: 'sec' }, h('h2', {}, 'Mở cửa sổ khi đăng nhập'), !L ? box(h('div', { className: 'r' }, name('Đọc danh sách từ macOS', 'macOS sẽ hỏi cho phép Dọn Dẹp dùng System Events.'), btn('Đọc danh sách', async () => { st.login = await dd.loginItems(); render(); }))) : L.denied ? box(h('div', { className: 'r' }, name('Chưa được phép', 'Bật Dọn Dẹp trong Quyền riêng tư & Bảo mật, mục Tự động hóa.'), btn('Thử lại', async () => { st.login = await dd.loginItems(); render(); }))) : L.items.length ? box(L.items.map((i) => line(i, i.path))) : h('div', { className: 'note' }, 'Không có ứng dụng nào.')),
      h('div', { className: 'sec' }, h('h2', {}, 'Do hệ thống quản lý'), box(h('div', { className: 'r' }, name(`${num(s.system)} mục cài cho mọi người dùng`, 'Chỉ đổi được trong Cài đặt hệ thống của macOS.'), btn('Mở Cài đặt hệ thống', () => dd.openLogin())))));
  },
  hist() {
    const l = st.hist; if (!l) return pg(head('Lịch sử'));
    return pg(head('Lịch sử', 'Ghi lại từng tệp từng nằm ở đâu, để bạn kéo về đúng chỗ nếu cần. Chỉ lưu trên máy này.', l.length > 0 && btn('Xóa lịch sử', async () => { if (await modal('Xóa lịch sử dọn?', 'Chỉ xóa phần ghi chép, không động tới tệp nào.', null, 'Xóa lịch sử', null)) { await dd.historyClear(); go(); } })),
      box(h('div', { className: 'r' }, name('Thùng rác', st.trash == null ? 'Có thể còn tệp bạn vừa dọn.' : st.trash ? `Đang giữ ${size(st.trash)}.` : 'Đang trống.'), btn('Mở Thùng rác', () => dd.openTrash()), btn('Dọn Thùng rác…', emptyTrash, '', { disabled: st.trash === 0 }))),
      l.length ? box(l.map((x, n) => h('div', { className: 'r' }, name(x.tool, `${x.bad ? `${num(x.bad)} mục giữ nguyên. ` : ''}${new Date(x.at).toLocaleString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}, ${num(x.count)} mục`), h('span', { className: 'sz' }, size(x.bytes)), btn('Xem gồm những gì', async () => { const { items: it, failed: ng } = await dd.historyItems(n); modal(x.tool, `${num(x.count)} mục, ${size(x.bytes)}. Muốn lấy lại, mở Thùng rác rồi kéo tệp về thư mục ghi bên dưới.`, h('div', {}, it.length > 0 && box(it.map((i) => h('div', { className: 'r' }, name(i.name, i.from, true), h('span', { className: 'sz' }, size(i.size))))), ng.length > 0 && [h('h2', { className: 'y', style: 'margin:14px 0 8px' }, 'Giữ nguyên, và lý do'), box(ng.map((f) => h('div', { className: 'r' }, name(f.name, f.why))))]), null, null); }, 'link')))) : h('div', { className: 'note' }, 'Chưa dọn lần nào.'));
  },
  set() {
    const s = st.set; if (!s) return pg(head('Cài đặt'));
    const t = (k, a, b) => h('label', { className: 'r' }, name(a, b), h('input', { type: 'checkbox', className: 'sw', role: 'switch', checked: s[k], 'aria-label': a, onchange: async (e) => { st.set = await dd.setSetting(k, e.target.checked); render(); } })), u = s.update;
    const act = async (f) => { st.err.up = null; try { await f(); } catch (e) { st.err.up = String(e.message || e).replace(/^.*?Error: /, ''); } st.up = st.up === 'ready' ? 'ready' : null; st.set = await dd.settings(); st.home = await dd.home(); render(); };
    return pg(head('Cài đặt', 'Mọi việc dọn dẹp diễn ra ngay trên máy bạn.'),
      h('div', { className: 'card', id: 'up' }, h('div', { className: 't' }, h('div', {}, h('h2', {}, u ? `Có bản mới ${u.version}` : 'Cập nhật'), h('p', {}, u ? `Bạn đang dùng ${s.version}. Tải về khoảng ${size(u.size)}.` : `Bạn đang dùng Dọn Dẹp ${s.version}.${s.lastCheck ? ` Kiểm tra lần cuối ${ago(s.lastCheck)}, chưa có bản mới.` : ''}`)), u ? tag('Bản mới', 'g') : btn(st.up === 'check' ? 'Đang kiểm tra…' : 'Kiểm tra bản mới', () => { st.up = 'check'; render(); act(() => dd.updateCheck()); }, '', { disabled: st.up === 'check' })),
        u && u.notes.length > 0 && h('ul', {}, u.notes.map((n) => h('li', {}, n))), errBox('up'),
        u && (st.up === 'get' ? h('div', { className: 'load', role: 'progressbar', 'aria-label': 'Đang tải' }, h('i', { id: 'upbar', style: `width:${st.pct || 0}%` })) : st.up === 'ready' ? [h('div', {}, 'Đã tải xong và khớp mã kiểm tra. Khi bộ cài mở ra, kéo cây chổi vào Ứng dụng và chọn Thay thế.'), h('div', { className: 'b' }, btn('Mở bộ cài và thoát', async () => { if (!await dd.updateOpen()) { st.up = null; st.err.up = 'Không mở được bộ cài. Hãy tải lại.'; render(); } }, 'pri'))] : h('div', { className: 'b' }, btn('Tải bản ' + u.version, () => { st.up = 'get'; st.pct = 0; render(); act(async () => { try { await dd.updateGet(); st.up = 'ready'; } catch (e) { st.up = null; throw e; } }); }, 'pri'))),
        h('label', { className: 't' }, h('div', { className: 'sm' }, 'Tự kiểm tra mỗi ngày. Việc này chỉ kết nối tới GitHub và không gửi dữ liệu của bạn.'), h('input', { type: 'checkbox', className: 'sw', role: 'switch', checked: s.autoUpdate, 'aria-label': 'Tự kiểm tra bản mới', onchange: async (e) => { st.set = await dd.setSetting('autoUpdate', e.target.checked); render(); } }))),
      box(t('login', 'Mở cùng máy', 'Chạy ẩn trên thanh menu'), t('menuText', 'Hiện % CPU trên thanh menu', 'Tắt thì chỉ còn biểu tượng cây chổi'), t('alerts', 'Cảnh báo', 'Khi ổ đĩa còn dưới 10 GB hoặc bộ nhớ quá tải'), s.alerts && h('div', { className: 'r' }, name('Tạm tắt cảnh báo', s.snooze > Date.now() ? `Đến ${new Date(s.snooze).toLocaleDateString('vi-VN')}` : 'Đang hiện như thường'), sel('', [['', s.snooze > Date.now() ? 'Đổi…' : 'Không tạm tắt'], ['0', 'Bật lại ngay'], ['1', 'Trong 1 ngày'], ['3', 'Trong 3 ngày'], ['7', 'Trong 7 ngày']], async (v) => { st.set = await dd.setSnooze(+v); render(); }, 'Tạm tắt cảnh báo')), t('dark', 'Đổi màu theo macOS', 'Tắt thì luôn sáng'), h('div', { className: 'r' }, name('Danh sách bỏ qua', s.ignored ? `${num(s.ignored)} mục không bao giờ hiện khi quét` : 'Chưa có mục nào'), btn('Xem và sửa', ignoreBox, '', { disabled: !s.ignored }))),
      h('div', { className: 'sec' }, h('h2', {}, 'Nút Quét máy kiểm tra những gì'), box([['junk', 'Rác, nhật ký và bộ cài'], ['dupes', 'Tệp tải về bị trùng'], ['orphans', 'Dữ liệu của ứng dụng đã gỡ'], ['speed', 'Ứng dụng làm chậm máy'], ['protect', 'Các lớp bảo vệ của macOS'], ['updates', 'Bản mới của ứng dụng', 'Cần mạng. Hỏi Apple và máy chủ của từng hãng.']].map(([k, a, b]) => h('label', { className: 'r' }, name(a, b), h('input', { type: 'checkbox', className: 'sw', role: 'switch', checked: !s.careOff.includes(k), 'aria-label': 'Quét: ' + a, onchange: async (e) => { st.set = await dd.setCare(k, e.target.checked); render(); } }))))),
      h('div', { className: 'card' }, h('div', { className: 't' }, h('div', {}, h('h2', {}, 'Quyền toàn ổ đĩa, không bắt buộc'), h('p', {}, 'Chỉ cần nếu bạn muốn dọn đính kèm Mail, bản sao lưu iPhone, cache của app App Store, dấu vết Safari, hoặc xem quyền ứng dụng.')), tag(s.full ? 'Đã bật' : 'Chưa bật', s.full ? 'g' : '')), !s.full && [h('ol', {}, h('li', {}, 'Bấm nút dưới đây, rồi bấm dấu + và chọn Dọn Dẹp.'), h('li', {}, 'Nếu macOS hỏi, chọn ', h('b', {}, 'Bỏ qua các biện pháp bảo vệ hệ thống'), ' để cấp toàn bộ. Chọn thư mục thì chỉ cấp một phần.'), h('li', {}, 'Mở lại Dọn Dẹp.')), h('div', { className: 'warn' }, 'Quyền này cho app đọc mọi tệp trên máy, kể cả tin nhắn và email. Không bật thì các phần khác vẫn chạy.'), h('div', { className: 'b' }, btn('Mở Cài đặt hệ thống', () => dd.openPrivacy()), btn('Mở lại Dọn Dẹp', () => dd.relaunch()))]));
  },
};
async function ignoreBox() { const wrap = h('div', {}), draw = (l) => wrap.replaceChildren(l.length ? box(l.map((i) => h('div', { className: 'r' }, name(i.name, i.dir, true), btn('Bỏ khỏi danh sách', async () => draw(await dd.ignoreRemove(i.n)), 'link')))) : h('div', { className: 'note' }, 'Danh sách trống.')); draw(await dd.ignoreList()); await modal('Danh sách bỏ qua', 'Các mục này không hiện trong lần quét sau.', wrap, null, null); go(); }

/* ---------- Gỡ ứng dụng ---------- */
async function choose(a) { st.app = { ...a, left: null, on: new Set() }; render(); const l = await dd.leftovers(a.id); if (!l || st.app?.id !== a.id) return; st.app.left = l; st.app.on = new Set(l.items.filter((i) => i.on).map((i) => i.id)); render(); }
function panel(used) {
  const a = st.app; if (!a) return h('div', { className: 'panel' }, art('apps'), h('div', { className: 'sm' }, 'Chọn một ứng dụng để xem nó để lại những gì.'));
  const live = st.apps.find((x) => x.id === a.id) || a, L = a.left?.items || [], W = L.filter((i) => i.work), C = L.filter((i) => !i.work), on = L.filter((i) => a.on.has(i.id));
  const grp = (t, d, l) => { if (!l.length) return null; const n = l.filter((i) => a.on.has(i.id)).length; return [h('div', { className: 'r' }, h('label', {}, h('input', { type: 'checkbox', checked: n === l.length, indeterminate: n > 0 && n < l.length, 'aria-label': t, onchange: (e) => { l.forEach((i) => (e.target.checked ? a.on.add(i.id) : a.on.delete(i.id))); render(); } }), name(t, d)), h('span', { className: 'sz' }, size(sum(l))), btn(st.open[t] ? 'Ẩn' : 'Xem', () => { st.open[t] = !st.open[t]; render(); }, 'link', { 'aria-label': 'Xem ' + t })), st.open[t] && l.map((i) => h('div', { className: 'r' }, h('label', {}, h('input', { type: 'checkbox', checked: a.on.has(i.id), 'aria-label': i.name, onchange: (e) => { e.target.checked ? a.on.add(i.id) : a.on.delete(i.id); render(); } }), name(i.name, i.where + (i.match === 'name' ? ', chỉ trùng tên' : ''), true)), h('span', { className: 'sz' }, size(i.size))))]; };
  return h('div', { className: 'panel' }, h('div', { className: 'who' }, ico(live), h('div', {}, a.name, h('small', {}, [a.version && 'Phiên bản ' + a.version, used(a)].filter(Boolean).join(', ')))),
    box(h('div', { className: 'r' }, name('Ứng dụng', a.store ? 'Cài từ App Store' : 'Trong thư mục Ứng dụng'), h('span', { className: 'sz' }, size(a.size))), grp('Dữ liệu làm việc', 'Có thể chứa dự án của bạn', W), grp('Cache và cài đặt', `${num(C.length)} mục`, C)),
    !a.left && h('div', { className: 'sm' }, 'Đang tìm dữ liệu đi kèm…'), a.left?.shared && h('div', { className: 'warn' }, 'Có một bản cài khác dùng chung dữ liệu, nên chỉ gỡ ứng dụng.'), W.some((i) => !a.on.has(i.id)) && h('div', { className: 'warn' }, 'Dữ liệu làm việc chưa được chọn hết. Hãy xem trước khi xóa.'), a.running && h('div', { className: 'warn' }, 'Ứng dụng đang mở. Hãy thoát nó trước khi gỡ.'),
    btn(on.length ? `Đặt lại, bỏ ${size(sum(on))} dữ liệu` : 'Đặt lại như mới', async () => { const l = on; if (!await modal(`Đặt lại ${a.name}?`, 'Ứng dụng vẫn còn, nhưng dữ liệu và thiết lập bên dưới vào Thùng rác. Bạn có thể phải đăng nhập lại.' + (l.some((i) => i.work) ? ' Trong đó có dữ liệu làm việc.' : ''), preview(l), 'Đặt lại', 'apps')) return; const r = await dd.resetApp(a.id, l.map((i) => i.id)); if (!r) return; st.res.apps = r; choose(live); }, '', { disabled: !a.left || a.running || a.left.shared || !on.length, title: on.length ? '' : 'Tích ít nhất một mục dữ liệu ở trên' }),
    btn(`Gỡ và lấy lại ${size(a.size + sum(on))}`, async () => { if (!await modal(`Gỡ ${a.name}?`, `Ứng dụng và ${num(on.length)} mục đi kèm sẽ vào Thùng rác.`, on.length ? preview(on) : null, 'Gỡ ứng dụng', 'apps')) return; const r = await dd.uninstall(a.id, on.map((i) => i.id)); if (!r) return; st.res.apps = r; if (r.done.includes(a.id)) { drop('apps', new Set([a.id])); st.app = null; } render(); }, 'pri', { disabled: !a.left || a.running }));
}

/* ---------- Bản đồ ---------- */
async function dive(trail, crumbs) { const n = await dd.mapOpen(trail); if (!n) return; st.trail = trail; st.crumbs = crumbs; st.node = n; render(); }
/** Xếp ô theo kiểu "squarified": các ô gần vuông, diện tích đúng theo dung lượng. */
function squarify(v, x, y, w, hh) {
  const out = [], tot = v.reduce((a, i) => a + i.size, 0); if (!tot) return out; const k = w * hh / tot, l = v.map((i) => ({ i, a: i.size * k })); let p = 0;
  while (p < l.length) { const s = Math.min(w, hh); let r = [], ra = 0, best = Infinity; while (p < l.length) { const a = ra + l[p].a, mx = Math.max(...r.map((q) => q.a), l[p].a), mn = Math.min(...r.map((q) => q.a), l[p].a), q = Math.max(s * s * mx / (a * a), a * a / (s * s * mn)); if (q > best) break; best = q; r.push(l[p]); ra = a; p++; }
    const t = ra / s; let o = 0; for (const q of r) { const d = q.a / t; out.push(w >= hh ? [q.i, x, y + o, t, d] : [q.i, x + o, y, d, t]); o += d; } if (w >= hh) { x += t; w -= t; } else { y += t; hh -= t; } } return out;
}
function drawMap() {
  const m = $('#map'); if (!m) return; const W = m.clientWidth, H = m.clientHeight, n = st.node, tone = 'abcdef'; if (!W || !H) return;
  const v = n.kids.map((k) => ({ ...k })); if (n.rest > n.size * 0.004) v.push({ name: 'Các mục nhỏ khác', size: n.rest, tone: 'z', sys: true }); v.sort((a, b) => b.size - a.size);
  if (!v.length) return m.replaceChildren(h('div', { className: 'note' }, 'Không có tệp nào đủ lớn để vẽ.'));
  m.replaceChildren(...squarify(v, 0, 0, W, H).map(([k, x, y, w, hh], q) => { const small = w < 90 || hh < 58, none = w < 44 || hh < 24, t = k.tone || tone[(st.trail.length + q) % 6];
    return h('button', { className: 't' + t + (small ? ' tiny' : ''), disabled: !!k.sys || (!k.open && !k.leaf), title: `${k.name}, ${size(k.size)}`, 'aria-label': `${k.name}, ${size(k.size)}`, style: `left:${x}px;top:${y}px;width:${Math.max(0, w - 6)}px;height:${Math.max(0, hh - 6)}px;padding:${none ? 0 : ''}`, onclick: () => (k.open ? dive([...st.trail, k.i], [...st.crumbs, k.name]) : leafBox(k)) }, !none && [h('span', { className: 'n', style: small ? 'white-space:nowrap' : '' }, k.name, !small && hh > 90 && k.sys && k.tone === 'z' && !st.trail.length && h('small', {}, 'Không đụng vào')), !(small && hh < 40) && h('span', { className: 's', style: small ? '' : `font-size:${Math.max(15, Math.min(34, Math.sqrt(w * hh) / 8))}px` }, size(k.size))]); }));
}
async function leafBox(k) {
  const t = [...st.trail, k.i], show = btn('Hiện trong Finder', () => dd.mapReveal(t)); if (!await modal(k.name, `${size(k.size)}, trong ${st.node.path || st.node.name}.`, h('div', {}, show, !k.can && h('p', {}, 'Mục này nằm ngoài vùng Dọn Dẹp được phép xóa.')), k.can ? 'Chuyển vào Thùng rác' : null, 'large')) return;
  const r = await dd.mapTrash(t); if (r) st.res.map = r; dive(st.trail, st.crumbs);
}
let rs; new ResizeObserver(() => { clearTimeout(rs); rs = setTimeout(() => st.page === 'map' && drawMap(), 60); }).observe(main);

async function start() {
  const s = await dd.settings(); if (s.welcomed) return go('care'); st.welcome = true; $('#nav').inert = true; st.welcome = false; nav(); st.welcome = true;
  main.replaceChildren(hero('broom', h('div', {}, h('h1', {}, 'Chào mừng đến với Dọn\u00a0Dẹp'), h('p', {}, 'Dọn máy gọn gàng mà không sợ xóa nhầm.')), box(['Bạn xem trước, tệp vào Thùng rác chứ không mất ngay', 'Dùng được ngay, chỉ hỏi quyền khi bạn cần thêm', 'Không gửi dữ liệu của bạn đi đâu'].map((t) => h('div', { className: 'r' }, ic('ok'), h('div', { className: 'nm' }, t)))), btn('Bắt đầu', async () => { $('#nav').inert = false; await dd.setSetting('welcomed', true); st.welcome = false; go('care'); }, 'pri big')));
}
