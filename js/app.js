let earthquakesData = [];
let filteredEarthquakes = [];
let autoRefreshInterval = null;
let currentPage = 1;
const itemsPerPage = 10;
const USGS_FEED_URL = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson';

document.addEventListener('DOMContentLoaded', function() {
    fetchEarthquakes();
    setupEventListeners();
    loadSavedData();
});

function setupEventListeners() {
    const updateBtn = document.getElementById('updateBtn');
    if (updateBtn) updateBtn.addEventListener('click', fetchEarthquakes);

    const autoRefreshToggle = document.getElementById('autoRefreshToggle');
    if (autoRefreshToggle) {
        autoRefreshToggle.addEventListener('change', function() {
            this.checked ? startAutoRefresh() : stopAutoRefresh();
        });
    }

    const magnitudeFilter = document.getElementById('magnitudeFilter');
    if (magnitudeFilter) magnitudeFilter.addEventListener('input', filterEarthquakes);

    const searchInput = document.getElementById('searchInput');
    if (searchInput) searchInput.addEventListener('input', filterEarthquakes);

    const notifyBtn = document.getElementById('notifyBtn');
    if (notifyBtn) notifyBtn.addEventListener('click', openNotificationSettings);

    const subscriptionForm = document.getElementById('subscriptionForm');
    if (subscriptionForm) subscriptionForm.addEventListener('submit', function(e) {
        e.preventDefault();
        saveSubscription();
    });
}

async function fetchEarthquakes() {
    try {
        showLoading(true);
        const response = await fetch(USGS_FEED_URL);
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        earthquakesData = data.features.map(feature => ({
            id: feature.id,
            magnitude: feature.properties.mag,
            depth: feature.geometry.coordinates[2],
            latitude: feature.geometry.coordinates[1],
            longitude: feature.geometry.coordinates[0],
            place: feature.properties.place,
            time: new Date(feature.properties.time),
            tsunami: feature.properties.tsunami === 1,
            felt: feature.properties.felt,
            url: feature.properties.url,
            cdi: feature.properties.cdi
        }));

        earthquakesData.sort((a, b) => b.magnitude - a.magnitude);
        updateStatistics();
        filterEarthquakes();
        saveDataToLocalStorage();
        showNotification('Datos actualizados correctamente', 'success');
        
    } catch (error) {
        console.error('Error:', error);
        showNotification('Error al obtener datos del USGS', 'error');
    } finally {
        showLoading(false);
    }
}

function filterEarthquakes() {
    const magnitudeFilter = parseFloat(document.getElementById('magnitudeFilter')?.value || 0);
    const searchTerm = document.getElementById('searchInput')?.value.toLowerCase() || '';

    filteredEarthquakes = earthquakesData.filter(eq => {
        const matchesMagnitude = eq.magnitude >= magnitudeFilter;
        const matchesSearch = eq.place.toLowerCase().includes(searchTerm);
        return matchesMagnitude && matchesSearch;
    });

    currentPage = 1;
    displayEarthquakes();
}

function displayEarthquakes() {
    const container = document.getElementById('earthquakesContainer');
    if (!container) return;

    if (filteredEarthquakes.length === 0) {
        container.innerHTML = '<p class="text-center">No hay terremotos que coincidan con los filtros</p>';
        return;
    }

    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const paginatedData = filteredEarthquakes.slice(startIndex, endIndex);

    const html = paginatedData.map(eq => createEarthquakeCard(eq)).join('');
    container.innerHTML = html;
    displayPagination();
}

function createEarthquakeCard(earthquake) {
    const magnitudeClass = getMagnitudeClass(earthquake.magnitude);
    const timeFormatted = formatDate(earthquake.time);
    const tsunamiIcon = earthquake.tsunami ? '🌊' : '';

    return `
        <div class="earthquake-card fade-in">
            <div style="display: flex; justify-content: space-between; align-items: start;">
                <div>
                    <div class="earthquake-magnitude">${earthquake.magnitude.toFixed(1)} ${tsunamiIcon}</div>
                    <div class="earthquake-location">${earthquake.place}</div>
                    <div class="earthquake-time">${timeFormatted}</div>
                </div>
                <div class="magnitude-badge ${magnitudeClass}">
                    Profundidad: ${earthquake.depth.toFixed(1)} km
                </div>
            </div>
            <div style="margin-top: 10px; font-size: 0.9em; color: #666;">
                <p>📍 Lat: ${earthquake.latitude.toFixed(4)}° | Lon: ${earthquake.longitude.toFixed(4)}°</p>
                ${earthquake.felt ? `<p>👥 Reportes: ${earthquake.felt}</p>` : ''}
            </div>
            <a href="${earthquake.url}" target="_blank" class="btn btn-small btn-secondary" style="margin-top: 10px;">
                Ver detalles
            </a>
        </div>
    `;
}

