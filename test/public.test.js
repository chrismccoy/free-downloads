const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, startServer, Client } = require('./helpers');

test('repeated ?search= does not return 500', async () => {
    const server = await startServer(makeSandbox());
    try {
        const res = await new Client(server.url).get('/?search=a&search=b');
        assert.ok(res.status < 500, `got ${res.status}`);
    } finally {
        await server.stop();
    }
});

test('search treats LIKE wildcards literally', async () => {
    const server = await startServer(makeSandbox());
    try {
        const c = new Client(server.url);
        await c.login();
        await c.addItem('a_c');
        await c.addItem('abc');
        const res = await c.get('/search/a_c');
        assert.ok(res.text.includes('href="/item/a-c"'), 'exact match missing');
        assert.ok(!res.text.includes('href="/item/abc"'), 'wildcard matched abc');
    } finally {
        await server.stop();
    }
});

test('pagination clamps negative pages and encodes tags', async (t) => {
    const server = await startServer(makeSandbox(), { env: { ITEMS_PER_PAGE: '1' } });
    try {
        const c = new Client(server.url);
        await c.login();
        for (const name of ['Tagged One', 'Tagged Two']) {
            const id = await c.addItem(name);
            await c.upsert(id, { name, tags: 'c#' });
        }

        await t.test('negative page shows page 1', async () => {
            const res = await c.get('/page/-3');
            assert.ok(res.text.includes('aria-label="Page 1, current page"'));
        });

        await t.test('tag links are URL-encoded', async () => {
            const res = await c.get('/tag/c%23');
            assert.ok(res.text.includes('/tag/c%23/page/2'), 'pagination link not encoded');
            assert.ok(!res.text.includes('href="/tag/c#'), 'raw # in a tag link');
        });
    } finally {
        await server.stop();
    }
});
