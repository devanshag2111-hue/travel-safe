// ============================================
// SMART MOBILITY AI — Frontend Logic
// Leaflet.js + OpenStreetMap + OSRM Routing
// No API key required!
// ============================================

// --- Global State ---
let map = null;
let routingControl = null;
let currentMode = 'safe';
let currentTravelMode = 'driving';
let isDarkTheme = true;
let sourceMarker = null;
let destMarker = null;

// --- Nominatim geocoding (free, no key) ---
const NOMINATIM_URL = 'https://nominatim.openstreetmap.org';

// --- Map Tile Layers ---
const darkTileUrl = 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png';
const lightTileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const darkAttribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>';
const lightAttribution = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

let currentTileLayer = null;

// ==============================
// INITIALIZATION
// ==============================
document.addEventListener('DOMContentLoaded', () => {
    initMap();
    initParticles();
    renderAlerts();
    setupEventListeners();
    setupAutocomplete();
});

function initMap() {
    // Initialize Leaflet map centered on Bengaluru
    map = L.map('leaflet-map', {
        center: [12.9716, 77.5946],
        zoom: 12,
        zoomControl: true,
        attributionControl: true
    });

    // Add dark tile layer
    currentTileLayer = L.tileLayer(darkTileUrl, {
        attribution: darkAttribution,
        maxZoom: 19
    }).addTo(map);

    // Custom marker icons
    window.greenIcon = L.divIcon({
        className: 'custom-marker marker-green',
        html: `<div class="marker-pin"><svg width="14" height="14" viewBox="0 0 24 24" fill="white" stroke="none"><circle cx="12" cy="12" r="6"/></svg></div>`,
        iconSize: [30, 42],
        iconAnchor: [15, 42],
        popupAnchor: [0, -42]
    });

    window.redIcon = L.divIcon({
        className: 'custom-marker marker-red',
        html: `<div class="marker-pin"><svg width="14" height="14" viewBox="0 0 24 24" fill="white" stroke="none"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/></svg></div>`,
        iconSize: [30, 42],
        iconAnchor: [15, 42],
        popupAnchor: [0, -42]
    });
}

// ==============================
// GEOCODING (Nominatim - Free)
// ==============================
async function geocode(query) {
    try {
        const res = await fetch(`${NOMINATIM_URL}/search?format=json&q=${encodeURIComponent(query)}&limit=5&countrycodes=in`);
        const data = await res.json();
        return data.map(item => ({
            lat: parseFloat(item.lat),
            lon: parseFloat(item.lon),
            display: item.display_name,
            short: item.display_name.split(',').slice(0, 3).join(', ')
        }));
    } catch (err) {
        console.error('Geocoding error:', err);
        return [];
    }
}

async function reverseGeocode(lat, lon) {
    try {
        const res = await fetch(`${NOMINATIM_URL}/reverse?format=json&lat=${lat}&lon=${lon}`);
        const data = await res.json();
        return data.display_name || `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
    } catch {
        return `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
    }
}

// ==============================
// AUTOCOMPLETE
// ==============================
let autocompleteTimeout = null;

function setupAutocomplete() {
    const sourceInput = document.getElementById('source');
    const destInput = document.getElementById('destination');

    sourceInput.addEventListener('input', () => handleAutocomplete(sourceInput, 'source-suggestions'));
    destInput.addEventListener('input', () => handleAutocomplete(destInput, 'dest-suggestions'));

    // Close dropdowns on click outside
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.input-wrapper') && !e.target.closest('.autocomplete-dropdown')) {
            document.querySelectorAll('.autocomplete-dropdown').forEach(d => d.innerHTML = '');
        }
    });
}

