// Vercel serverless entrypoint — delegates to the compiled Express app.
// TypeScript compiles `export default app` to `exports.default`, so unwrap it.
const server = require('../server/dist/index.js');
const app = server.default || server;

module.exports = app;
module.exports.default = app;
