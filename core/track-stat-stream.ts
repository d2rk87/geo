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
    hAcc?: number;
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
    // currentLapNumber: number;
    checkpointTimesCurrent: Record<string, IRaceStateCheckPointTimeState>;
    // checkpointTimesPrevLap: IRaceStateCheckPointTimeState[];
    checkpointBestTime: Record<string, IRaceStateCheckPointTimeState>;
    checkpointTimesHistory: Record<string, Record<string, IRaceStateCheckPointTimeState>>;
    lapNumber: number;
    checkpointNumber: number;
    lapTimesHistory: Record<string, IRaceStateLapTimeState>;
    isRaceStart: boolean;
    isBestLapTime: boolean;
    stats: IRaceStateStatisitcs;
}

export type CheckPointTimeMeasureType = 'absolute' | 'default';


export interface ICorrection {
    correctionLat: number;
    correctionLon: number;
}

export interface IRaceStatInitConfig {
    radius: number;
    startLineVector: IRaceStatLine;
    checkpoints: IRaceStatLine[];
    checkPointTimeMeasure?: CheckPointTimeMeasureType;
    isDebug?: boolean;
    lapTimeDebounceMs?: number;
    checkPointTimeDebounceMs?: number;
    speedPaceLosessThreshold?: number;
    correction: ICorrection;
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
    private checkpointsRules!: IRaceStatLine[];
    private startLineVector!: IRaceStatLine;
    private previousPoint!: IRaceStateGpsPoint;

    private lastLapFinishTime: number;
    private lastCheckPointFinishTime: number | undefined;

    private isDebug: boolean = false;

    private lapTimeDebounceMs = 5000;
    private checkPointTimeDebounceMs = 3000;
    private speedPaceLosessThreshold = 1; //km.h 0.1 - inf