function handleAutocomplete(input, dropdownId) {
    clearTimeout(autocompleteTimeout);
    const query = input.value.trim();
    const dropdown = document.getElementById(dropdownId);

    if (query.length < 3) {
        dropdown.innerHTML = '';
        return;
    }

    autocompleteTimeout = setTimeout(async () => {
        const results = await geocode(query);
        if (results.length === 0) {
            dropdown.innerHTML = '';
            return;
        }

        dropdown.innerHTML = results.map(r => `
            <div class="autocomplete-item" data-lat="${r.lat}" data-lon="${r.lon}" data-display="${r.short}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                <span>${r.short}</span>
            </div>
        `).join('');

        // Add click handlers
        dropdown.querySelectorAll('.autocomplete-item').forEach(item => {
            item.addEventListener('click', () => {
                input.value = item.dataset.display;
                input.dataset.lat = item.dataset.lat;
                input.dataset.lon = item.dataset.lon;
                dropdown.innerHTML = '';
            });
        });
    }, 400);
}

// ==============================
// ROUTE ANALYSIS
// ==============================
async function analyzeRoute() {
    const sourceInput = document.getElementById('source');
    const destInput = document.getElementById('destination');
    const source = sourceInput.value.trim();
    const destination = destInput.value.trim();
    const btn = document.getElementById('btn-analyze');

    if (!source || !destination) {
        shakeElement(document.getElementById('finder-card'));
        if (!source) highlightInput('source');
        if (!destination) highlightInput('destination');
        return;
    }

    // Show loading
    btn.classList.add('loading');
    btn.disabled = true;

    try {
        // Geocode source & destination
        let srcCoords, destCoords;

        if (sourceInput.dataset.lat && sourceInput.dataset.lon) {
            srcCoords = { lat: parseFloat(sourceInput.dataset.lat), lon: parseFloat(sourceInput.dataset.lon) };
        } else {
            const srcResults = await geocode(source);
            if (srcResults.length === 0) throw new Error('Could not find source location');
            srcCoords = srcResults[0];
        }

        if (destInput.dataset.lat && destInput.dataset.lon) {
            destCoords = { lat: parseFloat(destInput.dataset.lat), lon: parseFloat(destInput.dataset.lon) };
        } else {
            const destResults = await geocode(destination);
            if (destResults.length === 0) throw new Error('Could not find destination location');
            destCoords = destResults[0];
        }

        // Draw route on map
        drawRoute(srcCoords, destCoords);

        // Scroll to map
        document.getElementById('map-section').scrollIntoView({ behavior: 'smooth', block: 'start' });

        // Get AI predictions from backend
        const res = await fetch('/get_routes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ source, destination, mode: currentMode })
        });

        if (!res.ok) throw new Error('Server error');
        const data = await res.json();
        renderResults(data);
        document.getElementById('results-section').classList.add('visible');

    } catch (err) {
        console.error('Error:', err);
        showError(err.message || 'Failed to analyze routes. Please try again.');
    } finally {
        btn.classList.remove('loading');
        btn.disabled = false;
    }
}

// ==============================
// MAP ROUTING (Leaflet Routing Machine + OSRM)
// ==============================
function drawRoute(srcCoords, destCoords) {
    // Remove existing route
    if (routingControl) {
        map.removeControl(routingControl);
        routingControl = null;
    }

    // Remove old markers
    if (sourceMarker) map.removeLayer(sourceMarker);
    if (destMarker) map.removeLayer(destMarker);

    // Map travel mode to OSRM profile
    const profileMap = {
        'driving': 'car',
        'walking': 'foot',
        'cycling': 'bike'
    };
    const profile = profileMap[currentTravelMode] || 'car';

    // Create routing control
    routingControl = L.Routing.control({
        waypoints: [
            L.latLng(srcCoords.lat, srcCoords.lon),
            L.latLng(destCoords.lat, destCoords.lon)
        ],
        router: L.Routing.osrmv1({
            serviceUrl: `https://router.project-osrm.org/route/v1`,
            profile: profile
        }),
        lineOptions: {
            styles: [
                { color: '#3b82f6', weight: 6, opacity: 0.8 },
                { color: '#1d4ed8', weight: 2, opacity: 0.3 }
            ],
            extendToWaypoints: true,
            missingRouteTolerance: 10
        },
        altLineOptions: {
            styles: [
                { color: '#8b5cf6', weight: 4, opacity: 0.5, dashArray: '10, 10' }
            ]
        },
        show: false, // We render our own directions panel
        addWaypoints: false,
        routeWhileDragging: false,
        fitSelectedRoutes: true,
        showAlternatives: true,
        createMarker: function(i, wp, nWps) {
            const icon = i === 0 ? window.greenIcon : window.redIcon;
            const label = i === 0 ? 'Start' : 'Destination';
            return L.marker(wp.latLng, { icon: icon, draggable: false }).bindPopup(label);
        }
    }).addTo(map);

    // Listen for route found
    routingControl.on('routesfound', function(e) {
        const routes = e.routes;
        const primary = routes[0];

        renderRouteSummary(primary);
        renderDirectionSteps(primary);
        document.getElementById('directions-panel').classList.add('visible');
    });

    routingControl.on('routingerror', function(e) {
        console.error('Routing error:', e);
        showDirectionsError('Could not calculate route. Please try different locations.');
    });
}

