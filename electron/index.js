// pagination-lap
let currentPage = 2;

//p5.chart
let progress = 0;  // Progress for interpolation (0 to 1)
let currentIndex = 0;  // Current index in trackData
let lapTime = 0;  // Total lap time in seconds
let isPaused = true;  // Pause/Resume flag
let lastUpdateTime;  // Track the last frame update time
let trackData = null;
let canvasHeight = 700;
let canvasWidth = 700;
let progressStep = 0.9;
let speedThreshold = 1;
let speedLooses = 0;
let speedContrastd = 500;

let lapStartTimeStamp = 0;

let trackMap;
let polyline
let mapImg;

const apiKey = "";

let lon = 33.375431;  // Example: New York latitude
let lat = 35.052778; // Example: New York longitude
let zoom = 18;  // Zoom level (1 - 20)
let mapWidth = 800;
let mapHeight = 800;
let google = false;

// Bounding box for lat/lon normalization
let bounds = {
    minLat: null,
    maxLat: null,
    minLon: null,
    maxLon: null,
};


document.getElementById('openLRVFilesButton').addEventListener('click', async () => {
    try {
        const fileType = '.LRV';
        const filePaths = await window.electronAPI.openMultipleFiles(fileType);
        const tableBody = document.querySelector('#fileTable tbody');
        tableBody.innerHTML = ''; // Clear previous rows

        if (filePaths.length === 0) {
            const row = document.createElement('tr');
            row.innerHTML = '<td colspan="2" class="text-center">No files selected.</td>';
            tableBody.appendChild(row);
        } else {
            filePaths.forEach((filePath, index) => {
                const row = document.createElement('tr');
                row.innerHTML = `
                        <td>${index + 1}</td>
                        <td>${filePath}</td>
                        <td>${fileType}</td>
                        `;
                tableBody.appendChild(row);
            });
        }
    } catch (error) {
        console.error('Error opening files:', error);
    }
});

document.getElementById('openJsonFilesButton').addEventListener('click', async () => {
    try {
        const fileType = '.json';
        const filePaths = await window.electronAPI.openMultipleFiles(fileType);
        const tableBody = document.querySelector('#fileTable tbody');
        tableBody.innerHTML = ''; // Clear previous rows

        if (filePaths.length === 0) {
            const row = document.createElement('tr');
            row.innerHTML = '<td colspan="2" class="text-center">No files selected.</td>';
            tableBody.appendChild(row);
        } else {
            filePaths.forEach((filePath, index) => {
                const row = document.createElement('tr');
                row.innerHTML = `
                        <td>${index + 1}</td>
                        <td>${filePath}</td>
                        <td>${fileType}</td>
                        `;
                tableBody.appendChild(row);
            });
        }
    } catch (error) {
        console.error('Error opening files:', error);
    }
});

document.getElementById('saveJsonBtn').addEventListener('click', async () => {
    updateStatusBar('start saving json');
    //driverName
    const driverName = document.getElementById("driverName").value;
    //raceName
    const raceName = document.getElementById("raceName").value;

    //trackName
    const e = document.getElementById("trackName");
    const value = e.value;
    const trackName = e.options[e.selectedIndex].value;


    const result = await window.electronAPI.apiSaveRaceStateToJson({
        driverName,
        raceName,
        trackName,
    });

    updateStatusBar('finished saving json');
});

