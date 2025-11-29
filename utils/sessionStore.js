const session = require('express-session');

const DEFAULT_TTL_MS = 24 * 60 * 60 * 1000;

class KnexSessionStore extends session.Store {
    constructor({ db, table = 'sessions', pruneIntervalMs = 15 * 60 * 1000 }) {
        super();
        this.db = db;
        this.table = table;
        this.timer = setInterval(() => this.prune().catch(() => {}), pruneIntervalMs);
        this.timer.unref();
    }

    expiresAt(sess) {
        const expires = sess && sess.cookie && sess.cookie.expires;
        return expires ? new Date(expires).getTime() : Date.now() + DEFAULT_TTL_MS;
    }

    get(sid, cb) {
        this.db(this.table).where({ sid }).andWhere('expires', '>', Date.now()).first()
            .then((row) => cb(null, row ? JSON.parse(row.sess) : null), cb);
    }

    set(sid, sess, cb = () => {}) {
        this.db(this.table)
            .insert({ sid, sess: JSON.stringify(sess), expires: this.expiresAt(sess) })
            .onConflict('sid')
            .merge()
            .then(() => cb(null), cb);
    }

    touch(sid, sess, cb = () => {}) {
        this.db(this.table).where({ sid }).update({ expires: this.expiresAt(sess) })
            .then(() => cb(null), cb);
    }

    destroy(sid, cb = () => {}) {
        this.db(this.table).where({ sid }).del().then(() => cb(null), cb);
    }

    prune() {
        return this.db(this.table).where('expires', '<=', Date.now()).del();
    }
}

module.exports = { KnexSessionStore };