function renderRouteSummary(route) {
    const summaryEl = document.getElementById('route-summary');
    const totalTime = formatDuration(route.summary.totalTime);
    const totalDist = formatDistance(route.summary.totalDistance);

    summaryEl.innerHTML = `
        <div class="summary-chip duration">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            <span>${totalTime}</span>
        </div>
        <div class="summary-chip">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 6L6 18"/><path d="M8 6h10v10"/></svg>
            <span>${totalDist}</span>
        </div>
        <div class="summary-chip">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="4"/></svg>
            <span>${route.name || 'Route'}</span>
        </div>
    `;
}

function renderDirectionSteps(route) {
    const listEl = document.getElementById('directions-list');

    if (!route.instructions || route.instructions.length === 0) {
        listEl.innerHTML = `
            <div class="direction-step">
                <div class="step-number">1</div>
                <div class="step-content">
                    <div class="step-instruction">Follow the highlighted route on the map</div>
                    <div class="step-distance">${formatDistance(route.summary.totalDistance)} total</div>
                </div>
            </div>
        `;
        return;
    }

    let html = '';
    route.instructions.forEach((step, index) => {
        const delay = index * 0.04;
        html += `
            <div class="direction-step" style="animation-delay: ${delay}s">
                <div class="step-number">${index + 1}</div>
                <div class="step-content">
                    <div class="step-instruction">${getDirectionIcon(step.type)} ${step.text}</div>
                    <div class="step-distance">${formatDistance(step.distance)} &middot; ${formatDuration(step.time)}</div>
                </div>
            </div>
        `;
    });

    listEl.innerHTML = html;
}

function getDirectionIcon(type) {
    const icons = {
        'Left': '↰',
        'Right': '↱',
        'SlightLeft': '↲',
        'SlightRight': '↳',
        'SharpLeft': '⬅',
        'SharpRight': '➡',
        'Straight': '⬆',
        'Head': '🚩',
        'Depart': '🚩',
        'DestinationReached': '🏁',
        'WaypointReached': '📍',
        'Roundabout': '🔄',
        'Fork': '⑂',
    };
    return icons[type] || '▸';
}

function showDirectionsError(message) {
    const listEl = document.getElementById('directions-list');
    listEl.innerHTML = `
        <div class="direction-step" style="justify-content: center; padding: 32px;">
            <div style="text-align: center; color: var(--risky-text);">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-bottom: 8px;">
                    <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
                </svg>
                <p style="font-weight: 600;">${message}</p>
            </div>
        </div>
    `;
    document.getElementById('directions-panel').classList.add('visible');
}

// ==============================
// HELPERS
// ==============================
function formatDuration(seconds) {
    if (seconds < 60) return `${Math.round(seconds)} sec`;
    const mins = Math.round(seconds / 60);
    if (mins < 60) return `${mins} min`;
    const hrs = Math.floor(mins / 60);
    const remainMins = mins % 60;
    return `${hrs} hr ${remainMins} min`;
}

function formatDistance(meters) {
    if (meters < 1000) return `${Math.round(meters)} m`;
    return `${(meters / 1000).toFixed(1)} km`;
}

