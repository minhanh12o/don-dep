'use strict';
// Ảnh giống nhau: so dấu vân tay 64 bit của ảnh thu nhỏ với ảnh đại diện, không nối chuỗi.
/** bgra: điểm ảnh w×h, 4 byte một điểm */
function gray(b, w, h, W, H) { const o = new Float64Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const x0 = Math.floor(x * w / W), x1 = Math.max(x0 + 1, Math.floor((x + 1) * w / W)), y0 = Math.floor(y * h / H), y1 = Math.max(y0 + 1, Math.floor((y + 1) * h / H)); let s = 0, n = 0; for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const k = (j * w + i) * 4; s += b[k] * 0.114 + b[k + 1] * 0.587 + b[k + 2] * 0.299; n++; } o[y * W + x] = s / n; } return o; }
function print(b, w, h) {
  const g = gray(b, w, h, 9, 8), hash = [0, 0]; let flat = 0; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const d = g[y * 9 + x] - g[y * 9 + x + 1]; flat += Math.abs(d); if (d > 0) hash[y >> 2] |= 1 << ((y & 3) * 8 + x); }
  const c = [0, 0, 0]; for (let i = 0; i < w * h; i++) for (let k = 0; k < 3; k++) c[k] += b[i * 4 + k];
  const G = gray(b, w, h, w, h); let s = 0, s2 = 0, n = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x, l = 4 * G[k] - G[k - 1] - G[k + 1] - G[k - w] - G[k + w]; s += l; s2 += l * l; n++; }
  return { hash: [hash[0] >>> 0, hash[1] >>> 0], color: c.map((v) => v / (w * h)), aspect: w / h, sharp: n ? s2 / n - (s / n) ** 2 : 0, flat: flat / 64 };
}
const bits = (n) => { n -= (n >>> 1) & 0x55555555; n = (n & 0x33333333) + ((n >>> 2) & 0x33333333); return (((n + (n >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; };
const near = (a, b) => Math.abs(a.aspect - b.aspect) < 0.04 && bits(a.hash[0] ^ b.hash[0]) + bits(a.hash[1] ^ b.hash[1]) <= 7 && a.color.every((v, i) => Math.abs(v - b.color[i]) < 24);
function group(list) {
  const gs = []; for (const f of list) { if (f.print.flat < 1.2) continue; const g = gs.find((x) => near(x[0].print, f.print)); g ? g.push(f) : gs.push([f]); }
  return gs.filter((g) => g.length > 1).map((g) => { const top = Math.max(...g.map((f) => f.print.sharp)), big = Math.max(...g.map((f) => f.size)); const sc = (f) => f.print.sharp / (top || 1) + 0.6 * f.size / (big || 1); g.sort((a, b) => sc(b) - sc(a)); g.forEach((f, i) => { f.note = i === 0 ? (f.print.sharp >= top ? 'Nét nhất' : 'Chi tiết hơn') : f.print.sharp < top * 0.35 ? 'Mờ hơn' : ''; }); return g; }).sort((a, b) => b.slice(1).reduce((t, f) => t + f.size, 0) - a.slice(1).reduce((t, f) => t + f.size, 0));
}
module.exports = { print, group, near };
