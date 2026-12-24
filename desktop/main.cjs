// Desktop shell: shows the self-contained game build in its own window.
const { app, BrowserWindow, Menu, shell } = require('electron');
const path = require('node:path');

// --smoke-test loads the game, checks that the 3D scene started, then exits.
const smokeTest = process.argv.includes('--smoke-test');

// Laptops with two graphics chips should use the faster one.
app.commandLine.appendSwitch('force_high_performance_gpu');
// Use older graphics chips that the browser engine would otherwise refuse, and
// fall back to software drawing rather than showing no game at all.
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-unsafe-swiftshader');

function createWindow() {
  const win = new BrowserWindow({
    width: 1366,
    height: 800,
    minWidth: 800,
    minHeight: 560,
    show: false,
    title: 'M’mudzi',
    backgroundColor: '#1d150e',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  win.once('ready-to-show', () => {
    if (smokeTest) return;
    win.maximize();
    win.show();
  });
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    }
  });
  // The game never navigates; open any external link in the normal browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.loadFile(path.join(__dirname, '..', 'mmudzi-standalone.html'));
  return win;
}

async function runSmokeTest(win) {
  const fail = (why) => {
    console.error(`Smoke test failed: ${why}`);
    app.exit(1);
  };
  setTimeout(() => fail('timed out'), 120000);
  win.webContents.once('did-fail-load', (_e, code, text) => fail(`${code} ${text}`));
  win.webContents.once('did-finish-load', async () => {
    try {
      const ok = await win.webContents.executeJavaScript(
        "new Promise((done) => setTimeout(() => done(Boolean(document.querySelector('#stage canvas') && window.__mmudzi)), 5000))",
      );
      if (!ok) return fail('the 3D scene did not start');
      console.log('Smoke test passed');
      app.exit(0);
    } catch (err) {
      fail(err.message);
    }
  });
}

if (!smokeTest && !app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows();
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    const win = createWindow();
    if (smokeTest) runSmokeTest(win);
  });
  app.on('window-all-closed', () => app.quit());
}
