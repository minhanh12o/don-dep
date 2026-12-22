'use strict';
const os = require('os');
const fs = require('fs');
const { execFile } = require('child_process');
const sh = (cmd, args, timeout = 4000) => new Promise((r) => execFile(cmd, args, { timeout, maxBuffer: 8 << 20, env: { ...process.env, LC_ALL: 'C', LANG: 'C' } }, (e, out) => r(e && !out ? '' : String(out))));

function parseVmStat(t) {
  const page = +(/page size of (\d+)/.exec(t) || [])[1] || 16384;
  const g = (k) => +(new RegExp(k + ':\\s+(\\d+)').exec(t) || [])[1] || 0;
  // Cách tính "Bộ nhớ đã dùng" của Activity Monitor: app + wired + nén
  return (g('Anonymous pages') - g('Pages purgeable') + g('Pages wired down') + g('Pages occupied by compressor')) * page;
}
function parseBatt(t) {
  const pct = /(\d+)%/.exec(t); if (!pct) return null;
  const time = /(\d+:\d\d) remaining/.exec(t);
  return { pct: +pct[1], ac: /'AC Power'/.test(t), charging: /;\s*charging/.test(t), left: time && time[1] !== '0:00' ? time[1] : null };
}
function parseIoreg(t) {
  const g = (k) => +(new RegExp('"' + k + '" = (\\d+)').exec(t) || [])[1] || 0;
  const design = g('DesignCapacity'), max = g('AppleRawMaxCapacity') || g('NominalChargeCapacity');
  return { cycles: g('CycleCount'), health: design && max ? Math.min(100, Math.round(max / design * 100)) : null };
}
function parseNet(t) {
  let rx = 0, tx = 0;
  for (const l of t.split('\n')) {
    if (!/^en\d+\*?\s/.test(l) || !/<Link#/.test(l)) continue;
    const c = l.trim().split(/\s+/); // cột tính từ cuối: ... Ibytes Opkts Oerrs Obytes Coll
    rx += +c[c.length - 5] || 0; tx += +c[c.length - 2] || 0;
  }
  return { rx, tx };
}
function parsePs(t) {
  return t.split('\n').slice(1).map((l) => /^\s*([\d.]+)\s+(\d+)\s+(.+)$/.exec(l)).filter(Boolean).map((m) => ({ cpu: +m[1], mem: +m[2] * 1024, name: m[3].trim() }));
}
function parseLsapp(t) {
  const out = [];
  for (const b of t.split(/\n(?=\s*\d+\) ")/)) {
    const n = /\d+\) "([^"]*)"/.exec(b), id = /bundleID="([^"]*)"/.exec(b);
    if (n && id) out.push({ name: n[1], bid: id[1] });
  }
  return out;
}

let prevCpu = null, prevNet = null, extra = { t: 0 };
function cpuPct() {
  const c = os.cpus().reduce((a, x) => { const t = Object.values(x.times).reduce((p, q) => p + q, 0); return { idle: a.idle + x.times.idle, total: a.total + t }; }, { idle: 0, total: 0 });
  const p = prevCpu; prevCpu = c; if (!p || c.total === p.total) return 0;
  return Math.max(0, Math.min(100, Math.round(100 * (1 - (c.idle - p.idle) / (c.total - p.total)))));
}
function disk(mount = '/') { try { const s = fs.statfsSync(mount); return { total: s.blocks * s.bsize, free: s.bavail * s.bsize }; } catch { return { total: 0, free: 0 }; } }
async function light() {
  const mac = process.platform === 'darwin';
  const used = mac ? parseVmStat(await sh('/usr/bin/vm_stat', [])) : os.totalmem() - os.freemem();
  return { cpu: cpuPct(), mem: { used, total: os.totalmem() }, disk: disk() };
}
async function full() {
  const l = await light(); if (process.platform !== 'darwin') return { ...l, net: { rx: 0, tx: 0 }, batt: null, top: [] };
  const [nt, bt, ps] = await Promise.all([sh('/usr/sbin/netstat', ['-ibn']), sh('/usr/bin/pmset', ['-g', 'batt']), sh('/bin/ps', ['-Aceo', 'pcpu,rss,comm', '-r'])]);
  if (Date.now() - extra.t > 60000) extra = { t: Date.now(), ...parseIoreg(await sh('/usr/sbin/ioreg', ['-rn', 'AppleSmartBattery'])) };
  const now = Date.now(), n = parseNet(nt), p = prevNet; prevNet = { ...n, now };
  const dt = p ? (now - p.now) / 1000 : 0;
  const batt = parseBatt(bt);
  return { ...l, net: dt > 0 && dt < 30 ? { rx: Math.max(0, n.rx - p.rx) / dt, tx: Math.max(0, n.tx - p.tx) / dt } : { rx: 0, tx: 0 },
    batt: batt && { ...batt, cycles: extra.cycles, health: extra.health }, top: parsePs(ps).slice(0, 4) };
}
async function runningApps() { return process.platform === 'darwin' ? parseLsapp(await sh('/usr/bin/lsappinfo', ['list'])) : []; }
/** Lần mở cuối theo Spotlight; thiếu thì giữ ngày sửa. */
async function addLastUsed(items) {
  if (process.platform !== 'darwin') return;
  for (let i = 0; i < items.length; i += 100) {
    const part = items.slice(i, i + 100);
    const out = (await sh('/usr/bin/mdls', ['-raw', '-name', 'kMDItemLastUsedDate', ...part.map((x) => x.path)], 15000)).split('\0');
    if (out.length !== part.length && out.length !== part.length + 1) continue;
    part.forEach((x, j) => { const d = Date.parse(out[j].replace(' +0000', 'Z').replace(' ', 'T')); if (!isNaN(d)) x.used = Math.max(x.used, d); });
  }
}
module.exports = { light, full, disk, runningApps, addLastUsed, sh, parseVmStat, parseBatt, parseIoreg, parseNet, parsePs, parseLsapp };
