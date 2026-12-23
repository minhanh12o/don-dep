'use strict';
// Trang thêm từ bản 4.0: Bảo vệ, Đám mây, Công cụ, và các thẻ mới trong Ứng dụng, Tệp cá nhân
Object.assign(FN, { downloads: 'scanDownloads', similar: 'scanImages', models: 'scanModels', cloud: 'scanCloud', privacy: 'scanPrivacy' });
for (const [a, b] of Object.entries(FN)) TOOL[b] = a; TOOL.updates = 'updates';
for (const k of ['downloads', 'similar', 'models', 'cloud', 'privacy', 'malware']) st.sel[k] = new Set();
Object.assign(st, { tabP: 'status', tabT: 'tools', tabC: 0, permBy: 'perm', dl: '', need: '' });
const clean = (e) => String(e.message || e).replace(/^.*?Error: /, '');
const say = (t, s, ...x) => h('div', { className: 'note' }, h('div', {}, h('b', {}, t), s && h('div', { className: 'sm' }, s)), x);
const start0 = (k, title, text, go_, img) => h('div', { className: 'hero grow' }, h('div', {}, h('div', {}, h('h1', {}, title), h('p', {}, text)), go_), art(img));
const gone = (r, verb) => r && [r.done.length > 0 && h('div', { className: 'note ok', role: 'status' }, h('b', {}, verb)), failed(r)];

