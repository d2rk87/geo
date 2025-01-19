// import prettyMilliseconds from 'pretty-ms';
import * as geolib from 'geolib';

export interface IRaceStatCoordinates {
    longitude: number;
    latitude: number;
}

export interface IRaceStatLine {
    start: IRaceStatCoordinates;
    end: IRaceStatCoordinates;
}

export interface IRaceStateGpsPoint extends IRaceStatCoordinates {
    timestamp: number;
    speed: number;
}

export interface IRaceStateCheckPointTime {
    lapNumber: number;
    checkpointNumber: number;
    timeMs: number;
    diffByBest: number;
    diffByPrev: number;
    timestamp: number;
    speed: number;
    isBest: boolean;
}


export interface IRaceStatState {
    bestLapTime: number;
    bestLapTimeNumber: number;
    lastLapTime: number;
    currentLapTime: number;
    currentLapNumber: number;
    checkpointTimesCurrent: Record<string, IRaceStateCheckPointTime>;
    // checkpointTimesPrevLap: IRaceStateCheckPointTime[];
    checkpointBestTime: IRaceStateCheckPointTime[];
    checkpointTimesHistory: Record<string, Record<string, IRaceStateCheckPointTime>> | null;
    lapCount: number;
    lapTimesHistory: number[];
    isRaceStart: boolean;
    isBestLapTime: boolean;
}

export type CheckPointTimeMeasureType = 'absolute' | 'default';

export interface IRaceStatInitConfig {
    radius: number;
    startLineVector: IRaceStatLine;
    checkpoints: IRaceStatLine[];
    checkPointTimeMeasure?: CheckPointTimeMeasureType;
    isDebug?: boolean;
}

export type LapCoordiantesType = Record<string, [number, number, number][]>;

export class RaceStatProccessor {
    private radius: number = 10;
    private checkpointsRules: IRaceStatLine[] | null;
    private startLineVector: IRaceStatLine | null;
    private previousPoint: IRaceStateGpsPoint | null;

    private lastLapFinishTime: number;
    private lastCheckPointFinishTime: number;
    private isDebug: boolean = false;



    private checkPointTimeMeasure: CheckPointTimeMeasureType;
    public lapsCoordinates: LapCoordiantesType = {};

    public raceState: IRaceStatState;

    constructor() {
        this.raceState = {
            isBestLapTime: false,
            isRaceStart: false,
            lapCount: 0,
            bestLapTime: 0,
            bestLapTimeNumber: 0,
            lastLapTime: 0,
            currentLapNumber: 0,
            currentLapTime: 0,

            lapTimesHistory: [],          // Array to store lap times
            checkpointTimesHistory: {},

            checkpointTimesCurrent: {},
            // checkpointTimesPrevLap: [],
            checkpointBestTime: [],
        };

        this.radius = 1;
        this.startLineVector = null;
        this.checkpointsRules = null;
        this.previousPoint = null;
        this.lastLapFinishTime = 0;     // Timestamp of last finish line crossing
        this.checkPointTimeMeasure = 'absolute';


    }

    public init(conf: IRaceStatInitConfig) {
        this.radius = conf.radius;
        this.startLineVector = conf.startLineVector;
        this.checkpointsRules = conf.checkpoints;
        this.isDebug = conf.isDebug;
    }

    // Function to calculate the "side" of the line for point P relative to line A->B
    private sideOfLine(point, lineStart, lineEnd) {
        return (lineEnd.longitude - lineStart.longitude) * (point.latitude - lineStart.latitude) -
            (lineEnd.latitude - lineStart.latitude) * (point.longitude - lineStart.longitude);
    }


