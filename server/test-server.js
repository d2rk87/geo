const express = require('express');
const geolib = require('geolib');
// const { trackCoordinates } = require('../track_map2');

const  trackCoordinates = require('../../track_map3.json');

const app = express();
const port = 3000;

// Set a reasonable radius (in meters) for accuracy (e.g., 10 meters)
const radius = 10;
const startLineVector = [{ longitude: 33.375226, latitude: 35.053287 }, { longitude: 33.375167, latitude: 35.053189 }];


app.get('/track', (req, res) => {
    res.send({ track: trackCoordinates });
});

app.get('/trackInfo', (req, res) => {
    // // Call the function to calculate laps and times
    // const result = calculateLaps(trackCoordinates, startLineVector[0], startLineVector[1]);

    // Call the function to calculate laps and times with radius accuracy
    // const lapInfo = calculateLapsWithRadius(trackCoordinates, startLineVector[0], startLineVector[1], radius);

    // res.send({ lapInfo });
});

app.listen(port, () => {
    console.log(`Example app listening on port ${port}`);
})