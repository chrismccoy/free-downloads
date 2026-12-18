const path = require("path");

const sqliteConfig = () => ({
  client: "sqlite3",
  connection: {
    filename: path.join(__dirname, "db", "database.sqlite"),
  },
  useNullAsDefault: true,
  pool: {
    afterCreate: (conn, done) => conn.run("PRAGMA foreign_keys = ON", done),
  },
  migrations: {
    directory: path.join(__dirname, "migrations"),
  },
});

module.exports = {
  development: sqliteConfig(),
  production: sqliteConfig(),
};
