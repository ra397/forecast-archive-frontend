const ENDPOINTS = {
    riverObjects: '/ifis2025/api2/getRvrObj',
    forecasts: '/ifis2025/api3/hydrograph/data',
    forecastRange: '/ifis2025/api3/hydrograph/range',
};

async function fetchJson(url, label) {
    let response;
    try {
        response = await fetch(url);
    } catch (error) {
        console.error(`Network error fetching ${label}:`, error);
        return null;
    }

    if (!response.ok) {
        console.error(`Could not fetch ${label}: ${response.status} ${response.statusText}`);
        return null;
    }

    try {
        return await response.json();
    } catch (error) {
        console.error(`Could not parse ${label}:`, error);
        return null;
    }
}

export function getRiverObjects() {
    return fetchJson(ENDPOINTS.riverObjects, 'river objects');
}

export function getForecasts(oid, issued, numForecasts, step) {
    const params = new URLSearchParams({ oid, issued, numForecasts, step });
    return fetchJson(`${ENDPOINTS.forecasts}?${params}`, 'forecasts');
}

export function getForecastRange(oid, numForecasts, step) {
    const params = new URLSearchParams({ oid, numForecasts, step });
    return fetchJson(`${ENDPOINTS.forecastRange}?${params}`, 'forecast range');
}