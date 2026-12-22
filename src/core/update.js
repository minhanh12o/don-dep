'use strict';
// Cập nhật: chỉ nói chuyện với kho GitHub của Dọn Dẹp, và chỉ nhận tệp khớp mã kiểm tra.
const https = require('https'), fs = require('fs'), crypto = require('crypto');
const BASE = 'https://raw.githubusercontent.com/minhanh12o/don-dep/bo-cai/';
const ver = (v) => /^\d+(\.\d+){1,3}$/.test(v) ? v.split('.').map(Number) : null;
function newer(a, b) { const x = ver(a), y = ver(b); if (!x || !y) return false; for (let i = 0; i < 4; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d > 0; } return false; }
function parse(text) {
  const j = JSON.parse(text);
  if (!ver(j.version) || !/^[A-Za-z0-9.-]+\.dmg$/.test(j.file) || !/^[a-f0-9]{64}$/.test(j.sha256) || !(j.size > 0 && j.size < 4e8)) throw new Error('Thông tin bản mới không hợp lệ');
  return { version: j.version, file: j.file, sha256: j.sha256, size: j.size, notes: (Array.isArray(j.notes) ? j.notes : []).slice(0, 12).map((n) => String(n).slice(0, 200)) };
}
function get(url, onRes) {
  return new Promise((ok, no) => {
    const q = https.get(url, { headers: { 'User-Agent': 'DonDep', 'Cache-Control': 'no-cache' }, timeout: 20000 }, (r) => { if (r.statusCode !== 200) { r.resume(); return no(new Error(r.statusCode === 404 ? 'Chưa có thông tin bản mới trên GitHub' : 'GitHub trả lời lỗi ' + r.statusCode)); } onRes(r, ok, no); r.on('error', no); });
    q.on('timeout', () => q.destroy(new Error('Mạng quá chậm'))); q.on('error', (e) => no(e.code === 'ENOTFOUND' || e.code === 'EAI_AGAIN' ? new Error('Không có mạng') : e));
  });
}
const check = (base = BASE) => get(base + 'version.json', (r, ok, no) => { let s = ''; r.setEncoding('utf8'); r.on('data', (d) => { s += d; if (s.length > 20000) r.destroy(new Error('Quá dài')); }); r.on('end', () => { try { ok(parse(s)); } catch (e) { no(e); } }); });
/** Tải về, đối chiếu mã. Sai mã thì xóa tệp và báo lỗi. */
function download(info, dest, onPct = () => {}, base = BASE) {
  return get(base + info.file, (r, ok, no) => {
    const h = crypto.createHash('sha256'), f = fs.createWriteStream(dest); let n = 0;
    let ended = false; const bad = (m) => { if (ended) return; ended = true; r.unpipe(f); r.destroy(); f.once('close', () => fs.rm(dest, { force: true }, () => no(new Error(m)))); f.destroy(); };
    r.on('data', (d) => { n += d.length; if (n > info.size) return bad('Tệp tải về không khớp, đã xóa'); h.update(d); onPct(Math.round(100 * n / info.size)); });
    r.on('aborted', () => bad('Mất kết nối khi đang tải'));
    r.pipe(f); f.on('error', (e) => bad(e.message)); f.on('finish', () => (!ended && n === info.size && h.digest('hex') === info.sha256 ? ok(dest) : bad('Tệp tải về không khớp, đã xóa')));
  });
}
module.exports = { check, download, newer, parse, BASE };