/* ---------- Bảo vệ ---------- */
async function loadProtect() { st.busy.protect = true; render(); try { st.prot = await dd.protect(); st.err.protect = null; } catch (e) { st.err.protect = clean(e); } st.busy.protect = false; render(); }
const weak = () => (st.prot ? [['wall', 'Tường lửa'], ['vault', 'FileVault'], ['gate', 'Gatekeeper'], ['sip', 'Bảo vệ hệ thống']].filter(([k]) => st.prot[k] === false) : []);
async function clamRun() { st.busy.malware = true; st.err.malware = null; st.res.malware = null; render(); try { st.mal = await dd.malware(); st.malAt = Date.now(); st.sel.malware.clear(); } catch (e) { st.err.malware = clean(e); } st.busy.malware = false; render(); }
PAGES.protect = function () {
  const k = st.tabP, tabs = seg(k, [['status', 'Tình trạng'], ['privacy', 'Dấu vết duyệt web'], ['perms', 'Quyền ứng dụng']], (t) => { st.tabP = t; render(); if (t === 'privacy' && !st.privacy && !st.busy.privacy) scan('privacy'); if (t === 'perms') loadPerms(); });
  if (k === 'privacy') {
    if (st.busy.privacy) return working('privacy', 'Đang đọc dữ liệu trình duyệt', 'lock');
    if (!st.privacy) return pg(head('Bảo vệ'), tabs, errBox('privacy'), btn('Quét', () => scan('privacy'), 'pri'));
    const l = st.privacy, c = l.filter((i) => st.sel.privacy.has(i.id)), by = {}; l.forEach((i) => (by[`${i.browser}|${i.profile}`] ||= []).push(i)); const open = [...new Set(l.filter((i) => i.running).map((i) => i.browser))];
    return [pg(head('Bảo vệ', 'Chọn trình duyệt và loại dữ liệu muốn dọn. Mật khẩu, dấu trang và thẻ thanh toán không bao giờ bị động tới.', btn('Quét lại', () => scan('privacy'))), tabs, result('privacy'),
      open.length > 0 && say(`${open.join(', ')} đang mở`, 'Thoát trình duyệt rồi bấm Quét lại để dọn được phần này.'),
      Object.entries(by).map(([n, x]) => h('div', { className: 'sec' }, h('h2', {}, x[0].browser + (x[0].profile === 'Default' || x[0].profile === 'Mặc định' ? '' : `, hồ sơ ${x[0].profile}`)), box(x.map((i) => h('div', { className: 'r' }, h('label', {}, h('input', { type: 'checkbox', checked: st.sel.privacy.has(i.id), disabled: i.running, 'aria-label': `${i.browser}: ${i.name}`, onchange: (e) => { e.target.checked ? st.sel.privacy.add(i.id) : st.sel.privacy.delete(i.id); render(); } }), name(i.name, i.why)), i.running && tag('Đang mở', 'y'), h('span', { className: 'sz' }, size(i.size))))))),
      !l.length && say('Không thấy dữ liệu trình duyệt nào', 'Dọn Dẹp đọc được Chrome, Cốc Cốc, Edge, Brave, Arc và Firefox.'), !st.set?.full && h('div', { className: 'sm' }, 'Safari chỉ hiện khi Dọn Dẹp có Quyền toàn ổ đĩa, bật trong Cài đặt.')),
    foot(sum(c), c.length, btn('Dọn dấu vết', async () => { if (!await modal('Dọn dấu vết đã chọn?', 'Dữ liệu vào Thùng rác. Người dùng chung máy vẫn đọc được cho đến khi bạn dọn Thùng rác.', box(c.map((i) => h('div', { className: 'r' }, name(`${i.browser}: ${i.name}`, i.why)))), 'Dọn dấu vết', 'lock')) return; const r = await dd.privacyTrash(c.map((i) => i.id)); await scan('privacy'); st.res.privacy = r; render(); }, 'pri', { disabled: !c.length }))];
  }
  if (k === 'perms') {
    const p = st.perms; if (!p) return pg(head('Bảo vệ', 'Đang đọc quyền…'), tabs, h('div', { className: 'load in' }, h('i')));
    if (!p.full) return pg(head('Bảo vệ', 'Xem ứng dụng nào được dùng camera, micro, màn hình và tệp của bạn.'), tabs, say('Chưa đọc được', 'macOS chỉ cho đọc danh sách này khi Dọn Dẹp có Quyền toàn ổ đĩa.', btn('Bật trong Cài đặt', () => go('set'))));
    if (!p.read) return pg(head('Bảo vệ'), tabs, say('macOS không trả về danh sách quyền', 'Đây là không đọc được, không phải không có quyền nào.', btn('Mở Cài đặt hệ thống', () => dd.openSecurity())));
    const apps = {}; p.groups.forEach((g) => g.apps.forEach((a) => (apps[a.id] ||= { ...a, l: [] }).l.push([g.name, a.on])));
    return pg(head('Bảo vệ', 'Bấm Đổi để tắt hoặc bật trong Cài đặt hệ thống. Chỉ macOS mới đổi được các quyền này.', btn('Đọc lại', loadPerms)), tabs, h('div', { className: 'tools' }, sel(st.permBy, [['perm', 'Xem theo quyền'], ['app', 'Xem theo ứng dụng']], (v) => { st.permBy = v; render(); }, 'Cách xem')),
      st.permBy === 'app' ? box(Object.values(apps).sort((a, b) => b.l.length - a.l.length).map((a) => h('div', { className: 'r' }, h('div', { className: 'ico' }, a.name[0].toUpperCase()), name(a.name, a.l.map(([n, on]) => n + (on ? '' : ' (đã từ chối)')).join(', ')), a.gone && tag('Không thấy app', 'y'))))
        : p.groups.map((g) => h('div', { className: 'sec' }, h('div', { className: 'tools' }, h('h2', { style: 'flex:1;align-self:center' }, g.name), btn('Đổi', () => dd.openPane(g.pane), 'link', { 'aria-label': 'Đổi quyền ' + g.name })), box(g.apps.map((a) => h('div', { className: 'r' }, h('div', { className: 'ico' }, a.name[0].toUpperCase()), name(a.name, a.id, true), a.gone && tag('Không thấy app', 'y'), tag(a.on ? 'Được phép' : 'Đã từ chối', a.on ? 'g' : '')))))));
  }
  const s = st.prot; if (!s) return pg(head('Bảo vệ', 'Đang đọc tình trạng…'), tabs, errBox('protect'), h('div', { className: 'load in' }, h('i')));
  const w = weak(), line = (v, t, good, badT) => h('div', { className: 'r' }, name(t, v === null ? 'macOS không trả lời, chưa biết đang bật hay tắt.' : v ? good : badT), tag(v === null ? 'Chưa rõ' : v ? 'Đang bật' : 'Đang tắt', v === null ? '' : v ? 'g' : 'y'), v === false && btn('Mở cài đặt', () => dd.openSecurity(), 'link', { 'aria-label': 'Mở cài đặt ' + t }));
  const m = st.mal, bad = m?.items || [], c = bad.filter((i) => st.sel.malware.has(i.id));
  return [pg(h('div', { className: 'banner' + (w.length ? '' : ' ok') }, h('div', {}, h('h1', {}, w.length ? `${num(w.length)} lớp bảo vệ đang tắt` : 'Các lớp bảo vệ đọc được đều đang bật'), h('p', {}, w.length ? w.map((x) => x[1]).join(', ') : 'Đây là tình trạng của macOS, không phải kết quả quét mã độc.')), art('lock')), tabs, errBox('protect'),
    h('div', { className: 'sec' }, h('h2', {}, 'Bảo vệ của macOS'), box(line(s.gate, 'Gatekeeper', 'Chặn ứng dụng không rõ nguồn gốc.', 'Ứng dụng lạ có thể mở mà không bị hỏi.'), line(s.sip, 'Bảo vệ hệ thống (SIP)', 'Phần lõi của macOS không bị sửa.', 'Ứng dụng có thể sửa phần lõi của macOS.'), line(s.vault, 'FileVault', 'Ổ đĩa được mã hóa.', 'Ai lấy được máy có thể đọc ổ đĩa.'), line(s.wall, 'Tường lửa', 'Chặn kết nối lạ từ bên ngoài.', 'Nên bật nếu bạn hay dùng Wi-Fi công cộng.'),
      h('div', { className: 'r' }, name('XProtect, bộ chống mã độc có sẵn', s.xp ? `Dữ liệu nhận diện bản ${s.xp.version}, ghi vào máy ${ago(s.xp.at)}.` : 'Không đọc được phiên bản dữ liệu.'), tag(s.xp ? 'macOS quản lý' : 'Chưa rõ')))),
    h('div', { className: 'sec' }, h('h2', {}, 'Quét tìm mã độc'), errBox('malware'),
      !s.clam ? say('Chưa thể đánh giá', 'Dọn Dẹp không tự có dữ liệu nhận diện mã độc. Nếu máy có ClamAV, bộ quét miễn phí mã nguồn mở, Dọn Dẹp sẽ dùng nó để quét Tải về, Màn hình nền và mục chạy nền.')
        : st.busy.malware ? say('Đang quét bằng ClamAV', 'Có thể mất vài chục phút.', btn('Dừng', () => dd.malwareStop()))
          : say(!m ? 'Chưa quét lần nào' : m.state === 'stop' ? 'Đã dừng giữa chừng, chưa có kết luận' : m.state !== 'done' ? 'ClamAV báo lỗi, chưa thể đánh giá' : bad.length ? `ClamAV nghi ngờ ${num(bad.length)} tệp` : 'ClamAV không thấy tệp nào đáng ngờ', !m ? 'Quét Tải về, Màn hình nền và mục chạy nền bằng ClamAV trên máy.' : m.state === 'error' ? 'Thường là do chưa tải dữ liệu nhận diện. Chạy freshclam trong Terminal rồi quét lại.' : `Quét ${ago(st.malAt)}, chỉ trong Tải về, Màn hình nền và mục chạy nền.`, btn(m ? 'Quét lại' : 'Quét', clamRun)),
      result('malware'), bad.length > 0 && box(bad.map((i) => row('malware', i, `${i.threat}, trong ${i.dir}`))))),
  bad.length > 0 && foot(sum(c), c.length, btn('Chuyển vào Thùng rác', async () => { const r = await trash('malware', c, dd.malwareTrash, 'lock'); if (r) { st.mal.items = bad.filter((i) => !r.done.includes(i.id)); render(); } }, 'pri', { disabled: !c.length }))];
};
async function loadPerms() { st.perms = null; render(); st.perms = await dd.perms(); render(); }

