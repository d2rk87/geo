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


export interface IRaceStateCheckTime {
    timeMs: number;
    diffByBest: number;
    diffByPrev: number;
}

export interface IRaceStateLapTimeState extends IRaceStateCheckTime {
    lapNumber: number;
    timestamp: number;
    speed: number;
    isBest: boolean;
    stats: IRaceStateStatisitcs;
}

export interface IRaceStateCheckPointTimeState extends IRaceStateCheckTime, IRaceStateLapTimeState {
    checkpointNumber: number;
}

export interface IRaceStateStatisitcs {
    maxSpeed: number;
    minSpeed: number;
    avgSpeed: number;
    speedP1: number;
    speedP95: number;
    paceSpeedLosess: number;
}


export interface IRaceStatState {
    bestLapTime: number;
    bestLapTimeNumber: number;
    lastLapTime: number;
    currentLapTime: number;
    currentLapNumber: number;
    checkpointTimesCurrent: Record<string, IRaceStateCheckPointTimeState>;
    // checkpointTimesPrevLap: IRaceStateCheckPointTimeState[];
    checkpointBestTime: Record<string, IRaceStateCheckPointTimeState>;
    checkpointTimesHistory: Record<string, Record<string, IRaceStateCheckPointTimeState>> | null;
    lapNumber: number;
    checkpointNumber: number;
    lapTimesHistory: Record<string, IRaceStateLapTimeState>;
    isRaceStart: boolean;
    isBestLapTime: boolean;
    stats: IRaceStateStatisitcs;
}

export type CheckPointTimeMeasureType = 'absolute' | 'default';

export interface IRaceStatInitConfig {
    radius: number;
    startLineVector: IRaceStatLine;
    checkpoints: IRaceStatLine[];
    checkPointTimeMeasure?: CheckPointTimeMeasureType;
    isDebug?: boolean;
    lapTimeDebounceMs?: number;
    checkPointTimeDebounceMs?: number;
    speedPaceLosessThreshold?: number;
}

// export type LapCooedinatesPointTuple = [number, number, number];
export type LapCoordinatesPointTuple = [
    longitude: number,         // Longitude (degrees)
    latitude: number,         // Latitude (degrees)
    speed: number,       // Speed (km/h)
    bearing: number,     // Bearing (degrees, 0-360)
    timestamp: number    // Timestamp (milliseconds since epoch)
];


export type LapCoordiantesType = Record<string, LapCoordinatesPointTuple[] | undefined>;

export class RaceStatProccessor {
    private radius: number = 10;
    private checkpointsRules: IRaceStatLine[] | null;
    private startLineVector: IRaceStatLine | null;
    private previousPoint: IRaceStateGpsPoint | null;

    private lastLapFinishTime: number;
    private lastCheckPointFinishTime: number;

    private isDebug: boolean = false;

    private lapTimeDebounceMs = 5000;
    private checkPointTimeDebounceMs = 3000;
    private speedPaceLosessThreshold = 1; //km.h 0.1 - inf




    private checkPointTimeMeasure: CheckPointTimeMeasureType;
    public lapsCoordinates: LapCoordiantesType = {};
    public checkpointsCoordinates: Record<string, LapCoordiantesType> = {};
    private tmpCheckpointsCoordinates: LapCoordinatesPointTuple[] = [];



    public raceState: IRaceStatState;

