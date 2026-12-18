const TABLES = ["categories", "items"];

exports.up = async function (knex) {
  for (const table of TABLES) {
    const rows = await knex(table)
      .select("rowid", "id", "slug")
      .orderBy("rowid");
    const taken = new Set(rows.map((r) => r.slug));
    const seen = new Set();
    for (const row of rows) {
      if (!seen.has(row.slug)) {
        seen.add(row.slug);
        continue;
      }
      let n = 2;
      while (taken.has(`${row.slug}-${n}`)) n++;
      const slug = `${row.slug}-${n}`;
      taken.add(slug);
      seen.add(slug);
      await knex(table).where({ id: row.id }).update({ slug });
    }
    await knex.schema.alterTable(table, (t) => {
      t.unique(["slug"], { indexName: `${table}_slug_unique` });
    });
  }
};

exports.down = async function (knex) {
  for (const table of TABLES) {
    await knex.schema.alterTable(table, (t) => {
      t.dropUnique(["slug"], `${table}_slug_unique`);
    });
  }
};
