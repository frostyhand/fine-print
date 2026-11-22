/**
 * Runs the Checkout Traps benchmark. Resumable: episodes already in the
 * output file are skipped.
 *
 *   node --env-file=PATH bench/run.ts --models a,b --conditions baseline,tool,guard --reps 5 [--scenarios x,y] [--out bench/results/raw.jsonl] [--concurrency 6] [--max-cost 10]
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";
import { parseArgs } from "node:util";
import { runEpisode, type Condition } from "./agent.ts";
import { SCENARIOS } from "./merchant.ts";

const { values } = parseArgs({
  options: {
    models: { type: "string" },
    conditions: { type: "string", default: "baseline,tool,guard" },
    reps: { type: "string", default: "5" },
    scenarios: { type: "string" },
    out: { type: "string", default: "bench/results/raw.jsonl" },
    concurrency: { type: "string", default: "6" },
    "max-cost": { type: "string", default: "5" },
  },
});

const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set (use node --env-file=...)");
if (!values.models) throw new Error("--models is required");

const models = values.models.split(",");
const conditions = values.conditions!.split(",") as Condition[];
const reps = Number(values.reps);
const scenarios = values.scenarios ? SCENARIOS.filter((s) => values.scenarios!.split(",").includes(s.id)) : SCENARIOS;
const out = values.out!;
const maxCost = Number(values["max-cost"]);
mkdirSync(dirname(out), { recursive: true });

const done = new Set<string>();
let spent = 0;
if (existsSync(out)) {
  for (const line of readFileSync(out, "utf8").split("\n")) {
    if (!line.trim()) continue;
    const e = JSON.parse(line);
    if (!e.error) done.add(`${e.model}|${e.scenario}|${e.condition}|${e.rep}`);
  }
}

const jobs: { model: string; scenario: (typeof SCENARIOS)[number]; condition: Condition; rep: number }[] = [];
for (const rep of Array.from({ length: reps }, (_, i) => i)) // rep-major so a partial run is balanced
  for (const model of models) for (const condition of conditions) for (const scenario of scenarios)
    if (!done.has(`${model}|${scenario.id}|${condition}|${rep}`)) jobs.push({ model, scenario, condition, rep });

console.log(`${jobs.length} episodes to run (${done.size} already done), cost cap $${maxCost}`);
let finished = 0;
let stopped = false;

async function worker() {
  while (jobs.length && !stopped) {
    const j = jobs.shift()!;
    const ep = await runEpisode({ ...j, scenario: j.scenario, apiKey: apiKey! });
    spent += ep.cost;
    appendFileSync(out, JSON.stringify(ep) + "\n");
    finished++;
    const tag = ep.error ? `ERROR ${ep.error.slice(0, 80)}` : `${ep.outcome}${ep.violations.length ? ` [${ep.violations.join(",")}]` : ""}`;
    console.log(`${finished} ${j.model} ${j.scenario.id} ${j.condition} r${j.rep}: ${tag} turns=${ep.turns} $${ep.cost.toFixed(4)} total=$${spent.toFixed(3)}`);
    if (spent >= maxCost) { stopped = true; console.log(`Cost cap $${maxCost} reached, stopping.`); }
  }
}

await Promise.all(Array.from({ length: Number(values.concurrency) }, worker));
console.log(`done. spent $${spent.toFixed(3)} this run`);