    constructor() {
        this.raceState = {
            isBestLapTime: false,
            isRaceStart: false,
            lapNumber: 0,
            checkpointNumber: 0,
            bestLapTime: 0,
            bestLapTimeNumber: 0,
            lastLapTime: 0,
            currentLapNumber: 0,
            currentLapTime: 0,

            lapTimesHistory: {},          // Array to store lap times
            checkpointTimesHistory: {},

            checkpointTimesCurrent: {},
            // checkpointTimesPrevLap: [],
            checkpointBestTime: {},
            stats: {
                speedP1: 0,
                speedP95: 0,
                maxSpeed: 0,
                minSpeed: 0,
                paceSpeedLosess: 0,
                avgSpeed: 0,
            },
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
        this.checkPointTimeDebounceMs = conf.checkPointTimeDebounceMs ?? this.checkPointTimeDebounceMs;
        this.lapTimeDebounceMs = conf.lapTimeDebounceMs ?? this.lapTimeDebounceMs;
        this.speedPaceLosessThreshold = conf.speedPaceLosessThreshold ?? this.speedPaceLosessThreshold;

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
        const isHasCrossedFinishLine = this.hasCrossedLineWithRadius(this.previousPoint, gpsPoint, this.startLineVector?.start, this.startLineVector?.end, this.radius);

        if (isHasCrossedFinishLine) {
            if (this.isDebug) {
                console.log('isHasCrossedFinishLine', `${gpsPoint.latitude},${gpsPoint.longitude}`);
            }

            const { lapNumber, bestLapTimeNumber } = this.raceState;
            const lapTime = gpsPoint.timestamp - (this.lastLapFinishTime ?? 0);

            const nextLapNumber = lapNumber + 1;

            if (lapTime < this.lapTimeDebounceMs) {
                return;
            }

            if (this.raceState.isRaceStart == false) {
                // 5 sec jitter
                if (lapTime < this.lapTimeDebounceMs) {
                    return;
                }

                this.lastLapFinishTime = gpsPoint.timestamp; // Start the first lap time
                this.lastCheckPointFinishTime = gpsPoint.timestamp;

                if (this.isDebug) {
                    console.log('Race start', this.lastLapFinishTime);
                }

                this.raceState.isRaceStart = true;
                this.raceState.lapNumber = 1;
                this.raceState.checkpointNumber = 1;

                this.previousPoint = gpsPoint;

                this.lapsCoordinates[this.raceState.lapNumber] = [];

                return;
            }

            this.raceState.isBestLapTime = false;

            if (!this.lapsCoordinates[nextLapNumber]) {
                this.lapsCoordinates[nextLapNumber] = [];
            }

            if (this.isDebug) {
                console.log('isHasCrossedLineWithRadius after start', this.lastLapFinishTime, gpsPoint.timestamp);
            }

            this.lastLapFinishTime = gpsPoint.timestamp; // Reset for next lap
            const prevlapTimesHistoryTimeMs = this.raceState.lapTimesHistory[lapNumber - 1]?.timeMs ?? 0;
            const prevlapTimesHistoryBestTimeMs = this.raceState.lapTimesHistory[bestLapTimeNumber]?.timeMs ?? 0;

            if ((lapTime <= prevlapTimesHistoryBestTimeMs) || (prevlapTimesHistoryBestTimeMs === 0)) {
                this.raceState.bestLapTimeNumber = this.raceState.lapNumber;
                this.raceState.isBestLapTime = true;
            }

            const diffByPrev = prevlapTimesHistoryTimeMs ? (lapTime - prevlapTimesHistoryTimeMs) : 0;
            const diffByBest = prevlapTimesHistoryTimeMs ? (lapTime - prevlapTimesHistoryBestTimeMs) : 0;

            // const speedArray = this.lapsCoordinates[lapNumber] ? this.lapsCoordinates[lapNumber].map((c) => {
            //     const [, , speed] = c;

            //     return speed;
            // }) : [];

            const speedArray = this.coordsArrayToSpeedArray(this.lapsCoordinates[lapNumber]);

            const lapStats = this.calculateSpeedStatistics(speedArray);

            this.raceState.lapTimesHistory[String(lapNumber)] = {
                lapNumber,
                timeMs: lapTime,
                timestamp: gpsPoint.timestamp,
                diffByBest,
                diffByPrev,
                speed: gpsPoint.speed,
                isBest: this.raceState.isBestLapTime,
                stats: lapStats,
            }; // Store the lap time

            this.raceState.lastLapTime = lapTime;
            this.raceState.lapNumber += 1;

            if (this.isDebug) {
                console.log(`Lap ${this.raceState.lapNumber} completed! Time: ${lapTime / 1000} seconds, coords: ${gpsPoint.latitude},${gpsPoint.longitude}`);
            }
        } // isHasCrossedLineWithRadius

        // Check if the Go-Kart crosses any checkpoint
        if (this.raceState.isRaceStart == true) {
            if (this.checkpointsRules) {
                for (const [index, checkpoint] of this.checkpointsRules.entries()) {
                    const hasCrossedLineWithRadius = this.hasCrossedLineWithRadius(
                        this.previousPoint,
                        gpsPoint,
                        checkpoint.start,
                        checkpoint.end,
                        this.radius
                    );

                    if (hasCrossedLineWithRadius) {
                        const absoluteTime = gpsPoint.timestamp - this.lastCheckPointFinishTime;
                        const fromFinishLine = gpsPoint.timestamp - this.lastLapFinishTime;
                        const checkpointTime = this.checkPointTimeMeasure !== 'absolute' ? fromFinishLine : absoluteTime;

                        if (checkpointTime < this.checkPointTimeDebounceMs) {
                            continue;
                        }

                        const lapKey = this.raceState.lapNumber;
                        const lapKeyPrev = this.raceState.lapNumber > 0 ? this.raceState.lapNumber - 1 : 1;
                        const checkpointKey = index + 1;


                        this.raceState.checkpointNumber = checkpointKey;
                        this.lastCheckPointFinishTime = gpsPoint.timestamp;

                        const prevTime = this.raceState.checkpointTimesHistory?.[lapKeyPrev]?.[index]?.timeMs ?? 0;
                        const bestTime = this.raceState.checkpointBestTime[checkpointKey]?.timeMs ?? 0;
                        const diffByBest = bestTime ? checkpointTime - bestTime : 0;

                        const isBest = diffByBest < 0 || !this.raceState.checkpointBestTime[index];

                        if (!this.checkpointsCoordinates[this.raceState.lapNumber]) {
                            this.checkpointsCoordinates[this.raceState.lapNumber] = {};
                        }

                        this.checkpointsCoordinates[this.raceState.lapNumber][this.raceState.checkpointNumber] = [...this.tmpCheckpointsCoordinates];
                        this.tmpCheckpointsCoordinates = [];

                        const speedArray = this.coordsArrayToSpeedArray(this.checkpointsCoordinates[this.raceState.lapNumber][this.raceState.checkpointNumber]);
                        const stats = this.calculateSpeedStatistics(speedArray);

                        const checkpointValues = {
                            lapNumber: this.raceState.lapNumber,
                            checkpointNumber: index + 1,
                            timeMs: checkpointTime,
                            diffByBest,
                            diffByPrev: prevTime ? checkpointTime - prevTime : 0,
                            timestamp: gpsPoint.timestamp,
                            speed: gpsPoint.speed,
                            isBest,
                            stats
                        };

                        if (!this.raceState.checkpointTimesHistory[lapKey]) {
                            this.raceState.checkpointTimesHistory[lapKey] = {};
                        }

                        this.raceState.checkpointTimesHistory[lapKey][checkpointKey] = checkpointValues;
                        this.raceState.checkpointTimesCurrent[checkpointKey] = checkpointValues;

                        if (isBest) {
                            this.raceState.checkpointBestTime[checkpointKey] = checkpointValues;
                        }

                        if (this.isDebug) {
                            console.log(`\tCheckpoint ${checkpointKey} crossed in Lap ${this.raceState.lapNumber}! Time: ${checkpointTime / 1000} seconds, coords: ${gpsPoint.latitude},${gpsPoint.longitude}`);
                        }
                    }
                }
            }

        }

        if (this.raceState.lapNumber) {
            const bearing = geolib.getGreatCircleBearing(this.previousPoint, gpsPoint);

            const pointTuple: LapCoordinatesPointTuple = [gpsPoint.latitude, gpsPoint.longitude, gpsPoint.speed, bearing, gpsPoint.timestamp];

            this.lapsCoordinates[String(this.raceState.lapNumber)]?.push(pointTuple);
            this.tmpCheckpointsCoordinates?.push(pointTuple);
        }

        // Update the previous point
        this.previousPoint = gpsPoint;
    }

    private calculateSpeedStatistics(speeds: number[]): IRaceStateStatisitcs {
        if (!speeds.length) {
            speeds = [0];
        }

        const sumSpeeds = speeds.reduce((prev, cur) => prev + cur, 0);

        const paceSpeedLosess = speeds.reduce((prev, curr, index, array) => {
            const prevSpeed = array[index - 1];

            if (prevSpeed && curr) {
                const diff = curr - prevSpeed;

                if (diff < this.speedPaceLosessThreshold) {
                    return diff + prev;
                }

                return prev;
            }

            return prev;
        }, 0);
        // Sort speeds to calculate percentiles
        speeds.sort((a, b) => a - b);

        const maxSpeed = Math.max(...speeds) ?? 0;
        const minSpeed = Math.min(...speeds) ?? 0;
        const avgSpeed = speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length;


        const speedP1 = this.getPercentile(1, speeds);
        const speedP95 = this.getPercentile(95, speeds);

        return {
            maxSpeed: Number(maxSpeed.toFixed(3)),
            minSpeed: Number(minSpeed.toFixed(3)),
            avgSpeed: Number(avgSpeed.toFixed(3)),
            speedP1: Number(speedP1.toFixed(3)),
            speedP95: Number(speedP95.toFixed(3)),
            // maxSpeed: 0,
            // minSpeed: 0,
            // avgSpeed: 0,
            // speedP1: 0,
            // speedP95: 0,
            paceSpeedLosess: Number(((paceSpeedLosess / sumSpeeds) * 100).toFixed(3)),
        };
    }

    private getPercentile = (percentile: number, speeds: number[]) => {
        const index = Math.ceil((percentile / 100) * speeds.length) - 1;
        return speeds[Math.max(0, Math.min(index, speeds.length - 1))] ?? 0;
    };

    private coordsArrayToSpeedArray(lapsCoordinates): number[] {
        return lapsCoordinates ? lapsCoordinates.map((c) => {
            const [, , speed] = c;

            return speed;
        }) : [];
    }

    public convertTupleTypeCoordinatesToObject(trackData: LapCoordinatesPointTuple[]): IRaceStateGpsPoint[] {
        return trackData.map((cord) => {
            const [latitude, longitude, speed] = cord;
            return { latitude, longitude, speed, timestamp: 0 }
        });
    }

    public detectCorners(trackData: IRaceStateGpsPoint[], threshold = 30) {
        let corners = [];

        for (let i = 1; i < trackData.length - 1; i++) {
            const prev = trackData[i - 1];
            const curr = trackData[i];
            const next = trackData[i + 1];

            // Get previous and next bearings using geolib
            const prevBearing = geolib.getGreatCircleBearing(prev, curr);
            const nextBearing = geolib.getGreatCircleBearing(curr, next);

            // Calculate the change in bearing
            const bearingChange = Math.abs(nextBearing - prevBearing);

            if (bearingChange > threshold) {
                corners.push({
                    latitude: curr.latitude,
                    longitude: curr.longitude,
                    bearingChange: bearingChange.toFixed(2),
                    speed: curr.speed,
                    type: bearingChange > 90 ? 'sharp' : 'gentle'  // Classify turn type
                });
            }
        }

        return corners;
    }
}
