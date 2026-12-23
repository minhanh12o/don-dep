'use strict';
const { parentPort, workerData } = require('worker_threads');
const scan = { ...require('./scan'), ...require('./extra'), ...require('./privacy') };
let last = 0;
const progress = (t) => { const n = Date.now(); if (n - last > 120) { last = n; parentPort.postMessage({ progress: t }); } };
progress.step = (s, size) => parentPort.postMessage({ step: s, size });
try { parentPort.postMessage({ result: scan[workerData.fn](workerData.args, progress) }); }
catch (e) { parentPort.postMessage({ error: String(e && e.message || e) }); }
