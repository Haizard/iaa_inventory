// Vercel service entrypoint. The Express app is compiled to dist/index.js by
// `npm run build`; this wrapper unwraps the TypeScript default export and also
// exposes it as `default` for builders that expect an ESM-style export.
const server = require('./dist/index.js');
const app = server.default || server;

module.exports = app;
module.exports.default = app;
