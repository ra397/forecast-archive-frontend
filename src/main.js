import { map } from './map.js';
import { getRiverObjects, getForecasts, getForecastRange, getObserved } from "./api.js";
import { Markers } from "./markers.js";
import { toast } from "./toast.js";
import { Panel } from "./panel.js";
import { hourlyUnixTimes } from "./util.js";
import { Calendar } from "./calendar.js";

const DEFAULT_NUM_FORECASTS = 6;
const DEFAULT_STEP = 4;

// Initialize Panel
const panel = new Panel(document.getElementById('panel'), DEFAULT_NUM_FORECASTS);

// Initialize River Objects
let selectedRvrObj = null;
const circleSvg = (fill, size = 30) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40">
        <circle cx="20" cy="20" r="7" fill="${fill}" stroke="white" stroke-width="1.5"/>
        </svg>`;

// Variable selection (discharge | stage)
const variableSelectEl = document.querySelector("#variable-select select");
const getVariable = () => variableSelectEl.value || "discharge";

// Last loaded data, so the plot can be redrawn without refetching
let current = null; // { id, data, observed }
let requestSeq = 0;

let currentIssueTime = null;

function render() {
    if (!current) return;
    const v = getVariable();
    panel.clear();
    for (const f of current.data.forecasts) {
        const xs = hourlyUnixTimes(f.issued, f.discharge.length);
        if (!panel.add(f.issued, { x: xs, y: f[v] })) toast("error", "Too many forecasts to plot");
    }
    if (current.observed) panel.add(current.id, { x: current.observed.timestamps, y: current.observed[v] }, { dashed: false, color: "#000" });
    panel.show();
}

async function load(id, markerType, srcId, issued) {
    const seq = ++requestSeq;

    const data = await getForecasts(id, issued, DEFAULT_NUM_FORECASTS, DEFAULT_STEP);
    if (seq !== requestSeq) return;
    if (!data) return toast("error", "Could not load forecasts");

    const last = data.forecasts.at(-1);
    const xs = hourlyUnixTimes(last.issued, last.discharge.length);
    const ymd = (t) => new Date(t * 1000).toLocaleDateString("en-CA").replaceAll("-", "");

    const observed = await getObserved(markerType, srcId, ymd(xs[0]), ymd(xs.at(-1)));
    if (seq !== requestSeq) return;
    if (!observed) toast("error", "Could not load observed data");

    current = { id, data, observed };
    render();
}

variableSelectEl.addEventListener("change", render);

const riverObjects = await getRiverObjects();

if (riverObjects) {
    const ifisIntoSrcId = new Map();

    const ifcSensors = new Markers(map, circleSvg("#0000d9"), 30);
    const usgsGauges = new Markers(map, circleSvg("#22864a"), 30);

    for (const obj of riverObjects) {
        const {ifis_id, src, src_id, lat, lng, status } = obj;
        if (status !== 1) continue;
        if (src === "ifc_rs") ifcSensors.add(ifis_id, lat, lng);
        if (src === "usgs_rs") usgsGauges.add(ifis_id, lat, lng);
        ifisIntoSrcId.set(ifis_id, src_id);
    }

    let calendar = null;

    Markers.onGlobalClick(async (id, markers) => {
        const markerType = markers === ifcSensors ? "ifc_rs"
            : markers === usgsGauges ? "usgs_rs"
                : null;
        const srcId = ifisIntoSrcId.get(id);

        const range = await getForecastRange(id, DEFAULT_NUM_FORECASTS, DEFAULT_STEP);
        if (!range) {
            toast("error", "Could not load forecast range");
            return;
        }
        const { first, last, newest } = range;
        if (!first || !last) {
            toast("error", newest
                ? "Not enough forecasts for this location"
                : "No forecasts available for this location");
            return;
        }

        const issued = currentIssueTime ?? last.replace(' ', 'T');

        if (calendar) calendar.destroy();
        calendar = new Calendar(document.getElementById('calendar'), {
            min: first.replace(' ', 'T'), max: last.replace(' ', 'T'), value: issued,
            onChange: (value) => {
                currentIssueTime = value;
                load(id, markerType, srcId, value);
                },
        });

        await load(id, markerType, srcId, issued);

        if (selectedRvrObj) selectedRvrObj.markers.restoreStyle(selectedRvrObj.id);
        selectedRvrObj = { id, markers };
        selectedRvrObj.markers.changeStyle(id, circleSvg("#BE5103", 40), 40, { zIndex: 1 });
    });
} else {
    toast("error", "Could not load river objects");
}