import { RaceStatProccessor, LapCoordiantesType, IRaceStatState, IRaceStateCheckPointTimeState } from "./track-stat-stream";
// import * as trackCoordinates from '../races/gopro-18.01.2025/race1-kart11-kostya-daytona.json';
// import * as trackCoordinates from '../races/gopro-18.01.2025/race1-kart11-mykola-daytona.json';

// import * as trackCoordinates from '../seeds/daytona-race4-kart1.json';
// import * as trackCoordinates from '../seeds/daytona-race3-kart1.json';
import * as fs from 'fs';
// import * as trackCoordinates from '../seeds/track_map_73.json';
import * as colors from 'nice-color-palettes';

import { Table } from 'console-table-printer';

// Set a reasonable radius (in meters) for accuracy (e.g., 10 meters)
const radius = 3;
// Define the finish line as two points

const startLineVector = { start: { longitude: 33.375251, latitude: 35.053356 }, end: { longitude: 33.375167, latitude: 35.053189 } };

// more longer
// const startLineVector = { start: { longitude: 33.375259, latitude: 35.053312 }, end: { longitude: 33.375162, latitude: 35.053159 } };

// Define checkpoints as arrays of two points each
// const checkpoints = [
//     { start: { latitude: 35.052172, longitude: 33.375830 }, end: { latitude: 35.052080, longitude: 33.375820 } }, // Checkpoint 1
//     { start: { latitude: 35.052051, longitude: 33.374929 }, end: { latitude: 35.052070, longitude: 33.375024 } }, // Checkpoint 2
//     { start: { longitude: 33.374784, latitude: 35.053413 }, end: { longitude: 33.374747, latitude: 35.053343 } },
// ];

const checkpoints = [
    {
        start: { longitude: 33.375251, latitude: 35.053299 },
        end: { longitude: 33.375170, latitude: 35.053168 }
    }, // Checkpoint 
    {
        start: { latitude: 35.052989, longitude: 33.375606 },
        end: { latitude: 35.052866, longitude: 33.375531 },
    }, // Checkpoint
    {
        start: { latitude: 35.052430, longitude: 33.375576 },
        end: { latitude: 35.052437, longitude: 33.375669 }
    }, // Checkpoint
    {
        start: { latitude: 35.051910, longitude: 33.375789 },
        end: { latitude: 35.051968, longitude: 33.375747 }
    }, // Checkpoint
    {
        start: { latitude: 35.052094, longitude: 33.375215 },
        end: { latitude: 35.052118, longitude: 33.375292 }
    }, // Checkpoint
    {
        start: { latitude: 35.052129, longitude: 33.374896 },
        end: { latitude: 35.052142, longitude: 33.374992 }
    }, // Checkpoint
    {
        start: { latitude: 35.053137, longitude: 33.374564 },
        end: { latitude: 35.053161, longitude: 33.374642 }
    }, // Checkpoint 
];
const csv = require('csv-parser');


const trackCoordinates = [];

// longitude: number;
// latitude: number;

// start: IRaceStatCoordinates;
// end: IRaceStatCoordinates;

// timestamp: number;
// speed: number;

async function loadCSV() {
    return new Promise<void>((resolve, reject) => {
        fs.createReadStream('/Users/nickolaytkachenko/Documents/devplace/bleno-ble-telemtry-emulator/test-session/2025-03-27T17-52-50-session-7a33c05b0791.csv')
            .pipe(csv())
            .on('data', (row) => trackCoordinates.push({
                ...row,
                latitude: row.lat,
                longitude: row.lon,
                timestamp: row.time,
                speed: Number(row.speed) * 3.6,
                hAcc: Number(row.h_acc),
            }))
            .on('end', () => {
                console.log(`Loaded ${trackCoordinates.length} telemetry packets from CSV`);

                resolve();
            });
    })
}

const raceStatProccessor = new RaceStatProccessor();

raceStatProccessor.init({
    radius,
    startLineVector,
    // checkpoints: null,
    checkpoints,
    checkPointTimeMeasure: 'default',
    isDebug: true,
    speedPaceLosessThreshold: 4,
    correction: {
        correctionLat: -3.5,
        correctionLon: -2
    }
});


