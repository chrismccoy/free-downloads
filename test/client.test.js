const fs = require('fs');
const vm = require('vm');
const path = require('path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { ROOT } = require('./helpers');

const SOURCE = fs.readFileSync(path.join(ROOT, 'public', 'js', 'admin.js'), 'utf8');

class ClassList {
    constructor() { this.set = new Set(); }
    add(...c) { c.forEach((x) => this.set.add(x)); }
    remove(...c) { c.forEach((x) => this.set.delete(x)); }
    contains(c) { return this.set.has(c); }
}

class FakeElement {
    constructor(log, tag = 'div') {
        this.tagName = tag;
        this.log = log;
        this.listeners = {};
        this.children = [];
        this.dataset = {};
        this.classList = new ClassList();
        this.textContent = '';
        this.className = '';
        this.files = [];
        this.disabled = false;
        this._html = '';
        log.elements.push(this);
    }
    get innerHTML() { return this._html; }
    set innerHTML(v) {
        this._html = v;
        this.log.html.push(v);
        if (v === '') this.children = [];
    }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    async fire(type, extra = {}) {
        const ev = { preventDefault() {}, target: this, currentTarget: this, ...extra };
        for (const fn of this.listeners[type] || []) await fn(ev);
    }
    appendChild(child) { this.children.push(child); return child; }
    querySelector() { return null; }
    closest() { return null; }
    click() {}
}

function run(byId, globals = {}) {
    const log = { html: [], elements: [] };
    const els = {};
    for (const [id, init] of Object.entries(byId)) {
        els[id] = new FakeElement(log);
        Object.assign(els[id].dataset, init.dataset || {});
    }
    const form = new FakeElement(log, 'form');
    let ready;
    const document = {
        addEventListener: (type, fn) => { if (type === 'DOMContentLoaded') ready = fn; },
        getElementById: (id) => els[id] || null,
        querySelector: (sel) => (sel.startsWith('form[') ? form : null),
        querySelectorAll: () => [],
        createElement: (tag) => new FakeElement(log, tag),
    };
    class DataTransfer {
        constructor() { this.list = []; this.items = { add: (f) => this.list.push(f) }; }
        get files() { return this.list.slice(); }
    }
    const context = vm.createContext({
        document,
        DataTransfer,
        FileReader: class {},
        window: { location: { reload() {} } },
        alert: () => {},
        console,
        ...globals,
    });
    vm.runInContext(SOURCE, context);
    ready();
    return { els, log };
}

const DROPZONE = { 'dz-images': {}, newImages: {}, 'preview-images': {} };

test('dropping images twice keeps both batches', async () => {
    const { els } = run(DROPZONE);
    await els['dz-images'].fire('drop', { dataTransfer: { files: [{ name: 'one.png' }] } });
    await els['dz-images'].fire('drop', { dataTransfer: { files: [{ name: 'two.png' }] } });
    assert.deepEqual(els.newImages.files.map((f) => f.name), ['one.png', 'two.png']);
});

test('file names are not inserted as HTML', async () => {
    const { els, log } = run(DROPZONE);
    const name = '<img src=x onerror=alert(1)>.png';
    await els['dz-images'].fire('drop', { dataTransfer: { files: [{ name }] } });
    assert.ok(!log.html.some((h) => h.includes('<img src=x')), 'file name written as HTML');
    assert.ok(log.elements.some((e) => e.textContent === name), 'file name not shown');
});

test('screenshot button handles a non-JSON reply', async () => {
    let sent;
    const fetch = async (url, init) => {
        sent = init;
        return {
            ok: true,
            status: 200,
            headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
            json: async () => { throw new SyntaxError("Unexpected token '<'"); },
        };
    };
    const { els } = run({
        'btn-screenshot': { dataset: { itemId: 'abc', csrfToken: 'tok' } },
        'error-container': {},
        'error-message': {},
    }, { fetch, Headers });
    await els['btn-screenshot'].fire('click');
    const shown = els['error-message'].textContent;
    assert.doesNotMatch(shown, /Unexpected token|JSON/);
    assert.match(shown, /session/i);
    assert.equal(new Headers(sent.headers).get('x-csrf-token'), 'tok');
});
