// The app for Mac and Windows: one window around the one page of the game. The page has a place of its own for its saves and no
// way to the internet. It is the same file that also runs in a browser.
const { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, powerMonitor, protocol, screen, session, shell } = require('electron');
const { join } = require('node:path'); const fs = require('node:fs');

const NAME = 'The Last Ranger', HOME = 'https://github.com/issssappppok/the-last-ranger', mac = process.platform === 'darwin';
/** Only for the tests: a folder of their own for the saves, and a way into the running game. */
const TEST = process.env.LAST_RANGER_TEST; if (TEST) app.setPath('userData', TEST);

app.setName(NAME); nativeTheme.themeSource = 'dark'; /* the frame of the window should not outshine the forest */
app.commandLine.appendSwitch('force_high_performance_gpu'); /* laptops with two graphics chips would take the weak one */
for (const k of ['ignore-gpu-blocklist', 'enable-unsafe-swiftshader']) app.commandLine.appendSwitch(k); /* slow drawing is better than none, on an old chip or in a virtual machine; no page but our own ever gets to use it */
// an address of its own, so that the saves stay where they are when the app is moved or replaced by a newer one
protocol.registerSchemesAsPrivileged([{ scheme: 'ranger', privileges: { standard: true, secure: true } }]);
const PAGE = 'ranger://valley/index.html' + (TEST ? '?dev' : '');
const RULES = "default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:";

// ------------------------------------------------------------------ where the window was
const place = () => join(app.getPath('userData'), 'window.json');
function remembered() {
  const a = screen.getPrimaryDisplay().workArea, first = { width: Math.min(1600, Math.round(a.width * 0.86)), height: Math.min(1000, Math.round(a.height * 0.88)) };
  try {
    const k = JSON.parse(fs.readFileSync(place(), 'utf8')), n = [k.x, k.y, k.width, k.height]; if (!n.every(Number.isFinite)) return first;
    const on = screen.getAllDisplays().some(({ workArea: d }) => k.x < d.x + d.width - 80 && k.x + k.width > d.x + 80 && k.y >= d.y - 10 && k.y < d.y + d.height - 60); /* a screen that is no longer plugged in */
    return on ? k : { ...first, full: k.full, max: k.max };
  } catch { return first; }
}
function remember() { if (!win || win.isDestroyed()) return; try { fs.writeFileSync(place(), JSON.stringify({ ...win.getNormalBounds(), max: win.isMaximized(), full: win.isFullScreen() })); } catch { /* then it opens where it likes */ } }

