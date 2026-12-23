'use strict';
// Phím và chạm nhẹ không làm thoát; giữ chuột 1 giây hoặc giữ Esc 1 giây thì thoát.
let n = 120, t; const b = document.getElementById('x'), on = () => { clearTimeout(t); t = setTimeout(() => dd.wipeEnd(), 1000); }, off = () => clearTimeout(t);
b.addEventListener('mousedown', on); addEventListener('mouseup', off); addEventListener('keydown', (e) => { e.preventDefault(); if (e.key === 'Escape' && !e.repeat) on(); }); addEventListener('keyup', off);
setInterval(() => { document.getElementById('n').textContent = --n; if (n <= 0) dd.wipeEnd(); }, 1000);
