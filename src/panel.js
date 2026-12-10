import './panel.css';
import uPlot from "uplot";
import "uplot/dist/uPlot.min.css";

const TOOLTIP_DELAY_MS = 500;
const blueToGreen24 =
    ["#002EB0","#003AA4","#004599","#00518D","#005C82","#006876","#00736B","#007F5F",
    "#008B53","#009648","#00A23C","#00AD31","#0BB429","#20B625","#36B922","#4BBB1E",
    "#61BD1A","#76C016","#8CC213","#A1C40F","#B7C70B","#CCC907","#E2CB04","#F7CE00"]

function sampleEvenly(palette, n) {
    if (n <= 1) return [palette[palette.length - 1]];
    const last = palette.length - 1;
    return Array.from({ length: n }, (_, i) =>
        palette[Math.floor((i * last) / (n - 1))]);
}

export class Panel {
    #container;
    #entries = new Map();
    #plot = null;
    #visible = true;

    #tooltip = document.createElement("div");
    #tooltipTimer = 0;

    #plotContainer = document.createElement("div");

    #numEntries;
    #availableColors;
    constructor(container, NUM_ENTRIES) {
        this.#container = container;

        // layout: main container -> [plot container, legend container]
        this.#plotContainer.className = "panel-plot";
        container.append(this.#plotContainer);

        Object.assign(this.#tooltip.style, {
            position: "absolute", top: "0", left: "0", zIndex: "10", pointerEvents: "none",
            background: "#fff", border: "1px solid #ccc", borderRadius: "4px",
            padding: "4px 6px", font: "12px sans-serif", whiteSpace: "nowrap",
        });
        this.#tooltip.hidden = true;
        this.#plotContainer.append(this.#tooltip);
        this.#plotContainer.addEventListener("mouseleave", () => this.#hideTooltip());

        this.#numEntries = NUM_ENTRIES;
        this.#availableColors = sampleEvenly(blueToGreen24, NUM_ENTRIES);
    }

    add(id, series, { dashed = false, color = null } = {}) {
        const existing = this.#entries.get(id);
        let fromPool = false;
        if (color) {
            // do nothing
        } else if (existing) {
            color = existing.color;
            fromPool = existing.fromPool;
        } else {
            if (this.#availableColors.length === 0) return false; // out of colors
            color = this.#availableColors.pop();
            fromPool = true;
        }

        this.#entries.set(id, { series, color, dashed, fromPool });
        this.#render();
        return true;
    }

    remove(id) {
        const entry = this.#entries.get(id);
        if (!entry) return;
        this.#entries.delete(id);
        if (entry.fromPool) this.#availableColors.push(entry.color);
        this.#render();
    }

    setNumEntries(n) {
        this.#numEntries = n;
        this.clear();
    }

    clear() {
        this.#entries.clear();
        this.#availableColors = sampleEvenly(blueToGreen24, this.#numEntries);
        this.#render();
    }

    #render() {
        this.#hideTooltip(); // tooltip
        this.#plot?.destroy();
        this.#plot = null;

        if (!this.#visible || this.#entries.size === 0) return;

        const entries = [...this.#entries];

        const data = uPlot.join(entries.map(([, { series }]) => [series.x, series.y]));

        const opts = {
            width: 600,
            height: 325,
            legend: { show: false },
            series: [
                {},
                ...entries.map(([id, { color, dashed }]) => ({
                    label: String(id),
                    stroke: color,
                    width: 1.5,
                    spanGaps: true,
                    points: { show: false },
                    ...(dashed ? { dash: [6, 4] } : {}),
                })),
            ],
            hooks: { setCursor: [(u) => this.#onCursorMove(u)] },
        };

        this.#plot = new uPlot(opts, data, this.#plotContainer);
    }

    show() {
        this.#container.classList.add('active');
    }

    hide() {
        this.#hideTooltip(); // tooltip
        this.#container.classList.remove('active');
    }

    // ---- tooltip ----
    #hideTooltip() {
        clearTimeout(this.#tooltipTimer);
        this.#tooltip.hidden = true;
    }

    #onCursorMove(u) {
        this.#hideTooltip();
        if (u.cursor.idx == null || u.cursor.left < 0) return;
        this.#tooltipTimer = setTimeout(() => this.#showTooltip(u), TOOLTIP_DELAY_MS);
    }

    #showTooltip(u) {
        const idx = u.cursor.idx;
        if (idx == null || u !== this.#plot) return; // plot may have been re-rendered
        const tip = this.#tooltip;

        tip.replaceChildren(
            new Date(u.data[0][idx] * 1000).toLocaleString(undefined, {
                year: "numeric",
                month: "numeric",
                day: "numeric",
                hour: "numeric",
            })
        );

        [...this.#entries].forEach(([id, { color }], i) => {
            const v = u.data[i + 1][idx];
            const row = document.createElement("div");
            const swatch = document.createElement("span");
            Object.assign(swatch.style, {
                display: "inline-block", width: "8px", height: "8px", marginRight: "4px",
                background: color,
            });
            row.append(swatch, `${id}: ${v == null ? "—" : v.toLocaleString()}`);
            tip.append(row);
        });

        tip.hidden = false; // must be visible before measuring
        const over = u.over.getBoundingClientRect();
        const wrap = this.#container.getBoundingClientRect();
        const cx = over.left - wrap.left + u.cursor.left;
        const cy = over.top - wrap.top + u.cursor.top;
        const gap = 14;
        const { offsetWidth: w, offsetHeight: h } = tip;
        const x = cx + gap + w > wrap.width ? cx - gap - w : cx + gap;
        const y = Math.min(Math.max(0, cy - h / 2), wrap.height - h);
        tip.style.transform = `translate(${Math.max(0, x)}px, ${Math.max(0, y)}px)`;
    }
}