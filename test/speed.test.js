'use strict';
const test = require('node:test'), A = require('node:assert'), S = require('../src/core/speed');
const o = { dt: 2, cores: 10, total: 16e9, uid: 501, self: '/Applications/Don Dep.app', home: '/Users/a' };
const t = (c, m) => `  100     1   501   ${c[0]} ${m} /Applications/Dung Phim.app/Contents/MacOS/Dung Phim
  101   100   501   ${c[1]} 500000 /Applications/Dung Phim.app/Contents/Frameworks/Aid Helper.app/Contents/MacOS/Aid Helper
  200     1   501   0:01.00 90000 /Applications/Ghi Chu.app/Contents/MacOS/Ghi Chu
    1     0     0   9:00.00 20000 /sbin/launchd
  300     1   501   1:00.00 400000 /System/Library/CoreServices/Finder.app/Contents/MacOS/Finder
  301     1    88   ${c[2]} 900000 /System/Library/PrivateFrameworks/SkyLight.framework/Resources/WindowServer
  400     1     0   0:01.00 3000000 /Applications/Quan Tri.app/Contents/MacOS/Quan Tri
  500     1   501   ${c[3]} 100000 /opt/homebrew/bin/node
  600     1   501   0:09.00 3000000 /Applications/Don Dep.app/Contents/MacOS/Don Dep
`;
test('đọc thời gian CPU', () => { A.equal(S.secs('12:34.56'), 754.56); A.equal(S.secs('2:03:04'), 7384); A.equal(S.secs('1-00:00:01'), 86401); A.equal(S.secs('x'), 0); });
test('gộp tiến trình con vào ứng dụng mẹ, tính % của cả máy', () => {
  const r = S.rank(S.parse(t(['0:10.00', '0:10.00', '5:00.00', '0:00.00'], 1000000)), S.parse(t(['0:12.00', '0:11.00', '5:10.00', '0:04.00'], 1000000)), o), f = (n) => r.apps.find((a) => a.name === n);
  const d = f('Dung Phim'); A.equal(Math.round(d.cpu), 15); A.equal(d.count, 2); A.equal(d.main.pid, 100); A.ok(d.hotCpu && d.can); A.equal(d.mem, 1500000 * 1024);
  A.ok(!f('Finder') && !f('WindowServer') && !f('launchd')); A.equal(Math.round(r.mac.cpu), 50); // macOS chỉ tính tổng
  A.ok(!f('Don Dep')); A.equal(f('Quan Tri').can, false); A.equal(f('node').can, false); A.ok(f('node').hotCpu); A.ok(f('Ghi Chu').can && !f('Ghi Chu').hotCpu);
});
test('mã tiến trình bị dùng lại thì không tính nhầm', () => { const a = S.parse('7 1 501 0:01.00 10 /Applications/A.app/Contents/MacOS/A'), b = S.parse('7 1 501 9:00.00 900000 /Applications/B.app/Contents/MacOS/B'); A.equal(S.rank(a, b, o).apps[0].cpu, 0); });
test('bộ nhớ đệm trên ổ', () => { A.equal(S.parseSwap('total = 2048.00M  used = 1024.50M  free = 1.00M'), 1024.5e6); A.equal(S.parseSwap(''), 0); });
