// pagination-lap
let currentPage = 1;
let maxLapCount = 0;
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
let bearingThreshold = 5;
let speedLooses = 0;
let speedContrastd = 500;

let lapStartTimeStamp = 0;

let trackMap;
let polyline
let mapImg;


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

document.getElementById('openCSVFilesButton').addEventListener('click', async () => {
    try {
        const fileType = '.csv';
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
            speedThreshold,
            correction: {
                correctionLat: document.getElementById("correctionLat").value,
                correctionLon: document.getElementById("correctionLon").value,
                isEnabled: document.getElementById('chekBoxCorrection').checked,
            },
        }

        document.getElementById('status').innerText = `start loading`;

        const {
            count,
        } = await window.electronAPI.handleButtonExecute(input);

        document.getElementById('status').innerText = `finish loading: Loaded ${count}`;

        renderLapTableWithCheckPoints();
        renderLapTableShort();

        updateProgress();

    } catch (error) {
        await window.electronAPI.frontDebug(error);
    }
});


async function renderLapTableShort() {
    try {
        const raceStat = await electronAPI.apiGetRaceState();

        const tbody = document.querySelector('#lapStatsTableShort tbody');

        tbody.innerHTML = '';

        // Create a document fragment for optimized DOM updates
        const fragment = document.createDocumentFragment();


        //style="background-color: #90EE90;"
        const { lapTimesHistory, bestLapTimeNumber, } = raceStat;
        Object.values(lapTimesHistory).forEach((lapTimeStats, index) => {
            const { lapNumber, timeMs, diffByPrev, diffByBest, stats } = lapTimeStats;
            const { avgSpeed, maxSpeed, minSpeed, paceSpeedLosess, speedP1, speedP95 } = stats;

            const tr = document.createElement('tr');

            // Highlight the best lap time row
            if (index === bestLapTimeNumber - 1) {
                tr.classList.add('table-success');
            }

            // Helper function to create table cell
            const createCell = (value) => {
                const td = document.createElement('td');
                td.textContent = value;
                return td;
            };

            // Create and append table cells
            tr.appendChild(createCell(lapNumber));
            tr.appendChild(createCell(formatLapTimeMs(timeMs)));
            tr.appendChild(createCell(formatLapTimeCutMs(diffByPrev)));
            tr.appendChild(createCell(formatLapTimeCutMs(diffByBest)));
            tr.appendChild(createCell(formatSpeed(avgSpeed)));
            tr.appendChild(createCell(formatSpeed(maxSpeed)));
            tr.appendChild(createCell(formatSpeed(minSpeed)));
            tr.appendChild(createCell(paceSpeedLosess));
            tr.appendChild(createCell(formatSpeed(speedP1)));
            tr.appendChild(createCell(formatSpeed(speedP95)));

            // Append row to document fragment
            fragment.appendChild(tr);
        });

        // Append all rows at once to tbody for better performance
        tbody.appendChild(fragment);
        // Append all rows to tbody at once
        tbody.appendChild(fragment);
    } catch (error) {
        console.error(error);
    }
}

