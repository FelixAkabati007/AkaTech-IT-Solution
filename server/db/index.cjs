const { Pool } = require("pg");
const { drizzle } = require("drizzle-orm/node-postgres");
const { neon } = require("@neondatabase/serverless");
const { drizzle: drizzleNeon } = require("drizzle-orm/neon-http");
const schema = require("./schema.cjs");

const connectionString = process.env.DATABASE_URL;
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
  console.warn("DATABASE_URL is not set. Database features will fail.");
}

module.exports = { db };
