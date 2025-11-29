const net = require('net');

const isInternalIp = (ip) => {
    if (net.isIPv4(ip)) {
        const [a, b] = ip.split('.').map(Number);
        return a === 0 || a === 10 || a === 127
            || (a === 100 && b >= 64 && b <= 127)
            || (a === 169 && b === 254)
            || (a === 172 && b >= 16 && b <= 31)
            || (a === 192 && b === 168);
    }
    const v6 = ip.toLowerCase();
    if (v6.startsWith('::ffff:')) {
        const mapped = v6.slice(7);
        return net.isIPv4(mapped) ? isInternalIp(mapped) : true;
    }
    return v6 === '::' || v6 === '::1' || /^f[cd]/.test(v6) || /^fe[89ab]/.test(v6);
};

const isAllowedScreenshotRequest = (rawUrl, ownOrigin) => {
    let url;
    try {
        url = new URL(rawUrl);
    } catch {
        return false;
    }
    if (url.protocol === 'data:' || url.protocol === 'blob:') return true;
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
    if (url.origin === ownOrigin) return true;

    const host = url.hostname.replace(/^\[|\]$/g, '').toLowerCase();
    if (host === 'localhost' || host.endsWith('.localhost')) return false;
    if (net.isIP(host)) return !isInternalIp(host);
    return true;
};

module.exports = { isAllowedScreenshotRequest };