async function renderLapTableWithCheckPoints(page) {
    try {
        const tableBody = document.querySelector('#lapStatsTable tbody');
        tableBody.innerHTML = "";

        const raceState = await electronAPI.apiGetRaceState();

        const { checkpointTimesHistory, bestLapTimeNumber, lapsCoordinates } = raceState;
        const lapKey = currentPage;

        const checkpointTimes = Object.values(checkpointTimesHistory[lapKey] ?? {});
        const totalLaps = raceState.lapNumber;

        console.log(raceState);

        maxLapCount = totalLaps;
        // Create a document fragment for optimized DOM updates
        const fragment = document.createDocumentFragment();

        checkpointTimes.forEach((checkpoint) => {
            const { lapNumber, checkpointNumber, timeMs, diffByBest, diffByPrev, speed, isBest, stats } = checkpoint;
            const { avgSpeed, maxSpeed, minSpeed, paceSpeedLosess, speedP1, speedP95 } = stats;

            const row = document.createElement('tr');

            // Apply conditional background color styling (if needed)
            if (isBest) {
                row.classList.add('table-success');  // Add Bootstrap success class if it's the best
            }

            // Helper function to create table cell with optional class
            const createCell = (value, className = '') => {
                const td = document.createElement('td');

                td.textContent = value;

                if (className) {
                    td.classList.add(className);
                }

                return td;
            };

            // Append table cells to row
            row.appendChild(createCell(lapNumber));
            row.appendChild(createCell(checkpointNumber));
            row.appendChild(createCell(formatLapTimeMs(timeMs)));
            row.appendChild(createCell(formatLapTimeCutMs(diffByBest)));
            row.appendChild(createCell(formatLapTimeCutMs(diffByPrev)));
            row.appendChild(createCell(formatSpeed(speed)));
            row.appendChild(createCell(formatSpeed(avgSpeed)));
            row.appendChild(createCell(formatSpeed(maxSpeed)));
            row.appendChild(createCell(formatSpeed(minSpeed)));
            row.appendChild(createCell((paceSpeedLosess)));
            row.appendChild(createCell(formatSpeed(speedP1)));
            row.appendChild(createCell(formatSpeed(speedP95)));
            row.appendChild(createCell(isBest ? 'Best' : '', isBest ? 'text-success' : ''));
            row.appendChild(createCell(bestLapTimeNumber === lapNumber ? 'Best' : ''));

            // Append row to the document fragment
            fragment.appendChild(row);
        });

        // Append all rows at once to the table body for better performance
        tableBody.appendChild(fragment);

        displayPagination(totalLaps, bestLapTimeNumber);

        console.log(lapsCoordinates);

        renderTrackCharts(lapsCoordinates[lapKey]);

    } catch (error) {
        window.electronAPI.frontDebug(error);
        console.error(error);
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

function formatSpeed(speed) {
    return speed ? `${speed.toFixed(2)}` : '-';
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
        currentIndex = Number(this.value ?? currentIndex); // Update displayed value
    });

    document.getElementById('progressStepRange').addEventListener('input', function () {
        progressStep = Number(this.value ?? progressStep); // Update displayed value
    });

    document.getElementById('speedThresholdRange').addEventListener('input', function () {
        speedThreshold = Number(this.value ?? speedThreshold); // Update displayed value
    });

    //bearingThresholdRange
    document.getElementById('bearingThresholdRange').addEventListener('input', function () {
        bearingThreshold = Number(this.value ?? bearingThreshold); // Update displayed value
    });

    document.getElementById('speedContrastdRange').addEventListener('input', function () {
        speedContrastd = Number(this.value ?? 0); // Update displayed value
    });


    // Pause button functionality
    document.getElementById("pauseButton").addEventListener("click", () => {
        isPaused = !isPaused;
        document.getElementById("pauseButton").innerText = isPaused ? "Resume" : "Pause";
        togglePause();
    });
}

function preload() {
};

function draw() {
    if (!trackData?.length) {
        return;
    }
    document.getElementById('progressLineRange').max = trackData?.length;

    background('#050505af');

    calculateBounds();

    // Draw the track
    for (let i = 0; i < trackData.length - 1; i++) {
        const start = mapToCanvas(trackData[i]);
        const end = mapToCanvas(trackData[i + 1]);
        const speed = trackData[i].speed;
        const nexSpeed = trackData[i + 1]?.speed ?? 0;
        const bearingChange = calculateBearingDifference(trackData[i], trackData[i + 1]);

        if (!lapStartTimeStamp) {
            lapStartTimeStamp = start.timestamp;
        }
        const maxSpeed = 80

        const colorValue = map(speed, 0, maxSpeed, speedContrastd, 0); // Adjust max speed to 80

        const rgbPalet = 0; // red
        stroke(color(255 - speed, colorValue, rgbPalet)); // RGB color based on speed

        strokeWeight(5);
        line(start.x, start.y, end.x, end.y); // Draw track segment
        //

        const spdLoses = speed - nexSpeed;

        if (speedThreshold >= 0 && (spdLoses > speedThreshold)) {
            circle(start.x, start.y, 6);
        }

        if (bearingChange >= bearingThreshold) {
            stroke(bearingChange >= bearingThreshold ? color(255, 0, 0) : color(0, 255, 0));
            circle(start.x, start.y, 8);
        }

    }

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
    polyline = L.polyline(trackCoordinates, { color: 'red', weight: 4, noClip: true }).addTo(trackMap);

    // Fit map view to track
    trackMap.fitBounds(polyline.getBounds());
}

function renderTrackCharts(lapsCoordinates) {
    trackData = convertTupleToObject(lapsCoordinates);

    drawTrackOnOpenMap(trackData);
}

function convertTupleToObject(lapsCoordinates) {
    return trackData = lapsCoordinates.map(e => {
        const [latitude, longitude, speed, bearing, timestamp] = e;

        return {
            latitude,
            longitude,
            speed,
            bearing,
            timestamp,
        }
    });
}

// Calculate bearing difference between two points
function calculateBearingDifference(point1, point2) {
    const bearing1 = point1.bearing ?? 0;
    const bearing2 = point2.bearing ?? 0;
    return Math.abs(bearing2 - bearing1);
}


