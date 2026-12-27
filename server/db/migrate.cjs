require("dotenv").config();
const { neon } = require("@neondatabase/serverless");
const { drizzle } = require("drizzle-orm/neon-http");
const { migrate } = require("drizzle-orm/neon-http/migrator");

const runMigrate = async () => {
  const migrationUrl =
    process.env.DATABASE_URL_UNPOOLED ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.POSTGRES_URL;
  if (!migrationUrl) {
    throw new Error("DATABASE_URL or DATABASE_URL_UNPOOLED is not defined");
  }

  const sql = neon(migrationUrl);
  const db = drizzle(sql);

  console.log("Running migrations...");

  await migrate(db, { migrationsFolder: "drizzle" });

  console.log("Migrations completed!");
  process.exit(0);
};

runMigrate().catch((err) => {
  console.error("Migration failed!", err);
  process.exit(1);
});
