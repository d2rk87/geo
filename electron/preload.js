const { contextBridge, ipcRenderer } = require('electron');

// Expose methods to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
    frontDebug: (files) => ipcRenderer.invoke('front:debug', files),
    openFile: () => ipcRenderer.invoke('dialog:openFile'),
    openMultipleFiles: () => ipcRenderer.invoke('dialog:openMultipleFiles'),
    handleButtonExecute: (filePaths) => ipcRenderer.invoke('button:execute:clicked', filePaths),
    apiGetRaceState: () => ipcRenderer.invoke('api.get.raceState'),
    apiSaveRaceStateToJson: (input) => ipcRenderer.invoke('api.save.raceState.toJson', input),
    apiSaveRaceStateToKml: (input) => ipcRenderer.invoke('api.save.raceState.kml', input),
});
