"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RaceStatProccessor = void 0;
// import prettyMilliseconds from 'pretty-ms';
var geolib = require("geolib");
var RaceStatProccessor = /** @class */ (function () {
    function RaceStatProccessor() {
        this.radius = 10;
        this.isDebug = false;
        this.lapsCoordinates = {};
        this.raceState = {
            isBestLapTime: false,
            isRaceStart: false,
            lapCount: 0,
            bestLapTime: 0,
            bestLapTimeNumber: 0,
            lastLapTime: 0,
            currentLapNumber: 0,
            currentLapTime: 0,
            lapTimesHistory: [], // Array to store lap times
            checkpointTimesHistory: {},
            checkpointTimesCurrent: {},
            // checkpointTimesPrevLap: [],
            checkpointBestTime: [],
        };
        this.radius = 1;
        this.startLineVector = null;
        this.checkpointsRules = null;
        this.previousPoint = null;
        this.lastLapFinishTime = 0; // Timestamp of last finish line crossing
        this.checkPointTimeMeasure = 'absolute';
    }
    RaceStatProccessor.prototype.init = function (conf) {
        this.radius = conf.radius;
        this.startLineVector = conf.startLineVector;
        this.checkpointsRules = conf.checkpoints;
        this.isDebug = conf.isDebug;
    };
    // Function to calculate the "side" of the line for point P relative to line A->B
    RaceStatProccessor.prototype.sideOfLine = function (point, lineStart, lineEnd) {
        return (lineEnd.longitude - lineStart.longitude) * (point.latitude - lineStart.latitude) -
            (lineEnd.latitude - lineStart.latitude) * (point.longitude - lineStart.longitude);
    };
    // Function to calculate the distance from a point to a line segment (finish line or checkpoint)
    RaceStatProccessor.prototype.pointToLineDistance = function (point, lineStart, lineEnd) {
        var distStartToEnd = geolib.getDistance(lineStart, lineEnd); // Distance between line start and end points
        var distStartToPoint = geolib.getDistance(lineStart, point); // Distance from start of line to point
        var distEndToPoint = geolib.getDistance(lineEnd, point); // Distance from end of line to point
        // If the point is close to either the start or end of the line, return the smaller distance
        if (distStartToEnd === 0) {
            return distStartToPoint;
        }
        var projection = ((point.longitude - lineStart.longitude) * (lineEnd.longitude - lineStart.longitude) +
            (point.latitude - lineStart.latitude) * (lineEnd.latitude - lineStart.latitude)) / (distStartToEnd * distStartToEnd);
        if (projection < 0) {
            return distStartToPoint;
        }
        if (projection > 1) {
            return distEndToPoint;
        }
        // Calculate the projection point
        var projectedPoint = {
            latitude: lineStart.latitude + projection * (lineEnd.latitude - lineStart.latitude),
            longitude: lineStart.longitude + projection * (lineEnd.longitude - lineStart.longitude)
        };
        return geolib.getDistance(projectedPoint, point);
    };
    // Function to detect if a Go-Kart has crossed a given line segment (finish line or checkpoint) within a radius
    RaceStatProccessor.prototype.hasCrossedLineWithRadius2 = function (previous, current, lineStart, lineEnd, radius) {
        var prevSide = this.sideOfLine(previous, lineStart, lineEnd);
        var currSide = this.sideOfLine(current, lineStart, lineEnd);
        var prevDist = this.pointToLineDistance(previous, lineStart, lineEnd);
        var currDist = this.pointToLineDistance(current, lineStart, lineEnd);
        if (prevDist <= radius && currDist <= radius && prevSide * currSide < 0) {
            return true;
        }
        return false;
    };
    // Function to calculate whether a segment crosses a line
    RaceStatProccessor.prototype.hasCrossedLineWithRadius = function (point1, point2, lineStart, lineEnd, radius) {
        // Check if the points are on different sides of the line
        var prev = geolib.getDistanceFromLine(point1, lineStart, lineEnd, 0.1);
        var curr = geolib.getDistanceFromLine(point2, lineStart, lineEnd, 0.1);
        var next = prev < curr;
        var result = next && curr < radius;
        // if (result) {
        //     console.log(prev, curr, point2.latitude, point2.longitude);
        // }
        return result;
    };
    // Function to process each incoming GPS coordinate
    // public processGPSCoordinate(gpsPoint, finishLineStart, finishLineEnd, checkpoints, radius, state) {
    RaceStatProccessor.prototype.processGPSCoordinate = function (gpsPoint) {
        var lapsDetected = false;
        var _this = this;
        var _a, _b, _c, _d;
        // If there is no previous point, this is the first point
        if (!this.previousPoint) {
            this.previousPoint = gpsPoint;
            // this.lastLapFinishTime = gpsPoint.timestamp; // Start the first lap time
            return;
        }
        // Check if the Go-Kart crosses the finish line
        var isHasCrossedLineWithRadius = this.hasCrossedLineWithRadius(this.previousPoint, gpsPoint, (_a = this.startLineVector) === null || _a === void 0 ? void 0 : _a.start, (_b = this.startLineVector) === null || _b === void 0 ? void 0 : _b.end, this.radius);
        if (isHasCrossedLineWithRadius) {
            if (this.isDebug) {
                console.log('isHasCrossedLineWithRadius', "".concat(gpsPoint.latitude, ",").concat(gpsPoint.longitude));
            }
            var lapTime = gpsPoint.timestamp - ((_c = this.lastLapFinishTime) !== null && _c !== void 0 ? _c : 0);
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
            var lapsDetected = true;
            if (!this.lapsCoordinates[this.raceState.lapCount]) {
                this.lapsCoordinates[this.raceState.lapCount] = [];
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
                console.log("Lap ".concat(this.raceState.lapCount, " completed! Time: ").concat(lapTime / 1000, " seconds, coords: ").concat(gpsPoint.latitude, ",").concat(gpsPoint.longitude));
            }
        } // isHasCrossedLineWithRadius
        // Check if the Go-Kart crosses any checkpoint
        if (this.raceState.isRaceStart == true) {
            // todo: refactor to for in
            this.checkpointsRules && this.checkpointsRules.forEach(function (checkpoint, index) {
                var _a, _b, _c, _d, _e, _f;
                var hasCrossedLineWithRadius = _this.hasCrossedLineWithRadius(_this.previousPoint, gpsPoint, checkpoint.start, checkpoint.end, _this.radius);
                if (hasCrossedLineWithRadius) {
                    var checkpointTime = _this.checkPointTimeMeasure != 'absolute' ? gpsPoint.timestamp - _this.lastLapFinishTime : gpsPoint.timestamp - _this.lastCheckPointFinishTime;
                    if (checkpointTime < 3000) {
                        return;
                    }
                    var lapKey = _this.raceState.lapCount + 1;
                    var lapKeyPrev = _this.raceState.lapCount > 1 ? _this.raceState.lapCount - 1 : 0;
                    _this.lastCheckPointFinishTime = gpsPoint.timestamp;
                    // const prevTime = this.raceState.checkpointTimesPrevLap[index]?.time ?? 0;
                    var prevTime = (_d = (_c = (_b = (_a = _this.raceState.checkpointTimesHistory) === null || _a === void 0 ? void 0 : _a[lapKeyPrev]) === null || _b === void 0 ? void 0 : _b[index]) === null || _c === void 0 ? void 0 : _c.timeMs) !== null && _d !== void 0 ? _d : 0;
                    var bestTime = (_f = (_e = _this.raceState.checkpointBestTime[index]) === null || _e === void 0 ? void 0 : _e.timeMs) !== null && _f !== void 0 ? _f : 0;
                    var diffByBest = bestTime ? checkpointTime - bestTime : 0;
                    var isBest = diffByBest < 0 || !_this.raceState.checkpointBestTime[index];
                    var checkpointValues = {
                        lapNumber: _this.raceState.lapCount + 1,
                        checkpointNumber: index + 1,
                        timeMs: checkpointTime,
                        diffByBest: diffByBest,
                        diffByPrev: prevTime ? checkpointTime - prevTime : 0,
                        timestamp: gpsPoint.timestamp,
                        speed: gpsPoint.speed,
                        isBest: isBest,
                    };
                    if (!_this.raceState.checkpointTimesHistory[lapKey]) {
                        _this.raceState.checkpointTimesHistory[lapKey] = {};
                    }
                    _this.raceState.checkpointTimesHistory[lapKey][index] = checkpointValues;
                    _this.raceState.checkpointTimesCurrent[index] = checkpointValues;
                    if (isBest) {
                        _this.raceState.checkpointBestTime[index] = (checkpointValues);
                    }
                    if (_this.isDebug) {
                        console.log("\tCheckpoint ".concat(index + 1, " crossed in Lap ").concat(_this.raceState.lapCount + 1, "! Time: ").concat(checkpointTime / 1000, " seconds, coords: ").concat(gpsPoint.latitude, ",").concat(gpsPoint.longitude));
                    }
                }
            });
        }
        (_d = this.lapsCoordinates[this.raceState.lapCount]) === null || _d === void 0 ? void 0 : _d.push([gpsPoint.latitude, gpsPoint.longitude, gpsPoint.speed]);
        // Update the previous point
        this.previousPoint = gpsPoint;
    };
    return RaceStatProccessor;
}());
exports.RaceStatProccessor = RaceStatProccessor;
