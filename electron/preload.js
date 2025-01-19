const { contextBridge, ipcRenderer } = require('electron');

// Expose methods to the renderer process
contextBridge.exposeInMainWorld('electronAPI', {
    frontDebug: (input) => ipcRenderer.invoke('front:debug', input),
    openFile: (type) => ipcRenderer.invoke('dialog:openFile', type),
    openMultipleFiles: (type) => ipcRenderer.invoke('dialog:openMultipleFiles', type),
    handleButtonExecute: (filePaths) => ipcRenderer.invoke('button:execute:clicked', filePaths),
    apiGetRaceState: () => ipcRenderer.invoke('api.get.raceState'),
    apiSaveRaceStateToJson: (input) => ipcRenderer.invoke('api.save.raceState.toJson', input),
    apiSaveRaceStateToKml: (input) => ipcRenderer.invoke('api.save.raceState.kml', input),
});
