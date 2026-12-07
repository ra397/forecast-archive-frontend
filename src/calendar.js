import './calendar.css';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
    'August', 'September', 'October', 'November', 'December'];
const DOW = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/**
 * Hour-resolution date-time picker in the browser's local time.
 *
 *   const picker = new HourPicker(inputEl, {
 *     min: '2026-12-06T08:00-06',   // optional, must be a whole hour
 *     max: '2027-01-31T17:00-06',   // optional, must be a whole hour
 *     value: null,                  // optional
 *     onChange: (value) => {},      // value like "2026-12-06T08:00-06"
 *   });
 *   picker.value;            // read
 *   picker.value = '...';    // write (does not call onChange)
 *   picker.destroy();
 */
export class Calendar {
    #input;
    #min;
    #max;
    #value = null;     // epoch ms or null
    #onChange;
    #popup = null;
    #view = null;      // { y, m } month on screen
    #day = null;       // { y, m, d } day whose hours are listed
    #onDocDown;
    #onInputClick;

    constructor(input, { min = null, max = null, value = null, onChange = () => {} } = {}) {
        if (!(input instanceof HTMLInputElement)) {
            throw new TypeError('HourPicker: the first argument must be an <input> element');
        }
        this.#min = min == null ? -Infinity : parse(min, 'min');
        this.#max = max == null ? Infinity : parse(max, 'max');
        if (this.#min > this.#max) throw new RangeError('HourPicker: min is after max');
        this.#onChange = onChange;
        this.#input = input;

        input.readOnly = true;
        input.classList.add('calendar-input');
        this.value = value;

        this.#onInputClick = () => (this.#popup ? this.#close() : this.#open());
        this.#onDocDown = (e) => {
            if (this.#popup && !this.#popup.contains(e.target) && e.target !== input) this.#close();
        };
        input.addEventListener('click', this.#onInputClick);
        document.addEventListener('pointerdown', this.#onDocDown);
    }

    get value() {
        return this.#value == null ? null : format(this.#value);
    }

    set value(v) {
        if (v == null) {
            this.#value = null;
        } else {
            const ms = parse(v, 'value');
            if (ms < this.#min || ms > this.#max) {
                throw new RangeError(`HourPicker: value "${v}" is outside min/max`);
            }
            this.#value = ms;
        }
        this.#input.value = this.#value == null ? '' : displayText(this.#value);
        if (this.#popup) this.#render();
    }

    destroy() {
        this.#close();
        this.#input.removeEventListener('click', this.#onInputClick);
        document.removeEventListener('pointerdown', this.#onDocDown);
        this.#input.classList.remove('calendar-input');
    }

    // ---- popup ---------------------------------------------------------------

    #open() {
        const base = new Date(this.#value ?? Math.min(Math.max(Date.now(), this.#min), this.#max));
        this.#view = { y: base.getFullYear(), m: base.getMonth() };
        this.#day = { y: base.getFullYear(), m: base.getMonth(), d: base.getDate() };
        if (!this.#dayEnabled(this.#day)) this.#day = null;

        this.#popup = document.createElement('div');
        this.#popup.className = 'calendar-popup';
        this.#popup.setAttribute('role', 'dialog');
        this.#popup.addEventListener('click', (e) => this.#handleClick(e));
        document.body.append(this.#popup);

        const r = this.#input.getBoundingClientRect();
        this.#popup.style.top = `${r.bottom + window.scrollY + 4}px`;
        this.#popup.style.left = `${r.left + window.scrollX}px`;
        this.#render();
    }

    #close() {
        this.#popup?.remove();
        this.#popup = null;
    }

    #dayEnabled({ y, m, d }) {
        const [start, end] = dayBounds(y, m, d);
        return end > this.#min && start <= this.#max;
    }

    #handleClick(e) {
        const btn = e.target.closest('button');
        if (!btn || btn.disabled) return;
        const { nav, day, hour } = btn.dataset;

        if (nav) {
            const d = new Date(this.#view.y, this.#view.m + Number(nav), 1);
            this.#view = { y: d.getFullYear(), m: d.getMonth() };
            this.#render();
        } else if (day) {
            this.#day = { ...this.#view, d: Number(day) };
            this.#render();
        } else if (hour) {
            this.#value = Number(hour);
            this.#input.value = displayText(this.#value);
            this.#close();
            this.#onChange(format(this.#value));
        }
    }

    #render() {
        const { y, m } = this.#view;
        const prevOff = new Date(y, m, 1).getTime() <= this.#min;
        const nextOff = new Date(y, m + 1, 1).getTime() > this.#max;

        const isSame = (date, d) =>
            date && date.getFullYear() === y && date.getMonth() === m && date.getDate() === d;
        const today = new Date();

        let grid = DOW.map((d) => `<span class="calendar-dow">${d}</span>`).join('');
        grid += '<span></span>'.repeat(new Date(y, m, 1).getDay());
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        for (let d = 1; d <= daysInMonth; d++) {
            const enabled = this.#dayEnabled({ y, m, d });
            const shown = this.#day && this.#day.y === y && this.#day.m === m && this.#day.d === d;
            grid += `<button type="button" class="calendar-day${isSame(today, d) ? ' calendar-today' : ''}"
        data-day="${d}" aria-pressed="${!!shown}" ${enabled ? '' : 'disabled'}>${d}</button>`;
        }

        let hours = '<div class="calendar-hint">Pick a day</div>';
        if (this.#day) {
            hours = hoursOfDay(this.#day.y, this.#day.m, this.#day.d).map(({ ms, label }) => {
                const ok = ms >= this.#min && ms <= this.#max;
                return `<button type="button" data-hour="${ms}" aria-pressed="${ms === this.#value}"
          ${ok ? '' : 'disabled'}>${label}</button>`;
            }).join('');
        }

        this.#popup.innerHTML = `
      <div class="calendar-cal">
        <div class="calendar-head">
          <button type="button" data-nav="-1" aria-label="Previous month" ${prevOff ? 'disabled' : ''}>‹</button>
          <span>${MONTHS[m]} ${y}</span>
          <button type="button" data-nav="1" aria-label="Next month" ${nextOff ? 'disabled' : ''}>›</button>
        </div>
        <div class="calendar-grid">${grid}</div>
      </div>
      <div class="calendar-hours">${hours}</div>`;

        this.#popup.querySelector('.calendar-hours [aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
    }
}

// Internal helpers for HourPicker. Not part of the public API.
// Everything here works in the browser's local time zone and handles
// daylight-saving days (23 or 25 hours) by stepping through real instants.

const HOUR = 3_600_000;
const pad = (n) => String(n).padStart(2, '0');

// Accepts "2026-12-06T08:00-06", "...T08:00-06:00", "...T08:00-0600",
// "...T08:00:00Z", "...T08:00+05:30".
const RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}(?::?\d{2})?)$/;

/** Parse a date-time string to epoch ms. Throws unless it is a whole local hour. */
function parse(str, name) {
    if (typeof str !== 'string') {
        throw new TypeError(`HourPicker: ${name} must be a string like "2026-12-06T08:00-06"`);
    }
    const m = RE.exec(str);
    if (!m) throw new RangeError(`HourPicker: ${name} "${str}" is not like "2026-12-06T08:00-06"`);

    const [, y, mo, d, h, mi, s = '00', off] = m;
    const fields = [+y, +mo - 1, +d, +h, +mi, +s];
    const asUtc = new Date(Date.UTC(...fields));
    if (
        asUtc.getUTCFullYear() !== fields[0] || asUtc.getUTCMonth() !== fields[1] ||
        asUtc.getUTCDate() !== fields[2] || asUtc.getUTCHours() !== fields[3] ||
        asUtc.getUTCMinutes() !== fields[4] || asUtc.getUTCSeconds() !== fields[5]
    ) {
        throw new RangeError(`HourPicker: ${name} "${str}" is not a real date-time`);
    }

    let offMin = 0;
    if (off !== 'Z') {
        const digits = off.slice(1).replace(':', '');
        offMin = (off[0] === '-' ? -1 : 1) * (+digits.slice(0, 2) * 60 + +(digits.slice(2) || 0));
    }
    const ms = asUtc.getTime() - offMin * 60_000;

    const local = new Date(ms);
    if (local.getMinutes() || local.getSeconds()) {
        throw new RangeError(`HourPicker: ${name} "${str}" is not on the hour in local time`);
    }
    return ms;
}

/** Epoch ms -> "2026-12-06T08:00-06" (local time, local offset; ":30" style minutes only if needed). */
function format(ms) {
    const d = new Date(ms);
    const off = -d.getTimezoneOffset();
    const a = Math.abs(off);
    const offStr = `${off < 0 ? '-' : '+'}${pad(Math.floor(a / 60))}${a % 60 ? ':' + pad(a % 60) : ''}`;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00${offStr}`;
}

const offsetLabel = (ms) => format(ms).slice(16); // "-06"

const hour12 = (ms) => {
    const h = new Date(ms).getHours();
    return `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
};

/** Local midnight at the start of the day, and at the start of the next day. */
function dayBounds(y, m, d) {
    return [new Date(y, m, d).getTime(), new Date(y, m, d + 1).getTime()];
}

/**
 * Every whole local hour in a day, as [{ ms, label }].
 * 24 entries normally, 23 on spring-forward, 25 on fall-back.
 * Repeated labels (fall-back) get their offset appended: "1 AM (-05)", "1 AM (-06)".
 */
function hoursOfDay(y, m, d) {
    const [start, end] = dayBounds(y, m, d);
    const list = [];
    for (let t = start; t < end; t += HOUR) {
        if (new Date(t).getMinutes() === 0) list.push({ ms: t, label: hour12(t) });
    }
    const seen = new Map();
    for (const h of list) seen.set(h.label, (seen.get(h.label) || 0) + 1);
    for (const h of list) if (seen.get(h.label) > 1) h.label += ` (${offsetLabel(h.ms)})`;
    return list;
}

const displayFmt = new Intl.DateTimeFormat('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
});

/** Text for the input: "Sun, Dec 6, 2026, 8 AM" (offset added only for an ambiguous hour). */
function displayText(ms) {
    const d = new Date(ms);
    const hour = hoursOfDay(d.getFullYear(), d.getMonth(), d.getDate()).find((h) => h.ms === ms);
    return `${displayFmt.format(d)}, ${hour ? hour.label : hour12(ms)}`;
}