import './toast.css';

export const TOAST_DURATION_MS = 4000;

const svg = (paths) =>
    `<svg class="toast__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`;

const TYPES = {
    info:    { label: 'Info',    icon: svg('<circle cx="12" cy="12" r="10"/><path d="M12 11v6M12 7h.01"/>') },
    warning: { label: 'Warning', icon: svg('<path d="M12 3 2 21h20z"/><path d="M12 10v4M12 17.5h.01"/>') },
    error:   { label: 'Error',   icon: svg('<circle cx="12" cy="12" r="10"/><path d="m5 5 14 14"/>') },
    success: { label: 'Success', icon: svg('<path d="m4 12 5 5L20 6"/>') },
};

let current = null;
let timer = null;

function close() {
    clearTimeout(timer);
    current?.remove();
    current = null;
}

export function toast(type, message, duration = TOAST_DURATION_MS) {
    close();

    const { label, icon } = TYPES[type] ?? TYPES.info;
    const el = document.createElement('div');
    el.className = `toast toast--${type}`;
    el.setAttribute('role', 'status');
    el.innerHTML = `${icon}<p class="toast__text"><strong>${label}:</strong> <span></span></p><button class="toast__close" aria-label="Close">&times;</button>`;
    el.querySelector('span').textContent = message;
    el.querySelector('button').onclick = close;

    document.body.append(el);
    current = el;
    timer = setTimeout(close, duration);
}