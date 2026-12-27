// Vercel Serverless Function Entry Point
// Uses createRequire because root package.json sets "type": "module"
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const app = require("../server/server.cjs");

export default app;
