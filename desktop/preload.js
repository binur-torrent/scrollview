const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('slidepilotDesktop', { control:(type, value) => ipcRenderer.invoke('desktop:control', type, value) });
