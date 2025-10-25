require('electron-reload')(__dirname);
const gpmfExtract = require('gpmf-extract');
const goproTelemetry = require(`gopro-telemetry`);
const palettes = require('nice-color-palettes');
const path = require('path');
const fs = require('fs');
const csv = require('csv-parser');


const { RaceStatProccessor } = require(path.join(__dirname, 'bin', 'track-stat-stream'));
const { startLineVector, checkpoints, radius } = require(path.join(__dirname, 'configs', 'daytona'));


let mainWindow;
const { app, BrowserWindow, dialog, ipcMain } = require('electron');

let GloabalRaceStatProccessor = null;
let GloabalTrackCoordinates = null;
let startTimeTimestamp = 0;
let endTimeTimestamp = 0;


app.on('ready', () => {
    mainWindow = new BrowserWindow({
        width: 800,
        height: 600,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            nodeIntegration: false, // Recommended to keep false
            contextIsolation: true,
        },
    });

    mainWindow.loadFile(path.join(__dirname, 'index.html'));

    mainWindow.on('closed', () => {
        mainWindow = null;
    });

    mainWindow.webContents.openDevTools();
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
                preload: path.join(__dirname, 'preload.js'),
                nodeIntegration: false,
                contextIsolation: true,
            },
        });
        mainWindow.loadFile(path.join(__dirname, 'index.html'));
    }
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