    // Function to calculate the distance from a point to a line segment (finish line or checkpoint)
    private pointToLineDistance(point: IRaceStatCoordinates, lineStart: IRaceStatCoordinates, lineEnd: IRaceStatCoordinates) {
        const distStartToEnd = geolib.getDistance(lineStart, lineEnd); // Distance between line start and end points
        const distStartToPoint = geolib.getDistance(lineStart, point); // Distance from start of line to point
        const distEndToPoint = geolib.getDistance(lineEnd, point); // Distance from end of line to point

        // If the point is close to either the start or end of the line, return the smaller distance
        if (distStartToEnd === 0) {
            return distStartToPoint;
        }

        const projection = ((point.longitude - lineStart.longitude) * (lineEnd.longitude - lineStart.longitude) +
            (point.latitude - lineStart.latitude) * (lineEnd.latitude - lineStart.latitude)) / (distStartToEnd * distStartToEnd);

        if (projection < 0) {
            return distStartToPoint;
        }

        if (projection > 1) {
            return distEndToPoint;
        }

        // Calculate the projection point
        const projectedPoint = {
            latitude: lineStart.latitude + projection * (lineEnd.latitude - lineStart.latitude),
            longitude: lineStart.longitude + projection * (lineEnd.longitude - lineStart.longitude)
        };

        return geolib.getDistance(projectedPoint, point);
    }

    // Function to detect if a Go-Kart has crossed a given line segment (finish line or checkpoint) within a radius
    private hasCrossedLineWithRadius2(previous, current, lineStart, lineEnd, radius) {
        const prevSide = this.sideOfLine(previous, lineStart, lineEnd);
        const currSide = this.sideOfLine(current, lineStart, lineEnd);

        const prevDist = this.pointToLineDistance(previous, lineStart, lineEnd);
        const currDist = this.pointToLineDistance(current, lineStart, lineEnd);

        if (prevDist <= radius && currDist <= radius && prevSide * currSide < 0) {
            return true;
        }

        return false;
    }

    // Function to calculate whether a segment crosses a line
    private hasCrossedLineWithRadius(
        point1: IRaceStatCoordinates,
        point2: IRaceStatCoordinates,
        lineStart: IRaceStatCoordinates,
        lineEnd: IRaceStatCoordinates,
        radius: number,
    ): boolean {
        // Check if the points are on different sides of the line

        const prev = geolib.getDistanceFromLine(point1, lineStart, lineEnd, 0.1);
        const curr = geolib.getDistanceFromLine(point2, lineStart, lineEnd, 0.1);


        const next = prev < curr;
        const result = next && curr < radius;
        // if (result) {
        //     console.log(prev, curr, point2.latitude, point2.longitude);
        // }

        return result;
    }

