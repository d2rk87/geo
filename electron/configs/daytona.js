const checkpoints = [
    {
        start: { longitude: 33.375251, latitude: 35.053299 },
        end: { longitude: 33.375170, latitude: 35.053168 }
    }, // Checkpoint  1
    {
        start: { latitude: 35.052989, longitude: 33.375606 },
        end: { latitude: 35.052866, longitude: 33.375531 },
    }, // Checkpoint 2
    {
        start: { latitude: 35.052430, longitude: 33.375576 },
        end: { latitude: 35.052437, longitude: 33.375669 }
    }, // Checkpoint 3
    {
        start: { latitude: 35.052022, longitude: 33.375902 },
        end: { latitude: 35.051900, longitude: 33.375945 }
    }, // Checkpoint 4 
    {
        start: { latitude: 35.052094, longitude: 33.375215 },
        end: { latitude: 35.052118, longitude: 33.375292 }
    }, // Checkpoint 5
    {
        start: { latitude: 35.052129, longitude: 33.374896 },
        end: { latitude: 35.052142, longitude: 33.374992 }
    }, // Checkpoint 6
    {
        start: { latitude: 35.053137, longitude: 33.374564 },
        end: { latitude: 35.053161, longitude: 33.374642 }
    }, // Checkpoint 7
];

const radius = 4;
// Define the finish line as two points

const startLineVector = { start: { longitude: 33.375251, latitude: 35.053356 }, end: { longitude: 33.375167, latitude: 35.053189 } };

module.exports = {
    checkpoints,
    radius,
    startLineVector
}
