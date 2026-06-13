const map = L.map('map', { zoomControl: false }).setView([41.3, 69.2], 10);

L.control.zoom({ position: 'topright' }).addTo(map);

// SASPlanet offline TMS tile
L.tileLayer('/static/sas_tiles/{z}/{x}/{y}.png', {
    minZoom: 1,
    maxNativeZoom: 14,
    maxZoom: 17,
    tms: true,
    attribution: 'Offline SASPlanet tiles'
}).addTo(map);

let layers = [];

function clearLayers() {
    layers.forEach(layer => map.removeLayer(layer));
    layers = [];
}

function toggleConfigPanel() {
    document.getElementById('configBox').classList.toggle('open');
}

function closeConfigPanel() {
    document.getElementById('configBox').classList.remove('open');
}

function setStatus(prefix, text, color) {
    const el = document.getElementById(prefix + '_status');
    el.style.color = color;
    el.innerText = text;
}

function destinationPoint(lat, lon, bearingDeg, distanceMeters) {
    const R = 6371000.0;
    const brng = bearingDeg * Math.PI / 180.0;
    const lat1 = lat * Math.PI / 180.0;
    const lon1 = lon * Math.PI / 180.0;
    const d = distanceMeters / R;

    const lat2 = Math.asin(
        Math.sin(lat1) * Math.cos(d) +
        Math.cos(lat1) * Math.sin(d) * Math.cos(brng)
    );

    const lon2 = lon1 + Math.atan2(
        Math.sin(brng) * Math.sin(d) * Math.cos(lat1),
        Math.cos(d) - Math.sin(lat1) * Math.sin(lat2)
    );

    return [
        lat2 * 180.0 / Math.PI,
        lon2 * 180.0 / Math.PI
    ];
}

async function loadConfig() {
    try {
        const res = await fetch('/api/config');
        const cfg = await res.json();

        if (cfg.A) {
            document.getElementById('a_lat').value = cfg.A.lat ?? '';
            document.getElementById('a_lon').value = cfg.A.lon ?? '';
            document.getElementById('a_heading').value = cfg.A.heading ?? 0;
        }

        if (cfg.B) {
            document.getElementById('b_lat').value = cfg.B.lat ?? '';
            document.getElementById('b_lon').value = cfg.B.lon ?? '';
            document.getElementById('b_heading').value = cfg.B.heading ?? 0;
        }
    } catch (err) {
        console.log(err);
    }
}

