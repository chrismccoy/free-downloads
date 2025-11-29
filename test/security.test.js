const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, startServer, Client, queryDb } = require('./helpers');


test('item Markdown is sanitized', async () => {
    const sandbox = makeSandbox();
    const server = await startServer(sandbox);
    try {
        const c = new Client(server.url);
        await c.login();
        const id = await c.addItem('XSS Test');
        await c.upsert(id, {
            name: 'XSS Test',
            content: '<script>alert(1)</script>\n\n<img src="x" onerror="alert(2)">\n\n**bold**',
        });
        const page = await c.get('/item/xss-test');
        assert.equal(page.status, 200);
        assert.ok(!page.text.includes('<script>alert(1)</script>'), 'script tag survived');
        assert.doesNotMatch(page.text, /<img[^>]*onerror/i);
        assert.ok(page.text.includes('<strong>bold</strong>'), 'normal Markdown should render');
    } finally {
        await server.stop();
    }
});

test('image uploads reject non-image files', async () => {
    const sandbox = makeSandbox();
    const server = await startServer(sandbox);
    try {
        const c = new Client(server.url);
        await c.login();
        const id = await c.addItem('Upload Test');
        await c.upsert(id, { name: 'Upload Test' }, [
            { field: 'newImages', name: 'evil.html', type: 'text/html', data: '<script>1</script>' },
        ]);
        const imagesDir = path.join(sandbox, 'public', 'uploads', 'images');
        const html = fs.readdirSync(imagesDir).filter((f) => f.endsWith('.html'));
        assert.deepEqual(html, [], 'HTML file was stored as an image');
        const item = await queryDb(sandbox, (k) => k('items').where({ id }).first());
        assert.deepEqual(JSON.parse(item.images), []);
    } finally {
        await server.stop();
    }
});

test('uploaded HTML is served with a CSP sandbox', async () => {
    const sandbox = makeSandbox();
    const server = await startServer(sandbox);
    try {
        const c = new Client(server.url);
        await c.login();
        const id = await c.addItem('Preview Test');
        await c.upsert(id, { name: 'Preview Test' }, [
            { field: 'productFile', name: 'page.html', type: 'text/html', data: '<h1>Hi</h1>' },
        ]);
        const item = await queryDb(sandbox, (k) => k('items').where({ id }).first());
        assert.ok(item.filePath, 'product file should be saved');

        for (const url of ['/item/preview-test/preview', item.filePath]) {
            const res = await c.get(url);
            assert.equal(res.status, 200, url);
            assert.match(res.headers.get('content-security-policy') || '', /\bsandbox\b/, url);
        }
    } finally {
        await server.stop();
    }
});

test('admin POSTs without a CSRF token are rejected', async () => {
    const sandbox = makeSandbox();
    const server = await startServer(sandbox);
    try {
        const raw = await fetch(`${server.url}/admin/login`);
        const cookie = raw.headers.getSetCookie().join('\n');
        assert.match(cookie, /SameSite=Lax/i);

        const c = new Client(server.url);
        await c.login();
        await c.get('/admin/categories');
        const res = await c.post('/admin/categories/add', { name: 'Forged' }, { csrf: false });
        assert.equal(res.status, 403);
        const rows = await queryDb(sandbox, (k) => k('categories').where({ name: 'Forged' }));
        assert.equal(rows.length, 0);
    } finally {
        await server.stop();
    }
});

test('sessions are not created for visitors and persist across restarts', async () => {
    const sandbox = makeSandbox();
    let server = await startServer(sandbox);
    try {
        const visitor = await fetch(`${server.url}/`);
        assert.deepEqual(visitor.headers.getSetCookie(), [], 'public page set a cookie');

        const c = new Client(server.url);
        await c.login();
        assert.equal((await c.get('/admin/dashboard')).status, 200);

        await server.stop();
        server = await startServer(sandbox);
        c.baseUrl = server.url;
        assert.equal((await c.get('/admin/dashboard')).status, 200, 'session lost on restart');
    } finally {
        await server.stop();
    }
});
