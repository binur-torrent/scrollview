const { app, BrowserWindow, ipcMain } = require('electron');
const { execFile } = require('child_process');
const path = require('path');

function run(command, args) { return new Promise(resolve => execFile(command, args, { timeout:5000 }, error => resolve(error ? { error:error.message } : { ok:true }))); }
ipcMain.handle('desktop:control', async (_event, type, value) => {
  if (process.platform !== 'darwin') return { error:'System controls are currently supported on macOS only.' };
  if (type === 'volume' && Number.isFinite(value) && value >= 0 && value <= 100) return run('osascript', ['-e', `set volume output volume ${Math.round(value)}`]);
  if (type === 'mute' && typeof value === 'boolean') {
    const shortcut = value ? process.env.SLIDEPILOT_FOCUS_ON_SHORTCUT : process.env.SLIDEPILOT_FOCUS_OFF_SHORTCUT;
    return shortcut ? run('shortcuts', ['run', shortcut]) : { error:'Configure macOS Focus shortcuts for notification muting.' };
  }
  return { error:'Unsupported control.' };
});
app.whenReady().then(async () => {
  process.env.SLIDEPILOT_DATA_DIR = path.join(app.getPath('userData'), 'uploads');
  require('../server/index');
  const win = new BrowserWindow({ width:1280, height:820, minWidth:900, minHeight:600, webPreferences:{ preload:path.join(__dirname, 'preload.js'), contextIsolation:true, nodeIntegration:false } });
  win.webContents.setWindowOpenHandler(() => ({ action:'deny' }));
  for (let attempt=0; attempt<30; attempt++) {
    try { await win.loadURL(`http://localhost:${process.env.PORT || 3000}`); return; }
    catch { await new Promise(resolve => setTimeout(resolve, 250)); }
  }
});