const trackName = 'daytona';
const driverName = 'kostya';

// Simulate receiving GPS coordinates one by one
async function main() {
    let i = 0;
    let startTimeTimestap = 0;
    let endTimeTimestap = 0;

    await loadCSV()

    let timer = setInterval(() => {
        const gpsPoint = trackCoordinates[i];

        if (!startTimeTimestap) {
            startTimeTimestap = gpsPoint.timestamp;
        }

        if (!gpsPoint) {
            clearInterval(timer);

            console.log('Total Laps:', raceStatProccessor.raceState.lapNumber);
            console.log(`Best lap ${raceStatProccessor.raceState.bestLapTimeNumber}:`, raceStatProccessor.raceState.bestLapTime / 1000);

            printLapTableLaps(raceStatProccessor);
            printLapTableVertical(raceStatProccessor);
            printLapTableHorizontal(raceStatProccessor);

            return;
        }

        // console.log(i, gpsPoint.timestamp);
        raceStatProccessor.processGPSCoordinate(gpsPoint);
        i++;

        endTimeTimestap = gpsPoint.timestamp;
    }, 0);
}


function printLapTableVertical(raceStatProccessor: RaceStatProccessor) {
    const checkpointTimesTable = new Table();

    for (const lapKey of Object.keys(raceStatProccessor.raceState.checkpointTimesHistory)) {
        const checkpointTimes = Object.values(raceStatProccessor.raceState.checkpointTimesHistory[lapKey]);
        const { bestLapTimeNumber } = raceStatProccessor.raceState;

        checkpointTimes.forEach((checkpoint, checkpointIndex) => {
            // console.log(`Lap ${checkpoint.lapNumber + 1} - Checkpoint ${checkpoint.checkpintNumber + 1} Time: ${((checkpoint.time ?? 0) / 1000)} seconds diffByBest: ${checkpoint.diffByBest / 1000} diffByPrev: ${checkpoint.diffByPrev / 1000}`);
            checkpointTimesTable.addRow({
                // ...checkpoint,
                lapNumber: checkpoint.lapNumber,
                checkpointNumber: checkpoint.checkpointNumber,
                time: checkpoint.timeMs / 1000,
                diffByBest: checkpoint.diffByBest / 1000,
                diffByPrev: checkpoint.diffByPrev / 1000,
                speed: Number(checkpoint.speed),
                isBest: checkpoint.isBest ? 'best' : '',
                isBestLap: bestLapTimeNumber === (checkpoint.lapNumber) ? 'best' : '',
            }, {
                color: checkpoint.lapNumber % 2 > 0 ? 'green' : 'magenta',
            });
        });
    }

    checkpointTimesTable.printTable();
}

function printLapTableHorizontal(raceStatProccessor: RaceStatProccessor) {
    const checkpointTimesTable = new Table();
    const { lapTimesHistory, bestLapTimeNumber } = raceStatProccessor.raceState;

    for (const lapKey of Object.keys(raceStatProccessor.raceState.checkpointTimesHistory)) {
        const checkpointTimes = Object.values(raceStatProccessor.raceState.checkpointTimesHistory[lapKey]);

        const cols = checkpointTimes.sort((a, b) => a.checkpointNumber - b.checkpointNumber).reduce((prev, curr: IRaceStateCheckPointTimeState) => {
            prev[`Checkpoint ${curr.checkpointNumber} Time`] = `${curr.isBest ? '*' : ''}${curr.timeMs / 1000} sec.`;

            return prev;
        }, { [`Checkpoint ${1} Time`]: 0 }); // add 1 if skiped

        checkpointTimesTable.addRow({
            lapKey,
            lapTime: lapTimesHistory[lapKey]?.timeMs / 1000,
            ...cols,

        }, { color: (lapTimesHistory[lapKey]?.isBest) ? 'green' : 'magenta' });
    }

    checkpointTimesTable.printTable();
}