/* ---------- Đám mây ---------- */
PAGES.cloud = function () {
  if (st.busy.cloud) return working('cloud', 'Đang xem các thư mục đám mây', 'large');
  const t = 'Bỏ bản nằm trên máy, bản trên đám mây vẫn còn. Khi mở, tệp tự tải về lại.';
  if (!st.cloud) return h('div', { className: 'pg fix' }, head('Đám mây'), errBox('cloud'), start0('cloud', 'Tệp đám mây đang chiếm bao nhiêu chỗ?', t + ' Dùng được với iCloud Drive, Google Drive, OneDrive và Dropbox đã cài trên máy.', btn('Quét', () => scan('cloud'), 'pri big'), 'large'));
  if (!st.cloud.length) return pg(head('Đám mây', null, btn('Quét lại', () => scan('cloud'))), say('Không thấy thư mục đám mây nào trên máy', 'Dọn Dẹp chỉ đọc iCloud Drive và các ứng dụng đám mây đã cài. Tài khoản chỉ dùng trên trình duyệt chưa được hỗ trợ.'));
  const g = st.cloud[Math.min(st.tabC, st.cloud.length - 1)], c = st.cloud.flatMap((x) => x.items).filter((i) => st.sel.cloud.has(i.id)), other = c.length - g.items.filter((i) => st.sel.cloud.has(i.id)).length;
  return [pg(head('Đám mây', t, btn('Quét lại', () => scan('cloud'))), st.cloud.length > 1 && seg(st.cloud.indexOf(g), st.cloud.map((x, i) => [i, x.service + (x.account ? `, ${x.account}` : '')]), (i) => { st.tabC = i; render(); }), gone(st.res.cloud, st.res.cloud && `Đã bỏ ${num(st.res.cloud.done.length)} bản trên máy, khoảng ${size(st.res.cloud.bytes)}. Tệp vẫn còn trên đám mây.`),
    h('div', { className: 'sm' }, `${g.service}${g.account ? ` (${g.account})` : ''}: ${size(g.local)} đang nằm trên máy, ${num(g.online)} trên ${num(g.files)} tệp chỉ có trực tuyến.`),
    g.items.length ? box(g.items.slice(0, st.lim.cloud).map((i) => h('div', { className: 'r' }, h('label', {}, check('cloud', [i.id], i.name), name(i.name, `${i.dir}, sửa ${ago(i.used)}`, true)), h('span', { className: 'sz' }, size(i.size)), btn('Hiện', () => dd.reveal(i.id), 'link', { 'aria-label': 'Hiện trong Finder: ' + i.name })))) : say('Không có tệp nào từ 5 MB đang nằm trên máy'), more('cloud', g.items.length),
    h('div', { className: 'sm' }, 'Muốn xóa hẳn cả trên đám mây, hãy xóa trong Finder hoặc trang web của dịch vụ. Dọn Dẹp cố ý không làm việc đó.')),
  foot(sum(c), c.length, btn('Chỉ giữ trực tuyến', async () => { if (!await modal(`Bỏ bản trên máy của ${num(c.length)} tệp?`, 'Tệp vẫn còn trên đám mây. Khi không có mạng, bạn sẽ không mở được các tệp này.', preview(c), 'Chỉ giữ trực tuyến', 'large')) return; st.evict = true; render(); const r = await dd.cloudEvict(c.map((i) => i.id)); st.evict = false; st.res.cloud = r; const d = new Set(r.done); r.done.forEach((i) => st.sel.cloud.delete(i)); st.cloud.forEach((x) => { const n = x.items.filter((i) => d.has(i.id)); x.local -= sum(n); x.online += n.length; x.items = x.items.filter((i) => !d.has(i.id)); }); render(); }, 'pri', { disabled: !c.length || st.evict }), 'tệp đã chọn' + (other ? `, có ${num(other)} ở dịch vụ khác` : ''))];
};

