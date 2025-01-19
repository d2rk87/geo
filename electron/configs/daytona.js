const checkpoints = [
    {
        start: { longitude: 33.375251, latitude: 35.053299 },
        end: { longitude: 33.375170, latitude: 35.053168 }
    }, // Checkpoint 
    {
        start: { latitude: 35.052954, longitude: 33.375587 },
        end: { latitude: 35.052896, longitude: 33.375552 },
    }, // Checkpoint
    {
        start: { latitude: 35.052430, longitude: 33.375576 },
        end: { latitude: 35.052437, longitude: 33.375669 }
    }, // Checkpoint
    {
        start: { latitude: 35.051910, longitude: 33.375789 },
        end: { latitude: 35.051968, longitude: 33.375747 }
    }, // Checkpoint
    {
        start: { latitude: 35.052094, longitude: 33.375215 },
        end: { latitude: 35.052118, longitude: 33.375292 }
    }, // Checkpoint
    {
        start: { latitude: 35.052129, longitude: 33.374896 },
        end: { latitude: 35.052142, longitude: 33.374992 }
    }, // Checkpoint
    {
        start: { latitude: 35.053137, longitude: 33.374564 },
        end: { latitude: 35.053161, longitude: 33.374642 }
    }, // Checkpoint 
];

const radius = 2;
// Define the finish line as two points

const startLineVector = { start: { longitude: 33.375251, latitude: 35.053356 }, end: { longitude: 33.375167, latitude: 35.053189 } };

module.exports = {
    checkpoints,
    radius,
    startLineVector
}
