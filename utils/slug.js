const slugify = (name, fallback) => {
    const slug = String(name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    return slug || fallback;
};

const uniqueSlug = async (db, table, base, excludeId) => {
    let candidate = base;
    for (let n = 2; ; n++) {
        const query = db(table).where({ slug: candidate });
        if (excludeId) query.whereNot({ id: excludeId });
        if (!(await query.first())) return candidate;
        candidate = `${base}-${n}`;
    }
};

module.exports = { slugify, uniqueSlug };
