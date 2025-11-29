const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, startServer, Client } = require('./helpers');

test('login is refused when ADMIN_USER and ADMIN_PASSWORD are unset', async () => {
    const server = await startServer(makeSandbox(), {
        env: { ADMIN_USER: undefined, ADMIN_PASSWORD: undefined },
    });
    try {
        const c = new Client(server.url);
        await c.get('/admin/login');
        const res = await c.post('/admin/login', {});
        assert.notEqual(res.location, '/admin/dashboard');
        const dash = await c.get('/admin/dashboard');
        assert.equal(dash.status, 302);
        assert.equal(dash.location, '/admin/login');
    } finally {
        await server.stop();
    }
});

test('login issues a new session ID', async () => {
    const server = await startServer(makeSandbox());
    try {
        const c = new Client(server.url);
        await c.get('/admin/login');
        const before = c.cookies.get('connect.sid');
        assert.ok(before, 'login page should set a session cookie');
        const res = await c.post('/admin/login', { username: 'admin', password: 'test-password' });
        assert.equal(res.location, '/admin/dashboard');
        assert.notEqual(c.cookies.get('connect.sid'), before);
    } finally {
        await server.stop();
    }
});

test('server refuses to start in production without SESSION_SECRET', async () => {
    const server = await startServer(makeSandbox(), {
        env: { NODE_ENV: 'production', SESSION_SECRET: undefined },
    });
    try {
        assert.equal(server.exited, true, 'server should exit');
        assert.notEqual(server.code, 0);
        assert.match(server.output(), /SESSION_SECRET/);
    } finally {
        await server.stop();
    }
});

test('failed logins are rate limited', async () => {
    const server = await startServer(makeSandbox());
    try {
        const c = new Client(server.url);
        await c.get('/admin/login');
        let last;
        for (let i = 0; i < 11; i++) {
            last = await c.post('/admin/login', { username: 'admin', password: `wrong-${i}` });
        }
        assert.equal(last.status, 429);
    } finally {
        await server.stop();
    }
});

test('logout requires POST', async () => {
    const server = await startServer(makeSandbox());
    try {
        const c = new Client(server.url);
        await c.login();
        await c.get('/admin/logout');
        const still = await c.get('/admin/dashboard');
        assert.equal(still.status, 200, 'GET /admin/logout must not log out');

        await c.post('/admin/logout', {});
        const after = await c.get('/admin/dashboard');
        assert.equal(after.status, 302);
    } finally {
        await server.stop();
    }
});
