require('dotenv').config();

const path = require('path');
const express = require('express');
const session = require('express-session');
const { initializeDatabase } = require('./utils/dbInitializer');
const { getPort, getTrustProxy, getAdminAllowedIps } = require('./utils/config');
const { adminAllowList, guardPaths } = require('./middleware/adminAllowList');
const { KnexSessionStore } = require('./utils/sessionStore');
const db = require('./utils/db');

const publicRoutes = require('./routes/public');
const adminRoutes = require('./routes/admin');
const locals = require("./middleware/locals");

const isDevelopment = process.env.NODE_ENV === 'development';

if (!process.env.SESSION_SECRET && !isDevelopment) {
    console.error('SYSTEM FAILURE: SESSION_SECRET must be set when NODE_ENV is not "development".');
    process.exit(1);
}

let trustProxy;
let adminAllowedIps;
try {
    trustProxy = getTrustProxy();
    adminAllowedIps = getAdminAllowedIps();
} catch (error) {
    console.error(`SYSTEM FAILURE: ${error.message}`);
    process.exit(1);
}

if (adminAllowedIps.length && (trustProxy === false || (typeof trustProxy === 'number' && trustProxy <= 0))) {
    console.error('SYSTEM FAILURE: ADMIN_ALLOWED_IPS needs TRUST_PROXY set as well, or every request looks like it came from the proxy. Use TRUST_PROXY=1 behind one reverse proxy, and make sure that proxy overwrites X-Forwarded-For rather than passing the client\'s own value through.');
    process.exit(1);
}

const app = express();
app.set('trust proxy', trustProxy);
const PORT = getPort();
const uploadsDir = path.join(__dirname, 'public', 'uploads');

app.locals.isDevelopment = isDevelopment;

app.use(locals);

const refuseAdmin = (req, res) => {
    const requested = req.originalUrl.split('?')[0];
    if (req.method === 'POST' && /^\/admin\/items\/generate-screenshot\//i.test(requested)) {
        return res.json({ error: 'Forbidden' });
    }
    return res.render('admin/forbidden');
};

const adminGuard = adminAllowList(adminAllowedIps, { refuse: refuseAdmin });

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use('/admin', adminGuard);

app.use(guardPaths(['/js/admin.js'], adminGuard));

app.use(express.static(path.join(__dirname, 'public'), {
    setHeaders: (res, filePath) => {
        if (filePath.startsWith(uploadsDir + path.sep)) {
            res.setHeader('Content-Security-Policy', 'sandbox allow-scripts allow-popups allow-forms allow-modals');
            res.setHeader('X-Content-Type-Options', 'nosniff');
        }
    },
}));

app.use(express.urlencoded({ extended: true }));

app.use(session({
    secret: process.env.SESSION_SECRET || 'dev_secret_key',
    store: new KnexSessionStore({ db }),
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: 'auto',
        maxAge: 24 * 60 * 60 * 1000,
    },
}));

app.use('/', publicRoutes);

app.use('/admin', adminRoutes);

app.use((req, res) => res.status(404).render('public/404'));

(async () => {
    try {
        await initializeDatabase();

        app.listen(PORT, () => {
            console.log('\n-----------------------------------------------------');
            console.log(`Public Site: http://localhost:${PORT}`);
            console.log(`Admin Panel: http://localhost:${PORT}/admin/login`);
            console.log(`Environment: ${process.env.NODE_ENV || 'production'}`);
            console.log('-----------------------------------------------------\n');
        });
    } catch (error) {
        console.error('SYSTEM FAILURE:', error);
        process.exit(1);
    }
})();
