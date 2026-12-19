// Test-only launcher: adds Neon-like latency (280 ms) to every DB round trip.
import pg from "pg";
const DELAY = Number(process.env.FAKE_DB_LATENCY_MS ?? 280);
const orig = pg.Client.prototype.query as any;
let count = 0;
(pg.Client.prototype as any).query = function (...args: any[]) {
  count++;
  (globalThis as any).__dbQueryCount = count;
  const cb = typeof args[args.length - 1] === "function" ? args[args.length - 1] : null;
  if (cb) { setTimeout(() => orig.apply(this, args), DELAY); return undefined; }
  const cfg = args[0];
  if (cfg && typeof cfg === "object" && typeof cfg.submit === "function") return orig.apply(this, args);
  return new Promise((r) => setTimeout(r, DELAY)).then(() => orig.apply(this, args));
};
await import("./src/server.ts");
