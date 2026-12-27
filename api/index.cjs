// Vercel Serverless Function Entry Point (CommonJS so @vercel/node traces server/** statically)
const app = require("../server/server.cjs");

module.exports = app;
