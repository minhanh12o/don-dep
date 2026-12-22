const { contextBridge, ipcRenderer } = require('electron');
const names = ['overview', 'junk', 'junkTrash', 'large', 'largeTrash', 'dupes', 'dupesTrash', 'apps', 'icon', 'leftovers', 'uninstall', 'emptyTrash', 'cancel', 'reveal', 'pickFolder', 'openPrivacy', 'relaunch', 'settings', 'setSetting', 'stats', 'showMain', 'quit'];
contextBridge.exposeInMainWorld('dd', { ...Object.fromEntries(names.map((n) => [n, (...a) => ipcRenderer.invoke(n, ...a)])), onGo: (f) => ipcRenderer.on('go', (_, k) => f(k)), onProgress: (f) => ipcRenderer.on('progress', (_, m) => f(m)) });
