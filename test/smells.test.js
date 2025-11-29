const fs = require('fs');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSandbox } = require('./helpers');

const sandbox = makeSandbox();
process.chdir(sandbox);

const src = (rel) => fs.readFileSync(path.join(sandbox, rel), 'utf8');

test('credentials are compared with crypto.timingSafeEqual', () => {
    assert.match(src('services/authService.js'), /timingSafeEqual/);
});

test('public folder is mounted once', () => {
    assert.equal(src('server.js').match(/express\.static\(/g).length, 1);
});

test('admin controller has no unused marked import', () => {
    assert.doesNotMatch(src('controllers/adminController.js'), /require\('marked'\)/);
});

test('auth service does not load dotenv again', () => {
    assert.doesNotMatch(src('services/authService.js'), /dotenv/);
});

test('logoutUser rejects when the session cannot be destroyed', async () => {
    const { logoutUser } = require(path.join(sandbox, 'services', 'authService'));
    const session = { destroy: (cb) => cb(new Error('store down')) };
    await assert.rejects(logoutUser(session), /store down/);
});

test('cleanupUploadedFiles logs errors other than ENOENT', async (t) => {
    const { cleanupUploadedFiles } = require(path.join(sandbox, 'utils', 'fileUtils'));
    const logged = [];
    t.mock.method(console, 'error', (...args) => logged.push(args.join(' ')));
    const dir = fs.mkdtempSync(path.join(sandbox, 'not-a-file-'));
    await cleanupUploadedFiles({
        newImages: [{ path: dir }],
        productFile: [{ path: path.join(sandbox, 'missing.zip') }],
    });
    assert.equal(logged.length, 1, `expected one log line, got ${logged.length}`);
    assert.match(logged[0], /not-a-file-/);
});
