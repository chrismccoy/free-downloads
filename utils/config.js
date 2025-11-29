const { parseAllowedIps } = require('../lib/ipRange');

const DEFAULT_PORT = 3000;

const getPort = () => process.env.PORT || DEFAULT_PORT;

const getTrustProxy = (env = process.env) => {
    const value = (env.TRUST_PROXY ?? '').trim();
    if (value === '') return false;
    const word = value.toLowerCase();
    if (word === 'true') return true;
    if (word === 'false') return false;
    return /^[+-]?\d+$/.test(value) ? Number(value) : value;
};

const getAdminAllowedIps = (env = process.env) => parseAllowedIps(env.ADMIN_ALLOWED_IPS);

module.exports = { DEFAULT_PORT, getPort, getTrustProxy, getAdminAllowedIps };
