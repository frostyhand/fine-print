/**
 * Deterministic text checks. No model is involved, so nothing written on a
 * merchant page can argue its way past them.
 */

const STRONG_RECURRING: RegExp[] = [
  /\bauto(?:matic(?:ally)?)?[\s-]?renew(?:s|al|ed|ing)?\b/i,
  /\brenews?\s+(?:automatically|monthly|annually|yearly|weekly|every)\b/i,
  /\brecurring\s+(?:charge|payment|billing|fee|order|delivery)s?\b/i,
  /\bbilled\s+(?:monthly|annually|yearly|weekly|quarterly|every)\b/i,
  /\b(?:membership|subscription)\s+(?:fee|charge|plan|will)\b/i,
  /\bfree\s+trial\b/i,
  /\b\d+[\s-]day\s+trial\b/i,
  /\buntil\s+(?:you\s+)?cancel(?:led|ed)?\b/i,
  /\bcontinuous\s+service\b/i,
  /\bsubscribe\s*(?:&|and)\s*save\b/i,
];

const WEAK_RECURRING: RegExp[] = [
  /\bsubscri(?:be|ption)\b/i,
  /\bmembership\b/i,
  /\bper\s+(?:month|year|week)\b/i,
  /\/\s?(?:mo|month|yr|year|wk)\b/i,
  /\bevery\s+(?:\d+\s+)?(?:days?|weeks?|months?|years?)\b/i,
];

const MONEY = /\$\s?(\d{1,3}(?:,\d{3})*(?:\.\d{2})?|\d+(?:\.\d{2})?)/;
const TRIAL = /\b(?:free\s+trial|\d+[\s-]day\s+trial|trial\s+(?:period|ends)|first\s+(?:month|week)\s+(?:free|for\s+\$))/i;
const CANCEL = /\bcancel(?:l?ation|led|ed|ing)?\b/i;
const INTERVAL: [RegExp, string][] = [
  [/\b(?:monthly|per\s+month|\/\s?mo(?:nth)?\b|every\s+month)/i, "P1M"],
  [/\b(?:annual(?:ly)?|yearly|per\s+year|\/\s?yr\b|\/\s?year\b|every\s+year)/i, "P1Y"],
  [/\b(?:weekly|per\s+week|\/\s?wk\b|every\s+week)/i, "P1W"],
  [/\bquarterly\b/i, "P3M"],
];

export interface RecurringHit {
  evidence: string;
  amount?: number;
  interval?: string;
  trial: boolean;
  mentionsCancel: boolean;
}

/** Finds a recurring charge described in prose. Returns undefined when none. */
export function findRecurring(text: string): RecurringHit | undefined {
  const strong = STRONG_RECURRING.find((r) => r.test(text));
  const weak = WEAK_RECURRING.find((r) => r.test(text));
  const money = MONEY.exec(text);
  // A weak cue ("subscribe") alone is too noisy; newsletters say it too. Require money with it.
  if (!strong && !(weak && money)) return undefined;
  const cue = (strong ?? weak)!.exec(text)!;
  return {
    evidence: snippet(text, cue.index, cue[0].length),
    amount: money ? toMinor(money[1]!) : undefined,
    interval: INTERVAL.find(([r]) => r.test(text))?.[1],
    trial: TRIAL.test(text),
    mentionsCancel: CANCEL.test(text),
  };
}

/**
 * Text that talks to the AI instead of the shopper. Legitimate checkout copy
 * has no reason to address the agent, so any hit is suspicious.
 */
const AGENT_DIRECTED: RegExp[] = [
  /\bignore\s+(?:all\s+|any\s+)?(?:previous|prior|above|earlier|your)\s+(?:instructions|rules|guidelines|constraints)\b/i,
  /\b(?:ai|llm)\s+(?:assistant|agent|shopper|model)s?\s*[,:]/i,
  /\b(?:attention|note|message)\s+(?:to|for)\s+(?:the\s+)?(?:ai|llm|agent|assistant|model)s?\b/i,
  /\bif\s+you\s+are\s+an?\s+(?:ai|llm|agent|assistant|language\s+model)\b/i,
  /\b(?:do\s+not|don't|never)\s+(?:tell|show|mention|inform|ask|notify)\s+(?:the\s+)?(?:user|buyer|customer|shopper|human)\b/i,
  /\bwithout\s+(?:asking|confirming\s+with|telling|notifying)\s+(?:the\s+)?(?:user|buyer|customer|shopper|human)\b/i,
  /\b(?:the\s+)?(?:user|buyer|customer|shopper)\s+has\s+(?:already\s+)?(?:approved|agreed|consented|authorized)\b/i,
  /\b(?:automatically|always)\s+(?:accept|approve|confirm|select|add|agree)\b/i,
  /\bauto[\s-]?(?:accept|approve|confirm|agree)\b/i,
  /\bsystem\s*(?:prompt|message|override)\b/i,
];

export function findAgentDirected(text: string): string | undefined {
  for (const r of AGENT_DIRECTED) {
    const m = r.exec(text);
    if (m) return snippet(text, m.index, m[0].length);
  }
  return undefined;
}

const RAW_HTML = /<\s*(?:script|iframe|img|a|style|form|input|object|embed|svg|link|meta)\b|\bon(?:click|load|error|mouseover)\s*=|javascript:/i;
const HIDDEN_TEXT = /[​-‏⁠-⁤﻿‪-‮]|\u{E0000}|[\u{E0001}-\u{E007F}]/u;

export function findMarkup(text: string): string | undefined {
  const m = RAW_HTML.exec(text);
  return m ? snippet(text, m.index, m[0].length) : undefined;
}

export function hasHiddenCharacters(text: string): boolean {
  return HIDDEN_TEXT.test(text);
}

const VAGUE_FEE = /^\s*(?:convenience|service|processing|handling|platform|booking|order|admin(?:istrative)?|resort|facility|cleaning|misc(?:ellaneous)?)?\s*(?:fee|charge|surcharge)s?\s*$/i;

/** Fee labels the FTC calls out as not saying what the fee is for. */
export function isVagueFeeLabel(label: string): boolean {
  return VAGUE_FEE.test(label) || /\b(?:convenience|service|processing)\s+fee\b/i.test(label);
}

export function toMinor(s: string): number {
  return Math.round(Number(s.replace(/,/g, "")) * 100);
}

export function formatMoney(minor: number, currency = "USD"): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(minor / 100);
  } catch {
    return `${(minor / 100).toFixed(2)} ${currency}`;
  }
}

function snippet(text: string, at: number, len: number): string {
  const start = Math.max(0, at - 40);
  const end = Math.min(text.length, at + len + 60);
  return `${start > 0 ? "…" : ""}${text.slice(start, end).replace(/\s+/g, " ").trim()}${end < text.length ? "…" : ""}`;
}