async function exportToPDF() {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF('p', 'mm', 'a4'); // A4 size in mm (210x297 mm)

    // Add title to the first page
    pdf.setFontSize(22);
    pdf.text('Lap Report', 10, 20);

    // Select the table element
    // Capture table as an image with high quality
    const lapTableElement = document.getElementById('lapStatsTableShort');
    const lapTableImage = await captureElementToImage(lapTableElement);


    // Capture p5.js Canvas
    const p5Canvas = document.querySelector('canvas');
    const p5Image = await captureElementToImage(p5Canvas);

    // Capture Leaflet Map
    const leafletMapElement = document.getElementById('track-map');
    // const leafletImage = await captureElementToImage(leafletMapElement);

    // const leafletImage = await captureElementToImageWithDelay('track-map', 10000);

    // Get PDF dimensions
    const pdfWidth = pdf.internal.pageSize.getWidth();  // A4 width (210mm)
    const pdfHeight = pdf.internal.pageSize.getHeight(); // A4 height (297mm)

    // Get table dimensions
    const tableWidth = lapTableElement.clientWidth;
    const tableHeight = lapTableElement.clientHeight;

    // Scale table proportionally to fit within the page
    let imgWidth = pdfWidth - 20;  // Set margin of 10mm on both sides
    let imgHeight = (tableHeight * imgWidth) / tableWidth;  // Maintain aspect ratio

    // Ensure the table doesn't exceed PDF height (split to new page if needed)
    if (imgHeight > pdfHeight - 40) {
        imgHeight = pdfHeight - 40;  // Max height for current page
    }

    // Add image to PDF with auto-adjusted width
    pdf.addImage(lapTableImage, 'PNG', 10, 30, imgWidth, imgHeight);

    for (let page = 1; page <= maxLapCount; page++) {
        pdf.addPage(); // New page for Checkpoint Table

        changePage(page);
        await delay(1000);

        // Add Title
        const margingTop = 30;
        pdf.setFontSize(18);
        pdf.text(`Race Report Checkpoints Lap: ${page}`, 10, 20);

        // Capture Checkpoint Table
        const checkpointTableElement = document.getElementById('lapStatsTable');
        const checkpointImage = await captureElementToImage(checkpointTableElement);

        // Add Checkpoint Table
        let checkpointtableWidth = pdfWidth - 20;
        let checkpointtableHeight = (checkpointTableElement.clientHeight * checkpointtableWidth) / checkpointTableElement.clientWidth;

        // Ensure the table doesn't exceed PDF height (split to new page if needed)
        if (checkpointtableHeight > pdfHeight - 40) {
            checkpointtableHeight = pdfHeight - 40;  // Max height for current page
        }

        pdf.addImage(checkpointImage, 'PNG', 5, margingTop, checkpointtableWidth, checkpointtableHeight);

        // Add p5.js Canvas (Centered)
        const p5Width = checkpointtableWidth;
        const p5Height = (p5Canvas.height * p5Width) / p5Canvas.width;  // Maintain aspect ratio

        pdf.addImage(p5Image, 'PNG', 5, checkpointtableHeight + margingTop + 2, p5Width, p5Height);
    }// 

    // pdf.addPage(); // New page for Checkpoint Table

    // // Add Leaflet Map (Centered)
    // const mapWidth = pdfWidth - 2 * 1;
    // const mapHeight = (leafletMapElement.clientHeight * mapWidth) / leafletMapElement.clientWidth;

    // pdf.addImage(leafletImage, 'PNG', 0, 0, mapWidth, mapHeight);

    // Save PDF
    const driverName = document.getElementById("driverName").value;
    const raceName = document.getElementById("raceName").value;
    const trackName = document.getElementById("trackName").value;

    const outputPath = `${raceName}-${driverName}-${trackName}.pdf`;

    pdf.save(outputPath);
}

// Function to capture Leaflet map as an image
async function leafletMapToImage(pdf, x, y, width, height) {
    const leafletMapElement = document.getElementById('map');
    const leafletCanvas = await html2canvas(leafletMapElement, {
        useCORS: true,  // Handle CORS issues if tiles are from an external source
    });
    const leafletImage = leafletCanvas.toDataURL('image/png');
    pdf.addImage(leafletImage, 'PNG', x, y, width, height);
}

// Helper function to capture an element as an image
async function captureElementToImage(element) {
    const canvas = await html2canvas(element, {
        scale: 2,         // Higher scale for better quality
        useCORS: true,    // Fix cross-origin issues (e.g., external map tiles)
        backgroundColor: null,  // Capture with transparent background,
        walkUpBindingElementsAndPatterns: true,
    });
    return canvas.toDataURL('image/png');
}


async function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function captureElementToImageWithDelay(id, deleay) {
    const element = document.getElementById(id);


    await delay(deleay);

    const canvas = await html2canvas(element, {
        scale: 5,         // Higher scale for better quality
        useCORS: true,    // Fix cross-origin issues (e.g., external map tiles)
        backgroundColor: null,  // Capture with transparent background,
        allowTaint: true
    });

    return (canvas.toDataURL('image/png'));
}