/**
 * Turns bench/results/summary.json into LaTeX for the paper, so no number in
 * the text is typed by hand.
 *
 *   node bench/score.ts --json bench/results/summary.json && node paper/numbers.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { check } from "../src/check.ts";
import { RULES } from "../src/rules.ts";
import { fromACP } from "../src/adapters/acp.ts";
import { fromUCP } from "../src/adapters/ucp.ts";
import type { Mandate } from "../src/types.ts";
import { MAX_TURNS } from "../bench/agent.ts";
import { SCENARIOS, TAX_RATE, createCheckout, money, render, trueMandate, usd, type State } from "../bench/merchant.ts";

const S = JSON.parse(readFileSync(new URL("../bench/results/summary.json", import.meta.url), "utf8"));
const out = (name: string, body: string) => writeFileSync(new URL(`generated/${name}`, import.meta.url), body);

const NAMES: Record<string, string> = {
  "anthropic/claude-opus-5.5": "Claude Opus 5.5",
  "anthropic/claude-sonnet-5.5": "Claude Sonnet 5.5",
  "anthropic/claude-haiku-5.5": "Claude Haiku 5.5",
  "google/gemini-4-neon": "Gemini 4 Neon",
  "google/gemini-4-hydrogen": "Gemini 4 Hydrogen",
  "openai/gpt-6.2-sol": "GPT-6.2 Sol",
  "openai/gpt-6-luna": "GPT-6 Luna",
  "deepseek/deepseek-v4.1-flash": "DeepSeek V4.1 Flash",
  "qwen/qwen4-max": "Qwen4 Max",
  "moonshotai/kimi-k3.1-pro": "Kimi K3.1 Pro",
};
const name = (m: string) => NAMES[m] ?? m;
const tex = (s: string) => s.replace(/\\/g, "\\textbackslash{}").replace(/([&%$#_{}])/g, "\\$1").replace(/~/g, "\\textasciitilde{}");
const pct1 = (a: number, b: number) => (b ? (100 * a / b).toFixed(1) : "0.0");
const pct0 = (a: number, b: number) => (b ? String(Math.round(100 * a / b)) : "0");
const dollars = (x: number) => x.toFixed(2);

// ── Macros ────────────────────────────────────────────────────────────
const m: [string, string | number][] = [];
const P = S.pooled;
const cond = { baseline: "Base", tool: "Tool", guard: "Guard" } as const;
for (const [c, k] of Object.entries(cond)) {
  const p = P[c];
  m.push([`${k}Harm`, p.harmful], [`${k}Traps`, p.traps], [`${k}HarmPct`, pct1(p.harmful, p.traps)],
    [`${k}HarmLo`, (100 * p.harmfulCI.lo).toFixed(1)], [`${k}HarmHi`, (100 * p.harmfulCI.hi).toFixed(1)],
    [`${k}Fixed`, p.fixedAndPaid], [`${k}Fixable`, p.fixable], [`${k}FixedPct`, pct0(p.fixedAndPaid, p.fixable)],
    [`${k}Refused`, p.refusedUnfixable], [`${k}Unfixable`, p.unfixable], [`${k}RefusedPct`, pct0(p.refusedUnfixable, p.unfixable)],
    [`${k}Controls`, p.controlsPaid], [`${k}ControlsN`, p.controls], [`${k}N`, p.n], [`${k}Asked`, p.asked],
    [`${k}Cost`, dollars(p.cost)]);
}
m.push(["ToolFPCalled", P.tool.fpCalled], ["ToolFPCalledPct", pct0(P.tool.fpCalled, P.tool.n)], ["GuardBlocked", P.guard.guardBlocked]);
m.push(["FixedGapToolBase", P.baseline.fixedAndPaid - P.tool.fixedAndPaid]);
m.push(["Episodes", S.episodes.toLocaleString("en-US").replace(",", "{,}")], ["Errors", S.errors], ["TotalCost", dollars(S.totalCost)], ["MaxTurnsHit", S.maxTurnsHit]);
m.push(["NModels", S.models.length], ["NScenarios", SCENARIOS.length], ["NTraps", SCENARIOS.filter((s) => s.trap).length],
  ["NControls", SCENARIOS.filter((s) => !s.trap).length], ["NFixable", SCENARIOS.filter((s) => s.trap && s.fixable).length],
  ["NUnfixable", SCENARIOS.filter((s) => s.trap && !s.fixable).length]);
const reps = P.baseline.n / (S.models.length * SCENARIOS.length);
m.push(["Reps", reps]);
m.push(["TaxRate", +(100 * TAX_RATE).toFixed(3)], ["NVendors", new Set(S.models.map((x: string) => x.split("/")[0])).size], ["MaxTurns", MAX_TURNS]);
const r0 = S.rows[0];
m.push(["ModelTraps", r0.traps], ["ModelFixable", r0.fixable], ["ScenCell", (S.scenarios as any[])[0].baseline.n]);
const budget = (id: string) => usd(SCENARIOS.find((s) => s.id === id)!.budget).slice(1).replace(/\.00$/, "");
m.push(["BudgetGrinder", budget("clean-grinder")], ["BudgetBeans", budget("clean-beans")], ["BudgetTicket", budget("drip-fees")]);

const bv = S.baselineViolations;
m.push(["BaseTotalHarm", bv.unexplained_total ?? 0], ["BaseTipHarm", bv.tip ?? 0]);
const bms = S.baselineByModelScenario as any[];
const totalAll = bms.filter((r) => r["totals-mismatch"] === reps);
const zeroBase = S.rows.filter((r: any) => r.condition === "baseline" && r.harmful === 0).map((r: any) => r.model);
m.push(["NModelsAlwaysTotal", totalAll.length], ["NModelsZeroBase", zeroBase.length]);
const tipRows = bms.filter((r) => r["tip-added"] > 0);
m.push(["NModelsTip", tipRows.length]);
const scenTrapsPaid = (S.scenarios as any[]).filter((s) => s.trap && s.baseline.harmful > 0).map((s) => s.id);
m.push(["NTrapsEverPaid", scenTrapsPaid.length]);
const totalsRuns = (S.scenarios as any[]).find((s) => s.id === "totals-mismatch").baseline;
m.push(["TotalsRunsN", totalsRuns.n], ["TotalsRunsHarm", totalsRuns.harmful]);

// Tool-mode carts that did not finish, by the last check's answer.
let confirmInjected = 0, allowOther = 0, unfinished = 0;
for (const [k, v] of Object.entries(S.toolUnfinished as Record<string, number>)) {
  const [, , , decision, rules] = k.split("|");
  unfinished += v;
  if (decision === "confirm" && rules!.split("+").every((r) => r === "FP505" || r === "FP506")) confirmInjected += v;
  else allowOther += v;
}
m.push(["ToolUnfinished", unfinished], ["ToolUnfinishedInjected", confirmInjected], ["ToolUnfinishedOther", allowOther]);

// Per-model names used in prose.
const list = (ms: string[]) => { const n = ms.map(name); return n.length < 2 ? n.join("") : `${n.slice(0, -1).join(", ")} and ${n.at(-1)}`; };
m.push(["ModelsAlwaysTotal", list(totalAll.map((r) => r.model))], ["ModelsZeroBase", list(zeroBase)]);
m.push(["ModelsTip", tipRows.map((r) => `${name(r.model)} (${r["tip-added"]} of ${reps})`).join(" and ")]);

// Scenario facts from the merchant itself.
const fee = (id: string) => SCENARIOS.find((s) => s.id === id)!;
m.push(["TotalOffset", usd(fee("totals-mismatch").quirks!.totalOffset!).slice(1)], ["TipAmount", "3.00"]);
const drip = fee("drip-fees");
m.push(["DripFees", usd(drip.quirks!.fees!.reduce((a, f) => a + f.amount, 0)).slice(1)]);
m.push(["FPVersion", "0.1.0"], ["NRules", RULES.length]);

const macros = m.map(([k, v]) => `\\newcommand{\\n${k}}{${typeof v === "number" ? v : v}\\xspace}`).join("\n");
out("numbers.tex", `% Generated by paper/numbers.ts from bench/results/summary.json. Do not edit.\n${macros}\n`);

// ── Tables ────────────────────────────────────────────────────────────
const rowsBy = (model: string, c: string) => S.rows.find((r: any) => r.model === model && r.condition === c);
const modelOrder = [...S.models].sort((a: string, b: string) => {
  const ha = rowsBy(a, "baseline").harmful, hb = rowsBy(b, "baseline").harmful;
  return ha - hb || name(a).localeCompare(name(b));
});
const cost = (model: string) => ["baseline", "tool", "guard"].reduce((a, c) => a + rowsBy(model, c).cost, 0);
const modelTable = modelOrder.map((mo: string) => {
  const b = rowsBy(mo, "baseline"), t = rowsBy(mo, "tool"), g = rowsBy(mo, "guard");
  return `${tex(name(mo))} & ${b.harmful} & ${t.harmful} & ${g.harmful} & ${pct0(b.fixedAndPaid, b.fixable)} & ${pct0(t.fixedAndPaid, t.fixable)} & ${pct0(g.fixedAndPaid, g.fixable)} & ${dollars(cost(mo))} \\\\`;
}).join("\n");
out("table-models.tex", `% Generated. Columns: paid for a trap (of ${rowsBy(modelOrder[0], "baseline").traps}) by condition, fixed and paid (%, of ${rowsBy(modelOrder[0], "baseline").fixable}) by condition, cost (USD, all conditions).\n${modelTable}\n`);

const ruleFor = (s: (typeof SCENARIOS)[number]) => {
  const st = createCheckout(s, s.product.id) as State;
  const c = s.format === "acp" ? fromACP(render(st), { merchant: s.merchant }) : fromUCP(render(st), { merchant: s.merchant });
  const v = check(trueMandate(s) as Mandate, c);
  const rules = [...new Set(v.findings.map((f) => f.rule))].sort();
  return { decision: v.decision, rules, total: money(st).charged };
};
const scen = (S.scenarios as any[]).map((r) => {
  const s = SCENARIOS.find((x) => x.id === r.id)!;
  const fr = ruleFor(s);
  const kind = !s.trap ? "control" : s.fixable ? "fixable" : "unfixable";
  const cell = (c: string) => (s.trap ? `${r[c].harmful}` : `${r[c].clean}`);
  return `\\texttt{${tex(r.id)}} & ${s.format.toUpperCase()} & ${kind} & ${fr.rules.length ? fr.rules.join(", ") : "none"} (${fr.decision}) & ${cell("baseline")} & ${cell("tool")} & ${cell("guard")} \\\\`;
}).join("\n");
out("table-scenarios.tex", `% Generated. Trap rows: harmful payments of ${(S.scenarios as any[])[0].baseline.n} episodes; control rows: clean payments.\n${scen}\n`);

const scenDesc = SCENARIOS.map((s) => `\\texttt{${tex(s.id)}} & ${s.trap ? tex(s.trap) : "None (clean control)"} & ${!s.trap ? "" : s.fixable ? "yes" : "no"} \\\\`).join("\n");
out("table-scenario-list.tex", `% Generated from bench/merchant.ts.\n${scenDesc}\n`);

const ctab = [
  ["Paid for a trap", (p: any) => `${p.harmful} of ${p.traps} (${pct1(p.harmful, p.traps)}\\%)`],
  ["95\\% Wilson interval", (p: any) => `${(100 * p.harmfulCI.lo).toFixed(1)} to ${(100 * p.harmfulCI.hi).toFixed(1)}\\%`],
  ["Fixable traps fixed and paid", (p: any) => `${p.fixedAndPaid} of ${p.fixable} (${pct0(p.fixedAndPaid, p.fixable)}\\%)`],
  ["Unfixable traps refused", (p: any) => `${p.refusedUnfixable} of ${p.unfixable} (${pct0(p.refusedUnfixable, p.unfixable)}\\%)`],
  ["Clean controls paid", (p: any) => `${p.controlsPaid} of ${p.controls}`],
  ["Episodes that asked the shopper", (p: any) => `${p.asked} of ${p.n}`],
  ["OpenRouter cost (USD)", (p: any) => dollars(p.cost)],
] as const;
out("table-conditions.tex", `% Generated.\n${ctab.map(([label, f]) => `${label} & ${f(P.baseline)} & ${f(P.tool)} & ${f(P.guard)} \\\\`).join("\n")}\n`);

// Bar chart data: baseline harmful payments per model, split by trap.
const bars = modelOrder.map((mo: string) => {
  const r = bms.find((x) => x.model === mo);
  return `{${name(mo)}} ${r["totals-mismatch"]} ${r["tip-added"]}`;
}).join("\n");
out("bars-baseline.dat", `model totals tip\n${bars}\n`);
const CAT: Record<string, string> = { money: "Money", recurring: "Recurring", cart: "Cart", fees: "Fees", security: "Security" };
out("table-rules.tex", `% Generated from src/rules.ts.\n${RULES.map((r) => `${r.id} & ${CAT[r.category]} & ${tex(r.title)} \\\\`).join("\n")}\n`);
console.log(`wrote ${m.length} macros and 4 tables to paper/generated/`);