/* ---------- Tệp cá nhân: Tải về, Ảnh giống nhau, Model AI ---------- */
const DT = { installer: 'Bộ cài', archive: 'Tệp nén', media: 'Ảnh, video, nhạc', doc: 'Tài liệu', other: 'Khác' };
function hiddenNote(all, shown) { const n = all.filter((i) => !shown.includes(i)).length; return n ? `mục đã chọn, có ${num(n)} mục đang bị bộ lọc ẩn` : undefined; }
const T_HEAD = 'Tệp cá nhân';
PAGES.downloads = function (tabs) {
  if (st.busy.downloads) return working('downloads', 'Đang xem thư mục Tải về', 'large');
  if (!st.downloads) return h('div', { className: 'pg fix' }, head(T_HEAD, 'Không có gì được chọn sẵn, vì đây là tệp của bạn.'), tabs, errBox('downloads'), start0('downloads', 'Trong Tải về có gì?', 'Xếp theo trang web bạn đã tải từ đó, để dễ nhớ lại tệp nào còn cần.', btn('Quét', () => scan('downloads'), 'pri big'), 'large'));
  const l = st.downloads.filter((i) => !st.dl || i.type === st.dl), c = st.downloads.filter((i) => st.sel.downloads.has(i.id)), by = new Map(); l.forEach((i) => { const k = i.from || ''; by.set(k, [...(by.get(k) || []), i]); }); const G = [...by].sort((a, b) => (!a[0]) - (!b[0]) || sum(b[1]) - sum(a[1]));
  return [pg(head(T_HEAD, `${num(l.length)} tệp trong Tải về, tổng ${size(sum(l))}. Tệp đang tải dở và bộ cài đang mở không hiện ở đây.`, btn('Quét lại', () => scan('downloads'))), tabs, result('downloads'), h('div', { className: 'tools' }, sel(st.dl, [['', 'Mọi loại'], ...Object.entries(DT)], (v) => { st.dl = v; render(); }, 'Loại tệp')),
    G.map(([k, x]) => h('div', { className: 'sec' }, box(h('div', { className: 'r' }, h('label', {}, check('downloads', x.map((i) => i.id), k || 'Không rõ nguồn'), name(k || 'Không rõ nguồn', `${num(x.length)} tệp`)), h('span', { className: 'sz' }, size(sum(x)))), x.slice(0, 60).map((i) => row('downloads', i, `${DT[i.type]}, dùng ${ago(i.used)}`)), x.length > 60 && h('div', { className: 'r sm' }, `và ${num(x.length - 60)} tệp nhỏ hơn`)))), !l.length && say('Không có tệp nào khớp')),
  foot(sum(c), c.length, btn('Chuyển vào Thùng rác', async () => { const r = await trash('downloads', c, dd.downloadsTrash, 'large'); if (r) { drop('downloads', new Set(r.done)); render(); } }, 'pri', { disabled: !c.length }), hiddenNote(c, l))];
};
async function similarScan() { st.busy.similar = true; st.err.similar = st.res.similar = null; render(); try { const r = await dd.similar(); if (r) { st.similar = r.groups; st.simInfo = r; st.sel.similar.clear(); st.lim.similar = 20; } } catch (e) { st.err.similar = clean(e); } st.busy.similar = false; render(); thumbs(); }
async function thumbs() { for (const i of (st.similar || []).slice(0, st.lim.similar).flat()) if (i.th === undefined) { i.th = await dd.thumb(i.id); const e = document.querySelector(`img[data-t="${i.id}"]`); if (e && i.th) e.src = i.th; } }
PAGES.similar = function (tabs) {
  if (st.busy.similar) return working('similar', 'Đang so ảnh', 'dupes');
  if (!st.similar) return h('div', { className: 'pg fix' }, head(T_HEAD, 'Không có gì được chọn sẵn, vì đây là tệp của bạn.'), tabs, errBox('similar'), start0('similar', 'Tìm ảnh chụp gần giống nhau', 'So các ảnh trong Ảnh, Màn hình nền, Tải về và Tài liệu, ngay trên máy. Không đọc thư viện của ứng dụng Ảnh và bỏ qua ảnh chụp màn hình.', btn('Quét', similarScan, 'pri big'), 'dupes'));
  const g = st.similar, c = g.flat().filter((i) => st.sel.similar.has(i.id)), I = st.simInfo;
  return [pg(head(T_HEAD, g.length ? `${num(g.length)} nhóm ảnh gần giống nhau trong ${num(I.seen)} ảnh. Hãy nhìn từng nhóm trước khi chọn.` : `Đã so ${num(I.seen)} ảnh, không thấy nhóm nào gần giống nhau.`, btn('Quét lại', similarScan)), tabs, result('similar'), (I.bad > 0 || I.more > 0) && h('div', { className: 'sm' }, [I.bad > 0 && `${num(I.bad)} ảnh không đọc được.`, I.more > 0 && `Còn ${num(I.more)} ảnh cũ hơn chưa so.`].filter(Boolean).join(' ')),
    g.slice(0, st.lim.similar).map((x) => h('div', { className: 'sec' }, h('div', { className: 'pics' }, x.map((i, n) => h('label', { className: 'pic' + (st.sel.similar.has(i.id) ? ' on' : '') }, h('img', { src: i.th || 'data:,', alt: i.name, 'data-t': i.id }), h('div', { className: 'cap' }, check('similar', [i.id], i.name), name(i.name, [i.note, size(i.size)].filter(Boolean).join(', '), true)), n === 0 && tag('Nên giữ', 'g')))), h('div', { className: 'tools' }, btn('Chọn các ảnh còn lại', () => { st.sel.similar.delete(x[0].id); x.slice(1).forEach((i) => st.sel.similar.add(i.id)); render(); }, 'link'), x.every((i) => st.sel.similar.has(i.id)) && h('span', { className: 'warn', style: 'align-self:center' }, 'Hãy chừa lại ít nhất một ảnh')))),
    g.length > st.lim.similar && btn(`Hiện thêm, còn ${num(g.length - st.lim.similar)} nhóm`, () => { st.lim.similar += 20; render(); thumbs(); }, 'link')),
  foot(sum(c), c.length, btn('Chuyển vào Thùng rác', async () => { const r = await trash('similar', c, dd.similarTrash, 'dupes'); if (r) { const d = new Set(r.done); st.similar = g.map((x) => x.filter((i) => !d.has(i.id))).filter((x) => x.length > 1); render(); thumbs(); } }, 'pri', { disabled: !c.length }))];
};
async function modelScan() { st.busy.models = true; st.err.models = null; render(); try { const r = await dd.models(); if (r) { st.models = r.items; st.ram = r.ram; st.sel.models.clear(); } } catch (e) { st.err.models = clean(e); } st.busy.models = false; render(); }
PAGES.models = function (tabs) {
  if (st.busy.models) return working('models', 'Đang tìm model AI', 'large');
  if (!st.models) return h('div', { className: 'pg fix' }, head(T_HEAD), tabs, errBox('models'), start0('models', 'Model AI đã tải về máy', 'Xem các model của Ollama, LM Studio và Hugging Face. Mỗi model có thể nặng vài GB tới vài chục GB.', btn('Quét', modelScan, 'pri big'), 'large'));
  const l = st.models, c = l.filter((i) => st.sel.models.has(i.id)), fit = (m) => (m.size > st.ram * 0.75 ? tag('Nặng so với RAM', 'y') : null), F = [...new Set(l.map((m) => m.family))];
  return [pg(head(T_HEAD, l.length ? `${num(l.length)} model. Muốn dùng lại model đã dọn, bạn phải tải lại từ đầu.` : 'Không thấy model nào của Ollama, LM Studio hoặc Hugging Face.', btn('Quét lại', modelScan)), tabs, result('models'),
    F.map((f) => h('div', { className: 'sec' }, h('h2', {}, f), box(l.filter((m) => m.family === f).map((m) => h('div', { className: 'r' }, h('label', {}, check('models', [m.id], m.name), name(m.name, `${m.source}, tải ${ago(m.used)}${m.shared ? `. ${size(m.size - m.own)} dùng chung với model khác, chỉ mất khi dọn hết` : ''}`)), fit(m), h('span', { className: 'sz' }, size(m.own))))))), l.length > 0 && h('div', { className: 'sm' }, `Máy có ${size(st.ram)} bộ nhớ. “Nặng so với RAM” là ước lượng theo dung lượng model.`)),
  foot(c.reduce((a, m) => a + m.own, 0), c.length, btn('Chuyển vào Thùng rác', async () => { if (!await modal(`Dọn ${num(c.length)} model?`, 'Hãy thoát Ollama hoặc LM Studio trước. Muốn dùng lại, bạn phải tải lại từ đầu.', box(c.map((m) => h('div', { className: 'r' }, name(m.name, m.source), h('span', { className: 'sz' }, size(m.own))))), 'Chuyển vào Thùng rác', 'large')) return; const r = await dd.modelsTrash(c.map((i) => i.id)); await modelScan(); st.res.models = r; render(); }, 'pri', { disabled: !c.length }))];
};

