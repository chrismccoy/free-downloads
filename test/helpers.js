const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');

const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64'
);


const ROOT = path.resolve(__dirname, '..');

const SKIP = new Set(['node_modules', '.git', 'db', '.env', 'test']);

function makeSandbox() {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fd-test-'));
    const uploads = path.join(ROOT, 'public', 'uploads');
    fs.cpSync(ROOT, dir, {
        recursive: true,
        filter: (src) => {
            const rel = path.relative(ROOT, src);
            if (rel === '') return true;
            if (SKIP.has(rel.split(path.sep)[0])) return false;
            return !(src === uploads || src.startsWith(uploads + path.sep));
        },
    });
    fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
    sandboxes.push(dir);
    return dir;
}

const sandboxes = [];
process.on('exit', () => {
    for (const dir of sandboxes) fs.rmSync(dir, { recursive: true, force: true });
});

function freePort() {
    return new Promise((resolve, reject) => {
        const srv = net.createServer();
        srv.listen(0, '127.0.0.1', () => {
            const { port } = srv.address();
            srv.close(() => resolve(port));
        });
        srv.on('error', reject);
    });
}

function childEnv(vars) {
    const env = { PATH: process.env.PATH, HOME: process.env.HOME };
    for (const [k, v] of Object.entries(vars)) {
        if (v !== undefined) env[k] = String(v);
    }
    return env;
}

const DEFAULT_ENV = {
    NODE_ENV: 'development',
    ADMIN_USER: 'admin',
    ADMIN_PASSWORD: 'test-password',
    SESSION_SECRET: 'test-secret',
};

async function startServer(sandbox, options = {}) {
    const port = await freePort();
    const env = childEnv({ ...DEFAULT_ENV, PORT: port, ...(options.env || {}) });
    const proc = spawn(process.execPath, [path.join(sandbox, 'server.js')], {
        cwd: options.cwd || sandbox,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
    });
    let out = '';
    proc.stdout.on('data', (d) => { out += d; });
    proc.stderr.on('data', (d) => { out += d; });

    const server = {
        port,
        url: `http://127.0.0.1:${port}`,
        proc,
        output: () => out,
        exited: false,
        code: null,
        stop: () => new Promise((resolve) => {
            if (proc.exitCode !== null || proc.signalCode !== null) return resolve();
            proc.once('exit', () => resolve());
            proc.kill('SIGTERM');
        }),
    };

    await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            proc.kill('SIGKILL');
            reject(new Error(`server did not start:\n${out}`));
        }, options.timeoutMs || 20000);
        proc.stdout.on('data', () => {
            if (out.includes('Public Site:')) {
                clearTimeout(timer);
                resolve();
            }
        });
        proc.once('exit', (code) => {
            clearTimeout(timer);
            server.exited = true;
            server.code = code;
            resolve();
        });
    });
    proc.on('exit', (code) => { server.exited = true; server.code = code; });
    return server;
}

class Client {
    constructor(baseUrl) {
        this.baseUrl = baseUrl;
        this.cookies = new Map();
        this.csrf = null;
    }

    async request(method, url, options = {}) {
        const headers = { ...(options.headers || {}) };
        if (this.cookies.size) {
            headers.Cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ');
        }
        let body;
        if (options.body instanceof FormData) {
            body = options.body;
        } else if (options.body) {
            const params = new URLSearchParams();
            for (const [k, v] of Object.entries(options.body)) {
                for (const one of [].concat(v)) params.append(k, one);
            }
            body = params.toString();
            headers['Content-Type'] = 'application/x-www-form-urlencoded';
        }
        if (method !== 'GET' && options.csrf !== false && this.csrf) {
            headers['X-CSRF-Token'] = this.csrf;
        }
        const res = await fetch(this.baseUrl + url, { method, headers, body, redirect: 'manual' });
        for (const c of res.headers.getSetCookie()) {
            const [pair] = c.split(';');
            const i = pair.indexOf('=');
            this.cookies.set(pair.slice(0, i), pair.slice(i + 1));
        }
        const text = await res.text();
        const m = text.match(/name="_csrf"\s+value="([^"]+)"/) || text.match(/data-csrf-token="([^"]+)"/);
        if (m) this.csrf = m[1];
        return { status: res.status, headers: res.headers, text, location: res.headers.get('location') };
    }

    get(url) {
        return this.request('GET', url);
    }

    post(url, body, options = {}) {
        return this.request('POST', url, { ...options, body });
    }

    async login(username = 'admin', password = 'test-password') {
        await this.get('/admin/login');
        const res = await this.post('/admin/login', { username, password });
        if (res.location) await this.get(res.location);
        return res;
    }

    async addItem(name) {
        await this.get('/admin/dashboard');
        const res = await this.post('/admin/items/add', { name });
        const m = res.location && res.location.match(/\/admin\/item\/([^/]+)\/manage/);
        if (!m) throw new Error(`addItem failed: ${res.status} ${res.location}`);
        return m[1];
    }

    async upsert(id, fields, files = []) {
        const fd = new FormData();
        for (const [k, v] of Object.entries(fields)) {
            for (const one of [].concat(v)) fd.append(k, one);
        }
        for (const f of files) {
            fd.append(f.field, new Blob([f.data], { type: f.type }), f.name);
        }
        return this.post(`/admin/item/${id}/upsert`, fd);
    }
}

async function queryDb(sandbox, fn) {
    const knex = require(path.join(ROOT, 'node_modules', 'knex'));
    const k = knex({
        client: 'sqlite3',
        connection: { filename: path.join(sandbox, 'db', 'database.sqlite') },
        useNullAsDefault: true,
    });
    try {
        return await fn(k);
    } finally {
        await k.destroy();
    }
}

function runNode(args, options) {
    return new Promise((resolve) => {
        const proc = spawn(process.execPath, args, {
            cwd: options.cwd,
            env: childEnv({ NODE_ENV: 'development', ...(options.env || {}) }),
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        let out = '';
        proc.stdout.on('data', (d) => { out += d; });
        proc.stderr.on('data', (d) => { out += d; });
        const timer = setTimeout(() => proc.kill('SIGKILL'), options.timeoutMs || 30000);
        proc.on('exit', (code) => {
            clearTimeout(timer);
            resolve({ code, output: out });
        });
    });
}

async function migrateDb(sandbox) {
    fs.mkdirSync(path.join(sandbox, 'db'), { recursive: true });
    const res = await runNode(
        ['-e', "const db=require('./utils/db');db.migrate.latest().then(()=>db.destroy())"],
        { cwd: sandbox }
    );
    if (res.code !== 0) throw new Error(`migrate failed:\n${res.output}`);
}

module.exports = { PNG, ROOT, makeSandbox, startServer, Client, queryDb, migrateDb, runNode, freePort };
