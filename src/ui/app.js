'use strict';
const $ = (s) => document.querySelector(s);
const main = $('#main');
const NAV = [['home', 'Tổng quan'], ['junk', 'Dọn rác'], ['apps', 'Gỡ ứng dụng'], ['large', 'Tệp lớn và cũ'], ['dupes', 'Tệp trùng']];
const st = { page: 'home', busy: {}, prog: {}, junk: null, large: null, dupes: null, apps: null, sel: { junk: new Set(), large: new Set(), dupes: new Set() }, open: new Set(), res: {}, limit: {}, f: { min: 1e8, age: 0, type: '', q: '' }, root: {} };
const sum = (a) => a.reduce((t, i) => t + i.size, 0);
const btn = (t, f, c = '', x = {}) => h('button', { className: 'btn ' + c, onclick: f, ...x }, t);
const items = (k) => (k === 'dupes' ? (st.dupes || []).flat() : k === 'junk' ? st.junk?.items || [] : st[k] || []);
const chosen = (k) => items(k).filter((i) => st.sel[k].has(i.id));

function nav() {
  const add = ([id, t]) => h('button', { 'aria-current': st.page === id ? 'page' : null, onclick: () => go(id) }, ic(id), h('span', {}, t), st.busy[id] ? h('small', {}, 'đang quét') : id === 'junk' && st.junk ? h('small', {}, size(sum(st.junk.items))) : null);
  $('#nav').replaceChildren(h('div', { className: 'brand' }, art('icon'), 'Dọn Dẹp'), ...NAV.map(add), h('div', { className: 'sp' }), add(['set', 'Cài đặt']), h('div', { className: 'by' }, 'clone app by Minhanh12o'));
}
function go(p) { st.page = p; render(); if (p === 'home' || p === 'set') load(p); if (p === 'apps' && !st.apps && !st.busy.apps) scan('apps'); }
async function load(p) { if (p === 'home') st.home = await dd.overview(); else st.set = await dd.settings(); if (st.page === p) render(); }
function render() { if (st.welcome) return; nav(); const y = $('.body')?.scrollTop || 0; const same = main.dataset.p === st.page; main.dataset.p = st.page; main.replaceChildren(...[PAGES[st.page]()].flat(9).filter(Boolean)); if (same && $('.body') && y) $('.body').scrollTop = y; }
const head = (t, d, ...act) => h('header', {}, h('div', {}, h('h1', {}, t), d && h('p', {}, d)), h('div', { className: 'act' }, act));

async function scan(k) {
  st.busy[k] = true; st.res[k] = null; st.err = null; render();
  try {
    const r = await (k === 'large' ? dd.large({ root: st.root.large?.path, min: st.f.min }) : k === 'dupes' ? dd.dupes({ root: st.root.dupes?.path }) : dd[k]());
    if (r) {
      if (k === 'junk') { st.junk = r; st.sel.junk = new Set(r.items.filter((i) => i.on).map((i) => i.id)); }
      else { st[k] = r.items || r.groups || r.apps; if (st.sel[k]) st.sel[k].clear(); if (k === 'apps') loadIcons(); }
      st.limit[k] = 200;
    }
  } catch (e) { st.err = String(e.message || e); }
  st.busy[k] = false; render();
}
async function loadIcons() { for (const a of st.apps) { a.ico = await dd.icon(a.id); const e = document.getElementById('i' + a.id); if (e && a.ico) e.replaceWith(h('img', { className: 'ico', src: a.ico, alt: '', id: 'i' + a.id, style: 'background:none' })); } }
dd.onGo((k) => go(k));
dd.onProgress((m) => { const k = { scanJunk: 'junk', scanLarge: 'large', scanDupes: 'dupes', scanApps: 'apps' }[m.fn]; st.prog[k] = m.text; if (st.page === k && $('.now')) $('.now').textContent = m.text; });
const FN = { junk: 'scanJunk', large: 'scanLarge', dupes: 'scanDupes', apps: 'scanApps' };
const intro = (img, kids, c = '', x = {}) => h('div', { className: 'intro ' + c, ...x }, h('div', {}, kids), art(img));
const busy = (k, t) => intro(k, [h('h1', {}, t), h('div', { className: 'load' }, h('i')), h('div', { className: 'now' }, st.prog[k] || ''), btn('Dừng', () => dd.cancel(FN[k]))], 'busy', { role: 'status' });
const points = (...a) => h('ul', {}, a.map((t) => h('li', {}, ic('ok'), t)));
const errBox = () => st.err && h('div', { className: 'note bad' }, h('div', {}, h('b', {}, 'Quét chưa xong'), h('p', {}, st.err)));