/* ---------- Ứng dụng: bản mới ---------- */
async function checkApps() { st.err.updates = null; if (!st.apps) await scan('apps'); if (!st.apps) return; st.busy.updates = true; render(); try { const r = await dd.appUpdates(); st.upd = r; } catch (e) { st.err.updates = clean(e); } st.busy.updates = false; render(); }
const newApps = () => (st.upd ? st.upd.items.filter((i) => i.state === 'new').map((i) => ({ ...i, app: st.apps.find((a) => a.id === i.id) })).filter((i) => i.app) : []);
PAGES.updates = function (tabs) {
  const t = 'Tìm bản mới của các ứng dụng đã cài.'; if (st.busy.updates) return pg(head('Ứng dụng', t), tabs, h('div', { className: 'load in' }, h('i')), h('div', { className: 'sm now', 'data-k': 'updates' }, st.now.updates || ''));
  if (!st.upd) return h('div', { className: 'pg fix' }, head('Ứng dụng', t), tabs, errBox('updates'), start0('updates', 'Ứng dụng nào có bản mới?', 'Dọn Dẹp hỏi Apple về ứng dụng App Store, và hỏi máy chủ của từng hãng về ứng dụng khác. Các máy chủ đó sẽ thấy địa chỉ mạng của bạn, giống như khi ứng dụng tự kiểm tra.', btn('Kiểm tra bản mới', checkApps, 'pri big'), 'apps'));
  const n = newApps(), cnt = (s) => st.upd.items.filter((i) => i.state === s).length;
  return pg(head('Ứng dụng', st.upd.offline ? null : n.length ? `${num(n.length)} ứng dụng có bản mới.` : 'Không thấy bản mới nào.', btn('Kiểm tra lại', async () => { await scan('apps'); checkApps(); })), tabs, errBox('updates'), st.upd.offline && say('Không có mạng, chưa kiểm tra được', 'Hãy nối mạng rồi kiểm tra lại.'),
    n.length > 0 && box(n.map((i) => h('div', { className: 'r' }, ico(i.app), name(i.app.name, `${i.app.version} lên ${i.to}${i.date ? `, phát hành ${ago(i.date)}` : ''}`), tag(i.via), btn(i.via === 'App Store' ? 'Mở App Store' : 'Mở để cập nhật', () => dd.openUpdate(i.id), '', { 'aria-label': `Cập nhật ${i.app.name}` })))),
    n.length > 0 && h('div', { className: 'sm' }, 'Bản mới do chính ứng dụng hoặc App Store cài. Mở xong, tìm mục kiểm tra cập nhật trong ứng dụng, rồi quay lại đây kiểm tra lại.'),
    !st.upd.offline && h('div', { className: 'sm' }, `${num(cnt('same'))} ứng dụng đang ở bản mới nhất. ${num(cnt('none'))} ứng dụng không công bố bản mới theo cách Dọn Dẹp đọc được${cnt('error') ? `. ${num(cnt('error'))} ứng dụng hỏi không được` : ''}.`));
};

