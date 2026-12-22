'use strict';
// Chuyển mục vào Thùng rác. Không có đường nào ở đây xóa hẳn tệp.
const S = require('./safety');
const { lstat } = require('./fsx');

async function trashMany(items, ctx, trash) {
  const done = [], failed = [];
  for (const it of items) {
    try { S.check(it, ctx); await trash(it); done.push(it); }
    catch (e) { failed.push({ id: it.id, name: it.name, why: e instanceof S.Unsafe ? e.message : 'macOS không cho phép chuyển mục này' }); }
  }
  return { done, failed };
}

/** Tệp trùng: luôn phải còn ít nhất một bản nguyên vẹn, không được chọn, trong mỗi nhóm. */
async function trashDupes(items, groups, ctx, trash) {
  const chosen = new Set(items.map((i) => i.id)); const ok = [], failed = [];
  for (const g of groups) {
    const pick = g.filter((f) => chosen.has(f.id)); if (!pick.length) continue;
    const survivor = g.some((f) => { if (chosen.has(f.id)) return false; const st = lstat(f.path); return st && st.ino === f.ident.ino && st.size === f.ident.size && st.mtimeMs === f.ident.mtimeMs; });
    if (survivor) ok.push(...pick); else failed.push(...pick.map((f) => ({ id: f.id, name: f.name, why: 'Không còn bản nào khác được giữ lại' })));
  }
  const r = await trashMany(ok, ctx, trash);
  return { done: r.done, failed: [...failed, ...r.failed] };
}

/** Gỡ app: app phải đi trước; app không đi được thì giữ nguyên dữ liệu của nó. */
async function uninstall(app, leftovers, ctx, trash) {
  const a = await trashMany([app], ctx, trash);
  if (a.failed.length) return a;
  const l = await trashMany(leftovers, ctx, trash);
  return { done: [...a.done, ...l.done], failed: l.failed };
}
module.exports = { trashMany, trashDupes, uninstall };