    // Function to process each incoming GPS coordinate
    // public processGPSCoordinate(gpsPoint, finishLineStart, finishLineEnd, checkpoints, radius, state) {
    public processGPSCoordinate(gpsPoint: IRaceStateGpsPoint) {
        // If there is no previous point, this is the first point
        if (!this.previousPoint) {
            this.previousPoint = gpsPoint;
            // this.lastLapFinishTime = gpsPoint.timestamp; // Start the first lap time

            return;
        }

        // Check if the Go-Kart crosses the finish line
        const isHasCrossedLineWithRadius = this.hasCrossedLineWithRadius(this.previousPoint, gpsPoint, this.startLineVector?.start, this.startLineVector?.end, this.radius);

        if (isHasCrossedLineWithRadius) {
            if (this.isDebug) {
                console.log('isHasCrossedLineWithRadius', `${gpsPoint.latitude},${gpsPoint.longitude}`);
            }

            const lapTime = gpsPoint.timestamp - (this.lastLapFinishTime ?? 0);

            if (lapTime < 5000) {
                return;
            }

            if (this.raceState.isRaceStart == false) {
                // 5 sec jitter
                if (lapTime < 1000) {
                    return;
                }

                this.lastLapFinishTime = gpsPoint.timestamp; // Start the first lap time
                this.lastCheckPointFinishTime = gpsPoint.timestamp;

                if (this.isDebug) {
                    console.log('Race start', this.lastLapFinishTime);
                }

                this.raceState.isRaceStart = true;
                this.previousPoint = gpsPoint;

                return;
            }

            //?     
            // this.raceState.checkpointTimesPrevLap = [...this.raceState.checkpointTimesCurrent];
            // this.raceState.checkpointTimesCurrent = [];

            this.raceState.isBestLapTime = false;
            this.raceState.lapCount += 1;

            if (!this.lapsCoordinates[this.raceState.lapCount]) {
                this.lapsCoordinates[this.raceState.lapCount] = [] as any;
                // console.log(JSON.stringify(this.lapsCoordinates[this.raceState.lapCount - 1] ?? []));
            }

            if (this.isDebug) {
                console.log('isHasCrossedLineWithRadius after start', this.lastLapFinishTime, gpsPoint.timestamp);
            }

            this.raceState.lapTimesHistory.push(lapTime); // Store the lap time
            this.raceState.bestLapTime = Math.min.apply(null, this.raceState.lapTimesHistory);

            if (this.raceState.bestLapTime === lapTime) {
                this.raceState.bestLapTimeNumber = this.raceState.lapCount;
                this.raceState.isBestLapTime = true;
            }

            this.raceState.lastLapTime = lapTime;
            this.lastLapFinishTime = gpsPoint.timestamp; // Reset for next lap

            if (this.isDebug) {
                console.log(`Lap ${this.raceState.lapCount} completed! Time: ${lapTime / 1000} seconds, coords: ${gpsPoint.latitude},${gpsPoint.longitude}`);
            }
        } // isHasCrossedLineWithRadius

        // Check if the Go-Kart crosses any checkpoint
        if (this.raceState.isRaceStart == true) {
            // todo: refactor to for in
            this.checkpointsRules && this.checkpointsRules.forEach((checkpoint, index) => {
                const hasCrossedLineWithRadius = this.hasCrossedLineWithRadius(this.previousPoint, gpsPoint, checkpoint.start, checkpoint.end, this.radius)

                if (hasCrossedLineWithRadius) {
                    const checkpointTime = this.checkPointTimeMeasure != 'absolute' ? gpsPoint.timestamp - this.lastLapFinishTime : gpsPoint.timestamp - this.lastCheckPointFinishTime;

                    if (checkpointTime < 3000) {
                        return;
                    }

                    const lapKey = this.raceState.lapCount + 1;
                    const lapKeyPrev = this.raceState.lapCount > 1 ? this.raceState.lapCount - 1 : 0;

                    this.lastCheckPointFinishTime = gpsPoint.timestamp;
                    // const prevTime = this.raceState.checkpointTimesPrevLap[index]?.time ?? 0;
                    const prevTime = this.raceState.checkpointTimesHistory?.[lapKeyPrev]?.[index]?.timeMs ?? 0;
                    const bestTime = this.raceState.checkpointBestTime[index]?.timeMs ?? 0;
                    const diffByBest: number = bestTime ? checkpointTime - bestTime : 0;

                    const isBest: boolean = diffByBest < 0 || !this.raceState.checkpointBestTime[index];

                    const checkpointValues: IRaceStateCheckPointTime = {
                        lapNumber: this.raceState.lapCount + 1,
                        checkpointNumber: index + 1,
                        timeMs: checkpointTime,
                        diffByBest,
                        diffByPrev: prevTime ? checkpointTime - prevTime : 0,
                        timestamp: gpsPoint.timestamp,
                        speed: gpsPoint.speed,
                        isBest,
                    };

                    if (!this.raceState.checkpointTimesHistory[lapKey]) {
                        this.raceState.checkpointTimesHistory[lapKey] = {};
                    }

                    this.raceState.checkpointTimesHistory[lapKey][index] = checkpointValues;
                    this.raceState.checkpointTimesCurrent[index] = checkpointValues;

                    if (isBest) {
                        this.raceState.checkpointBestTime[index] = (checkpointValues);
                    }

                    if (this.isDebug) {
                        console.log(`\tCheckpoint ${index + 1} crossed in Lap ${this.raceState.lapCount + 1}! Time: ${checkpointTime / 1000} seconds, coords: ${gpsPoint.latitude},${gpsPoint.longitude}`);
                    }
                }
            });
        }

        this.lapsCoordinates[this.raceState.lapCount]?.push([gpsPoint.latitude, gpsPoint.longitude, gpsPoint.speed]);

        // Update the previous point
        this.previousPoint = gpsPoint;
    }

}
