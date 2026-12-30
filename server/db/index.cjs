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

const TRANSIENT_DB_CODES = new Set([
  "ETIMEDOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "EAI_AGAIN",
  "ENOTFOUND",
  "EPIPE",
  "UND_ERR_CONNECT_TIMEOUT",
  "UND_ERR_SOCKET",
  "57P01", // admin_shutdown
  "57P02", // crash_shutdown
  "57P03", // cannot_connect_now (Neon compute waking up)
  "08001", // sqlclient_unable_to_establish_sqlconnection
  "08003", // connection_does_not_exist
  "08006", // connection_failure
  "40001", // serialization_failure
  "40P01", // deadlock_detected
]);

const isTransientDbError = (error) => {
  if (!error) return false;
  const code = String(error.code || error.cause?.code || "").toUpperCase();
  if (TRANSIENT_DB_CODES.has(code)) return true;

  const status = Number(error.status || error.statusCode || error.cause?.status || 0);
  if ([408, 429, 502, 503, 504].includes(status)) return true;

  const message = `${error.message || ""} ${error.cause?.message || ""}`.toLowerCase();
  return /fetch failed|network|timeout|timed out|socket hang up|econnreset|econnrefused|enotfound|connection terminated|cannot connect now|endpoint.*disabled|compute.*start|502|503|504|temporarily unavailable/.test(
    message
  );
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const withDbRetry = async (
  operation,
  { maxRetries = 2, baseDelayMs = 180, shouldRetry = isTransientDbError } = {}
) => {
  let attempt = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= maxRetries || !shouldRetry(error)) {
        throw error;
      }
      const jitter = Math.floor(Math.random() * 60);
      const delay = baseDelayMs * Math.pow(2, attempt) + jitter;
      attempt += 1;
      await sleep(delay);
    }
  }
};

const createRetryingNeonSql = (rawSql) => {
  if (typeof rawSql !== "function") return rawSql;
  const wrapped = (...args) => withDbRetry(() => rawSql(...args));
  Object.assign(wrapped, rawSql);
  if (typeof rawSql.query === "function") {
    wrapped.query = (...args) => withDbRetry(() => rawSql.query(...args));
  }
  return wrapped;
};

const readConnectionString =
  process.env.DATABASE_READ_URL ||
  process.env.POSTGRES_READ_URL ||
  "";

const createDbClient = (connStr) => {
  if (!connStr) return null;
  if (isServerless) {
    const rawSql = neon(connStr);
    const sql = createRetryingNeonSql(rawSql);
    return drizzleNeon(sql, { schema });
  }
  const pool = new Pool({
    connectionString: connStr,
    ssl: { rejectUnauthorized: false }, // Required for Neon
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 30000, // Handles Neon compute wakeups
  });
  pool.on("error", (err) => {
    console.error("Neon/Postgres idle pool error:", err?.message || err);
  });
  return drizzle(pool, { schema });
};

let db;
let dbRead;

if (connectionString) {
  db = createDbClient(connectionString);
  dbRead = readConnectionString ? createDbClient(readConnectionString) : db;
} else {
  console.warn(
    "DATABASE_URL (or POSTGRES_URL) is not set. Database features will fail."
  );
}

module.exports = {
  db,
  dbRead: dbRead || db,
  hasDatabaseUrl: Boolean(connectionString),
  hasReadReplica: Boolean(readConnectionString),
  isPoolerConnection: Boolean(connectionString && /-pooler\./i.test(connectionString)),
  dbDriver: isServerless ? "neon-http" : "pg-pool",
  isTransientDbError,
  withDbRetry,
};
