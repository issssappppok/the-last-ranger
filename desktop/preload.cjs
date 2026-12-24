// The few things the game may ask of its window: full screen, and to be closed. See src/ui/desk.ts.
const { contextBridge, ipcRenderer } = require('electron');
let full = false, tell = null;
ipcRenderer.on('full', (_e, v) => { full = !!v; tell?.(full); });
contextBridge.exposeInMainWorld('rangerApp', { full: () => full, setFull: (v) => ipcRenderer.send('full', !!v), onFull: (f) => { tell = f; }, quit: () => ipcRenderer.send('quit') });
// before the window goes the game keeps its page, as it does when a browser closes; its second copy needs a moment longer
ipcRenderer.on('leaving', () => { window.dispatchEvent(new Event('pagehide')); setTimeout(() => ipcRenderer.send('left'), 250); });