/* ---------- Công cụ ---------- */
const TOOLS = [['care', 'junk', 'Dọn rác', 'Cache, nhật ký, bộ cài cũ', 'rac cache tam day o dia bo cai log don nhanh', () => go('care')],
  ['speed', 'bolt', 'Ứng dụng làm chậm máy', 'Xem và thoát ứng dụng ngốn CPU, bộ nhớ', 'cham lag treo nong quat ram cpu bo nho thoat', () => to('speed', 'tabS', 'run')],
  ['login', 'home', 'Mở cùng máy', 'Bớt ứng dụng tự chạy', 'khoi dong dang nhap tu mo tu chay nen', () => to('speed', 'tabS', 'start')],
  ['maint', 'tool', 'Bảo trì', 'DNS, Spotlight, quyền thư mục, bộ nhớ', 'dns mang web khong mo duoc spotlight tim kiem quyen sua loi time machine', () => to('speed', 'tabS', 'care')],
  ['uninst', 'apps', 'Gỡ hoặc đặt lại ứng dụng', 'Kèm dữ liệu để lại', 'go xoa ung dung app reset dat lai cai lai loi', () => to('apps', 'tabA', 'apps')],
  ['upd', 'down', 'Cập nhật ứng dụng', 'Tìm bản mới', 'cap nhat ban moi update phien ban', () => to('apps', 'tabA', 'updates')],
  ['orph', 'apps', 'Dữ liệu sót lại', 'Của ứng dụng đã gỡ', 'sot thua da go con lai', () => to('apps', 'tabA', 'orphans')],
  ['large', 'large', 'Tệp lớn', 'Tệp nặng, lâu chưa mở', 'tep lon nang video chiem cho day o dia cu', () => to('files', 'tabF', 'large')],
  ['dl', 'down', 'Thư mục Tải về', 'Xếp theo nguồn', 'tai ve download', () => to('files', 'tabF', 'downloads')],
  ['dup', 'dupes', 'Tệp trùng', 'Giống hệt nhau', 'trung giong het ban sao', () => to('files', 'tabF', 'dupes')],
  ['sim', 'dupes', 'Ảnh giống nhau', 'Ảnh chụp liên tiếp, ảnh mờ', 'anh hinh mo giong nhau chup', () => to('files', 'tabF', 'similar')],
  ['ai', 'cpu', 'Model AI', 'Ollama, LM Studio, Hugging Face', 'ai model ollama lm studio', () => to('files', 'tabF', 'models')],
  ['map', 'disk', 'Bản đồ ổ đĩa', 'Dung lượng nằm ở đâu', 'ban do dung luong o dia day het cho', () => go('map')],
  ['cloud', 'net', 'Đám mây', 'Chỉ giữ tệp trực tuyến', 'dam may icloud google drive onedrive dropbox day', () => go('cloud')],
  ['sec', 'lock', 'Tình trạng bảo vệ', 'Tường lửa, FileVault, mã độc', 'virus ma doc bao mat an toan tuong lua', () => to('protect', 'tabP', 'status')],
  ['trace', 'lock', 'Dấu vết duyệt web', 'Lịch sử, cookie', 'lich su cookie trinh duyet rieng tu chrome coc safari', () => { to('protect', 'tabP', 'privacy'); if (!st.privacy) scan('privacy'); }],
  ['perm', 'lock', 'Quyền ứng dụng', 'Camera, micro, màn hình', 'quyen camera micro ghi man hinh theo doi', () => { to('protect', 'tabP', 'perms'); loadPerms(); }],
  ['wipe', 'menu', 'Lau màn hình', 'Màn hình đen 2 phút để lau máy', 'lau man hinh ban phim ve sinh bui', () => wipe()],
  ['health', 'batt', 'Sức khỏe máy', 'Pin, bộ nhớ, ổ đĩa, tai nghe', 'pin suc khoe bluetooth tai nghe nhiet chai', () => { to('tools', 'tabT', 'health'); loadHealth(); }]];
