require('electron-reload')(__dirname);

let mainWindow;
const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { RaceStatProccessor } = require('./bin/track-stat-stream');
const { startLineVector, checkpoints, radius } = require('./configs/daytona');
const fs = require('fs');

app.on('ready', () => {
    mainWindow = new BrowserWindow({
        width: 800,
        height: 600,
        webPreferences: {
            preload: __dirname + '/preload.js', // For secure communication
            nodeIntegration: false, // Recommended to keep false
            contextIsolation: true,
        },
    });

    mainWindow.loadFile('index.html');

    mainWindow.on('closed', () => {
        mainWindow = null;
    });
});

// Handle the file-open request
ipcMain.handle('dialog:openFile', async () => {
    const result = await dialog.showOpenDialog({
        properties: ['openFile'],
        filters: [
            { name: 'Geo Json', extensions: ['json'] },
            { name: 'GoPro lrv', extensions: ['lrv'] },
        ],
    });
    return result.filePaths; // Send back the selected file paths
});

ipcMain.handle('dialog:openMultipleFiles', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        title: 'Select Files',
        properties: ['openFile', 'multiSelections'], // Enable multi-selections
        filters: [
            { name: 'GoPro lrv', extensions: ['LRV'] },
        ],
    });

    console.log('button:clicked', filePaths);

    return canceled ? [] : filePaths; // Return file paths or an empty array if canceled
});

// Handle button click
ipcMain.handle('button:clicked', (event, filesPath) => {
    console.log('button:clicked', filesPath);

    // const raceStatProccessor = new RaceStatProccessor();

    // raceStatProccessor.init({
    //     radius,
    //     startLineVector,
    //     // checkpoints: null,
    //     checkpoints,
    //     checkPointTimeMeasure: 'default',
    //     isDebug: true,
    // });

    // console.log('filePath:', filePath);

    // const trackCoordinates = JSON.parse(fs.readFileSync(filePath, 'utf-8')); // Read file content

    // for (const gpsPoint of trackCoordinates) {
    //     if (!gpsPoint) {
    //         console.log('Total Laps:', raceStatProccessor.raceState.lapCount);
    //         console.log(`Best lap ${raceStatProccessor.raceState.bestLapTimeNumber}:`, raceStatProccessor.raceState.bestLapTime / 1000);

    //         break;
    //     }

    //     // console.log(i, gpsPoint.timestamp);
    //     raceStatProccessor.processGPSCoordinate(gpsPoint);
    // }

    // return {
    //     lapCount: raceStatProccessor.raceState.lapCount,
    //     bestLapTimeNumber: raceStatProccessor.raceState.bestLapTimeNumber,
    //     lapTimesHistory: raceStatProccessor.raceState.lapTimesHistory,
    //     checkpointTimesHistory: raceStatProccessor.raceState.checkpointTimesHistory,
    // };;
});


app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});


app.on('activate', () => {
    if (mainWindow === null) {
        mainWindow = new BrowserWindow({
            width: 800,
            height: 600,
            webPreferences: {
                preload: __dirname + '/preload.js',
                nodeIntegration: false,
                contextIsolation: true,
            },
        });
        mainWindow.loadFile('index.html');
    }
});


