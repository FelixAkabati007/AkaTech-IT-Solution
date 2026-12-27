const { Pool } = require("pg");
const { drizzle } = require("drizzle-orm/node-postgres");
const { neon } = require("@neondatabase/serverless");
const { drizzle: drizzleNeon } = require("drizzle-orm/neon-http");
const schema = require("./schema.cjs");

const connectionString =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.DATABASE_URL_UNPOOLED;
const isServerless =
  process.env.VERCEL === "1" || process.env.USE_NEON_HTTP === "true";

let db;

if (connectionString) {
  if (isServerless) {
    const sql = neon(connectionString);
    db = drizzleNeon(sql, { schema });
  } else {
    const pool = new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false }, // Required for Neon
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 30000, // Handles Neon compute wakeups
    });
    db = drizzle(pool, { schema });
  }
} else {
  console.warn(
    "DATABASE_URL (or POSTGRES_URL) is not set. Database features will fail."
  );
}

module.exports = {
  db,
  hasDatabaseUrl: Boolean(connectionString),
  dbDriver: isServerless ? "neon-http" : "pg-pool",
};
