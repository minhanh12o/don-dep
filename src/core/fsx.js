'use strict';
const fs = require('fs');
const path = require('path');
const bplist = require('bplist-parser');
const plist = require('plist');

const list = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } };
const lstat = (p) => { try { return fs.lstatSync(p); } catch { return null; } };
const alloc = (st) => (st.blocks != null ? st.blocks * 512 : st.size);

/** Dung lượng thật trên đĩa; không theo symlink, không đếm hard link hai lần. */
function sizeOf(p, seen = new Set()) {
  const st = lstat(p);
  if (!st) return 0;
  if (!st.isDirectory()) {
    if (st.nlink > 1) { const k = st.dev + ':' + st.ino; if (seen.has(k)) return 0; seen.add(k); }
    return alloc(st);
  }
  let total = 0; const stack = [p];
  while (stack.length) {
    const d = stack.pop();
    for (const e of list(d)) {
      const q = d + '/' + e.name;
      if (e.isDirectory()) { stack.push(q); continue; }
      const s = lstat(q); if (!s) continue;
      if (s.nlink > 1) { const k = s.dev + ':' + s.ino; if (seen.has(k)) continue; seen.add(k); }
      total += alloc(s);
    }
  }
  return total;
}

function readPlist(p) {
  try {
    const b = fs.readFileSync(p);
    if (b.subarray(0, 6).toString() === 'bplist') return bplist.parseBuffer(b)[0];
    return plist.parse(b.toString('utf8'));
  } catch { return null; }
}
module.exports = { list, lstat, alloc, sizeOf, readPlist, path };