ipcMain.handle('dialog:openMultipleFiles', async (e, type) => {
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
ipcMain.handle('button:execute:clicked', async (event, input) => {
    console.log('button:execute:clicked', input);

    const { filesInfo, radius, correction, speedThreshold } = input;

    const { type, files } = filesInfo;
    const { correctionLon, correctionLat, isEnabled } = correction;

    switch (type) {
        case '.LRV':
        case '.lrv':
            GloabalTrackCoordinates = await loadLrvFilesToTrackCoordinates(files);
            break;

        case '.csv':
            GloabalTrackCoordinates = await loadCsvFilesToTrackCoordinates(files);
            break;

        case '.json':
            GloabalTrackCoordinates = await loadJsonFilesToTrackCoordinates(files);
            break;
    }

    const stat = await executeRaceStatistics({
        trackCoordinates: [...GloabalTrackCoordinates],
        radius,
        speedThreshold,
        correction: {
            isEnabled,
            correctionLon,
            correctionLat,
        },
    });

    return {
        ...stat,
        count: GloabalTrackCoordinates.length
    };
});


ipcMain.handle('api.get.raceState', async () => {
    return { ...GloabalRaceStatProccessor.raceState, lapsCoordinates: GloabalRaceStatProccessor.lapsCoordinates };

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

    const directoryPath = path.dirname(outputPath);

    fs.mkdirSync(directoryPath, { recursive: true });

    fs.writeFileSync(outputPath, Buffer.from(JSON.stringify(GloabalTrackCoordinates)));

    return 'finished';
});


ipcMain.handle('api.save.raceState.kml', async (e, input) => {
    console.log('api.save.raceState.kml: input', input);

    const { driverName, raceName, trackName } = input;

    const outputDirJSONName = '/Users/nickolaytkachenko/Documents/devplace/geo/kml';
    const outputFileJSONName = `${raceName}-${driverName}-${trackName}`;

    const outputPath = `${outputDirJSONName}/${outputFileJSONName}.kml`;

    const fileContent = renderFileContentKMLAllOne(input);

    const directoryPath = path.dirname(outputPath);

    fs.mkdirSync(directoryPath, { recursive: true });

    fs.writeFileSync(outputPath, fileContent);

    return 'finished';
});



ipcMain.handle('front:debug', (event, logObject) => {
    console.log('FRONT:DEBUG:', logObject);
});



async function executeRaceStatistics(input) {
    const { trackCoordinates, radiusInput, speedThreshold } = input;
    const { correctionLon, correctionLat, isEnabled } = input.correction;
    // const raceStatProccessor = new RaceStatProccessor();

    GloabalRaceStatProccessor = new RaceStatProccessor();

    GloabalRaceStatProccessor.init({
        radius: radiusInput ?? radius,
        startLineVector,
        checkpoints,
        checkPointTimeMeasure: 'default',
        isDebug: false,
        speedPaceLosessThreshold: speedThreshold,
        correction: isEnabled ? { correctionLon, correctionLat } : undefined,
    });

    for (const gpsPoint of trackCoordinates) {
        if (!startTimeTimestamp) {
            startTimeTimestamp = gpsPoint.timestamp;
        }

        if (!gpsPoint) {
            console.log('Total Laps:', GloabalRaceStatProccessor.raceState.lapCount);
            console.log(`Best lap ${GloabalRaceStatProccessor.raceState.bestLapTimeNumber}:`, GloabalRaceStatProccessor.raceState.bestLapTime / 1000);

            break;
        }

        // // console.log(i, gpsPoint.timestamp);
        // if (isEnabled) {
        //     const { latitude, longitude } = adjustCoordinates(gpsPoint.latitude, gpsPoint.longitude, correctionLat ?? 0, correctionLon ?? 0);

        //     gpsPoint.latitude = latitude;
        //     gpsPoint.longitude = longitude;
        // }

        const lapsDetected = GloabalRaceStatProccessor.processGPSCoordinate(gpsPoint);

        if (lapsDetected) {
            GloabalRaceStatProccessor.processGPSCoordinate(gpsPoint);
        }

        endTimeTimestamp = gpsPoint.timestamp;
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

async function loadCsvFilesToTrackCoordinates(fileArray) {
    let trackCoordinates = [];
    let fileName = fileArray[0];

    return new Promise((resolve, reject) => {
        fs.createReadStream(fileName)
            .pipe(csv())
            .on('data', (row) => {
                // if (!row.lat || !row.lon || !row.time) {
                //     return console.log(row);
                // }

                if (row['fix'] > 0) {
                    return trackCoordinates.push({
                        // ...row,
                        latitude: Number(row['lat']),
                        longitude: Number(row['lon']),
                        timestamp: Number(row['time']),
                        speed: Number(row['speed']),
                        // accel_x: Number(row['accel_x']),
                        // accel_y: Number(row['accel_y']),
                        // accel_z: Number(row['accel_z']),
                    })
                }
            })
            .on('end', () => {
                console.log(`Loaded ${trackCoordinates.length} telemetry packets from CSV`);

                resolve(trackCoordinates);
            });
    })
};


async function loadLrvFilesToTrackCoordinates(fileArray, correctionLat, correctionLon) {
    const trackCoordinates = [];

    for (let fileName of fileArray) {
        const file = fs.readFileSync(fileName);

        const extracted = await gpmfExtract(file);
        // const telemetry = await goproTelemetry(extracted, { GPS5Fix: 3 });
        const telemetry = await goproTelemetry(extracted);


        const gpsDataSamples = telemetry['1']['streams']['GPS5']['samples'];


        for (const sample of gpsDataSamples) {
            // console.log('sample', sample.value);
            const [latitude, longitude, alt, speed, speed3d] = sample.value;

            // rows?.push({latitude: conversions.lonToX(lon), longitude: conversions.latToY(lat), speed});
            trackCoordinates?.push({ latitude, longitude, speed: Number(convertSpeed(speed)), timestamp: new Date(sample.date).getTime() });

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

function renderFileContentKMLAllOne(input) {
    const { trackName, driverName, raceName } = input;
    const { lapTimesHistory, bestLapTimeNumber } = GloabalRaceStatProccessor.raceState;

    const laps = GloabalRaceStatProccessor.lapsCoordinates

    let placemarks = Object.values(laps).map((lap, index) => {
        const coordinatesString = lap
            .map(point => {
                const { latitude, longitude } = adjustCoordinates(point[0], point[1], 0, 0);

                return `${longitude},${latitude},0 <!-- Speed: ${point[2]} km/h -->`
            })
            .join('\t\n');

        const lapNumber = index + 1;
        const lapTime = lapTimesHistory[index];
        const lapTimeSec = lapTime / 1000;
        const isBest = lapNumber === bestLapTimeNumber;

        // <color>${ isBest ? '#d32f2f' : colors[index] } </color>
        return `
        <Placemark>
            <name>${driverName} Lap ${lapNumber} Time: ${lapTimeSec} ${isBest ? 'Best' : ''}</name>
            <description>Coordinates for Lap ${index + 1} with speed information.</description>
            <Style>
                <LineStyle>
                    <color>${palettes[lapNumber]}</color>
                    <width>${isBest ? 12 : 8}</width>
                </LineStyle>
            </Style>
            <LineString>
                <altitudeMode>clampedToGround</altitudeMode>
                <coordinates>
                    ${coordinatesString}
                </coordinates>
            </LineString>
        </Placemark>`;
    }).join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
    <Document>
        <name>${driverName}.${trackName}.${new Date(startTimeTimestamp).toJSON()}</name>
        <description>
        driver name: ${driverName}
        track name: ${trackName}
        race descr: ${raceName}
        start time: ${new Date(startTimeTimestamp).toJSON()}
        end time:  ${new Date(endTimeTimestamp).toJSON()}
        </description>
        ${placemarks}
    </Document>
</kml>`;
}

function adjustCoordinates(latitude, longitude, latAdjustmentMeters, lonAdjustmentMeters) {
    // Convert latitude adjustment from meters to degrees
    const latAdjustmentDegrees = latAdjustmentMeters / 111320;

    // Convert longitude adjustment from meters to degrees
    const lonAdjustmentDegrees = lonAdjustmentMeters / (111320 * Math.cos(latitude * (Math.PI / 180)));

    // Apply adjustments
    const newLatitude = latitude + latAdjustmentDegrees;
    const newLongitude = longitude + lonAdjustmentDegrees;

    return { latitude: newLatitude, longitude: newLongitude };
}

