// Test process boundary only; this is not a production network sandbox.
import http from "node:http";
import https from "node:https";
import net from "node:net";
import dns from "node:dns";
import { syncBuiltinESMExports } from "node:module";

for (const name of Object.keys(process.env)) {
  if (name === "ANTHROPIC_API_KEY" || name.endsWith("_FEED_URL") ||
      ["HOST", "PORT", "REPORT_WINDOW_DAYS", "REQUEST_TIMEOUT_MS", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"].includes(name)) {
    delete process.env[name];
  }
}

function denyNetwork() {
  throw new Error("Offline tests: network access is disabled");
}
globalThis.fetch = async () => denyNetwork();
net.Socket.prototype.connect = denyNetwork;
dns.lookup = denyNetwork;
http.request = http.get = https.request = https.get = denyNetwork;
syncBuiltinESMExports();