async function saveConfig(stationId) {
    const prefix = stationId.toLowerCase();

    const lat = parseFloat(document.getElementById(prefix + '_lat').value);
    const lon = parseFloat(document.getElementById(prefix + '_lon').value);
    const heading = parseFloat(document.getElementById(prefix + '_heading').value || 0);

    if (isNaN(lat) || isNaN(lon)) {
        setStatus(prefix, 'Lat/Lon noto‘g‘ri', 'red');
        return;
    }

    const payload = {
        lat: lat,
        lon: lon,
        heading: heading
    };

    try {
        const res = await fetch('/api/config/' + stationId, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        const data = await res.json();

        if (data.ok) {
            setStatus(prefix, 'Saqlandi', 'green');
        } else {
            setStatus(prefix, 'Saqlanmadi', 'red');
        }
    } catch (err) {
        setStatus(prefix, 'Xato: ' + err, 'red');
    }
}

async function clearStations() {
    try {
        await fetch('/api/clear', { method: 'POST' });
        clearLayers();
        document.getElementById('info').innerHTML = 'Live stationlar tozalandi';
    } catch (err) {
        document.getElementById('info').innerHTML = 'Xato: ' + err;
    }
}

function formatFrequency(freq) {
    if (freq === null || freq === undefined) {
        return 'N/A';
    }

    const mhz = Number(freq) / 1000000.0;
    return mhz.toFixed(3) + ' MHz';
}

async function updateMap() {
    try {
        const response = await fetch('/api/stations');
        const data = await response.json();

        clearLayers();

        const stations = data.stations || [];
        const bounds = [];

        let info = `
            <div class="live-summary">
                <div class="live-count">
                    <div>Aktiv stationlar</div>
                    <span>${stations.length}</span>
                </div>
        `;

        stations.forEach(st => {
            const bearing = Number(st.bearing).toFixed(1);
            const rawBearing = Number(st.raw_bearing).toFixed(1);
            const heading = Number(st.heading ?? 0).toFixed(1);
            const freqText = formatFrequency(st.frequency);
            const rssiText = st.rssi ?? 'N/A';
            const confText = st.confidence ?? 'N/A';

            const marker = L.marker([st.lat, st.lon])
                .addTo(map)
                .bindPopup(
                    `<b>Station ${st.station_id}</b><br>` +
                    `Lat: ${Number(st.lat).toFixed(6)}<br>` +
                    `Lon: ${Number(st.lon).toFixed(6)}<br>` +
                    `Heading: ${heading}°<br>` +
                    `Raw bearing: ${rawBearing}°<br>` +
                    `Corrected bearing: ${bearing}°<br>` +
                    `Confidence: ${confText}<br>` +
                    `RSSI: ${rssiText}<br>` +
                    `Frequency: ${freqText}`
                );

            layers.push(marker);
            bounds.push([st.lat, st.lon]);

            const end = destinationPoint(st.lat, st.lon, st.bearing, 50000);

            const line = L.polyline(
                [
                    [st.lat, st.lon],
                    end
                ],
                {
                    weight: 3,
                    color: '#0057ff'
                }
            ).addTo(map);

            layers.push(line);
            bounds.push(end);

            info += `
                <div class="live-station-card">
                    <div class="live-station-head">
                        <div class="live-station-name">Station ${st.station_id}</div>
                        <div class="live-bearing">${bearing}°</div>
                    </div>

                    <div class="live-grid">
                        <div class="live-metric">
                            <div class="live-metric-label">Raw</div>
                            <div class="live-metric-value">${rawBearing}°</div>
                        </div>

                        <div class="live-metric">
                            <div class="live-metric-label">Heading</div>
                            <div class="live-metric-value">${heading}°</div>
                        </div>

                        <div class="live-metric">
                            <div class="live-metric-label">Signal</div>
                            <div class="live-metric-value">${rssiText}</div>
                        </div>

                        <div class="live-metric">
                            <div class="live-metric-label">Confidence</div>
                            <div class="live-metric-value">${confText}</div>
                        </div>
                    </div>

                    <div class="live-metric" style="margin-top: 8px;">
                        <div class="live-metric-label">Frequency</div>
                        <div class="live-metric-value">${freqText}</div>
                    </div>
                </div>
            `;
        });

        if (data.intersection && data.intersection.ok) {
            const i = data.intersection;

            const target = L.circleMarker([i.lat, i.lon], {
                radius: 9,
                weight: 3,
                fillOpacity: 0.8,
                color: '#ff0000'
            })
            .addTo(map)
            .bindPopup(
                `<b>Taxminiy obyekt nuqtasi</b><br>` +
                `Lat: ${Number(i.lat).toFixed(6)}<br>` +
                `Lon: ${Number(i.lon).toFixed(6)}`
            );

            layers.push(target);
            bounds.push([i.lat, i.lon]);

            info += `
                <div class="intersection-card ok">
                    <b>Kesishma nuqtasi</b><br>
                    Lat: ${Number(i.lat).toFixed(6)}<br>
                    Lon: ${Number(i.lon).toFixed(6)}
                </div>
            `;
        } else if (data.intersection && !data.intersection.ok) {
            info += `
                <div class="intersection-card">
                    <b>Kesishma:</b><br>
                    ${data.intersection.reason}
                </div>
            `;
        } else {
            info += `
                <div class="empty-state">
                    Kamida 2 ta station kerak. Station A va Station B ma’lumot yuborsa, kesishma nuqtasi avtomatik chiqadi.
                </div>
            `;
        }

        info += `</div>`;

        document.getElementById('info').innerHTML = info;

        if (bounds.length > 0) {
            map.fitBounds(bounds, { padding: [40, 40] });
        }

    } catch (err) {
        document.getElementById('info').innerHTML = `
            <div class="empty-state">
                <b>Xato:</b><br>${err}
            </div>
        `;
    }

function toggleLivePanel() {
    const liveBox = document.getElementById('liveBox');

    if (liveBox) {
        liveBox.classList.toggle('collapsed');
    }
}

function centerMapDefault() {
    map.setView([41.31, 69.28], 10);
}

function openApiStations() {
    window.open('/api/stations', '_blank');
}

const liveHeader = document.getElementById('liveHeader');
if (liveHeader) {
    liveHeader.addEventListener('click', toggleLivePanel);
}

const refreshLiveBtn = document.getElementById('refreshLiveBtn');
if (refreshLiveBtn) {
    refreshLiveBtn.addEventListener('click', updateMap);
}

const centerMapBtn = document.getElementById('centerMapBtn');
if (centerMapBtn) {
    centerMapBtn.addEventListener('click', centerMapDefault);
}

const apiBtn = document.getElementById('apiBtn');
if (apiBtn) {
    apiBtn.addEventListener('click', openApiStations);
}
}

document.getElementById('configHeader').addEventListener('click', toggleConfigPanel);
document.getElementById('closePanel').addEventListener('click', closeConfigPanel);
document.getElementById('saveA').addEventListener('click', () => saveConfig('A'));
document.getElementById('saveB').addEventListener('click', () => saveConfig('B'));
document.getElementById('clearStations').addEventListener('click', clearStations);

loadConfig();
updateMap();
setInterval(updateMap, 1000);