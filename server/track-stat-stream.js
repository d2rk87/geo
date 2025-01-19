const geolib = require('geolib');
const trackCoordinates = require('../seeds/track_map4.json');

// Define the finish line as two points
const startLineVector = [{ longitude: 33.375226, latitude: 35.053287 }, { longitude: 33.375167, latitude: 35.053189 }];


// Define checkpoints as arrays of two points each
const checkpoints = [
    { start: { latitude: 35.052208, longitude: 33.376032  }, end: { latitude: 35.052143, longitude: 33.376048 } }, // Checkpoint 1
    { start: { latitude: 35.052051, longitude: 33.374929 }, end: { latitude: 35.052070, longitude: 33.375024 } }, // Checkpoint 2
];


const raceState = {
    previousPoint: null,   // Last GPS point received
    lapCount: 0,
    lastLapTime: null,     // Timestamp of last finish line crossing
    lapTimes: [],          // Array to store lap times
    checkpointTimes: []    // Array to store checkpoint times for each lap
};

// Function to calculate the "side" of the line for point P relative to line A->B
function sideOfLine(point, lineStart, lineEnd) {
    return (lineEnd.longitude - lineStart.longitude) * (point.latitude - lineStart.latitude) - 
           (lineEnd.latitude - lineStart.latitude) * (point.longitude - lineStart.longitude);
}

// Function to calculate the distance from a point to a line segment (finish line or checkpoint)
function pointToLineDistance(point, lineStart, lineEnd) {
    const distStartToEnd = geolib.getDistance(lineStart, lineEnd); // Distance between line start and end points
    const distStartToPoint = geolib.getDistance(lineStart, point); // Distance from start of line to point
    const distEndToPoint = geolib.getDistance(lineEnd, point); // Distance from end of line to point

    // If the point is close to either the start or end of the line, return the smaller distance
    if (distStartToEnd === 0) return distStartToPoint;

    const projection = ((point.longitude - lineStart.longitude) * (lineEnd.longitude - lineStart.longitude) + 
                       (point.latitude - lineStart.latitude) * (lineEnd.latitude - lineStart.latitude)) / (distStartToEnd * distStartToEnd);
    
    if (projection < 0) return distStartToPoint;
    if (projection > 1) return distEndToPoint;

    // Calculate the projection point
    const projectedPoint = {
        latitude: lineStart.latitude + projection * (lineEnd.latitude - lineStart.latitude),
        longitude: lineStart.longitude + projection * (lineEnd.longitude - lineStart.longitude)
    };
    
    return geolib.getDistance(projectedPoint, point);
}

// Function to detect if a Go-Kart has crossed a given line segment (finish line or checkpoint) within a radius
function hasCrossedLineWithRadius(previous, current, lineStart, lineEnd, radius) {
    const prevSide = sideOfLine(previous, lineStart, lineEnd);
    const currSide = sideOfLine(current, lineStart, lineEnd);

    const prevDist = pointToLineDistance(previous, lineStart, lineEnd);
    const currDist = pointToLineDistance(current, lineStart, lineEnd);

    if (prevDist <= radius && currDist <= radius && prevSide * currSide < 0) {
        return true;
    }

    return false;
}

// Function to process each incoming GPS coordinate
function processGPSCoordinate(gpsPoint, finishLineStart, finishLineEnd, checkpoints, radius, state) {
    // If there is no previous point, this is the first point
    if (!state.previousPoint) {
        state.previousPoint = gpsPoint;
        state.lastLapTime = gpsPoint.timestamp; // Start the first lap time
        state.checkpointTimes.push([]); // Prepare to store checkpoint times for the first lap

        return;
    }

    // Check if the Go-Kart crosses the finish line
    if (hasCrossedLineWithRadius(state.previousPoint, gpsPoint, finishLineStart, finishLineEnd, radius)) {
        state.lapCount += 1;

        const lapTime = gpsPoint.timestamp - state.lastLapTime;

        state.lapTimes.push(lapTime); // Store the lap time
        state.lastLapTime = gpsPoint.timestamp; // Reset for next lap

        console.log(`Lap ${state.lapCount} completed! Time: ${lapTime / 1000} seconds`);

        state.checkpointTimes.push([]); // Prepare a new array for the next lap's checkpoint times
    }

    // Check if the Go-Kart crosses any checkpoint
    checkpoints.forEach((checkpoint, index) => {
        if (hasCrossedLineWithRadius(state.previousPoint, gpsPoint, checkpoint.start, checkpoint.end, radius)) {
            const checkpointTime = gpsPoint.timestamp - state.lastLapTime;

            if (state.checkpointTimes[state.lapCount]) {
                state.checkpointTimes[state.lapCount][index] = checkpointTime;
            }

            console.log(`Checkpoint ${index + 1} crossed in Lap ${state.lapCount + 1}! Time: ${checkpointTime / 1000} seconds`);
        }
    });

    // Update the previous point
    state.previousPoint = gpsPoint;
}

// Set a reasonable radius (in meters) for accuracy (e.g., 10 meters)
const radius = 5;

// Simulate receiving GPS coordinates one by one
trackCoordinates.forEach(gpsPoint => {
    processGPSCoordinate(gpsPoint, startLineVector[0], startLineVector[1], checkpoints, radius, raceState);
});

console.log('Total Laps:', raceState.lapCount, raceState.checkpointTimes);

raceState.lapTimes.forEach((lapTime, index) => {
    console.log(`Lap ${index + 1} Time: ${lapTime / 1000} seconds`);
});

raceState.checkpointTimes.forEach((checkpointTimes, lapIndex) => {
    checkpointTimes.forEach((time, checkpointIndex) => {
        console.log(`Lap ${lapIndex + 1} - Checkpoint ${checkpointIndex + 1} Time: ${time / 1000} seconds`);
    });
});
