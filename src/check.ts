import { createHash } from "node:crypto";
import { RULES } from "./rules.ts";
import { formatMoney } from "./text.ts";
import type { Checkout, Decision, Finding, Mandate, Rule, Verdict } from "./types.ts";

export const VERSION = "0.1.0";

export interface CheckOptions {
  now?: Date;
  /** Run only these rule ids. */
  only?: string[];
  /** Skip these rule ids. */
  skip?: string[];
  /** Extra rules to run after the built-in ones. */
  extraRules?: Rule[];
}

/**
 * Checks a checkout against what the shopper approved.
 * "block" means do not pay. "confirm" means show `summary` and the findings to
 * the human and pay only on an explicit yes. "allow" means nothing was found.
 */
export function check(mandate: Mandate, checkout: Checkout, opts: CheckOptions = {}): Verdict {
  const now = opts.now ?? new Date();
  const rules = [...RULES, ...(opts.extraRules ?? [])].filter(
    (r) => (!opts.only || opts.only.includes(r.id)) && !opts.skip?.includes(r.id),
  );
  const findings: Finding[] = [];
  for (const rule of rules) findings.push(...rule.check({ mandate, checkout, now }));

  const decision: Decision = findings.some((f) => f.severity === "block")
    ? "block"
    : findings.some((f) => f.severity === "confirm")
      ? "confirm"
      : "allow";

  return {
    decision,
    findings,
    summary: summarize(checkout, findings, decision),
    digest: digest(checkout),
    checkedAt: now.toISOString(),
    version: VERSION,
  };
}

/**
 * Call right before paying. Returns false if the checkout changed in any way
 * since it was checked, so an approval cannot be replayed onto a different cart.
 */
export function verifyUnchanged(verdictOrDigest: Verdict | string, checkout: Checkout): boolean {
  const want = typeof verdictOrDigest === "string" ? verdictOrDigest : verdictOrDigest.digest;
  return digest(checkout) === want;
}

/** SHA-256 over a canonical (sorted-key) JSON encoding of the checkout. */
export function digest(checkout: Checkout): string {
  return createHash("sha256").update(canonical(checkout)).digest("hex");
}

function canonical(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(",")}}`;
}

function summarize(c: Checkout, findings: Finding[], decision: Decision): string {
  const m = (n: number) => formatMoney(n, c.currency);
  const lines: string[] = [];
  const head = decision === "block" ? "Do not pay yet." : decision === "confirm" ? "Check this before paying." : "Nothing unusual found.";
  lines.push(`${head} You will be charged ${m(c.total)}${c.merchant ? ` by ${c.merchant}` : ""} today.`);

  for (const l of c.lines) {
    const price = l.total !== undefined ? m(l.total) : l.unitAmount !== undefined ? m(l.unitAmount * l.quantity) : "price not stated";
    lines.push(`• ${l.quantity} × ${l.title}: ${price}`);
  }
  for (const f of c.fees) lines.push(`• ${f.label}: ${m(f.amount)}`);
  if (c.shipping) lines.push(`• Shipping: ${m(c.shipping)}`);
  if (c.tax) lines.push(`• Tax: ${m(c.tax)}`);

  const recurring = c.lines.filter((l) => l.recurring);
  if (recurring.length) {
    for (const l of recurring) {
      const r = l.recurring!;
      const amt = r.amount !== undefined ? m(r.amount) : "an unstated amount";
      const when = r.interval ? ` ${r.interval === "P1M" ? "every month" : r.interval === "P1Y" ? "every year" : r.interval === "P1W" ? "every week" : `every ${r.interval}`}` : "";
      lines.push(`After today, "${l.title}" keeps charging ${amt}${when} until you cancel.`);
    }
  } else {
    lines.push("This is a one-time charge. Nothing in the checkout renews.");
  }

  const problems = findings.filter((f) => f.severity !== "note");
  if (problems.length) {
    lines.push("");
    lines.push(problems.length === 1 ? "One problem:" : `${problems.length} problems:`);
    for (const f of problems) lines.push(`• ${f.detail}`);
  }
  return lines.join("\n");
}
