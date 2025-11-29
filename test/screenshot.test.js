const path = require('path');
const Module = require('module');
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, migrateDb, queryDb } = require('./helpers');

function fakePuppeteer() {
    const calls = { launch: null, gotoUrl: null, interception: false, onRequest: null };
    const page = {
        setViewport: async () => {},
        setRequestInterception: async (on) => { calls.interception = on; },
        on: (event, fn) => { if (event === 'request') calls.onRequest = fn; },
        goto: async (url) => { calls.gotoUrl = url; },
        screenshot: async () => {},
    };
    const browser = { newPage: async () => page, close: async () => {} };
    const fake = { launch: async (opts) => { calls.launch = opts || {}; return browser; } };
    return { module: fake, calls };
}

async function setup() {
    const sandbox = makeSandbox();
    await migrateDb(sandbox);
    await queryDb(sandbox, (k) => k('items').insert({
        id: 'shot-1', name: 'Shot', slug: 'shot', tags: '[]', images: '[]',
        filePath: '/uploads/files/x.html',
    }));
    process.chdir(sandbox);
    const { module: fake, calls } = fakePuppeteer();
    const resolved = require.resolve('puppeteer', { paths: [path.join(sandbox, 'services')] });
    const mod = new Module(resolved);
    mod.exports = fake;
    mod.loaded = true;
    require.cache[resolved] = mod;
    const service = require(path.join(sandbox, 'services', 'itemService'));
    const db = require(path.join(sandbox, 'utils', 'db'));
    return { service, id: 'shot-1', calls, close: () => db.destroy() };
}

test('screenshot uses the server default port when PORT is unset', async () => {
    const { service, id, calls, close } = await setup();
    try {
        delete process.env.PORT;
        await service.generateScreenshot(id);
        assert.match(calls.gotoUrl, /^http:\/\/127\.0\.0\.1:3000\//);
    } finally {
        await close();
    }
});

test('screenshot browser is sandboxed and blocks private-network requests', async () => {
    const { service, id, calls, close } = await setup();
    try {
        process.env.PORT = '4567';
        await service.generateScreenshot(id);
        const args = calls.launch.args || [];
        assert.ok(!args.includes('--no-sandbox'), 'launched with --no-sandbox');
        assert.equal(calls.interception, true, 'request interception is off');

        const decide = (url) => {
            let result = null;
            calls.onRequest({
                url: () => url,
                continue: () => { result = 'continue'; },
                abort: () => { result = 'abort'; },
            });
            return result;
        };
        assert.equal(decide('http://127.0.0.1:4567/uploads/files/x.html'), 'continue');
        assert.equal(decide('https://cdn.example.com/app.css'), 'continue');
        assert.equal(decide('http://169.254.169.254/latest/meta-data/'), 'abort');
        assert.equal(decide('http://127.0.0.1:6379/'), 'abort');
        assert.equal(decide('http://localhost:8080/'), 'abort');
        assert.equal(decide('http://10.0.0.5/'), 'abort');
        assert.equal(decide('http://[::1]:9000/'), 'abort');
        assert.equal(decide('file:///etc/passwd'), 'abort');
    } finally {
        delete process.env.PORT;
        await close();
    }
});
