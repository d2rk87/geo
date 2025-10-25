"use strict";
var __spreadArray = (this && this.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RaceStatProccessor = void 0;
// import prettyMilliseconds from 'pretty-ms';
var geolib = require("geolib");
var RaceStatProccessor = /** @class */ (function () {
    function RaceStatProccessor() {
        this.radius = 10;
        this.isDebug = false;
        this.lapTimeDebounceMs = 5000;
        this.checkPointTimeDebounceMs = 3000;
        this.speedPaceLosessThreshold = 1; //km.h 0.1 - inf
        this.lapsCoordinates = {};
        this.checkpointsCoordinates = {};
        this.tmpCheckpointsCoordinates = [];
        this.correction = null;
        this.getPercentile = function (percentile, speeds) {
            var index = Math.ceil((percentile / 100) * speeds.length) - 1;
            return speeds[Math.max(0, Math.min(index, speeds.length - 1))];
        };
        this.raceState = {
            isBestLapTime: false,
            isRaceStart: false,
            lapNumber: 0,
            checkpointNumber: 0,
            bestLapTime: 0,
            bestLapTimeNumber: 0,
            lastLapTime: 0,
            currentLapTime: 0,
            lapTimesHistory: {}, // Array to store lap times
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
        this.lastLapFinishTime = 0; // Timestamp of last finish line crossing
        this.checkPointTimeMeasure = 'absolute';
        this.correction = null;
    }
    RaceStatProccessor.prototype.init = function (conf) {
        var _a, _b, _c;
        this.radius = conf.radius;
        this.startLineVector = conf.startLineVector;
        this.checkpointsRules = conf.checkpoints;
        this.isDebug = conf.isDebug || false;
        this.checkPointTimeDebounceMs = (_a = conf.checkPointTimeDebounceMs) !== null && _a !== void 0 ? _a : this.checkPointTimeDebounceMs;
        this.lapTimeDebounceMs = (_b = conf.lapTimeDebounceMs) !== null && _b !== void 0 ? _b : this.lapTimeDebounceMs;
        this.speedPaceLosessThreshold = (_c = conf.speedPaceLosessThreshold) !== null && _c !== void 0 ? _c : this.speedPaceLosessThreshold;
        this.correction = conf.correction;
    };
    // Function to calculate whether a segment crosses a line
    RaceStatProccessor.prototype.hasCrossedLineWithRadius = function (point1, point2, lineStart, lineEnd, radius) {
        // Check if the points are on different sides of the line
        var prev = geolib.getDistanceFromLine(point1, lineStart, lineEnd, 0.1);
        var curr = geolib.getDistanceFromLine(point2, lineStart, lineEnd, 0.1);
        var next = prev < curr;
        var result = next && curr < radius;
        return result;
    };
    // Function to process each incoming GPS coordinate
    // public processGPSCoordinate(gpsPoint, finishLineStart, finishLineEnd, checkpoints, radius, state) {
    RaceStatProccessor.prototype.processGPSCoordinate = function (gpsPoint) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x;
        if (this.correction) {
            var _y = this.correction, _z = _y.correctionLat, correctionLat = _z === void 0 ? 0 : _z, _0 = _y.correctionLon, correctionLon = _0 === void 0 ? 0 : _0;
            var _1 = this.adjustCoordinates(gpsPoint.latitude, gpsPoint.longitude, correctionLat, correctionLon), latitude = _1.latitude, longitude = _1.longitude;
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
        var isHasCrossedFinishLine = this.hasCrossedLineWithRadius(this.previousPoint, gpsPoint, (_a = this.startLineVector) === null || _a === void 0 ? void 0 : _a.start, (_b = this.startLineVector) === null || _b === void 0 ? void 0 : _b.end, ((_c = gpsPoint.hAcc) !== null && _c !== void 0 ? _c : this.radius));
        if (isHasCrossedFinishLine) {
            if (this.isDebug) {
                console.log('isHasCrossedFinishLine', "".concat(gpsPoint.latitude, ",").concat(gpsPoint.longitude));
            }
            var _2 = this.raceState, lapNumber = _2.lapNumber, bestLapTimeNumber = _2.bestLapTimeNumber;
            var lapTime = gpsPoint.timestamp - ((_d = this.lastLapFinishTime) !== null && _d !== void 0 ? _d : 0);
            this.raceState.checkpointTimesCurrent = {}; // reset fot next lap
            var nextLapNumber = lapNumber + 1;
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
            var prevlapTimesHistoryTimeMs = (_f = (_e = this.raceState.lapTimesHistory[lapNumber - 1]) === null || _e === void 0 ? void 0 : _e.timeMs) !== null && _f !== void 0 ? _f : 0;
            var prevlapTimesHistoryBestTimeMs = (_h = (_g = this.raceState.lapTimesHistory[bestLapTimeNumber]) === null || _g === void 0 ? void 0 : _g.timeMs) !== null && _h !== void 0 ? _h : 0;
            if ((lapTime <= prevlapTimesHistoryBestTimeMs) || (prevlapTimesHistoryBestTimeMs === 0)) {
                this.raceState.bestLapTimeNumber = this.raceState.lapNumber;
                this.raceState.isBestLapTime = true;
            }
            var diffByPrev = prevlapTimesHistoryTimeMs ? (lapTime - prevlapTimesHistoryTimeMs) : 0;
            var diffByBest = prevlapTimesHistoryTimeMs ? (lapTime - prevlapTimesHistoryBestTimeMs) : 0;
            var speedArray = this.coordsArrayToSpeedArray((_j = this.lapsCoordinates[lapNumber]) !== null && _j !== void 0 ? _j : [[]]);
            var lapStats = this.calculateSpeedStatistics(speedArray);
            this.raceState.lapTimesHistory[String(lapNumber)] = {
                lapNumber: lapNumber,
                timeMs: lapTime,
                timestamp: gpsPoint.timestamp,
                diffByBest: diffByBest,
                diffByPrev: diffByPrev,
                speed: gpsPoint.speed,
                isBest: this.raceState.isBestLapTime,
                stats: lapStats,
            }; // Store the lap time
            this.raceState.lastLapTime = lapTime;
            this.raceState.lapNumber += 1;
            if (this.isDebug) {
                console.log("Lap ".concat(this.raceState.lapNumber, " completed! Time: ").concat(lapTime / 1000, " seconds, coords: ").concat(gpsPoint.latitude, ",").concat(gpsPoint.longitude));
            }
        } // isHasCrossedLineWithRadius
        // Check if the Go-Kart crosses any checkpoint
        if (this.raceState.isRaceStart == true) {
            if (this.checkpointsRules) {
                var index = 0;
                for (var _i = 0, _3 = this.checkpointsRules; _i < _3.length; _i++) {
                    var checkpoint = _3[_i];
                    var hasCrossedLineWithRadius = this.hasCrossedLineWithRadius(this.previousPoint, gpsPoint, checkpoint.start, checkpoint.end, ((_k = gpsPoint.hAcc) !== null && _k !== void 0 ? _k : this.radius));
                    if (hasCrossedLineWithRadius) {
                        var absoluteTime = gpsPoint.timestamp - ((_l = this.lastCheckPointFinishTime) !== null && _l !== void 0 ? _l : 0);
                        var fromFinishLine = gpsPoint.timestamp - this.lastLapFinishTime;
                        var checkpointTime = this.checkPointTimeMeasure !== 'absolute' ? fromFinishLine : absoluteTime;
                        if (checkpointTime < this.checkPointTimeDebounceMs) {
                            continue;
                        }
                        var lapKey = this.raceState.lapNumber;
                        var lapKeyPrev = this.raceState.lapNumber > 1 ? this.raceState.lapNumber - 1 : 1;
                        var checkpointKey = index + 1;
                        this.raceState.checkpointNumber = checkpointKey;
                        this.lastCheckPointFinishTime = gpsPoint.timestamp;
                        var prevTime = (_q = (_p = (_o = (_m = this.raceState.checkpointTimesHistory) === null || _m === void 0 ? void 0 : _m[lapKeyPrev]) === null || _o === void 0 ? void 0 : _o[checkpointKey]) === null || _p === void 0 ? void 0 : _p.timeMs) !== null && _q !== void 0 ? _q : 0;
                        var bestTime = (_s = (_r = this.raceState.checkpointBestTime[checkpointKey]) === null || _r === void 0 ? void 0 : _r.timeMs) !== null && _s !== void 0 ? _s : 0;
                        var diffByBest = bestTime ? checkpointTime - bestTime : 0;
                        var isBest = diffByBest <= 0 || !this.raceState.checkpointBestTime[index];
                        if (!this.checkpointsCoordinates[this.raceState.lapNumber]) {
                            this.checkpointsCoordinates[this.raceState.lapNumber] = {};
                        }
                        this.checkpointsCoordinates[this.raceState.lapNumber][this.raceState.checkpointNumber] = __spreadArray([], this.tmpCheckpointsCoordinates, true);
                        this.tmpCheckpointsCoordinates = [];
                        var speedArray = this.coordsArrayToSpeedArray((_t = this.checkpointsCoordinates[this.raceState.lapNumber][this.raceState.checkpointNumber]) !== null && _t !== void 0 ? _t : [[]]);
                        var stats = this.calculateSpeedStatistics(speedArray);
                        var checkpointValues = {
                            lapNumber: this.raceState.lapNumber,
                            checkpointNumber: checkpointKey,
                            timeMs: checkpointTime,
                            diffByBest: diffByBest,
                            diffByPrev: prevTime ? checkpointTime - prevTime : 0,
                            timestamp: gpsPoint.timestamp,
                            speed: gpsPoint.speed,
                            isBest: isBest,
                            stats: stats
                        };
                        if (!((_v = (_u = this.raceState) === null || _u === void 0 ? void 0 : _u.checkpointTimesHistory) === null || _v === void 0 ? void 0 : _v[lapKey])) {
                            this.raceState.checkpointTimesHistory[lapKey] = {};
                        }
                        this.raceState.checkpointTimesHistory[lapKey][checkpointKey] = checkpointValues;
                        this.raceState.checkpointTimesCurrent[checkpointKey] = checkpointValues;
                        if (isBest) {
                            this.raceState.checkpointBestTime[checkpointKey] = checkpointValues;
                        }
                        if (this.isDebug) {
                            console.log("\tCheckpoint ".concat(checkpointKey, " crossed in Lap ").concat(this.raceState.lapNumber, "! Time: ").concat(checkpointTime / 1000, " seconds, coords: ").concat(gpsPoint.latitude, ",").concat(gpsPoint.longitude));
                        }
                    } //if (hasCrossedLineWithRadius)
                    ++index;
                }
            }
        }
        if (this.raceState.lapNumber) {
            var bearing = geolib.getGreatCircleBearing(this.previousPoint, gpsPoint);
            var pointTuple = [gpsPoint.latitude, gpsPoint.longitude, gpsPoint.speed, bearing, gpsPoint.timestamp];
            (_w = this.lapsCoordinates[String(this.raceState.lapNumber)]) === null || _w === void 0 ? void 0 : _w.push(pointTuple);
            (_x = this.tmpCheckpointsCoordinates) === null || _x === void 0 ? void 0 : _x.push(pointTuple);
        }
        // Update the previous point
        this.previousPoint = gpsPoint;
    };
    RaceStatProccessor.prototype.calculateSpeedStatistics = function (speeds) {
        var _this = this;
        if (!speeds.length) {
            speeds = [0];
        }
        var sumSpeeds = speeds.reduce(function (prev, cur) { return prev + cur; }, 0);
        var paceSpeedLosess = speeds.reduce(function (prev, curr, index, array) {
            var prevSpeed = array[index - 1];
            if (prevSpeed && curr) {
                var diff = curr - prevSpeed;
                if (diff < _this.speedPaceLosessThreshold) {
                    return diff + prev;
                }
                return prev;
            }
            return prev;
        }, 0);
        // Sort speeds to calculate percentiles
        speeds.sort(function (a, b) { return a - b; });
        var maxSpeed = Math.max.apply(Math, speeds);
        var minSpeed = Math.min.apply(Math, speeds);
        var avgSpeed = speeds.reduce(function (sum, speed) { return sum + speed; }, 0) / speeds.length;
        var speedP1 = this.getPercentile(1, speeds);
        var speedP95 = this.getPercentile(95, speeds);
        return {
            maxSpeed: Number(maxSpeed.toFixed(3)),
            minSpeed: Number(minSpeed.toFixed(3)),
            avgSpeed: Number(avgSpeed.toFixed(3)),
            speedP1: Number(speedP1.toFixed(3)),
            speedP95: Number(speedP95.toFixed(3)),
            paceSpeedLosess: Number(((paceSpeedLosess / sumSpeeds) * 100).toFixed(3)),
        };
    };
    RaceStatProccessor.prototype.coordsArrayToSpeedArray = function (lapsCoordinates) {
        return lapsCoordinates ? lapsCoordinates.map(function (c) {
            var speed = c[2];
            return Number(speed !== null && speed !== void 0 ? speed : 0);
        }) : [];
    };
    RaceStatProccessor.prototype.convertTupleTypeCoordinatesToObject = function (trackData) {
        return trackData.map(function (cord) {
            var latitude = cord[0], longitude = cord[1], speed = cord[2];
            return { latitude: latitude, longitude: longitude, speed: speed, timestamp: 0 };
        });
    };
    RaceStatProccessor.prototype.detectCorners = function (trackData, threshold) {
        if (threshold === void 0) { threshold = 30; }
        var corners = [];
        for (var i = 1; i < trackData.length - 1; i++) {
            var prev = trackData[i - 1];
            var curr = trackData[i];
            var next = trackData[i + 1];
            // Get previous and next bearings using geolib
            var prevBearing = geolib.getGreatCircleBearing(prev, curr);
            var nextBearing = geolib.getGreatCircleBearing(curr, next);
            // Calculate the change in bearing
            var bearingChange = Math.abs(nextBearing - prevBearing);
            if (bearingChange > threshold) {
                corners.push({
                    latitude: curr.latitude,
                    longitude: curr.longitude,
                    bearingChange: bearingChange.toFixed(2),
                    speed: curr.speed,
                    type: bearingChange > 90 ? 'sharp' : 'gentle' // Classify turn type
                });
            }
        }
        return corners;
    };
    RaceStatProccessor.prototype.adjustCoordinates = function (latitude, longitude, latAdjustmentMeters, lonAdjustmentMeters) {
        // Convert latitude adjustment from meters to degrees
        var latAdjustmentDegrees = latAdjustmentMeters / 111320;
        // Convert longitude adjustment from meters to degrees
        var lonAdjustmentDegrees = lonAdjustmentMeters / (111320 * Math.cos(latitude * (Math.PI / 180)));
        // Apply adjustments
        var newLatitude = latitude + latAdjustmentDegrees;
        var newLongitude = longitude + lonAdjustmentDegrees;
        return { latitude: newLatitude, longitude: newLongitude };
    };
    return RaceStatProccessor;
}());
exports.RaceStatProccessor = RaceStatProccessor;
