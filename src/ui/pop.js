'use strict';
const box = document.getElementById('pop');
const meter = (i, l, v, pct, sub, warn = pct > 85) => h('div', { className: 'm' }, h('div', { className: 'l' }, ic(i), l), h('b', {}, v), h('div', { className: 'bar' }, h('i', { className: warn ? 'hot' : 'u', style: `width:${pct}%` })), h('small', {}, sub));
async function draw() {
  if (document.hidden) return;
  const s = await dd.stats(), b = s.batt, mp = Math.round(100 * s.mem.used / s.mem.total), dp = s.disk.total ? 100 - 100 * s.disk.free / s.disk.total : 0;
  box.replaceChildren(h('div', { className: 'brand' }, art('icon'), 'Dọn Dẹp'),
    h('div', { className: 'two' }, meter('cpu', 'CPU', s.cpu + '%', s.cpu, s.cpu > 85 ? 'Đang làm việc nặng' : 'Bình thường'), meter('ram', 'Bộ nhớ', mp + '%', mp, `${size(s.mem.used)} / ${size(s.mem.total)}`),
      meter('disk', 'Ổ đĩa', size(s.disk.free), dp, `trống trên ${size(s.disk.total)}`),
      b ? meter('batt', 'Pin', b.pct + '%', b.pct, [b.charging ? 'Đang sạc' : b.ac ? 'Cắm nguồn' : b.left ? 'Còn ' + b.left : 'Dùng pin', b.health && `sức khỏe ${b.health}%`].filter(Boolean).join(', '), b.pct < 20 && !b.ac) : meter('batt', 'Pin', '–', 0, 'Không có pin')),
    h('div', { className: 'm' }, h('div', { className: 'tp' }, h('span', { className: 'l' }, ic('net'), 'Mạng'), h('span', {}, `↓ ${size(s.net.rx)}/s   ↑ ${size(s.net.tx)}/s`))),
    s.top.length > 0 && h('div', { className: 'm' }, h('small', {}, 'Dùng CPU nhiều nhất'), s.top.slice(0, 3).map((p) => h('div', { className: 'tp' }, h('span', {}, p.name), h('span', {}, num(p.cpu, 0) + '%')))) || '',
    h('div', { className: 'end' }, h('button', { className: 'btn pri', onclick: () => dd.showMain() }, 'Mở Dọn Dẹp'), h('button', { className: 'btn', onclick: () => dd.quit() }, 'Thoát')));
}
draw(); setInterval(draw, 2000); document.addEventListener('visibilitychange', draw);