/* ---------- Hộp thoại ---------- */
function modal(title, text, body, ok, okText, img = 'junk') {
  return new Promise((res) => {
    const end = (v) => { document.removeEventListener('keydown', key); $('#modal').replaceChildren(); res(v); };
    const key = (e) => { if (e.key === 'Escape') end(false); };
    document.addEventListener('keydown', key);
    const no = btn('Hủy', () => end(false));
    $('#modal').replaceChildren(h('div', { className: 'dlg', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('div', { className: 'top' }, art(img), h('div', {}, h('h2', {}, title), h('p', {}, text))), body && h('div', { className: 'ls' }, body), h('div', { className: 'end' }, no, btn(okText, () => end(ok ? ok() : true), 'pri'))));
    no.focus();
  });
}
async function remove(k) {
  const c = chosen(k); if (!c.length) return;
  const warn = k === 'junk' && c.some((i) => i.cat === 'backups');
  const ok = await modal(`Chuyển ${num(c.length)} mục vào Thùng rác?`, `Khoảng ${size(sum(c))}. Bạn vẫn lấy lại được cho đến khi dọn Thùng rác.${warn ? ' Trong đó có bản sao lưu iPhone hoặc iPad.' : ''}`,
    c.slice(0, 8).map((i) => h('div', { className: 'it flat' }, h('div', { className: 'nm' }, h('div', {}, i.name), h('small', {}, i.dir)), h('span', { className: 'sz' }, size(i.size)))).concat(c.length > 8 ? h('p', {}, `và ${num(c.length - 8)} mục nữa`) : []), null, 'Chuyển vào Thùng rác', k);
  if (!ok) return;
  const r = await dd[k + 'Trash'](c.map((i) => i.id)); drop(k, r); render();
}
function drop(k, r) {
  const d = new Set(r.done); st.res[k] = r; r.done.forEach((i) => st.sel[k]?.delete(i));
  if (k === 'junk') st.junk.items = st.junk.items.filter((i) => !d.has(i.id));
  else if (k === 'dupes') st.dupes = st.dupes.map((g) => g.filter((i) => !d.has(i.id))).filter((g) => g.length > 1);
  else st[k] = st[k].filter((i) => !d.has(i.id));
}
async function emptyTrash() {
  if (!await modal('Dọn Thùng rác?', 'Mọi thứ trong Thùng rác sẽ bị xóa hẳn, kể cả những tệp bạn bỏ vào từ trước. Không lấy lại được.', null, null, 'Xóa hẳn', 'junk')) return;
  const r = await dd.emptyTrash(); for (const k in st.res) st.res[k] = null;
  st.trashMsg = r.ok ? null : 'Chưa dọn được. Hãy cho phép Dọn Dẹp điều khiển Finder khi macOS hỏi, hoặc dọn Thùng rác trong Finder.'; if (st.page === 'home') load('home'); else render();
}
function result(k) {
  const r = st.res[k]; if (!r) return st.trashMsg ? h('div', { className: 'note bad' }, h('div', {}, h('b', {}, st.trashMsg))) : null;
  return [r.done.length > 0 && h('div', { className: 'note ok', role: 'status' }, ic('ok'), h('div', {}, h('b', {}, `Đã chuyển ${num(r.done.length)} mục, khoảng ${size(r.bytes)}, vào Thùng rác`), h('p', {}, 'Ổ đĩa chỉ trống thêm sau khi dọn Thùng rác.')), btn('Dọn Thùng rác…', emptyTrash)),
    r.failed.length > 0 && h('div', { className: 'note bad' }, h('div', {}, h('b', {}, `${num(r.failed.length)} mục giữ nguyên`), r.failed.slice(0, 5).map((f) => h('p', {}, `${f.name}: ${f.why}`)), r.failed.length > 5 && h('p', {}, `và ${num(r.failed.length - 5)} mục khác`)))];
}
function check(k, ids, label) {
  const n = ids.filter((i) => st.sel[k].has(i)).length;
  return h('input', { type: 'checkbox', checked: n > 0 && n === ids.length, indeterminate: n > 0 && n < ids.length, 'aria-label': label, onchange: (e) => { ids.forEach((i) => (e.target.checked ? st.sel[k].add(i) : st.sel[k].delete(i))); render(); } });
}
const row = (k, i, extra, flat) => h('div', { className: 'it' + (flat ? ' flat' : '') }, h('label', {}, check(k, [i.id], i.name), h('div', { className: 'nm' }, h('div', { title: i.path }, i.name), h('small', {}, i.dir))), extra, h('span', { className: 'sz' }, size(i.size)), btn('Hiện', () => dd.reveal(i.id), 'link', { 'aria-label': 'Hiện trong Finder: ' + i.name }));
const foot = (k) => { const c = chosen(k); return h('footer', {}, h('div', {}, h('b', {}, size(sum(c))), ` trong ${num(c.length)} mục đã chọn`), btn('Chuyển vào Thùng rác', () => remove(k), 'pri', { disabled: !c.length })); };
const more = (k, n) => n > st.limit[k] && btn(`Hiện thêm (còn ${num(n - st.limit[k])})`, () => { st.limit[k] += 300; render(); }, 'link');
const empty = (t, d) => h('div', { className: 'empty' }, art('broom'), h('h2', {}, t), h('p', {}, d));
const where = (k) => btn(st.root[k] ? 'Trong ' + st.root[k].name : 'Thư mục cá nhân', async () => { const r = await dd.pickFolder(); if (!r) return; if (r.error) { st.err = r.error; return render(); } st.root[k] = r; scan(k); }, '', { title: 'Chọn thư mục khác để quét' });
const fda = () => h('div', { className: 'note' }, art('lock'), h('div', {}, h('b', {}, 'Cấp quyền để quét đủ'), h('p', {}, 'Bật Dọn Dẹp trong Quyền truy cập toàn bộ ổ đĩa, rồi mở lại Dọn Dẹp. Thiếu quyền này, cache App Store, Mail, bản sao lưu iPhone và Thùng rác sẽ không được tính.')), btn('Mở Cài đặt', () => dd.openPrivacy()), btn('Mở lại Dọn Dẹp', () => dd.relaunch()));

const CI = { caches: 'bolt', sandbox: 'store', logs: 'file', dev: 'code', xcode: 'tool', installers: 'down', mail: 'mail', backups: 'phone', agents: 'set' };
const PAGES = {
  home() {
    const o = st.home; if (!o) return h('div', { className: 'body' });
    const j = st.junk ? sum(st.junk.items) : 0, u = o.disk.total - o.disk.free, pc = (x) => (100 * x / o.disk.total) + '%';
    return [head('Tổng quan', null), h('div', { className: 'body' }, result('home'),
      h('section', { className: 'hero' }, h('div', { className: 'tx' }, h('div', { className: 'n' }, size(o.disk.free), h('span', {}, ` trống trên ${size(o.disk.total)}`)),
        h('div', { className: 'bar', role: 'img', 'aria-label': `Đã dùng ${size(u)}, có thể dọn ${size(j)}` }, h('i', { className: 'u', style: `width:${pc(Math.max(0, u - j))}` }), h('i', { className: 'j', style: `width:${pc(j)}` })),
        h('div', { className: 'key' }, h('span', {}, h('i', { style: 'background:var(--used)' }), 'Đang dùng ', h('b', {}, size(u))), st.junk && h('span', {}, h('i', { style: 'background:var(--amb)' }), 'Rác tìm thấy ', h('b', {}, size(j)))),
        h('div', { className: 'go' }, st.junk ? btn('Xem rác tìm thấy', () => go('junk'), 'pri big') : btn(st.busy.junk ? 'Đang quét…' : 'Quét rác', () => { go('junk'); if (!st.busy.junk) scan('junk'); }, 'pri big'))), art('broom')),
      !o.full && fda(),
      h('div', { className: 'cards' }, [['junk', 'Dọn rác', 'Cache, nhật ký và bộ cài cũ'], ['apps', 'Gỡ ứng dụng', 'Gỡ kèm dữ liệu để lại'], ['large', 'Tệp lớn và cũ', 'Tệp nặng lâu không mở'], ['dupes', 'Tệp trùng', 'Luôn giữ lại một bản']].map(([k, t, d]) => h('button', { className: 'card', onclick: () => go(k) }, art(k), h('h2', {}, t), h('p', {}, d)))),
      h('div', { className: 'set' }, h('div', { className: 'rowline' }, h('div', { className: 'chip' }, ic('junk')), h('div', { className: 't' }, h('h2', {}, 'Thùng rác'), h('p', {}, o.trash == null ? 'Cần quyền ổ đĩa để biết dung lượng.' : o.trash ? `Đang giữ ${size(o.trash)}.` : 'Đang trống.')), btn('Dọn Thùng rác…', emptyTrash, '', { disabled: o.trash === 0 }))))];
  },
  junk() {
    if (st.busy.junk) return busy('junk', 'Đang tìm rác');
    if (!st.junk) return intro('junk', [errBox(), h('h1', {}, 'Dọn rác'), h('p', {}, 'Tìm những tệp mà máy tự tạo lại được, và những tệp cũ bạn có thể đã quên.'), points('Cache, nhật ký và rác lập trình', 'Bộ cài cũ, bản sao lưu iPhone', 'Luôn cho bạn xem trước khi dọn'), btn('Quét rác', () => scan('junk'), 'pri big')]);
    const { cats, items: all } = st.junk; const by = cats.map((c) => [c, all.filter((i) => i.cat === c.id)]).filter((x) => x[1].length);
    return [head('Dọn rác', `Tìm thấy ${size(sum(all))}. Mục cần bạn cân nhắc thì chưa được chọn sẵn.`, btn('Quét lại', () => scan('junk'))),
      h('div', { className: 'body' }, result('junk'), !st.junk.full && fda(), !by.length && empty('Máy đang gọn', 'Không còn rác nào đáng dọn.'),
        by.map(([c, l]) => { const o = st.open.has(c.id); return h('section', { className: 'set cat' }, h('div', { className: 'hd' }, check('junk', l.map((i) => i.id), c.name), h('button', { className: 't', 'aria-expanded': String(o), onclick: () => { o ? st.open.delete(c.id) : st.open.add(c.id); render(); } }, h('div', { className: 'chip' + (l.some((i) => i.on) ? '' : ' y') }, ic(CI[c.id])), h('div', {}, h('b', {}, c.name), h('p', {}, c.note)), ic('next')), h('span', { className: 'sz' }, size(sum(l)))), o && h('div', { className: 'its' }, l.slice(0, 400).map((i) => row('junk', i, i.running && h('span', { className: 'tag' }, 'đang mở'))))); })), foot('junk')];
  },
  large() {
    if (st.busy.large) return busy('large', 'Đang tìm tệp lớn');
    const f = st.f, sel = (v, opts, on) => h('select', { onchange: (e) => on(e.target.value) }, opts.map(([a, b]) => h('option', { value: a, selected: String(a) === String(v) }, b)));
    if (!st.large) return intro('large', [errBox(), h('h1', {}, 'Tệp lớn và cũ'), h('p', {}, 'Quét thư mục cá nhân, trừ Thư viện hệ thống và thư viện Ảnh. macOS có thể hỏi quyền đọc Tải về, Tài liệu và Màn hình nền.'), h('label', {}, 'Từ ', sel(f.min, [[5e7, '50 MB'], [1e8, '100 MB'], [5e8, '500 MB'], [1e9, '1 GB']], (v) => { f.min = +v; })), h('div', { className: 'key' }, btn('Quét', () => scan('large'), 'pri big'), where('large'))]);
    const l = st.large.filter((i) => (!f.age || Date.now() - i.used > f.age * 864e5) && (!f.type || i.type === f.type));
    // chỉ tính những tệp đang hiện, tránh xóa thứ đang bị bộ lọc che
    st.sel.large = new Set(l.filter((i) => st.sel.large.has(i.id)).map((i) => i.id));
    return [head('Tệp lớn và cũ', `${num(l.length)} tệp, tổng ${size(sum(l))}.`, where('large'), btn('Quét lại', () => scan('large'))),
      h('div', { className: 'tools' }, sel(f.min, [[5e7, 'Từ 50 MB'], [1e8, 'Từ 100 MB'], [5e8, 'Từ 500 MB'], [1e9, 'Từ 1 GB']], (v) => { f.min = +v; scan('large'); }), sel(f.age, [[0, 'Mọi thời điểm'], [180, 'Hơn 6 tháng chưa mở'], [365, 'Hơn 1 năm chưa mở']], (v) => { f.age = +v; render(); }), sel(f.type, [['', 'Mọi loại'], ['video', 'Video'], ['image', 'Ảnh'], ['audio', 'Âm thanh'], ['archive', 'Tệp nén, bộ cài'], ['doc', 'Tài liệu'], ['project', 'Dự án'], ['other', 'Khác']], (v) => { f.type = v; render(); })),
      h('div', { className: 'body' }, errBox(), result('large'), !l.length && empty('Không có tệp nào khớp', 'Thử hạ mức dung lượng hoặc đổi bộ lọc.'), l.length > 0 && h('div', { className: 'set' }, l.slice(0, st.limit.large).map((i) => row('large', i, h('span', { className: 'when' }, ago(i.used)), true))), more('large', l.length)), foot('large')];
  },
  dupes() {
    if (st.busy.dupes) return busy('dupes', 'Đang so nội dung tệp');
    if (!st.dupes) return intro('dupes', [errBox(), h('h1', {}, 'Tệp trùng'), h('p', {}, 'Tìm những tệp giống hệt nhau nằm ở nhiều nơi.'), points('So toàn bộ nội dung, không chỉ so tên', 'Xét các tệp từ 1 MB trở lên', 'Mỗi nhóm luôn giữ lại ít nhất một bản'), h('div', { className: 'key' }, btn('Tìm tệp trùng', () => scan('dupes'), 'pri big'), where('dupes'))]);
    const g = st.dupes, waste = g.reduce((a, x) => a + sum(x.slice(1)), 0);
    return [head('Tệp trùng', g.length ? `${num(g.length)} nhóm, có thể bớt khoảng ${size(waste)}.` : null, where('dupes'), btn('Quét lại', () => scan('dupes'))),
      g.length > 0 && h('div', { className: 'tools' }, btn('Chọn các bản thừa', () => { st.sel.dupes = new Set(g.flatMap((x) => x.slice(1)).map((i) => i.id)); render(); }), btn('Bỏ chọn', () => { st.sel.dupes.clear(); render(); }), h('span', {}, 'Bản được đánh dấu “giữ” nằm ngoài Tải về hoặc có từ trước.')),
      h('div', { className: 'body' }, errBox(), result('dupes'), !g.length && empty('Không có tệp trùng', 'Các tệp từ 1 MB trở lên đều khác nhau.'),
        g.slice(0, st.limit.dupes).map((x) => { const all = x.every((i) => st.sel.dupes.has(i.id)); return h('section', { className: 'set grp' }, h('div', { className: 'gh' }, h('b', {}, x[0].name), all ? h('span', { className: 'tag' }, 'hãy chừa lại một bản') : h('span', { className: 'when' }, `${x.length} bản`)), x.map((i, n) => row('dupes', i, n === 0 && h('span', { className: 'tag k' }, 'giữ'), true))); }), more('dupes', g.length)), foot('dupes')];
  },
  apps() {
    if (st.busy.apps || !st.apps) return st.err ? intro('apps', [errBox(), btn('Quét lại', () => scan('apps'))]) : busy('apps', 'Đang đọc danh sách ứng dụng');
    const box = h('div', { className: 'set' }); const draw = () => box.replaceChildren(...st.apps.filter((a) => a.name.toLowerCase().includes(st.f.q.toLowerCase())).map((a) => h('div', { className: 'it flat' }, a.ico ? h('img', { className: 'ico', src: a.ico, alt: '', id: 'i' + a.id, style: 'background:none' }) : h('div', { className: 'ico', id: 'i' + a.id }), h('div', { className: 'nm' }, h('div', {}, a.name), h('small', {}, [a.version && 'Phiên bản ' + a.version, a.store && 'App Store'].filter(Boolean).join(' · '))), a.running && h('span', { className: 'tag' }, 'đang mở'), h('span', { className: 'sz' }, size(a.size)), btn('Gỡ…', () => uninstall(a), '', { 'aria-label': 'Gỡ ' + a.name })))); draw();
    return [head('Gỡ ứng dụng', `${num(st.apps.length)} ứng dụng, ${size(sum(st.apps))}. Ứng dụng của macOS không hiện ở đây.`, btn('Quét lại', () => scan('apps'))), h('div', { className: 'tools' }, h('input', { type: 'search', placeholder: 'Tìm ứng dụng', 'aria-label': 'Tìm ứng dụng', value: st.f.q, oninput: (e) => { st.f.q = e.target.value; draw(); } })), h('div', { className: 'body' }, result('apps'), box)];
  },
  set() {
    const s = st.set; if (!s) return h('div', { className: 'body' });
    const t = (k, i, a, b) => h('label', { className: 'rowline' }, h('div', { className: 'chip' }, ic(i)), h('div', { className: 't' }, h('h2', {}, a), h('p', {}, b)), h('input', { type: 'checkbox', className: 'sw', role: 'switch', checked: s[k], onchange: async (e) => { st.set = await dd.setSetting(k, e.target.checked); render(); } }));
    return [head('Cài đặt', null), h('div', { className: 'body' },
      h('div', { className: 'set' }, t('login', 'bolt', 'Mở cùng máy', 'Chạy ẩn trên thanh menu khi bạn đăng nhập.'), t('menuText', 'menu', 'Hiện % CPU trên thanh menu', 'Tắt đi thì chỉ còn biểu tượng cây chổi.'), t('alerts', 'bell', 'Cảnh báo', 'Báo khi ổ đĩa còn dưới 10 GB hoặc bộ nhớ quá tải.'), t('dark', 'moon', 'Đổi màu theo macOS', 'Bật thì giao diện tối theo máy. Tắt thì luôn sáng.')),
      h('div', { className: 'set' }, h('div', { className: 'rowline' }, h('div', { className: 'chip' }, ic('lock')), h('div', { className: 't' }, h('h2', {}, 'Quyền truy cập toàn bộ ổ đĩa'), h('p', {}, s.full ? 'Đã cấp.' : 'Chưa cấp. Bật xong hãy mở lại ứng dụng.')), btn('Mở Cài đặt', () => dd.openPrivacy()), !s.full && btn('Mở lại', () => dd.relaunch()))),
      h('p', {}, `Dọn Dẹp ${s.version}. Không kết nối mạng, không thu thập dữ liệu.`))];
  },
};
async function uninstall(a) {
  const l = await dd.leftovers(a.id); if (!l) return; const sel = new Set(l.items.filter((i) => i.on).map((i) => i.id));
  const tot = h('b', {}, ''); const up = () => { tot.textContent = size(a.size + sum(l.items.filter((i) => sel.has(i.id)))); }; up();
  const ok = await modal(`Gỡ ${a.name}?`, l.shared ? 'Có một bản cài khác dùng chung dữ liệu, nên chỉ ứng dụng được chuyển vào Thùng rác.' : 'Ứng dụng và các mục đã chọn sẽ vào Thùng rác.',
    [l.items.map((i) => h('div', { className: 'it flat' }, h('label', {}, h('input', { type: 'checkbox', checked: sel.has(i.id), onchange: (e) => { e.target.checked ? sel.add(i.id) : sel.delete(i.id); up(); } }), h('div', { className: 'nm' }, h('div', {}, i.name), h('small', {}, i.where + (i.match === 'name' ? ' · chỉ trùng tên, hãy kiểm tra' : '')))), h('span', { className: 'sz' }, size(i.size)))), h('p', {}, 'Tổng cộng ', tot)], null, 'Gỡ ứng dụng', 'apps');
  if (!ok) return; const r = await dd.uninstall(a.id, [...sel]); if (r) { drop('apps', r); render(); }
}
async function start() {
  const s = await dd.settings(); go('home'); if (s.welcomed) return;
  $('#nav').inert = true;
  main.replaceChildren(intro('broom', [h('h1', {}, 'Chào mừng đến với Dọn Dẹp'), h('p', {}, 'Giữ máy Mac gọn và nhẹ, mọi việc diễn ra ngay trên máy bạn.'), points('Bạn duyệt trước, tệp vào Thùng rác chứ không mất ngay', 'Không kết nối mạng, không thu thập dữ liệu', 'Chỉ xin quyền khi một tính năng cần đến'), btn('Bắt đầu', async () => { $('#nav').inert = false; await dd.setSetting('welcomed', true); st.welcome = false; render(); }, 'pri big')]));
  st.welcome = true;
}
start();