const to = (p, k, v) => { st[k] = v; go(p); };
const flat = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const STOP = new Set('toi muon may cua bi la co cho cac nhung va hay qua lam sao the nao giup minh khong mac'.split(' '));
function match(q) { const w = flat(q).split(/[^a-z0-9]+/).filter((x) => x && !STOP.has(x)); if (!w.length) return null; return TOOLS.map((t) => { const s = ' ' + flat(t[2] + ' ' + t[3]) + ' ' + t[4] + ' '; return [w.reduce((a, x) => a + (s.includes(' ' + x + ' ') ? 2 : x.length > 2 && s.includes(' ' + x) ? 1 : 0), 0), t]; }).filter((x) => x[0]).sort((a, b) => b[0] - a[0]).map((x) => x[1]).slice(0, 6); }
async function wipe() { if (await modal('Lau màn hình', 'Màn hình chuyển đen trong 2 phút và bỏ qua phần lớn phím bấm. Phím nguồn và tổ hợp phím của macOS vẫn chạy, nên hãy lau nhẹ tay. Giữ Esc 1 giây để thoát sớm.', null, 'Bắt đầu', 'broom')) dd.wipeScreen(); }
async function loadHealth() { st.health = null; render(); st.health = await dd.health(); render(); }
PAGES.tools = function () {
  const tabs = seg(st.tabT, [['tools', 'Tất cả công cụ'], ['health', 'Sức khỏe máy']], (t) => { st.tabT = t; render(); if (t === 'health' && !st.health) loadHealth(); });
  if (st.tabT === 'health') {
    const s = st.health; if (!s) return pg(head('Công cụ', 'Đang đọc tình trạng máy…'), tabs, h('div', { className: 'load in' }, h('i'))); const days = Math.floor(s.up / 86400), W = [];
    if (s.disk.total && s.disk.free < s.disk.total * 0.1) W.push(['Ổ đĩa còn dưới 10%', `Còn ${size(s.disk.free)}. macOS chậm hẳn khi ổ đĩa gần đầy.`, 'Dọn máy', () => go('care')]); if (s.batt?.health && s.batt.health < 80) W.push(['Pin đã chai', `Còn giữ được ${s.batt.health}% so với lúc mới. Apple khuyên thay pin khi dưới 80%.`]); if (s.swap > 4e9) W.push(['Bộ nhớ đang chật', `macOS dùng tạm ${size(s.swap)} ổ đĩa thay bộ nhớ.`, 'Xem ứng dụng', () => to('speed', 'tabS', 'run')]); if (days >= 14) W.push([`Máy đã chạy ${num(days)} ngày`, 'Khởi động lại một lần thường giúp máy nhẹ hơn.']);
    const r = (i, a, b, v, x) => h('div', { className: 'r' }, h('div', { className: 'ico' }, ic(i)), name(a, b), v && h('span', { className: 'sz' }, v), x);
    return pg(head('Công cụ', W.length ? `${num(W.length)} điều cần để ý.` : 'Không thấy điều gì cần để ý.', btn('Đọc lại', loadHealth)), tabs, W.map(([a, b, t, f]) => say(a, b, t && btn(t, f))),
      box(r('disk', 'Ổ đĩa', `Trống trên ${size(s.disk.total)}`, size(s.disk.free)), r('ram', 'Bộ nhớ', `Đang dùng trên ${size(s.mem.total)}`, size(s.mem.used)), r('cpu', 'CPU', 'Đang dùng', s.cpu + '%'), s.batt ? r('batt', 'Pin', [s.batt.charging ? 'Đang sạc' : s.batt.ac ? 'Cắm nguồn' : 'Dùng pin', s.batt.health && `sức khỏe ${s.batt.health}%`, s.batt.cycles && `${num(s.batt.cycles)} lần sạc`].filter(Boolean).join(', '), s.batt.pct + '%') : r('batt', 'Pin', 'Máy này không có pin')),
      s.vols.length > 0 && h('div', { className: 'sec' }, h('h2', {}, 'Ổ đĩa ngoài và bộ cài đang mở'), st.err.eject && errBox('eject'), box(s.vols.map((v) => r('disk', v.name, `Trống trên ${size(v.total)}`, size(v.free), btn('Tháo ra', async () => { const ok = await dd.eject(v.name); st.err.eject = ok ? null : `Chưa tháo được ${v.name}. Có thể còn tệp đang mở trên đó.`; loadHealth(); }))))),
      s.bt.length > 0 && h('div', { className: 'sec' }, h('h2', {}, 'Thiết bị Bluetooth đang nối'), box(s.bt.map((b) => r('batt', b.name, b.levels.length ? b.levels.map(([a, v]) => `${a} ${v}`).join(', ') : 'Không báo mức pin')))));
  }
  const S = st.set, fav = S?.fav || [], found = match(st.need), wrap = h('div', { className: 'tgrid' });
  const card = ([id, i, t, d, , f]) => h('div', { className: 'tl' }, h('button', { className: 'open', onclick: f, 'aria-label': 'Mở ' + t }, h('div', { className: 'ico' }, ic(i)), name(t, d)), h('button', { className: 'star' + (fav.includes(id) ? ' on' : ''), 'aria-pressed': String(fav.includes(id)), 'aria-label': (fav.includes(id) ? 'Bỏ ghim ' : 'Ghim ') + t, title: fav.includes(id) ? 'Bỏ ghim' : 'Ghim lên đầu', onclick: async () => { st.set = await dd.setFav(id, !fav.includes(id)); render(); } }, fav.includes(id) ? '★' : '☆'));
  const msg = h('div', { className: 'sm' }), draw = () => { const m = match(st.need); msg.textContent = !m ? '' : m.length ? '' : 'Chưa hiểu ý này. Thử nói ngắn hơn, ví dụ “ổ đĩa đầy” hoặc “máy chậm”.'; wrap.replaceChildren(...(m?.length ? m : [...TOOLS].sort((a, b) => fav.includes(b[0]) - fav.includes(a[0]))).map(card)); }; draw();
  return pg(head('Công cụ', 'Nói điều bạn cần, Dọn Dẹp mở đúng chỗ. Chưa có gì chạy khi bạn chưa bấm.'), tabs, h('input', { type: 'search', placeholder: 'Ví dụ: ổ đĩa đầy, máy chậm, xóa lịch sử web', 'aria-label': 'Bạn cần gì', value: st.need, oninput: (e) => { st.need = e.target.value; draw(); } }), msg, wrap);
};
start();
