const ENDPOINTS = {
    riverObjects: '/ifis2025/api2/getRvrObj',
    forecasts: '/ifis2025/api3/hydrograph/data',
    forecastRange: '/ifis2025/api3/hydrograph/range',
    // Dev: proxied by Vite (see vite.config.js). Prod: set in .env.production.
    ifcObserved: (import.meta.env.VITE_IFC_OBSERVED_BASE ?? '/api/riversensor').replace(/\/+$/, ''),
    usgsObserved: 'https://api.waterdata.usgs.gov/ogcapi/v1/collections/continuous/items',
};

const API_KEYS = {
    usgs: 'Lh2K98wiJuCs148MMV6vXorewdjKAL6Tok8EdH2f',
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

async function fetchUsgsSeries(src_id, parameterCode, start, end) {
    const params = new URLSearchParams({
        monitoring_location_id: `USGS-${src_id}`,
        parameter_code: parameterCode,
        time: `${start}/${end}`,
        limit: "10000",
        f: "json",
        properties: "time,value",
        skipGeometry: "true",
        api_key: API_KEYS.usgs,
    });

    const series = new Map();
    let url = `${ENDPOINTS.usgsObserved}?${params}`;

    while (url) {
        const json = await fetchJson(url, `USGS ${parameterCode} observed`);
        if (!json) return null;

        for (const { properties } of json.features ?? []) {
            const v = Number(properties.value);
            series.set(properties.time, Number.isFinite(v) ? v : null);
        }

        // Follow pagination if the result was larger than one page
        url = json.links?.find((l) => l.rel === "next")?.href ?? null;
    }
    return series;
}

const byTime = (a, b) => Date.parse(a) - Date.parse(b);
const fixTimestamp = (t) => t.replace(/([+-]\d{2})$/, "$1:00");

async function fetchIfcObserved(src_id, start, end) {
    const json = await fetchJson(`${ENDPOINTS.ifcObserved}/${src_id}/data/${start}/${end}`, `IFC ${src_id} observed`);
    if (!json) return null;

    const gauge = Number(json.gaugeElevation);
    const rows = (json.observed ?? [])
        .map((r) => ({ ...r, validTime: fixTimestamp(r.validTime) }))
        .sort((a, b) => Date.parse(a.validTime) - Date.parse(b.validTime));

    return {
        timestamps: rows.map((r) => Date.parse(r.validTime) / 1000),
        discharge: rows.map((r) => Number(r.discharge)),
        // Stage = gauge datum minus observed elevation.
        stage: rows.map((r) => {
            const e = Number(r.elevation);
            return e != null && gauge != null ? +(e).toFixed(2) : e;
        }),
    };
}

export async function getObserved(type, src_id, start, end) {
    if (type === 'usgs_rs') {
        const [q, h] = await Promise.all([
            fetchUsgsSeries(src_id, "00060", start, end), // discharge
            fetchUsgsSeries(src_id, "00065", start, end), // stage
        ]);
        if (!q && !h) return null;

        const qs = q ?? new Map();
        const hs = h ?? new Map();
        const timestamps = [...new Set([...qs.keys(), ...hs.keys()])].sort(byTime);

        return {
            timestamps: timestamps.map((t) => Date.parse(t) / 1000),
            discharge: timestamps.map((t) => qs.get(t) ?? null),
            stage: timestamps.map((t) => hs.get(t) ?? null),
        };
    } else if (type === 'ifc_rs') {
        return await fetchIfcObserved(src_id, start, end);
    }
    return null;
}