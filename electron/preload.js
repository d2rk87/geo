const { contextBridge, ipcRenderer } = require('electron');

// Expose methods to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
    openFile: () => ipcRenderer.invoke('dialog:openFile'),
    openMultipleFiles: () => ipcRenderer.invoke('dialog:openMultipleFiles'),
    handleButtonClick: (path) => ipcRenderer.invoke('button:clicked', path),
});