// ------------------------------------------------------------------ the window
let win = null, leaving = false, hurry = false, falls = [];
function open() {
  const k = remembered();
  win = new BrowserWindow({ x: k.x, y: k.y, width: k.width, height: k.height, minWidth: 720, minHeight: 480, show: false, title: NAME, backgroundColor: '#0b0e0d', fullscreen: !!k.full, webPreferences: { preload: join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, devTools: !!TEST } });
  const page = win.webContents; if (k.max && !k.full) win.maximize(); win.once('ready-to-show', () => win.show());
  const full = () => { page.send('full', win.isFullScreen()); remember(); }; win.on('enter-full-screen', full); win.on('leave-full-screen', full);
  page.on('did-finish-load', () => page.send('full', win.isFullScreen()));
  // F11 and Alt+Enter, as games on Windows have it; the Mac has its own keys in the menu
  if (!mac) page.on('before-input-event', (e, i) => { if (i.type === 'keyDown' && !i.isAutoRepeat && (i.key === 'F11' || (i.key === 'Enter' && i.alt))) { e.preventDefault(); win.setFullScreen(!win.isFullScreen()); } });
  // pasting a page of the notebook by the right button
  page.on('context-menu', (_e, p) => { if (p.isEditable || p.selectionText) Menu.buildFromTemplate([{ role: 'cut', enabled: p.editFlags.canCut }, { role: 'copy', enabled: p.editFlags.canCopy }, { role: 'paste', enabled: p.editFlags.canPaste }, { role: 'selectAll' }]).popup({ window: win }); });
  page.setWindowOpenHandler(() => ({ action: 'deny' })); page.on('will-navigate', (e) => e.preventDefault());
  // a page that fell over starts again by itself; the year goes on from the last page that was kept
  page.on('render-process-gone', (_e, d) => { if (d.reason === 'clean-exit' || leaving) return; const now = Date.now(); falls = [...falls.filter((t) => now - t < 120000), now]; if (falls.length < 4) { page.reload(); return; } dialog.showMessageBoxSync({ type: 'error', title: NAME, message: 'The game keeps stopping.', detail: `Reason: ${d.reason}. Your pages are kept. A lower quality in Settings, Picture may help.` }); leaving = true; app.quit(); });
  // the year is written down before the window goes; when the whole computer is shutting down the page does it on its way out, and nobody has to wait
  win.on('query-session-end', () => page.send('leaving'));
  win.on('close', (e) => { if (leaving) return; remember(); leaving = true; if (hurry) return; e.preventDefault(); const go = () => { clearTimeout(late); session.defaultSession.flushStorageData(); setTimeout(() => { win.destroy(); app.quit(); }, 60); }, late = setTimeout(go, 3000); ipcMain.once('left', go); page.send('leaving'); });
  win.loadURL(PAGE);
}
ipcMain.on('full', (_e, v) => win?.setFullScreen(!!v)); ipcMain.on('quit', () => win?.close());

const menu = () => (mac ? Menu.buildFromTemplate([
  { label: NAME, submenu: [{ role: 'about', label: `About ${NAME}` }, { type: 'separator' }, { role: 'hide', label: `Hide ${NAME}` }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit', label: `Quit ${NAME}` }] },
  { label: 'Edit', submenu: [{ role: 'undo' }, { role: 'redo' }, { type: 'separator' }, { role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' }] },
  { label: 'View', submenu: [{ role: 'togglefullscreen' }] }, { label: 'Window', submenu: [{ role: 'minimize' }, { role: 'zoom' }] },
  { role: 'help', submenu: [{ label: 'Controls and source code', click: () => shell.openExternal(HOME) }] },
]) : null); /* on Windows a menu would bring keys like Ctrl+W, and closing the window while creeping forward is no way to go */

// ------------------------------------------------------------------ from start to end
if (!app.requestSingleInstanceLock()) app.quit(); /* two windows would write over each other's pages */
else {
  app.on('second-instance', () => { if (!win) return; if (win.isMinimized()) win.restore(); win.focus(); });
  app.whenReady().then(() => {
    const html = fs.readFileSync(join(__dirname, 'game', 'index.html')), s = session.defaultSession, may = new Set(['pointerLock', 'fullscreen', 'clipboard-sanitized-write']);
    protocol.handle('ranger', (q) => (new URL(q.url).pathname === '/index.html' ? new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': RULES } }) : new Response('', { status: 404 })));
    s.setSpellCheckerEnabled(false); if (!mac) s.setSpellCheckerLanguages([]); /* or Chromium fetches a dictionary from its maker */
    s.webRequest.onBeforeRequest((q, back) => back({ cancel: !/^(ranger|blob|data|devtools|chrome-extension):/.test(q.url) })); /* nothing in here ever asks the internet for anything */
    s.setPermissionRequestHandler((_p, what, back) => back(may.has(what))); s.setPermissionCheckHandler((_p, what) => may.has(what));
    app.setAboutPanelOptions({ applicationName: NAME, applicationVersion: app.getVersion(), copyright: 'One year in the Aldermere valley.' });
    powerMonitor.on('shutdown', () => { hurry = true; }); Menu.setApplicationMenu(menu()); open();
  });
  app.on('window-all-closed', () => app.quit());
}
