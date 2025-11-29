const fs = require('fs');
const os = require('os');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox, startServer, queryDb, migrateDb, runNode } = require('./helpers');

test('JSON migration rolls back and exits 1 on failure', async () => {
    const sandbox = makeSandbox();
    await migrateDb(sandbox);
    await queryDb(sandbox, (k) => k('categories').insert({ id: 'keep', name: 'Keep', slug: 'keep' }));
    fs.writeFileSync(path.join(sandbox, 'db', 'database.json'), JSON.stringify({
        categories: [{ id: 'new', name: 'New', slug: 'new' }],
        items: [
            { id: 'dup', name: 'A', slug: 'a' },
            { id: 'dup', name: 'B', slug: 'b' },
        ],
    }));
    const res = await runNode(['utils/migrateJsonToSqlite.js'], { cwd: sandbox });
    assert.equal(res.code, 1, res.output);
    const rows = await queryDb(sandbox, (k) => k('categories').select('id'));
    assert.deepEqual(rows.map((r) => r.id), ['keep']);
});

test('server uses the project database when started from another folder', async () => {
    const sandbox = makeSandbox();
    const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-cwd-'));
    const server = await startServer(sandbox, { cwd: elsewhere });
    try {
        assert.equal(server.exited, false, server.output());
        assert.ok(fs.existsSync(path.join(sandbox, 'db', 'database.sqlite')));
        assert.ok(!fs.existsSync(path.join(elsewhere, 'db', 'database.sqlite')));
    } finally {
        await server.stop();
        fs.rmSync(elsewhere, { recursive: true, force: true });
    }
});

test('server starts with an unknown NODE_ENV', async () => {
    const server = await startServer(makeSandbox(), { env: { NODE_ENV: 'staging' } });
    try {
        assert.equal(server.exited, false, server.output());
    } finally {
        await server.stop();
    }
});

test('backfill gives the newest date to the last inserted item', async () => {
    const sandbox = makeSandbox();
    await migrateDb(sandbox);
    await queryDb(sandbox, async (k) => {
        for (const id of ['c', 'b', 'a']) {
            await k('items').insert({ id, name: id, slug: id, tags: '[]', images: '[]' });
        }
        await k.raw('CREATE INDEX items_id_name ON items (id, name)');
    });
    const res = await runNode(['scripts/backfill_dates.js'], { cwd: sandbox });
    assert.equal(res.code, 0, res.output);
    const rows = await queryDb(sandbox, (k) => k('items').select('id', 'created_at'));
    const newest = rows.reduce((m, r) => (Number(r.created_at) > Number(m.created_at) ? r : m));
    assert.equal(newest.id, 'a');
});

test('initializeDatabase rejects on failure', async () => {
    const sandbox = makeSandbox();
    fs.writeFileSync(path.join(sandbox, 'db'), 'not a folder');
    const res = await runNode([
        '-e',
        "require('./utils/dbInitializer').initializeDatabase()" +
            ".then(() => console.log('RESOLVED'), () => console.log('REJECTED'))" +
            '.then(() => process.exit(0))',
    ], { cwd: sandbox });
    assert.match(res.output, /REJECTED/);
});
