"use strict";
var __values = (this && this.__values) || function (o) {
    var s = typeof Symbol === "function" && Symbol.iterator, m = s && o[s], i = 0;
    if (m) return m.call(o);
    if (o && typeof o.length === "number") return {
        next: function () {
            if (o && i >= o.length) o = void 0;
            return { value: o && o[i++], done: !o };
        }
    };
    throw new TypeError(s ? "Object is not iterable." : "Symbol.iterator is not defined.");
};
var __read = (this && this.__read) || function (o, n) {
    var m = typeof Symbol === "function" && o[Symbol.iterator];
    if (!m) return o;
    var i = m.call(o), r, ar = [], e;
    try {
        while ((n === void 0 || n-- > 0) && !(r = i.next()).done) ar.push(r.value);
    }
    catch (error) { e = { error: error }; }
    finally {
        try {
            if (r && !r.done && (m = i["return"])) m.call(i);
        }
        finally { if (e) throw e.error; }
    }
    return ar;
};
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
        var e_1, _a;
        var _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y;
        // If there is no previous point, this is the first point
        if (!this.previousPoint) {
            this.previousPoint = gpsPoint;
            // this.lastLapFinishTime = gpsPoint.timestamp; // Start the first lap time
            return;
        }
        this.raceState.currentLapTime = this.lastLapFinishTime == 0 ? 0 : this.lastLapFinishTime - gpsPoint.timestamp;

        console.log(this.previousPoint, gpsPoint);
        // Check if the Go-Kart crosses the finish line
        var isHasCrossedFinishLine = this.hasCrossedLineWithRadius(this.previousPoint, gpsPoint, (_b = this.startLineVector) === null || _b === void 0 ? void 0 : _b.start, (_c = this.startLineVector) === null || _c === void 0 ? void 0 : _c.end, ((_d = gpsPoint.hAcc) !== null && _d !== void 0 ? _d : this.radius));
        if (isHasCrossedFinishLine) {
            if (this.isDebug) {
                console.log('isHasCrossedFinishLine', "".concat(gpsPoint.latitude, ",").concat(gpsPoint.longitude));
            }
            var _z = this.raceState, lapNumber = _z.lapNumber, bestLapTimeNumber = _z.bestLapTimeNumber;
            var lapTime = gpsPoint.timestamp - ((_e = this.lastLapFinishTime) !== null && _e !== void 0 ? _e : 0);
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
            var prevlapTimesHistoryTimeMs = (_g = (_f = this.raceState.lapTimesHistory[lapNumber - 1]) === null || _f === void 0 ? void 0 : _f.timeMs) !== null && _g !== void 0 ? _g : 0;
            var prevlapTimesHistoryBestTimeMs = (_j = (_h = this.raceState.lapTimesHistory[bestLapTimeNumber]) === null || _h === void 0 ? void 0 : _h.timeMs) !== null && _j !== void 0 ? _j : 0;
            if ((lapTime <= prevlapTimesHistoryBestTimeMs) || (prevlapTimesHistoryBestTimeMs === 0)) {
                this.raceState.bestLapTimeNumber = this.raceState.lapNumber;
                this.raceState.isBestLapTime = true;
            }
            var diffByPrev = prevlapTimesHistoryTimeMs ? (lapTime - prevlapTimesHistoryTimeMs) : 0;
            var diffByBest = prevlapTimesHistoryTimeMs ? (lapTime - prevlapTimesHistoryBestTimeMs) : 0;
            var speedArray = this.coordsArrayToSpeedArray((_k = this.lapsCoordinates[lapNumber]) !== null && _k !== void 0 ? _k : [[]]);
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
                try {
                    for (var _0 = __values(this.checkpointsRules.entries()), _1 = _0.next(); !_1.done; _1 = _0.next()) {
                        var _2 = __read(_1.value, 2), index = _2[0], checkpoint = _2[1];
                        var hasCrossedLineWithRadius = this.hasCrossedLineWithRadius(this.previousPoint, gpsPoint, checkpoint.start, checkpoint.end, ((_l = gpsPoint.hAcc) !== null && _l !== void 0 ? _l : this.radius));
                        if (hasCrossedLineWithRadius) {
                            var absoluteTime = gpsPoint.timestamp - ((_m = this.lastCheckPointFinishTime) !== null && _m !== void 0 ? _m : 0);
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
                            var prevTime = (_r = (_q = (_p = (_o = this.raceState.checkpointTimesHistory) === null || _o === void 0 ? void 0 : _o[lapKeyPrev]) === null || _p === void 0 ? void 0 : _p[checkpointKey]) === null || _q === void 0 ? void 0 : _q.timeMs) !== null && _r !== void 0 ? _r : 0;
                            var bestTime = (_t = (_s = this.raceState.checkpointBestTime[checkpointKey]) === null || _s === void 0 ? void 0 : _s.timeMs) !== null && _t !== void 0 ? _t : 0;
                            var diffByBest = bestTime ? checkpointTime - bestTime : 0;
                            var isBest = diffByBest <= 0 || !this.raceState.checkpointBestTime[index];
                            if (!this.checkpointsCoordinates[this.raceState.lapNumber]) {
                                this.checkpointsCoordinates[this.raceState.lapNumber] = {};
                            }
                            this.checkpointsCoordinates[this.raceState.lapNumber][this.raceState.checkpointNumber] = __spreadArray([], __read(this.tmpCheckpointsCoordinates), false);
                            this.tmpCheckpointsCoordinates = [];
                            var speedArray = this.coordsArrayToSpeedArray((_u = this.checkpointsCoordinates[this.raceState.lapNumber][this.raceState.checkpointNumber]) !== null && _u !== void 0 ? _u : [[]]);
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
                            if (!((_w = (_v = this.raceState) === null || _v === void 0 ? void 0 : _v.checkpointTimesHistory) === null || _w === void 0 ? void 0 : _w[lapKey])) {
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
                    }
                }
                catch (e_1_1) { e_1 = { error: e_1_1 }; }
                finally {
                    try {
                        if (_1 && !_1.done && (_a = _0.return)) _a.call(_0);
                    }
                    finally { if (e_1) throw e_1.error; }
                }
            }
        }
        if (this.raceState.lapNumber) {
            var bearing = geolib.getGreatCircleBearing(this.previousPoint, gpsPoint);
            var pointTuple = [gpsPoint.latitude, gpsPoint.longitude, gpsPoint.speed, bearing, gpsPoint.timestamp];
            (_x = this.lapsCoordinates[String(this.raceState.lapNumber)]) === null || _x === void 0 ? void 0 : _x.push(pointTuple);
            (_y = this.tmpCheckpointsCoordinates) === null || _y === void 0 ? void 0 : _y.push(pointTuple);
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
        var maxSpeed = Math.max.apply(Math, __spreadArray([], __read(speeds), false));
        var minSpeed = Math.min.apply(Math, __spreadArray([], __read(speeds), false));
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
            var _a = __read(c, 3), speed = _a[2];
            return Number(speed !== null && speed !== void 0 ? speed : 0);
        }) : [];
    };
    RaceStatProccessor.prototype.convertTupleTypeCoordinatesToObject = function (trackData) {
        return trackData.map(function (cord) {
            var _a = __read(cord, 3), latitude = _a[0], longitude = _a[1], speed = _a[2];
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
    return RaceStatProccessor;
}());
exports.RaceStatProccessor = RaceStatProccessor;
