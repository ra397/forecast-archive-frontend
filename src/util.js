export const hourlyUnixTimes = (start, n) => {
    const t0 = Date.parse(start.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00")) / 1000;
    return Array.from({ length: n }, (_, i) => t0 + i * 3600);
};