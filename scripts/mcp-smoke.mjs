// Starts the built MCP server over stdio, lists tools, and checks one trap cart.
// Usage: node scripts/mcp-smoke.mjs
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const fx = JSON.parse(readFileSync(new URL("../test/fixtures/ucp-subscription-by-default.json", import.meta.url), "utf8"));
const child = spawn(process.execPath, [new URL("../dist/mcp.js", import.meta.url).pathname], { stdio: ["pipe", "pipe", "inherit"] });

let buf = "";
const waiting = new Map();
child.stdout.on("data", (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const line = buf.slice(0, i);
    buf = buf.slice(i + 1);
    if (!line.trim()) continue;
    const msg = JSON.parse(line);
    waiting.get(msg.id)?.(msg);
  }
});
let next = 1;
const rpc = (method, params) => new Promise((resolve) => {
  const id = next++;
  waiting.set(id, resolve);
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
});

const init = await rpc("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "smoke", version: "0" } });
console.log("server:", init.result?.serverInfo, "protocol:", init.result?.protocolVersion ?? init.error);
child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
const tools = await rpc("tools/list", {});
console.log("tools:", tools.result?.tools?.map((t) => t.name) ?? tools.error);
const res = await rpc("tools/call", { name: "check_checkout", arguments: { format: fx.format, checkout: fx.checkout, merchant: fx.merchant, mandate: fx.mandate } });
const v = res.result?.structuredContent;
console.log("decision:", v?.decision, "rules:", v?.findings?.map((f) => f.rule));
console.log(v?.summary ?? JSON.stringify(res));
child.kill();
