const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { PNG, makeSandbox, startServer, Client, queryDb } = require('./helpers');

const MISSING_ID = '00000000-0000-4000-8000-000000000000';

let sandbox;
let server;
let c;

test.before(async () => {
    sandbox = makeSandbox();
    server = await startServer(sandbox);
    c = new Client(server.url);
    await c.login();
});

test.after(async () => {
    await server.stop();
});

const uploads = (sub) => fs.readdirSync(path.join(sandbox, 'public', 'uploads', sub)).sort();

const getItem = async (id) => {
    const row = await queryDb(sandbox, (k) => k('items').where({ id }).first());
    return row && { ...row, images: JSON.parse(row.images), tags: JSON.parse(row.tags) };
};

test('upload error on a missing item returns 404 and the server survives', async () => {
    let res;
    try {
        res = await c.upsert(MISSING_ID, { name: 'x' }, [
            { field: 'bogus', name: 'a.png', type: 'image/png', data: PNG },
        ]);
    } catch (err) {
        assert.fail(`request failed: ${err.message}`);
    }
    assert.equal(res.status, 404);
    assert.equal(server.exited, false, 'server crashed');
    assert.equal((await c.get('/')).status, 200);
});

test('uploads for a missing item are not left on disk', async () => {
    const before = uploads('files');
    const res = await c.upsert(MISSING_ID, { name: 'x' }, [
        { field: 'productFile', name: 'a.zip', type: 'application/zip', data: 'zip' },
    ]);
    assert.equal(res.status, 404);
    assert.deepEqual(uploads('files'), before);
});

test('a rejected save keeps existing images on disk', async () => {
    const id = await c.addItem('Keep Images');
    await c.upsert(id, { name: 'Keep Images' }, [
        { field: 'newImages', name: 'a.png', type: 'image/png', data: PNG },
    ]);
    const item = await getItem(id);
    assert.equal(item.images.length, 1);
    const file = path.join(sandbox, 'public', item.images[0]);

    await c.upsert(id, { name: '' });
    assert.ok(fs.existsSync(file), 'image deleted by a failed save');
    assert.deepEqual((await getItem(id)).images, item.images);
});

test('existingImages only keeps images the item already has', async () => {
    const a = await c.addItem('Owner A');
    await c.upsert(a, { name: 'Owner A' }, [
        { field: 'newImages', name: 'a.png', type: 'image/png', data: PNG },
    ]);
    const stolen = (await getItem(a)).images[0];
    const b = await c.addItem('Thief B');
    await c.upsert(b, { name: 'Thief B', existingImages: [stolen] });
    assert.deepEqual((await getItem(b)).images, []);
});

test('deleting a category sets its items to no category', async () => {
    await c.get('/admin/categories');
    await c.post('/admin/categories/add', { name: 'Doomed' });
    const cat = await queryDb(sandbox, (k) => k('categories').where({ name: 'Doomed' }).first());
    const id = await c.addItem('In Doomed');
    await c.upsert(id, { name: 'In Doomed', categoryId: cat.id });
    assert.equal((await getItem(id)).categoryId, cat.id);

    await c.get('/admin/categories');
    await c.post(`/admin/categories/delete/${cat.id}`, {});
    assert.equal((await getItem(id)).categoryId, null);
});

test('slugs are unique and well-formed', async () => {
    const one = await c.addItem('Same Name');
    const two = await c.addItem('same name');
    const odd = await c.addItem('!!!');
    const s1 = (await getItem(one)).slug;
    const s2 = (await getItem(two)).slug;
    const s3 = (await getItem(odd)).slug;
    assert.notEqual(s1, s2);
    assert.match(s3, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    for (const [slug, name] of [[s1, 'Same Name'], [s2, 'same name']]) {
        const page = await c.get(`/item/${slug}`);
        assert.equal(page.status, 200);
        assert.ok(page.text.includes(name), `${slug} shows the wrong item`);
    }

    await c.get('/admin/categories');
    await c.post('/admin/categories/add', { name: 'Twin' });
    await c.post('/admin/categories/add', { name: 'twin' });
    const cats = await queryDb(sandbox, (k) => k('categories').whereIn('name', ['Twin', 'twin']));
    assert.equal(new Set(cats.map((r) => r.slug)).size, 2);
});

test('category update without a name is rejected cleanly', async () => {
    await c.get('/admin/categories');
    await c.post('/admin/categories/add', { name: 'Stable' });
    const cat = await queryDb(sandbox, (k) => k('categories').where({ name: 'Stable' }).first());
    await c.get(`/admin/categories/edit/${cat.id}`);
    const res = await c.post(`/admin/categories/edit/${cat.id}`, { name: '', icon: '' });
    assert.ok(res.status < 500, `got ${res.status}`);
    const after = await queryDb(sandbox, (k) => k('categories').where({ id: cat.id }).first());
    assert.equal(after.name, 'Stable');
    assert.equal(after.icon, cat.icon);
});
