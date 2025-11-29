const MAX_FAILURES = 10;
const WINDOW_MS = 15 * 60 * 1000;

const attempts = new Map();

const current = (ip) => {
    const entry = attempts.get(ip);
    if (entry && entry.resetAt <= Date.now()) {
        attempts.delete(ip);
        return undefined;
    }
    return entry;
};

const isBlocked = (ip) => {
    const entry = current(ip);
    return !!entry && entry.count >= MAX_FAILURES;
};

const recordFailure = (ip) => {
    const entry = current(ip) || { count: 0, resetAt: Date.now() + WINDOW_MS };
    entry.count++;
    attempts.set(ip, entry);
};

const reset = (ip) => {
    attempts.delete(ip);
};

module.exports = { isBlocked, recordFailure, reset };
