import { map } from './map.js';
import { getRiverObjects, getForecasts, getForecastRange } from "./api.js";
import { Markers } from "./markers.js";
import { toast } from "./toast.js";
import { Panel } from "./panel.js";
import { hourlyUnixTimes } from "./util.js";
import { Calendar } from "./calendar.js";

const DEFAULT_NUM_FORECASTS = 6;
const DEFAULT_STEP = 1;

// Initialize Panel
const panel = new Panel(document.getElementById('panel'), {
    overlay: document.getElementById('calendar-container'),
});

// Initialize River Objects
let selectedRvrObj = null;

function clearSelection() {
    if (!selectedRvrObj) return;
    selectedRvrObj.markers.restoreStyle(selectedRvrObj.id);
    selectedRvrObj = null;
}

const circleSvg = (fill, size = 30) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="7" fill="${fill}" stroke="white" stroke-width="1.5"/>
        </svg>`;
const riverObjects = await getRiverObjects();
if (riverObjects) {
    const ifcSensors = new Markers(map, circleSvg("#0000d9"), 30);
    const usgsGauges = new Markers(map, circleSvg("#22864a"), 30);

    for (const obj of riverObjects) {
        const {ifis_id, src, lat, lng, status } = obj;
        if (status !== 1) continue;
        if (src === "ifc_rs") ifcSensors.add(ifis_id, lat, lng);
        if (src === "usgs_rs") usgsGauges.add(ifis_id, lat, lng);
    }

    Markers.onGlobalClick(async (id, markers) => {
        const range = await getForecastRange(id, DEFAULT_NUM_FORECASTS, DEFAULT_STEP);
        if (!range) {
            toast("error", "Could not load forecast range");
            return;
        }
        const { first, last } = range;

        const calendar = new Calendar(document.getElementById('calendar'), {
            min: first.replace(' ', 'T'), max: last.replace(' ', 'T'), value: last.replace(' ', 'T'),
            onChange: async (value) => {
                console.log("value changed to", value);
                const data = await getForecasts(id, value, DEFAULT_NUM_FORECASTS, DEFAULT_STEP);
                if (!data) {
                    toast("error", "Could not load forecasts");
                    return;
                }
                panel.clear();
                data.forecasts.forEach((f) => {
                    const xs = hourlyUnixTimes(f.issued, f.discharge.length);
                    const ys = f.discharge; // TODO: change to read what the element says
                    if (!panel.add(f.issued, { x: xs, y: ys }, false)) {
                        toast("error", "Too many forecasts to plot");
                    }
                    panel.show();
                });
            }
        });

        const data = await getForecasts(id, last, DEFAULT_NUM_FORECASTS, DEFAULT_STEP);
        if (!data) {
            toast("error", "Could not load forecasts");
            return;
        }
        panel.clear();
        data.forecasts.forEach((f) => {
            const xs = hourlyUnixTimes(f.issued, f.discharge.length);
            const ys = f.discharge; // TODO: change to read what the element says
            if (!panel.add(f.issued, { x: xs, y: ys }, false)) {
                toast("error", "Too many forecasts to plot");
            }
            panel.show();
        });
    });
} else {
    toast("error", "Could not load river objects");
}