function getMagnitudeClass(magnitude) {
    if (magnitude < 4.5) return 'magnitude-small';
    if (magnitude < 6.0) return 'magnitude-moderate';
    return 'magnitude-strong';
}

function displayPagination() {
    const totalPages = Math.ceil(filteredEarthquakes.length / itemsPerPage);
    const paginationContainer = document.getElementById('paginationContainer');
    
    if (!paginationContainer || totalPages <= 1) return;

    let html = '<div style="text-align: center; margin: 20px 0;">';
    
    if (currentPage > 1) {
        html += `<button class="btn btn-small btn-primary" onclick="goToPage(${currentPage - 1})">← Anterior</button>`;
    }

    for (let i = 1; i <= totalPages; i++) {
        if (i === currentPage) {
            html += `<button class="btn btn-small" style="background: var(--secondary); color: white; margin: 0 5px;">${i}</button>`;
        } else {
            html += `<button class="btn btn-small btn-secondary" onclick="goToPage(${i})" style="margin: 0 5px;">${i}</button>`;
        }
    }

    if (currentPage < totalPages) {
        html += `<button class="btn btn-small btn-primary" onclick="goToPage(${currentPage + 1})">Siguiente →</button>`;
    }

    html += '</div>';
    paginationContainer.innerHTML = html;
}

function goToPage(page) {
    currentPage = page;
    displayEarthquakes();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateStatistics() {
    const totalElement = document.getElementById('totalEarthquakes');
    if (totalElement) totalElement.textContent = earthquakesData.length;

    const significantCount = earthquakesData.filter(eq => eq.magnitude >= 4.5).length;
    const significantElement = document.getElementById('significantEarthquakes');
    if (significantElement) significantElement.textContent = significantCount;

    const maxMagnitude = Math.max(...earthquakesData.map(eq => eq.magnitude));
    const maxElement = document.getElementById('maxMagnitude');
    if (maxElement) maxElement.textContent = isFinite(maxMagnitude) ? maxMagnitude.toFixed(1) : 'N/A';

    const lastUpdateElement = document.getElementById('lastUpdate');
    if (lastUpdateElement) lastUpdateElement.textContent = formatDate(new Date());
}

function startAutoRefresh() {
    if (autoRefreshInterval) clearInterval(autoRefreshInterval);
    autoRefreshInterval = setInterval(fetchEarthquakes, 60000);
}

function stopAutoRefresh() {
    if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
        autoRefreshInterval = null;
    }
}

function openNotificationSettings() {
    const modal = document.getElementById('notificationModal');
    if (modal) modal.classList.remove('hidden');
}

function closeNotificationSettings() {
    const modal = document.getElementById('notificationModal');
    if (modal) modal.classList.add('hidden');
}

function saveSubscription() {
    const minMagnitude = parseFloat(document.getElementById('minMagnitude')?.value || 2.5);
    const latitude = parseFloat(document.getElementById('latitude')?.value || 0);
    const longitude = parseFloat(document.getElementById('longitude')?.value || 0);
    const maxDistance = parseInt(document.getElementById('maxDistance')?.value || 500);
    const notifyEmail = document.getElementById('notifyEmail')?.checked || false;
    const notifyPush = document.getElementById('notifyPush')?.checked || false;

    const subscription = {
        id: Date.now(),
        minMagnitude,
        latitude,
        longitude,
        maxDistance,
        notifyEmail,
        notifyPush,
        createdAt: new Date()
    };

    let subscriptions = JSON.parse(localStorage.getItem('wips_subscriptions') || '[]');
    subscriptions.push(subscription);
    localStorage.setItem('wips_subscriptions', JSON.stringify(subscriptions));

    showNotification('Suscripción guardada correctamente', 'success');
    closeNotificationSettings();
    loadSubscriptions();
}

