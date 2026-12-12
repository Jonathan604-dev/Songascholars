// Phase 2 & Phase 9: HTTP + Socket.IO server entrypoint with graceful shutdown.
import http from "node:http";
import { loadEnv } from "./config/env.js";
import { createApp } from "./app.js";
import { attachSocketServer } from "./sockets/index.js";

const env = loadEnv();
const app = createApp();
const server = http.createServer(app);

attachSocketServer(server);

server.listen(env.PORT, () => {
  console.log(`[songa-api] listening on port ${env.PORT} (${env.NODE_ENV})`);
});