function printLapTableLaps(raceStatProccessor: RaceStatProccessor) {
    const lapsTimesTable = new Table();
    const { lapTimesHistory, bestLapTimeNumber } = raceStatProccessor.raceState;

    Object.values(lapTimesHistory).forEach((lapTimeStats, index) => {
        // console.log(`Lap ${index + 1} Time: ${(lapTime / 1000)} seconds`);
        lapsTimesTable.addRow({
            lap: lapTimeStats.lapNumber,
            lapTime: lapTimeStats.timeMs / 1000,
            diffbyPrev: lapTimeStats.diffByPrev / 1000,
            diffbyBest: lapTimeStats.diffByBest / 1000,
            ...lapTimeStats.stats,
        }, { color: (lapTimeStats.isBest) ? 'green' : 'magenta' });
    });

    lapsTimesTable.printTable();
}

function generateKML(coordinates: [number, number][]): string {
    let coordinatesString = coordinates
        .map(([lat, lon]) => `${lon},${lat},0`) // Format as "longitude,latitude,altitude"
        .join('\n');

    return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
    <Document>
        <name>Example GPS Track</name>
        <description>Example of a line track in KML format.</description>
        
        <Placemark>
            <name>Track Line</name>
            <description>A path drawn from various GPS coordinates.</description>
            <Style>
                <LineStyle>
                    <color>ff0000ff</color> <!-- Blue color in AABBGGRR format -->
                    <width>4</width>
                </LineStyle>
            </Style>
            <LineString>
                <altitudeMode>clampedToGround</altitudeMode>
                <coordinates>
                    ${coordinatesString}
                </coordinates>
            </LineString>
        </Placemark>
        
    </Document>
</kml>`;
}

function generateKMLAllOne(input: { laps: LapCoordiantesType, trackName: string, driverName: string, startTime: number, endTime: number, raceState: IRaceStatState }): string {
    const { laps, trackName, driverName, startTime, endTime } = input;
    const { lapTimesHistory, bestLapTimeNumber } = raceStatProccessor.raceState;


    let placemarks = Object.values(laps).map((lap, index) => {
        const coordinatesString = lap
            .map(point => {
                const { latitude, longitude } = adjustCoordinates(point[0], point[1], 0, 0);

                return `${longitude},${latitude},0 <!-- Speed: ${point[2]} km/h -->`
            })
            .join('\t\n');

        const lapNumber = index + 1;
        const lapTime = lapTimesHistory[lapNumber].timeMs;
        const lapTimeSec = lapTime / 1000;
        const isBest = lapTimesHistory[lapNumber].isBest;

        // <color>${ isBest ? '#d32f2f' : colors[index] } </color>
        return `
        <Placemark>
            <name>${driverName} Lap ${lapNumber} Time: ${lapTimeSec} ${isBest ? 'Best' : ''}</name>
            <description>Coordinates for Lap ${index + 1} with speed information.</description>
            <Style>
                <LineStyle>
                    <color>ff235523</color>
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
        <name>${driverName}.${trackName}.${new Date(startTime).toJSON()}</name>
        <description>
        driver name: ${driverName}
        track name: ${trackName}
        start time: ${new Date(startTime).toJSON()}
        end time:  ${new Date(endTime).toJSON()}
        </description>
        ${placemarks}
    </Document>
</kml>`;
}

function generateKMLInfoTest(laps: LapCoordiantesType): string {
    let placemarks = Object.values(laps).map((lap, index) => {
        const coordinatesString = lap
            .map(point => `${point[1]},${point[0]},0`)
            .join('\n');

        // const extendedDataString = lap
        //     .map(point => `
        //         <SchemaData>
        //             <SimpleData name="Speed">${point[2]} km/h</SimpleData>
        //         </SchemaData>`)
        //     .join('\n');

        const extendedDataString = lap
            .map(point => `
                <Data name="Speed">
                    <value>${point[2]} km/h</value>
                </Data>`)
            .join('\n');

        return `
        <Placemark>
            <name>Lap ${index + 1}</name>
            <description><![CDATA[
XXX
            ]]></description>
            <Style>
                <LineStyle>
                    <color>ff0000ff</color> <!-- Blue color in AABBGGRR format -->
                    <width>4</width>
                </LineStyle>
            </Style>
            <ExtendedData>
                ${extendedDataString}
            </ExtendedData>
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
        <name>Example GPS Tracks with Speed Info</name>
        <description>Multiple laps in KML format with speed data included.</description>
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

main();



