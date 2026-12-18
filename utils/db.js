const knex = require("knex");
const config = require("../knexfile");

const environment = process.env.NODE_ENV || "development";

if (!config[environment]) {
  console.warn(
    `System: no knex config for NODE_ENV="${environment}"; using "development".`,
  );
}

const dbConfig = config[environment] || config.development;

const db = knex(dbConfig);

module.exports = db;