    private checkPointTimeMeasure: CheckPointTimeMeasureType;
    public lapsCoordinates: LapCoordiantesType = {};
    public checkpointsCoordinates: Record<string, LapCoordiantesType> = {};
    private tmpCheckpointsCoordinates: LapCoordinatesPointTuple[] = [];
    protected correction?: ICorrection = null;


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
        // this.startLineVector = {};
        // this.checkpointsRules = null;
        // this.previousPoint = null;
        this.lastLapFinishTime = 0;     // Timestamp of last finish line crossing
        this.checkPointTimeMeasure = 'absolute';
        this.correction = null;


    }

    public init(conf: IRaceStatInitConfig) {
        this.radius = conf.radius;
        this.startLineVector = conf.startLineVector;
        this.checkpointsRules = conf.checkpoints;
        this.isDebug = conf.isDebug || false;
        this.checkPointTimeDebounceMs = conf.checkPointTimeDebounceMs ?? this.checkPointTimeDebounceMs;
        this.lapTimeDebounceMs = conf.lapTimeDebounceMs ?? this.lapTimeDebounceMs;
        this.speedPaceLosessThreshold = conf.speedPaceLosessThreshold ?? this.speedPaceLosessThreshold;
        this.correction = conf.correction;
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
        if (this.correction) {
            const { correctionLat = 0, correctionLon = 0 } = this.correction;

            const { latitude, longitude } = this.adjustCoordinates(gpsPoint.latitude, gpsPoint.longitude, correctionLat, correctionLon);

            gpsPoint.latitude = latitude;
            gpsPoint.longitude = longitude;
        }

        // If there is no previous point, this is the first point
        if (!this.previousPoint) {
            this.previousPoint = gpsPoint;
            // this.lastLapFinishTime = gpsPoint.timestamp; // Start the first lap time

            return;
        }

        this.raceState.currentLapTime = this.lastLapFinishTime == 0 ? 0 : this.lastLapFinishTime - gpsPoint.timestamp;

        // Check if the Go-Kart crosses the finish line
        const isHasCrossedFinishLine = this.hasCrossedLineWithRadius(this.previousPoint, gpsPoint, this.startLineVector?.start, this.startLineVector?.end, (gpsPoint.hAcc ?? this.radius));

        if (isHasCrossedFinishLine) {
            if (this.isDebug) {
                console.log('isHasCrossedFinishLine', `${gpsPoint.latitude},${gpsPoint.longitude}`);
            }

            const { lapNumber, bestLapTimeNumber } = this.raceState;
            const lapTime = gpsPoint.timestamp - (this.lastLapFinishTime ?? 0);

            this.raceState.checkpointTimesCurrent = {}; // reset fot next lap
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

            // prpeare bucket for lap coordinates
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
                this.raceState.bestLapTime = lapTime;
            }

            const diffByPrev = prevlapTimesHistoryTimeMs ? (lapTime - prevlapTimesHistoryTimeMs) : 0;
            const diffByBest = prevlapTimesHistoryTimeMs ? (lapTime - prevlapTimesHistoryBestTimeMs) : 0;

            const speedArray = this.coordsArrayToSpeedArray(this.lapsCoordinates[lapNumber] ?? [[]] as any);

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
                let index = 0;

                for (const checkpoint of this.checkpointsRules) {
                    const hasCrossedLineWithRadius = this.hasCrossedLineWithRadius(
                        this.previousPoint,
                        gpsPoint,
                        checkpoint.start,
                        checkpoint.end,
                        (gpsPoint.hAcc ?? this.radius)
                    );

                    if (hasCrossedLineWithRadius) {
                        const absoluteTime = gpsPoint.timestamp - (this.lastCheckPointFinishTime ?? 0);
                        const fromFinishLine = gpsPoint.timestamp - this.lastLapFinishTime;
                        const checkpointTime = this.checkPointTimeMeasure !== 'absolute' ? fromFinishLine : absoluteTime;

                        if (checkpointTime < this.checkPointTimeDebounceMs) {
                            continue;
                        }

                        const lapKey = this.raceState.lapNumber;
                        const lapKeyPrev = this.raceState.lapNumber > 1 ? this.raceState.lapNumber - 1 : 1;
                        const checkpointKey = index + 1;


                        this.raceState.checkpointNumber = checkpointKey;
                        this.lastCheckPointFinishTime = gpsPoint.timestamp;

                        const prevTime = this.raceState.checkpointTimesHistory?.[lapKeyPrev]?.[checkpointKey]?.timeMs ?? 0;
                        const bestTime = this.raceState.checkpointBestTime[checkpointKey]?.timeMs ?? 0;
                        const diffByBest = bestTime ? checkpointTime - bestTime : 0;

                        const isBest = diffByBest <= 0 || !this.raceState.checkpointBestTime[index];

                        if (!this.checkpointsCoordinates[this.raceState.lapNumber]) {
                            this.checkpointsCoordinates[this.raceState.lapNumber] = {};
                        }

                        this.checkpointsCoordinates[this.raceState.lapNumber][this.raceState.checkpointNumber] = [...this.tmpCheckpointsCoordinates];
                        this.tmpCheckpointsCoordinates = [];

                        const speedArray = this.coordsArrayToSpeedArray(this.checkpointsCoordinates[this.raceState.lapNumber][this.raceState.checkpointNumber] ?? [[]] as any);
                        const stats = this.calculateSpeedStatistics(speedArray);

                        const checkpointValues = {
                            lapNumber: this.raceState.lapNumber,
                            checkpointNumber: checkpointKey,
                            timeMs: checkpointTime,
                            diffByBest,
                            diffByPrev: prevTime ? checkpointTime - prevTime : 0,
                            timestamp: gpsPoint.timestamp,
                            speed: gpsPoint.speed,
                            isBest,
                            stats
                        };

                        if (!this.raceState?.checkpointTimesHistory?.[lapKey]) {
                            this.raceState.checkpointTimesHistory[lapKey] = {} as any;
                        }

                        this.raceState.checkpointTimesHistory[lapKey][checkpointKey] = checkpointValues;
                        this.raceState.checkpointTimesCurrent[checkpointKey] = checkpointValues;

                        if (isBest) {
                            this.raceState.checkpointBestTime[checkpointKey] = checkpointValues;
                        }

                        if (this.isDebug) {
                            console.log(`\tCheckpoint ${checkpointKey} crossed in Lap ${this.raceState.lapNumber}! Time: ${checkpointTime / 1000} seconds, coords: ${gpsPoint.latitude},${gpsPoint.longitude}`);
                        }
                    }//if (hasCrossedLineWithRadius)
                    ++index;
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

        const maxSpeed = Math.max(...speeds);
        const minSpeed = Math.min(...speeds);
        const avgSpeed = speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length;


        const speedP1 = this.getPercentile(1, speeds);
        const speedP95 = this.getPercentile(95, speeds);

        return {
            maxSpeed: Number(maxSpeed.toFixed(3)),
            minSpeed: Number(minSpeed.toFixed(3)),
            avgSpeed: Number(avgSpeed.toFixed(3)),
            speedP1: Number(speedP1.toFixed(3)),
            speedP95: Number(speedP95.toFixed(3)),
            paceSpeedLosess: Number(((paceSpeedLosess / sumSpeeds) * 100).toFixed(3)),
        };
    }

    private getPercentile = (percentile: number, speeds: number[]) => {
        const index = Math.ceil((percentile / 100) * speeds.length) - 1;
        return speeds[Math.max(0, Math.min(index, speeds.length - 1))];
    };

    private coordsArrayToSpeedArray(lapsCoordinates: LapCoordiantesType[][]): number[] {
        return lapsCoordinates ? lapsCoordinates.map((c) => {
            const [, , speed] = c;

            return Number(speed ?? 0);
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

    private adjustCoordinates(latitude, longitude, latAdjustmentMeters, lonAdjustmentMeters) {
        // Convert latitude adjustment from meters to degrees
        const latAdjustmentDegrees = latAdjustmentMeters / 111320;

        // Convert longitude adjustment from meters to degrees
        const lonAdjustmentDegrees = lonAdjustmentMeters / (111320 * Math.cos(latitude * (Math.PI / 180)));

        // Apply adjustments
        const newLatitude = latitude + latAdjustmentDegrees;
        const newLongitude = longitude + lonAdjustmentDegrees;

        return { latitude: newLatitude, longitude: newLongitude };
    }
}