document.getElementById('saveKmlBtn').addEventListener('click', async () => {
    updateStatusBar('start saving kml');
    //driverName
    const driverName = document.getElementById("driverName").value;
    //raceName
    const raceName = document.getElementById("raceName").value;

    //trackName
    const e = document.getElementById("trackName");
    const value = e.value;
    const trackName = e.options[e.selectedIndex].value;


    const result = await window.electronAPI.apiSaveRaceStateToKml({
        driverName,
        raceName,
        trackName,
    });

    updateStatusBar('finished saving kml');
});
// Listen for button clicks
document.getElementById('executeBtn').addEventListener('click', async () => {
    try {

        const filesInfo = readRowsFilePath();

        const input = {
            filesInfo,
            radius: document.getElementById("radius").value,
            correction: {
                correctionLat: document.getElementById("correctionLat").value,
                correctionLon: document.getElementById("correctionLon").value,
                isEnabled: document.getElementById('chekBoxCorrection').checked,
            },
        }

        document.getElementById('status').innerText = `start loading`;

        const {
            lapTimesHistory,
            bestLapTimeNumber,
            lapCount,
            checkpointTimesHistory,
            count,
        } = await window.electronAPI.handleButtonExecute(input);

        document.getElementById('status').innerText = `finish loading: Loaded ${count}`;

        renderLapTableWithCheckPoints();
        renderLapTableShort();
        // populateLapTable(checkpointTimesHistory, bestLapTimeNumber);

    } catch (error) {
        await window.electronAPI.frontDebug(error);
    }
});

function populateLapTable(checkpointTimesHistory, bestLapTimeNumber) {
    const tableBody = document.querySelector('#lapStatsTable tbody');

    tableBody.innerHTML = '';

    for (const lapKey of Object.keys(checkpointTimesHistory)) {
        const checkpointTimes = Object.values(checkpointTimesHistory[lapKey]);
        const totalLaps = Object.keys(checkpointTimesHistory).length;
        const lapNumber = parseInt(lapKey, 10);
        const rowColor = generateColor(lapNumber + 1, totalLaps); // Generate color for the lap

        checkpointTimes.forEach((checkpoint) => {
            const row = document.createElement('tr');
            row.style.backgroundColor = rowColor; // Apply the generated colo
            row.innerHTML = `
                        <td>${checkpoint.lapNumber}</td>
                        <td>${checkpoint.checkpointNumber}</td>
                        <td>${formatTimeMs(checkpoint.timeMs)}</td>
                        <td>${formatTimeMs(checkpoint.diffByBest)}</td>
                        <td>${formatTimeMs(checkpoint.diffByPrev)}</td>
                        <td>${checkpoint.speed}</td>
                        <td class="${checkpoint.isBest ? 'text-success bg-gradient-success' : ''}">${checkpoint.isBest ? 'Best' : ''}</td>
                        <td class="">${bestLapTimeNumber === checkpoint.lapNumber ? 'Best' : ''}</td>
                    `;
            tableBody.appendChild(row);
        });
    }
}


async function renderLapTableShort() {
    const raceStat = await electronAPI.apiGetRaceState();

    const tbody = document.querySelector('#lapStatsTableShort tbody');

    tbody.innerHTML = '';
    //style="background-color: #90EE90;"
    const { lapTimesHistory, bestLapTimeNumber } = raceStat;
    lapTimesHistory.forEach((lapTime, index, arr) => {
        const tr = document.createElement('tr');

        if (index == bestLapTimeNumber - 1) {
            tr.classList.add('table-success');
        }

        const prevIndex = index !== 0 ? index - 1 : 0;
        // document.getElementById('lapTimesHistory').innerText = `lapTimesHistory: ${prevIndex}`;


        tr.innerHTML = `
                    <td>${index + 1}</td>
                    <td>${formatLapTimeMs(lapTime)}</td>
                    <td>${formatLapTimeCutMs((lapTime - arr[prevIndex] ?? 1))}</td>
                    <td>${formatLapTimeCutMs((lapTime - arr[bestLapTimeNumber - 1]))}</td>
                    `;

        tbody.appendChild(tr);
    });
}

