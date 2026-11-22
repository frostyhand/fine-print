// Regenerates RULES.md from the rule definitions so the docs cannot drift.
// Usage: node scripts/rules-md.ts > RULES.md
import { LAWS, RULES } from "../src/index.ts";

const out: string[] = [
  "# Rules",
  "",
  "Generated from `src/rules.ts` by `scripts/rules-md.ts`. Rule ids are stable.",
  "",
];
const groups: Record<string, string> = { money: "Money", recurring: "Recurring charges", cart: "What is in the cart", fees: "Fees", security: "Security" };
for (const [cat, heading] of Object.entries(groups)) {
  out.push(`## ${heading}`, "");
  for (const r of RULES.filter((x) => x.category === cat)) out.push(`### ${r.id}: ${r.title}`, "", r.why, "");
}
out.push("## Law references", "", "| Id | Law | Citation |", "|---|---|---|");
for (const l of Object.values(LAWS)) out.push(`| ${l.id} | [${l.name}](${l.url}) | ${l.cite} |`);
out.push("", "These are pointers for people, not legal advice.", "");
process.stdout.write(out.join("\n"));