// ==============================
// RENDER AI RESULTS
// ==============================
const svgIcons = {
    traffic: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="2" width="12" height="20" rx="3"/><circle cx="12" cy="7" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="17" r="1.5"/></svg>`,
    crime: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    lighting: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>`,
    accidents: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`
};

function renderResults(data) {
    const grid = document.getElementById('routes-grid');
    const recRoute = document.getElementById('rec-route');
    const journeyFrom = document.getElementById('journey-from');
    const journeyTo = document.getElementById('journey-to');

    if (data.recommended) {
        recRoute.textContent = `${data.recommended} is the safest route for your journey`;
    }
    journeyFrom.textContent = data.source || '\u2014';
    journeyTo.textContent = data.destination || '\u2014';

    let html = '';
    data.routes.forEach((route, index) => {
        const riskClass = route.risk.toLowerCase();
        const delay = index * 0.1;

        html += `
            <div class="route-card ${riskClass}" style="animation-delay: ${delay}s">
                <div class="route-card-header">
                    <span class="route-name">${route.name}</span>
                    <span class="risk-badge ${riskClass}">${route.risk}</span>
                </div>
                <div class="confidence-section">
                    <div class="confidence-label">
                        <span>AI Confidence</span>
                        <span class="confidence-value">${route.confidence}%</span>
                    </div>
                    <div class="confidence-bar">
                        <div class="confidence-fill" data-width="${route.confidence}"></div>
                    </div>
                </div>
                <div class="risk-breakdown">
                    <div class="breakdown-item">
                        <span class="score green">${route.scores.safe}%</span>
                        <span class="label">Safe</span>
                    </div>
                    <div class="breakdown-item">
                        <span class="score yellow">${route.scores.medium}%</span>
                        <span class="label">Medium</span>
                    </div>
                    <div class="breakdown-item">
                        <span class="score red">${route.scores.risky}%</span>
                        <span class="label">Risky</span>
                    </div>
                </div>
                <div class="details-grid">
                    <div class="detail-item">${svgIcons.traffic}<span class="detail-label">Traffic</span><span class="detail-value">${route.details.traffic}/10</span></div>
                    <div class="detail-item">${svgIcons.crime}<span class="detail-label">Crime</span><span class="detail-value">${route.details.crime}/10</span></div>
                    <div class="detail-item">${svgIcons.lighting}<span class="detail-label">Lighting</span><span class="detail-value">${route.details.lighting}</span></div>
                    <div class="detail-item">${svgIcons.accidents}<span class="detail-label">Accidents</span><span class="detail-value">${route.details.accidents}/10</span></div>
                </div>
            </div>
        `;
    });

    grid.innerHTML = html;

    // Animate confidence bars
    requestAnimationFrame(() => {
        setTimeout(() => {
            document.querySelectorAll('.confidence-fill').forEach(bar => {
                bar.style.width = bar.dataset.width + '%';
            });
        }, 100);
    });
}

// ==============================
// LIVE ALERTS
// ==============================
const ALERTS = [
    { type: 'danger', icon: '\u{1F6A8}', title: 'Accident ahead on ORR', detail: '2-lane blockage near Marathahalli \u2014 expect 18 min delay', time: '2 min ago' },
    { type: 'warning', icon: '\u26A0\uFE0F', title: 'Heavy traffic on Outer Ring Road', detail: 'Congestion from Silk Board to KR Puram \u2014 35 min extra', time: '5 min ago' },
    { type: 'warning', icon: '\u{1F3D7}\uFE0F', title: 'Construction zone active', detail: 'BMRC metro work on Bannerghatta Rd until 8 PM', time: '12 min ago' },
    { type: 'info', icon: '\u{1F327}\uFE0F', title: 'Rain forecast in 30 mins', detail: 'Reduced visibility expected \u2014 drive carefully', time: '15 min ago' },
    { type: 'info', icon: '\u{1F694}', title: 'Police checkpoint', detail: 'KR Puram junction \u2014 minor delay of 5 min', time: '20 min ago' },
    { type: 'danger', icon: '\u{1F525}', title: 'Road closed: Brigade Road', detail: 'Civic event \u2014 use alternate MG Road or 100ft Road', time: '1 hr ago' }
];

function renderAlerts() {
    const grid = document.getElementById('alerts-grid');
    if (!grid) return;
    const shown = ALERTS.slice(0, 4);
    const countEl = document.getElementById('alert-count');
    if (countEl) countEl.textContent = shown.length;

    grid.innerHTML = shown.map((a, i) => `
        <div class="alert-card ${a.type}" style="animation-delay: ${i * 0.08}s">
            <div class="alert-icon-wrap">${a.icon}</div>
            <div class="alert-content">
                <div class="alert-title-text">${a.title}</div>
                <div class="alert-detail">${a.detail}</div>
                <div class="alert-time">${a.time}</div>
            </div>
        </div>
    `).join('');
}

setInterval(() => { ALERTS.push(ALERTS.shift()); renderAlerts(); }, 15000);

// ==============================
// PARTICLES
// ==============================
function initParticles() {
    const container = document.getElementById('particles');
    if (!container) return;
    for (let i = 0; i < 20; i++) {
        const p = document.createElement('div');
        p.classList.add('particle');
        const size = Math.random() * 4 + 2;
        p.style.width = size + 'px';
        p.style.height = size + 'px';
        p.style.left = Math.random() * 100 + '%';
        p.style.animationDuration = Math.random() * 15 + 10 + 's';
        p.style.animationDelay = Math.random() * 10 + 's';
        p.style.opacity = Math.random() * 0.3 + 0.1;
        const colors = ['rgba(59,130,246,0.2)', 'rgba(6,182,212,0.2)', 'rgba(139,92,246,0.2)'];
        p.style.background = colors[Math.floor(Math.random() * colors.length)];
        container.appendChild(p);
    }
}

// ==============================
// INPUT HELPERS
// ==============================
function highlightInput(id) {
    const input = document.getElementById(id);
    input.style.borderColor = '#ef4444';
    input.style.boxShadow = '0 0 0 3px rgba(239, 68, 68, 0.2)';
    input.focus();
    setTimeout(() => { input.style.borderColor = ''; input.style.boxShadow = ''; }, 2000);
}

function shakeElement(el) {
    el.style.animation = 'none';
    el.offsetHeight;
    el.style.animation = 'shake 0.5s ease-out';
    setTimeout(() => { el.style.animation = ''; }, 500);
}

function showError(message) {
    const grid = document.getElementById('routes-grid');
    const resultsSection = document.getElementById('results-section');
    grid.innerHTML = `
        <div style="grid-column:1/-1;text-align:center;padding:40px 20px;color:#f87171;font-weight:500;">
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-bottom:12px;">
                <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
            </svg>
            <p>${message}</p>
        </div>
    `;
    resultsSection.classList.add('visible');
}

// ==============================
// ALL EVENT LISTENERS
// ==============================
function setupEventListeners() {
    // Enter key triggers search
    document.querySelectorAll('#source, #destination').forEach(input => {
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); analyzeRoute(); }
        });
        // Clear cached coords when user types
        input.addEventListener('input', () => {
            delete input.dataset.lat;
            delete input.dataset.lon;
        });
    });

    // Swap button
    const swapBtn = document.getElementById('swap-btn');
    if (swapBtn) {
        swapBtn.addEventListener('click', () => {
            const s = document.getElementById('source');
            const d = document.getElementById('destination');
            const tmpVal = s.value; s.value = d.value; d.value = tmpVal;
            const tmpLat = s.dataset.lat; const tmpLon = s.dataset.lon;
            s.dataset.lat = d.dataset.lat || ''; s.dataset.lon = d.dataset.lon || '';
            d.dataset.lat = tmpLat || ''; d.dataset.lon = tmpLon || '';
        });
    }

    // Mode selector
    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentMode = btn.dataset.mode;
        });
    });

    // Travel mode
    document.querySelectorAll('.travel-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.travel-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentTravelMode = btn.dataset.travel;
        });
    });

    // Locate me
    const locateBtn = document.getElementById('locate-source');
    if (locateBtn) {
        locateBtn.addEventListener('click', () => {
            if (!navigator.geolocation) return alert('Geolocation not supported.');
            locateBtn.style.color = 'var(--accent-blue)';
            navigator.geolocation.getCurrentPosition(
                async (pos) => {
                    const lat = pos.coords.latitude;
                    const lon = pos.coords.longitude;
                    const sourceInput = document.getElementById('source');
                    sourceInput.dataset.lat = lat;
                    sourceInput.dataset.lon = lon;
                    const address = await reverseGeocode(lat, lon);
                    sourceInput.value = address.split(',').slice(0, 3).join(', ');
                    locateBtn.style.color = 'var(--safe-text)';
                    setTimeout(() => { locateBtn.style.color = ''; }, 2000);
                    // Center map
                    if (map) map.setView([lat, lon], 14);
                },
                () => {
                    locateBtn.style.color = 'var(--risky-text)';
                    setTimeout(() => { locateBtn.style.color = ''; }, 2000);
                }
            );
        });
    }

    // Fullscreen map
    const fullscreenBtn = document.getElementById('map-fullscreen-btn');
    if (fullscreenBtn) {
        fullscreenBtn.addEventListener('click', () => {
            const wrapper = document.getElementById('map-wrapper');
            wrapper.classList.toggle('fullscreen');
            setTimeout(() => { if (map) map.invalidateSize(); }, 300);
            if (wrapper.classList.contains('fullscreen')) {
                document.addEventListener('keydown', exitFullscreen);
            } else {
                document.removeEventListener('keydown', exitFullscreen);
            }
        });
    }

    // Theme toggle
    const themeToggle = document.getElementById('theme-toggle');
    if (themeToggle) {
        themeToggle.addEventListener('click', () => {
            isDarkTheme = !isDarkTheme;
            document.body.dataset.theme = isDarkTheme ? '' : 'light';
            // Switch map tiles
            if (map && currentTileLayer) {
                map.removeLayer(currentTileLayer);
                currentTileLayer = L.tileLayer(isDarkTheme ? darkTileUrl : lightTileUrl, {
                    attribution: isDarkTheme ? darkAttribution : lightAttribution,
                    maxZoom: 19
                }).addTo(map);
            }
        });
    }

    // SOS Modal
    const sosBtn = document.getElementById('sos-btn');
    const sosModal = document.getElementById('sos-modal');
    const modalClose = document.getElementById('modal-close');

    if (sosBtn && sosModal) {
        sosBtn.addEventListener('click', () => sosModal.classList.add('active'));
        modalClose.addEventListener('click', () => sosModal.classList.remove('active'));
        sosModal.addEventListener('click', (e) => { if (e.target === sosModal) sosModal.classList.remove('active'); });
        document.addEventListener('keydown', (e) => { if (e.key === 'Escape') sosModal.classList.remove('active'); });
    }

    // Find hospital
    const findHospitalBtn = document.getElementById('find-hospital-btn');
    if (findHospitalBtn) {
        findHospitalBtn.addEventListener('click', () => {
            if (navigator.geolocation) {
                navigator.geolocation.getCurrentPosition((pos) => {
                    const lat = pos.coords.latitude;
                    const lon = pos.coords.longitude;
                    window.open(`https://www.google.com/maps/search/hospital+near+me/@${lat},${lon},14z`, '_blank');
                    sosModal.classList.remove('active');
                }, () => {
                    window.open('https://www.google.com/maps/search/hospital+near+me', '_blank');
                    sosModal.classList.remove('active');
                });
            } else {
                window.open('https://www.google.com/maps/search/hospital+near+me', '_blank');
            }
        });
    }
}

function exitFullscreen(e) {
    if (e.key === 'Escape') {
        document.getElementById('map-wrapper').classList.remove('fullscreen');
        document.removeEventListener('keydown', exitFullscreen);
        setTimeout(() => { if (map) map.invalidateSize(); }, 300);
    }
}

// --- Shake Animation CSS ---
const shakeStyle = document.createElement('style');
shakeStyle.textContent = `
    @keyframes shake {
        0%, 100% { transform: translateX(0); }
        20% { transform: translateX(-8px); }
        40% { transform: translateX(8px); }
        60% { transform: translateX(-4px); }
        80% { transform: translateX(4px); }
    }
`;
document.head.appendChild(shakeStyle);