async function renderLapTableWithCheckPoints(page) {
    try {
        progress = 2;
        const tableBody = document.querySelector('#lapStatsTable tbody');
        tableBody.innerHTML = "";

        const { checkpointTimesHistory, bestLapTimeNumber, lapsCoordinates } = await electronAPI.apiGetRaceState();

        const lapKey = currentPage;

        const checkpointTimes = Object.values(checkpointTimesHistory[lapKey]);
        const totalLaps = Object.keys(checkpointTimesHistory).length;
        const lapNumber = parseInt(lapKey, 10);
        const rowColor = generateColor(lapNumber + 1, totalLaps); // Generate color for the lap

        checkpointTimes.forEach((checkpoint) => {
            const row = document.createElement('tr');
            // row.style.backgroundColor = rowColor; // Apply the generated colo
            row.innerHTML = `
                        <td>${checkpoint.lapNumber}</td>
                        <td>${checkpoint.checkpointNumber}</td>
                        <td>${formatLapTimeMs(checkpoint.timeMs)}</td>
                        <td>${formatLapTimeCutMs(checkpoint.diffByBest)}</td>
                        <td>${formatLapTimeCutMs(checkpoint.diffByPrev)}</td>
                        <td>${checkpoint.speed}</td>
                        <td class="${checkpoint.isBest ? 'text-success' : ''}">${checkpoint.isBest ? 'Best' : ''}</td>
                        <td class="">${bestLapTimeNumber === checkpoint.lapNumber ? 'Best' : ''}</td>
                    `;
            tableBody.appendChild(row);
        });


        displayPagination(totalLaps, bestLapTimeNumber);

        trackData = lapsCoordinates[lapKey].map(e => {
            return {
                latitude: e[0],
                longitude: e[1],
                speed: e[2]
            }
        });

        drawTrackOnOpenMap(trackData);

        updateProgress();
        // .reverse();
    } catch (error) {
        window.electronAPI.frontDebug(error);
    }
}

function updateStatusBar(status) {
    document.getElementById('status').innerText = status;
}


function displayPagination(lapCount, bestLapTimeNumber) {
    const pagination = document.getElementById('pagination');
    pagination.innerHTML = "";  // Clear existing pagination

    const totalPages = Math.ceil(lapCount ?? 1);
    const maxPagesToShow = 10;

    // Calculate start and end page numbers
    let startPage = Math.max(1, currentPage - Math.floor(maxPagesToShow / 2));
    let endPage = startPage + maxPagesToShow - 1;

    if (endPage > totalPages) {
        endPage = totalPages;
        startPage = Math.max(1, endPage - maxPagesToShow + 1);
    }

    // Create Previous Button
    if (currentPage > 1) {
        const prevButton = createPageItem("Prev", currentPage - 1);
        pagination.appendChild(prevButton);
    }

    // Create Page Number Buttons
    for (let i = startPage; i <= endPage; i++) {
        const pageButton = createPageItem(i === bestLapTimeNumber ? `${i}*` : i, i, i === currentPage);
        pagination.appendChild(pageButton);
    }

    // Create Next Button
    if (currentPage < totalPages) {
        const nextButton = createPageItem("Next", currentPage + 1);
        pagination.appendChild(nextButton);
    }
}


// Function to create a pagination item (li element)
function createPageItem(text, page, isActive = false) {
    const li = document.createElement('li');
    li.classList.add('page-item');
    if (isActive) {
        li.classList.add('active');
    }

    const link = document.createElement('a');
    link.classList.add('page-link', 'bg-dark', 'text-white');
    link.href = "#";
    link.textContent = text;
    link.addEventListener('click', (event) => {
        event.preventDefault();  // Prevent page jump to top
        changePage(page);
    });

    li.appendChild(link);
    return li;
}

function changePage(page) {
    currentPage = page;
    renderLapTableWithCheckPoints(page);
}

