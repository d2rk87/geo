require('electron-reload')(__dirname);
const gpmfExtract = require('gpmf-extract');
const goproTelemetry = require(`gopro-telemetry`);

let mainWindow;
const { app, BrowserWindow, dialog, ipcMain } = require('electron');
const { RaceStatProccessor } = require('./bin/track-stat-stream');
const { startLineVector, checkpoints, radius } = require('./configs/daytona');
const fs = require('fs');
const { console } = require('inspector');

let GloabalRaceStatProccessor = null;
let GloabalTrackCoordinates = null;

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

ipcMain.handle('dialog:openMultipleFiles', async (type) => {
    const { canceled, filePaths } = await dialog.showOpenDialog({
        title: 'Select Files',
        properties: ['openFile', 'multiSelections'], // Enable multi-selections
        filters: [
            { name: `${type}`, extensions: [type] },
        ],
    });

    console.log('button:clicked', filePaths);

    return canceled ? [] : filePaths; // Return file paths or an empty array if canceled
});

// Handle button click
ipcMain.handle('button:execute:clicked', async (event, filesPath) => {
    console.log('button:execute:clicked', filesPath);

    const { type, files } = filesPath;

    switch (type) {
        case '.lrv':
            GloabalTrackCoordinates = await loadLrvFilesToTrackCoordinates(files);
            break;

        case '.json':
            GloabalTrackCoordinates = await loadJsonFilesToTrackCoordinates(files);
            break;
    }

    const stat = await executeRaceStatistics(GloabalTrackCoordinates);

    return {
        ...stat,
        count: GloabalTrackCoordinates.length
    };
});


ipcMain.handle('api.get.raceState', async () => {
    return { ...GloabalRaceStatProccessor.raceState };

    // isBestLapTime: false,
    // isRaceStart: false,
    // lapCount: 0,
    // bestLapTime: 0,
    // bestLapTimeNumber: 0,
    // lastLapTime: 0,
    // currentLapNumber: 0,
    // currentLapTime: 0,
    // lapTimesHistory: [], // Array to store lap times
    // checkpointTimesHistory: {},
    // checkpointTimesCurrent: {},
    // // checkpointTimesPrevLap: [],
    // checkpointBestTime: [],
});


ipcMain.handle('api.save.raceState.toJson', async (e, input) => {
    console.log('api.save.raceState.toJson: input', input);

    const { driverName, raceName, trackName } = input;

    const outputDirJSONName = '/Users/nickolaytkachenko/Documents/devplace/geo/races';
    const outputFileJSONName = `${raceName}-${driverName}-${trackName}`;

    const outputPath = `${outputDirJSONName}/${outputFileJSONName}.json`;

    console.log('api.save.raceState.toJson: outputPath', outputPath);

    // console.log(`Telemetry saved as JSON(${outputPath})`, Buffer.from(JSON.stringify(rows)).byteLength / 10000000);

    fs.writeFileSync(outputPath, Buffer.from(JSON.stringify(GloabalTrackCoordinates)));

    return 'finished';
});



ipcMain.handle('front:debug', (event, logObject) => {
    console.log('FRONT:DEBUG:', logObject);
});



async function executeRaceStatistics(trackCoordinates) {
    // const raceStatProccessor = new RaceStatProccessor();

    GloabalRaceStatProccessor = new RaceStatProccessor();

    GloabalRaceStatProccessor.init({
        radius,
        startLineVector,
        checkpoints,
        checkPointTimeMeasure: 'default',
        isDebug: true,
    });

    for (const gpsPoint of trackCoordinates) {
        if (!gpsPoint) {
            console.log('Total Laps:', GloabalRaceStatProccessor.raceState.lapCount);
            console.log(`Best lap ${GloabalRaceStatProccessor.raceState.bestLapTimeNumber}:`, GloabalRaceStatProccessor.raceState.bestLapTime / 1000);

            break;
        }

        // console.log(i, gpsPoint.timestamp);
        GloabalRaceStatProccessor.processGPSCoordinate(gpsPoint);
    }

    return {
        lapCount: GloabalRaceStatProccessor.raceState.lapCount,
        bestLapTimeNumber: GloabalRaceStatProccessor.raceState.bestLapTimeNumber,
        lapTimesHistory: GloabalRaceStatProccessor.raceState.lapTimesHistory,
        checkpointTimesHistory: GloabalRaceStatProccessor.raceState.checkpointTimesHistory,
    };
}

async function loadJsonFilesToTrackCoordinates(fileArray) {
    let trackCoordinates = [];

    for (let fileName of fileArray) {
        const file = fs.readFileSync(fileName);
        trackCoordinates = trackCoordinates.concat(JSON.parse(file));
    }

    return trackCoordinates;
};


async function loadLrvFilesToTrackCoordinates(fileArray) {
    const trackCoordinates = [];

    for (let fileName of fileArray) {
        const file = fs.readFileSync(fileName);

        const extracted = await gpmfExtract(file);
        const telemetry = await goproTelemetry(extracted, { GPS5Fix: 3 });

        const gpsDataSamples = telemetry['1']['streams']['GPS5']['samples'];


        for (const sample of gpsDataSamples) {
            // console.log('sample', sample.value);
            const [lat, lon, alt, speed, speed3d] = sample.value;
            // rows?.push({latitude: conversions.lonToX(lon), longitude: conversions.latToY(lat), speed});
            trackCoordinates?.push({ latitude: lat, longitude: lon, speed: Number(convertSpeed(speed)), timestamp: new Date(sample.date).getTime() });

        }// for gpsDataSamples
    }// for fileArray

    trackCoordinates.sort((a, b) => a - b);
    // const outputPath = `${outputDirJSONName}/${outputFileJSONName}-${getDateTime(timestamp)}.json`;
    // const outputPath = `${outputDirJSONName}/${outputFileJSONName}.json`;

    // console.log(`Telemetry saved as JSON(${outputPath})`, Buffer.from(JSON.stringify(rows)).byteLength / 10000000);

    // fs.writeFileSync(outputPath, Buffer.from(JSON.stringify(rows)));

    return trackCoordinates;
};


function convertSpeed(speed) {
    return Number(speed * 3600 / 1000).toFixed(3)
}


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


