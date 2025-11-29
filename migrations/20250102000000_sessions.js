exports.up = function (knex) {
  return knex.schema.createTable('sessions', (table) => {
    table.string('sid').primary();
    table.text('sess').notNullable();
    table.bigInteger('expires').notNullable().index();
  });
};

exports.down = function (knex) {
  return knex.schema.dropTableIfExists('sessions');
};
