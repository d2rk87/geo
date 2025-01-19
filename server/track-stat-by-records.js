const geolib = require('geolib');
const  trackCoordinates = require('../seeds/track_map3.json');

const radius = 10;
const startLineVector = [{ longitude: 33.375226, latitude: 35.053287 }, { longitude: 33.375167, latitude: 35.053189 }];


// Helper function to calculate the sign of an area formed by three points
function sideOfLine(point, lineStart, lineEnd) {
    return (lineEnd.longitude - lineStart.longitude) * (point.latitude - lineStart.latitude) - 
           (lineEnd.latitude - lineStart.latitude) * (point.longitude - lineStart.longitude);
}

// Function to detect if the Go-Kart has crossed the finish line
function hasCrossedFinishLine(previous, current, finishLineStart, finishLineEnd) {
    const prevSide = sideOfLine(previous, finishLineStart, finishLineEnd);
    const currSide = sideOfLine(current, finishLineStart, finishLineEnd);

    // If the signs of the two points are different, it means they are on opposite sides of the line
    return prevSide * currSide < 0;
}

// Function to calculate laps and lap times
function calculateLaps(gpsData, finishLineStart, finishLineEnd) {
    let lapNumber = 0;
    const lapInfo = {};

    let previousPoint = gpsData[0];
    let lastLapTime = gpsData[0].timestamp;

    for (let i = 1; i < gpsData.length; i++) {
        const currentPoint = gpsData[i];
        const isHasCrossedFinishLine = hasCrossedFinishLine(previousPoint, currentPoint, finishLineStart, finishLineEnd);
        
        console.log(isHasCrossedFinishLine);
        
        if (isHasCrossedFinishLine) {
            // lapTimes.push(lapTime); // Record the lap time
            const lapTime = currentPoint.timestamp - lastLapTime; // Time taken for the lap
            lapInfo[`lap-${lapNumber}`].lapTimeMs = lapTime;

            lapNumber += 1;


            lastLapTime = currentPoint.timestamp; // Update for next lap
        }

        previousPoint = currentPoint;

        currentPoint.speed = geolib.convertSpeed(currentPoint.speed);

        if(!lapInfo[`lap-${lapNumber}`]){
            lapInfo[`lap-${lapNumber}`] = {lapTimeMs: 0, coordinates: []};
        }

        lapInfo[`lap-${lapNumber}`].coordinates.push(currentPoint);
    }

    return { laps, lapInfo };
}


// Function to calculate the distance from a point to a line segment (finish line)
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

// Function to detect if the Go-Kart has crossed the finish line within a radius
function hasCrossedFinishLineWithRadius(previous, current, finishLineStart, finishLineEnd, radius) {
    const prevSide = sideOfLine(previous, finishLineStart, finishLineEnd);
    const currSide = sideOfLine(current, finishLineStart, finishLineEnd);

    // Calculate distance to the line for both previous and current points
    const prevDist = pointToLineDistance(previous, finishLineStart, finishLineEnd);
    const currDist = pointToLineDistance(current, finishLineStart, finishLineEnd);

    // Check if the Go-Kart is within the radius and crossed the line
    if (prevDist <= radius && currDist <= radius && prevSide * currSide < 0) {
        return true;
    }
    return false;
}

// Function to calculate laps and lap times with accuracy
function calculateLapsWithRadius(gpsData, finishLineStart, finishLineEnd, radius) {
    let lapNumber = 0;
    let previousPoint = gpsData[0];
    let lastLapTime = gpsData[0].timestamp;
    const lapsInfo = {};

    for (let i = 1; i < gpsData.length; i++) {
        const currentPoint = gpsData[i];

        if (hasCrossedFinishLineWithRadius(previousPoint, currentPoint, finishLineStart, finishLineEnd, radius)) {
            const lapTime = currentPoint.timestamp - lastLapTime; // Time taken for the lap

            lapsInfo[`lap-${lapNumber}`].lapTimeMs = lapTime;
            lapsInfo[`lap-${lapNumber}`].diff = lastLapTime - lapTime;

            lastLapTime = currentPoint.timestamp; // Update for next lap
            
            lapNumber += 1;
            //  console.log(`https://www.google.com/maps/place/${currentPoint.latitude}+${currentPoint.longitude}/${currentPoint.latitude},${currentPoint.longitude},17z`);
        }

        previousPoint = currentPoint;
        
        if(!lapsInfo[`lap-${lapNumber}`]){
            lapsInfo[`lap-${lapNumber}`] = {lapTimeMs: 0, diff: 0, coordinates: []};
        }

        lapsInfo[`lap-${lapNumber}`].coordinates.push(currentPoint);
    }

    return lapsInfo;
}


//  lapTimes: [ 49555, 69520, 68310, 68523, 76711 ]

const lapInfo = calculateLapsWithRadius(trackCoordinates, startLineVector[0], startLineVector[1], radius);


// console.log(JSON.stringify(lapInfo, null, 2));