function formatLapTimeMs(milliseconds) {
    if (isNaN(milliseconds)) return '00:00:000'; // Handle invalid values

    const isNegative = milliseconds < 0; // Check if the time is negative
    milliseconds = Math.abs(milliseconds); // Work with the absolute value

    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const remainingMs = milliseconds % 1000;

    const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(remainingMs).padStart(3, '0')}`;

    return isNegative ? `${formattedTime}` : `${formattedTime}`; // Prefix with "-" if negative
}

function formatLapTimeCutMs(milliseconds) {
    if (isNaN(milliseconds)) return '00:00:000'; // Handle invalid values

    const isNegative = milliseconds < 0; // Check if the time is negative
    milliseconds = Math.abs(milliseconds); // Work with the absolute value

    const totalSeconds = Math.floor(milliseconds / 1000);
    const remainingMs = milliseconds % 1000;

    const formattedTime = `${String(totalSeconds).padStart(2, '0')}.${String(remainingMs).padStart(3, '0')}`;

    return isNegative ? `-${formattedTime}` : `+${formattedTime}`; // Prefix with "-" if negative
}

function readRowsFilePath() {
    const tableBody = document.querySelector('#fileTable tbody');
    const rows = tableBody.querySelectorAll('tr'); // Select all rows

    const files = [];
    let type = '';

    rows.forEach((row, index) => {
        const cells = row.querySelectorAll('td'); // Select all cells in the row
        files.push(cells[1]?.textContent || 'N/A');
        type = cells[2].textContent;
    });

    return {
        type,
        files
    };
}

function setup() {
    const canvas = createCanvas(canvasWidth, canvasHeight);
    canvas.parent('trackCanvas'); // Attach the canvas to the DIV

    document.getElementById('progressLineRange').addEventListener('input', function () {
        currentIndex = Number(this.value ?? 0); // Update displayed value
    });

    document.getElementById('progressStepRange').addEventListener('input', function () {
        progressStep = Number(this.value ?? 0); // Update displayed value
    });

    document.getElementById('speedThresholdRange').addEventListener('input', function () {
        speedThreshold = Number(this.value ?? 0); // Update displayed value
    });

    document.getElementById('speedContrastdRange').addEventListener('input', function () {
        speedContrastd = Number(this.value ?? 0); // Update displayed value
    });



    // 

    // background(450);
    // createCanvas(canvasWidth, canvasHeight);
    // Pause button functionality
    document.getElementById("pauseButton").addEventListener("click", () => {
        isPaused = !isPaused;
        document.getElementById("pauseButton").innerText = isPaused ? "Resume" : "Pause";
        togglePause();
    });
}

// function preload(lat, lon, mapWidth, mapWidth, mapHeight) {
function preload() {
    if (google) {
        // Construct the Google Maps Static API URL
        let mapURL = `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lon}&zoom=${zoom}&size=${mapWidth}x${mapHeight}&maptype=satellite&key=${apiKey}`;

        mapImg = loadImage(mapURL);  // Load Google Maps image
    }
};

function draw() {
    if (!trackData?.length) {
        return;
    }
    document.getElementById('progressLineRange').max = trackData?.length;

    // if (google) {
    //     image(mapImg, -9, -45, width, height);
    // }

    background('#050505af');

    calculateBounds();

    // Draw the track
    for (let i = 0; i < trackData.length - 1; i++) {
        const start = mapToCanvas(trackData[i]);
        const end = mapToCanvas(trackData[i + 1]);
        const speed = trackData[i].speed;
        const nexSpeed = trackData[i + 1]?.speed ?? 0;

        if (!lapStartTimeStamp) {
            lapStartTimeStamp = start.timestamp;
        }

        // const contrast = 500;
        const maxSpeed = 80

        const colorValue = map(speed, 0, maxSpeed, speedContrastd, 0); // Adjust max speed to 80

        const rgbPalet = 0; // red
        stroke(color(255 - speed, colorValue, rgbPalet)); // RGB color based on speed

        strokeWeight(8);
        line(start.x, start.y, end.x, end.y); // Draw track segment
        //

        const spdLoses = speed - nexSpeed;

        if (speedThreshold > 0 && (spdLoses > speedThreshold)) {
            circle(start.x, start.y, 8);
        }
    }

    // Draw last checkpoint
    // fill('red');
    // const lastPoint = mapToCanvas(trackData[trackData.length - 1]);
    // circle(lastPoint.x, lastPoint.y, 10);
    // rect(lastPoint.x, lastPoint.y, lastPoint.x - 100, lastPoint.y);

    // Interpolate moving point
    if (currentIndex < trackData.length - 1) {
        const start = trackData[currentIndex];
        const end = trackData[currentIndex + 1];
        const startPos = mapToCanvas(start);
        const endPos = mapToCanvas(end);

        // Interpolate position
        const x = lerp(startPos.x, endPos.x, progress);
        const y = lerp(startPos.y, endPos.y, progress);

        // Draw the moving point
        fill('purple');
        noStroke();
        circle(x, y, 12); // Moving point

        // Show coordinates below the track
        fill(0);
        fill('purple');

        textAlign(RIGHT, TOP)
        text(`Lat: ${Number(start.latitude).toFixed(10)}, Lon: ${Number(start.longitude).toFixed(10)}, Speed: ${(start.speed).toFixed(3)} km/h`, width, height - 15);

        textAlign(RIGHT, TOP)
        text(`Checkpoint: ${currentIndex + 1}/${trackData.length} `, width - 20, 50);

        if (!isPaused) {
            progress += progressStep;
        }


        if (progress >= 1) {
            progress = 0; // Reset progress
            currentIndex++; // Move to the next segment
            document.getElementById('progressLineRange').value = currentIndex;
        }
    } else {
        // Reset when done
        fill(0);
        textSize(16);
        textAlign(CENTER);
        text('Track Completed', width / 2, height - 50);
    }
}

// Function to update progress based on timestamps
function updateProgress(progress, index, total) {
    currentIndex = currentIndex ?? 0;
    progress = progress ?? 0;
    lapStartTimeStamp = 0;

    document.getElementById('progressLineRange').max = total ?? 100000;
}

// Function to toggle pause/resume
function togglePause() {
    // isPaused = !isPaused;

    // if (!isPaused) {

    // }
    if (currentIndex == trackData.length - 1) {
        currentIndex = 0
    }
}

// Map lat/lon to canvas coordinates
function mapToCanvas({ latitude, longitude }) {
    // const zoom = 165; // google 

    const zoom = 30; // google 

    const x = map(longitude, bounds.minLon, bounds.maxLon, zoom, canvasWidth - zoom);
    const y = map(latitude, bounds.minLat, bounds.maxLat, canvasHeight - zoom, zoom); // Invert Y-axis
    return { x, y };
}

function generateColor(index, total) {
    const hue = (index / total) * 360; // Distribute hues evenly
    return `hsl(${hue * 10}, 50%, 80%)`;   // HSL color
}

// Calculate bounds for latitude and longitude
function calculateBounds() {
    if (bounds.minLat) {
        return;
    }

    bounds.minLat = min(trackData.map(d => d.latitude));
    bounds.maxLat = max(trackData.map(d => d.latitude));
    bounds.minLon = min(trackData.map(d => d.longitude));
    bounds.maxLon = max(trackData.map(d => d.longitude));
}


function drawTrackOnOpenMap(coordinates) {
    let mapContainer = document.getElementById('track-map');
    // Initialize map

    if (!mapContainer._leaflet_id) {
        trackMap = L.map('track-map').setView([35.052787, 33.375937], 13);
        // // Add OSM tile layer
        L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
            maxZoom: 19,
            attribution: 'Tiles © Esri &mdash; Source: Esri, Maxar, Earthstar Geographics',
        }).addTo(trackMap);
    }

    // Example track coordinates
    const trackCoordinates = coordinates.map((c) => [c.latitude, c.longitude]);

    // Remove existing track if needed (prevents duplication)
    if (polyline && trackMap.hasLayer(polyline)) {
        trackMap.removeLayer(polyline);
    }

    // Draw the track on the map
    polyline = L.polyline(trackCoordinates, { color: 'red', weight: 6, noClip: true }).addTo(trackMap);

    // Fit map view to track
    trackMap.fitBounds(polyline.getBounds());
}