function loadSubscriptions() {
    const subscriptions = JSON.parse(localStorage.getItem('wips_subscriptions') || '[]');
    const container = document.getElementById('subscriptionsContainer');
    
    if (!container) return;

    if (subscriptions.length === 0) {
        container.innerHTML = '<p>No tienes suscripciones activas</p>';
        return;
    }

    const html = subscriptions.map(sub => `
        <div class="card" style="background: white; color: var(--text); border-left: 4px solid var(--primary);">
            <h4>Magnitud ≥ ${sub.minMagnitude}</h4>
            <p>Ubicación: ${sub.latitude}, ${sub.longitude}</p>
            <p>Radio: ${sub.maxDistance} km</p>
            <p>Email: ${sub.notifyEmail ? '✓' : '✗'} | Push: ${sub.notifyPush ? '✓' : '✗'}</p>
            <button class="btn btn-small btn-danger" onclick="deleteSubscription(${sub.id})">Eliminar</button>
        </div>
    `).join('');

    container.innerHTML = html;
}

function deleteSubscription(id) {
    let subscriptions = JSON.parse(localStorage.getItem('wips_subscriptions') || '[]');
    subscriptions = subscriptions.filter(sub => sub.id !== id);
    localStorage.setItem('wips_subscriptions', JSON.stringify(subscriptions));
    loadSubscriptions();
    showNotification('Suscripción eliminada', 'success');
}

function formatDate(date) {
    if (!(date instanceof Date)) date = new Date(date);
    const options = {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    };
    return date.toLocaleDateString('es-ES', options);
}

function showLoading(show) {
    const loader = document.getElementById('loader');
    if (loader) loader.classList.toggle('hidden', !show);
}

function showNotification(message, type = 'info') {
    const notificationContainer = document.getElementById('notificationContainer');
    if (!notificationContainer) return;

    const notification = document.createElement('div');
    notification.className = `${type}-box fade-in`;
    notification.style.marginBottom = '10px';
    notification.textContent = message;

    notificationContainer.appendChild(notification);
    setTimeout(() => notification.remove(), 5000);
}

function saveDataToLocalStorage() {
    localStorage.setItem('wips_earthquakes', JSON.stringify(earthquakesData));
    localStorage.setItem('wips_lastUpdate', new Date().toISOString());
}

function loadSavedData() {
    const saved = localStorage.getItem('wips_earthquakes');
    if (saved) {
        try {
            earthquakesData = JSON.parse(saved);
            updateStatistics();
            filterEarthquakes();
        } catch (error) {
            console.error('Error al cargar datos guardados:', error);
        }
    }
}

function exportToCSV() {
    if (filteredEarthquakes.length === 0) {
        showNotification('No hay datos para exportar', 'warning');
        return;
    }

    let csv = 'Magnitud,Ubicación,Profundidad (km),Latitud,Longitud,Hora,Tsunami\n';
    filteredEarthquakes.forEach(eq => {
        csv += `"${eq.magnitude}","${eq.place}","${eq.depth}","${eq.latitude}","${eq.longitude}","${eq.time}","${eq.tsunami ? 'Sí' : 'No'}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wips_terremotos_${new Date().getTime()}.csv`;
    a.click();

    showNotification('Datos exportados correctamente', 'success');
}

function openAdvancedSearch() {
    const modal = document.getElementById('advancedSearchModal');
    if (modal) modal.classList.remove('hidden');
}

function closeAdvancedSearch() {
    const modal = document.getElementById('advancedSearchModal');
    if (modal) modal.classList.add('hidden');
}

function performAdvancedSearch() {
    const minMag = parseFloat(document.getElementById('advMinMag')?.value || 0);
    const maxMag = parseFloat(document.getElementById('advMaxMag')?.value || 10);
    const startDate = new Date(document.getElementById('advStartDate')?.value || '1970-01-01');
    const endDate = new Date(document.getElementById('advEndDate')?.value || new Date());

    filteredEarthquakes = earthquakesData.filter(eq => {
        return eq.magnitude >= minMag &&
               eq.magnitude <= maxMag &&
               eq.time >= startDate &&
               eq.time <= endDate;
    });

    currentPage = 1;
    displayEarthquakes();
    closeAdvancedSearch();
    showNotification(`Se encontraron ${filteredEarthquakes.length} terremotos`, 'info');
}

