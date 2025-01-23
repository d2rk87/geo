import { RaceStatProccessor } from "./track-stat-stream";
import * as trackCoordinates from '../seeds/track_map_nfs_28_sprint.json';

// Set a reasonable radius (in meters) for accuracy (e.g., 10 meters)
const radius = 5;
// Define the finish line as two points

const startLineVector = { start: { longitude: 32.911624, latitude: 34.683834 }, end: { longitude: 32.911693, latitude: 34.683839 } };

const checkpoints = [];


const raceStatProccessor = new RaceStatProccessor();

raceStatProccessor.init({
    radius,
    startLineVector,
    checkpoints
});

// Simulate receiving GPS coordinates one by one
async function main() {
    // const jsonArray = await csv().fromFile('/Users/nickolaytkachenko/Documents/devplace/geo/seeds/session-f01c26dd9a1f9-2024-10-18T13-46-20.csv');

    //trackCoordinates
    let i = 0;

    let timer = setInterval(() => {
        const gpsPoint = trackCoordinates[i];

        if (!gpsPoint) {
            clearInterval(timer);

            console.log('Total Laps:', raceStatProccessor.raceState.lapNumber);
            console.log('Best lap:', raceStatProccessor.raceState.bestLapTime / 1000);

            raceStatProccessor.raceState.lapTimesHistory.forEach((lapTime, index) => {
                console.log(`Lap ${index + 1} Time: ${(lapTime / 1000)} seconds`);
            });


            for (const lapKey of Object.keys(raceStatProccessor.raceState.checkpointTimesHistory)) {
                const checkpointTimes = raceStatProccessor.raceState.checkpointTimesHistory[lapKey];

                // checkpointTimes.forEach((checkpoint, checkpointIndex) => {
                //     console.log(`Lap ${checkpoint.lapNumber + 1} - Checkpoint ${checkpoint.checkpintNumber + 1} Time: ${((checkpoint.time ?? 0) / 1000)} seconds diffByBest: ${checkpoint.diffByBest / 1000} diffByPrev: ${checkpoint.diffByPrev / 1000}`);
                // });
            }


            return;
        }

        raceStatProccessor.processGPSCoordinate(gpsPoint);

        i++;
        // console.log(gpsPoint);
    }, 2);

}

main();


