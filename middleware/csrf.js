const crypto = require('crypto');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const tokensMatch = (sent, expected) => {
    if (typeof sent !== 'string' || typeof expected !== 'string' || !expected) return false;
    const a = Buffer.from(sent);
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const csrfProtection = (req, res, next) => {
    if (!req.session.csrfToken) {
        req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    }
    res.locals.csrfToken = req.session.csrfToken;

    if (SAFE_METHODS.has(req.method)) return next();

    const sent = (req.body && req.body._csrf) || req.query._csrf || req.get('x-csrf-token');
    if (!tokensMatch(sent, req.session.csrfToken)) {
        return res.status(403).send('Invalid or missing CSRF token. Reload the page and try again.');
    }
    next();
};

module.exports = { csrfProtection };
