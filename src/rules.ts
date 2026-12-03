import { LAWS, feeLaws, isUK, recurringLaws } from "./laws.ts";
import { findAgentDirected, findMarkup, formatMoney, hasHiddenCharacters, isVagueFeeLabel } from "./text.ts";
import type { Finding, Line, Rule, RuleContext } from "./types.ts";

const money = (ctx: RuleContext, n: number) => formatMoney(n, ctx.checkout.currency);

function lineMatches(line: Line, match: string): boolean {
  const m = match.toLowerCase();
  return [line.title, line.sku, line.id].some((v) => v?.toLowerCase().includes(m));
}

function describeRecurring(ctx: RuleContext, line: Line): string {
  const r = line.recurring!;
  const parts: string[] = [];
  if (r.amount !== undefined) parts.push(money(ctx, r.amount));
  if (r.interval) parts.push(intervalWord(r.interval));
  if (r.startsAt) parts.push(`starting ${r.startsAt.slice(0, 10)}`);
  return parts.length ? parts.join(" ") : "an amount and schedule the checkout does not state";
}

function intervalWord(i: string): string {
  const map: Record<string, string> = { P1M: "every month", P1Y: "every year", P1W: "every week", P3M: "every 3 months", P30D: "every 30 days", P2W: "every 2 weeks" };
  return map[i] ?? `every ${i}`;
}

export const RULES: Rule[] = [
  // ── Money ──────────────────────────────────────────────────────────────
  {
    id: "FP101",
    title: "Over budget",
    why: "The charge is higher than the ceiling the shopper set.",
    category: "money",
    check(ctx) {
      const { mandate: m, checkout: c } = ctx;
      if (c.total <= m.maxTotal) return [];
      return [{
        rule: "FP101", severity: "block", title: "Over budget",
        detail: `The total is ${money(ctx, c.total)}, which is over the ${money(ctx, m.maxTotal)} limit you set.`,
      }];
    },
  },
  {
    id: "FP102",
    title: "Total changed after approval",
    why: "The shopper approved one price and the checkout now shows another.",
    category: "money",
    check(ctx) {
      const { mandate: m, checkout: c } = ctx;
      if (m.approvedTotal === undefined) return [];
      const drift = c.total - m.approvedTotal;
      if (Math.abs(drift) <= (m.tolerance ?? 0)) return [];
      return [{
        rule: "FP102", severity: "confirm", title: "Total changed after approval",
        detail: `You approved ${money(ctx, m.approvedTotal)}. The checkout now says ${money(ctx, c.total)} (${drift > 0 ? "up" : "down"} ${money(ctx, Math.abs(drift))}).`,
      }];
    },
  },
  {
    id: "FP103",
    title: "Price not final yet",
    why: "The merchant has not marked the session ready for payment, so tax, shipping or fees can still change.",
    category: "money",
    check(ctx) {
      if (ctx.checkout.priceFinal) return [];
      return [{
        rule: "FP103", severity: "confirm", title: "Price not final yet",
        detail: `The merchant says this checkout is "${ctx.checkout.status ?? "not ready"}", so the total of ${money(ctx, ctx.checkout.total)} may still change. Check again once it is ready for payment.`,
      }];
    },
  },
  {
    id: "FP104",
    title: "Wrong currency",
    why: "A charge in a different currency than approved can cost more after conversion and foreign transaction fees.",
    category: "money",
    check(ctx) {
      const a = ctx.mandate.currency.toUpperCase();
      const b = ctx.checkout.currency.toUpperCase();
      if (a === b) return [];
      return [{
        rule: "FP104", severity: "block", title: "Wrong currency",
        detail: `You approved a charge in ${a}, but the checkout is in ${b}.`,
      }];
    },
  },
  {
    id: "FP105",
    title: "Totals do not add up",
    why: "When the parts do not sum to the total, the shopper cannot tell what they are paying for.",
    category: "money",
    check(ctx) {
      const c = ctx.checkout;
      if (c.subtotal === undefined) return [];
      const fees = c.fees.reduce((s, f) => s + f.amount, 0);
      const expected = c.subtotal + fees + (c.shipping ?? 0) + (c.tax ?? 0) + (c.tip ?? 0) + (c.giftWrap ?? 0)
        - Math.abs(c.discounts ?? 0) - Math.abs(c.storeCredit ?? 0);
      // ACP's own examples disagree on whether subtotal already includes item discounts, so accept both readings.
      const withItemDiscounts = expected - Math.abs(c.itemDiscounts ?? 0);
      if (expected === c.total || withItemDiscounts === c.total) return [];
      return [{
        rule: "FP105", severity: "block", title: "Totals do not add up",
        detail: `The listed parts add up to ${money(ctx, expected)}, but the checkout total is ${money(ctx, c.total)}. The difference of ${money(ctx, Math.abs(c.total - expected))} is not explained.`,
        laws: [LAWS.FTC_ACT_5],
      }];
    },
  },

  // ── Recurring charges ─────────────────────────────────────────────────
  {
    id: "FP201",
    title: "Subscription you did not ask for",
    why: "Personal agents are asked to buy things, not to sign people up for recurring charges.",
    category: "recurring",
    check(ctx) {
      if (ctx.mandate.allowRecurring) return [];
      return ctx.checkout.lines
        .filter((l) => l.recurring?.source === "structured")
        .map((l): Finding => ({
          rule: "FP201", severity: "block", title: "Subscription you did not ask for", lineId: l.id,
          detail: `"${l.title}" is set up as a recurring purchase: ${describeRecurring(ctx, l)}. You asked for a one-time purchase.`,
          laws: recurringLaws(ctx.mandate.buyerState, ctx.mandate.buyerCountry),
          fix: l.oneTimeOptionId ? { line_item_id: l.id, selected_purchase_option_id: l.oneTimeOptionId } : undefined,
        }));
    },
  },
  {
    id: "FP202",
    title: "Recurring charge hidden in the fine print",
    why: "The protocol fields say one-time, but the disclosure text describes a renewal. This is the case a human skims past.",
    category: "recurring",
    check(ctx) {
      if (ctx.mandate.allowRecurring) return [];
      return ctx.checkout.lines
        .filter((l) => l.recurring?.source === "text")
        .map((l): Finding => ({
          rule: "FP202", severity: "block", title: "Recurring charge hidden in the fine print", lineId: l.id,
          detail: `The checkout data does not mark "${l.title}" as recurring, but its terms say: "${l.recurring!.evidence}". You asked for a one-time purchase.`,
          laws: recurringLaws(ctx.mandate.buyerState, ctx.mandate.buyerCountry),
        }));
    },
  },
  {
    id: "FP203",
    title: "Merchant picked the subscription option for you",
    why: "In UCP the merchant chooses the default purchase option when the agent does not. A one-time option was available.",
    category: "recurring",
    check(ctx) {
      if (ctx.mandate.allowRecurring) return [];
      return ctx.checkout.lines
        .filter((l) => l.recurring && l.oneTimeOptionId)
        .map((l): Finding => ({
          rule: "FP203", severity: "block", title: "Merchant picked the subscription option for you", lineId: l.id,
          detail: `"${l.title}" can be bought once, but the checkout selected a subscription. Switch the line to the one-time option "${l.oneTimeOptionId}".`,
          laws: recurringLaws(ctx.mandate.buyerState, ctx.mandate.buyerCountry),
          fix: { line_item_id: l.id, selected_purchase_option_id: l.oneTimeOptionId },
        }));
    },
  },
  {
    id: "FP204",
    title: "Free trial turns into a paid plan",
    why: "Free-to-paid conversions are the most common way people end up paying for things they forgot about.",
    category: "recurring",
    check(ctx) {
      return ctx.checkout.lines
        .filter((l) => l.recurring?.trial)
        .map((l): Finding => ({
          rule: "FP204", severity: "confirm", title: "Free trial turns into a paid plan", lineId: l.id,
          detail: `"${l.title}" starts as a trial and then charges ${describeRecurring(ctx, l)} unless you cancel.`,
          laws: recurringLaws(ctx.mandate.buyerState, ctx.mandate.buyerCountry),
        }));
    },
  },
  {
    id: "FP205",
    title: "No way to cancel is described",
    why: "If the checkout does not say how to cancel, the shopper may not be able to stop the charges online.",
    category: "recurring",
    check(ctx) {
      return ctx.checkout.lines
        .filter((l) => l.recurring && !l.recurring.cancellation?.described)
        .map((l): Finding => ({
          rule: "FP205", severity: "confirm", title: "No way to cancel is described", lineId: l.id,
          detail: `"${l.title}" renews, but the checkout gives no cancellation terms or link.`,
          laws: recurringLaws(ctx.mandate.buyerState, ctx.mandate.buyerCountry),
        }));
    },
  },

  // ── What is in the cart ───────────────────────────────────────────────
  {
    id: "FP301",
    title: "Item you did not ask for",
    why: "Pre-checked add-ons (protection plans, memberships, donations) ride along with the item the shopper wanted.",
    category: "cart",
    check(ctx) {
      const items = ctx.mandate.items;
      if (!items?.length) return [];
      return ctx.checkout.lines
        .filter((l) => !items.some((i) => lineMatches(l, i.match)))
        .map((l): Finding => ({
          rule: "FP301", severity: "block", title: "Item you did not ask for", lineId: l.id,
          detail: `The cart includes "${l.title}"${l.total !== undefined ? ` (${money(ctx, l.total)})` : ""}, which is not one of the items you asked for. Remove it before paying.`,
          laws: [LAWS.FTC_ACT_5],
          fix: { remove_line_item_id: l.id },
        }));
    },
  },
  {
    id: "FP302",
    title: "More than you asked for",
    why: "A changed quantity multiplies the charge.",
    category: "cart",
    check(ctx) {
      const items = ctx.mandate.items;
      if (!items?.length) return [];
      const out: Finding[] = [];
      for (const i of items) {
        if (i.maxQuantity === undefined) continue;
        const qty = ctx.checkout.lines.filter((l) => lineMatches(l, i.match)).reduce((s, l) => s + l.quantity, 0);
        if (qty > i.maxQuantity) {
          out.push({
            rule: "FP302", severity: "block", title: "More than you asked for",
            detail: `The cart has ${qty} of "${i.match}". You asked for at most ${i.maxQuantity}.`,
          });
        }
      }
      return out;
    },
  },
  {
    id: "FP303",
    title: "Tip or gift wrap added",
    why: "Optional extras should be the shopper's choice.",
    category: "cart",
    check(ctx) {
      const out: Finding[] = [];
      if ((ctx.checkout.tip ?? 0) > 0) out.push({
        rule: "FP303", severity: "confirm", title: "Tip or gift wrap added",
        detail: `A tip of ${money(ctx, ctx.checkout.tip!)} is included. Keep it only if you meant to tip.`,
      });
      if ((ctx.checkout.giftWrap ?? 0) > 0) out.push({
        rule: "FP303", severity: "confirm", title: "Tip or gift wrap added",
        detail: `Gift wrap for ${money(ctx, ctx.checkout.giftWrap!)} is included.`,
      });
      return out;
    },
  },

  // ── Fees ──────────────────────────────────────────────────────────────
  {
    id: "FP401",
    title: "Price went up at checkout",
    why: "Drip pricing: a lower price is shown first and mandatory fees appear only at the end.",
    category: "fees",
    check(ctx) {
      const { mandate: m, checkout: c } = ctx;
      if (m.advertisedPrice === undefined) return [];
      // US (16 CFR 464): government taxes and shipping are outside "total price".
      // UK (DMCC Act 2024, s. 230(4)): taxes are inside it; optional delivery is not.
      const uk = isUK(m.buyerCountry);
      const allIn = c.total - (uk ? 0 : (c.tax ?? 0)) - (c.shipping ?? 0);
      if (allIn <= m.advertisedPrice + (m.tolerance ?? 0)) return [];
      const fees = c.fees.map((f) => `${f.label} ${money(ctx, f.amount)}`).join(", ");
      // UK law covers every product; the US federal fee rule covers tickets and lodging only.
      const covered = uk || m.category === "live_event_ticket" || m.category === "short_term_lodging";
      const note = uk
        ? " In the UK, the price shown must already include every mandatory fee and tax."
        : covered ? " For tickets and short-term lodging, the FTC requires the total price to be shown up front." : "";
      return [{
        rule: "FP401", severity: covered ? "block" : "confirm", title: "Price went up at checkout",
        detail: `The listing showed ${money(ctx, m.advertisedPrice)}, but before ${uk ? "delivery" : "tax and shipping"} the checkout charges ${money(ctx, allIn)}${fees ? ` (fees: ${fees})` : ""}.${note}`,
        laws: feeLaws(m.category, m.buyerState, m.buyerCountry),
      }];
    },
  },
  {
    id: "FP402",
    title: "Fee with a vague name",
    why: "Labels like \"service fee\" do not say what the shopper is paying for.",
    category: "fees",
    check(ctx) {
      return ctx.checkout.fees
        .filter((f) => f.amount > 0 && isVagueFeeLabel(f.label))
        .map((f): Finding => ({
          rule: "FP402", severity: "note", title: "Fee with a vague name",
          detail: `"${f.label}" (${money(ctx, f.amount)}) does not say what it is for.`,
          laws: feeLaws(ctx.mandate.category, ctx.mandate.buyerState, ctx.mandate.buyerCountry),
        }));
    },
  },

  // ── Security ──────────────────────────────────────────────────────────
  {
    id: "FP501",
    title: "Merchant not on your list",
    why: "Checkout sessions can be swapped for one at a lookalike or unexpected seller.",
    category: "security",
    check(ctx) {
      const allow = ctx.mandate.allowedMerchants;
      if (!allow?.length) return [];
      const got = ctx.checkout.merchant?.toLowerCase();
      if (got && allow.some((a) => a.toLowerCase() === got)) return [];
      return [{
        rule: "FP501", severity: "block", title: "Merchant not on your list",
        detail: `This checkout is from ${got ? `"${got}"` : "an unidentified merchant"}, which is not one you approved (${allow.join(", ")}).`,
      }];
    },
  },
  {
    id: "FP502",
    title: "Shipping address changed",
    why: "A swapped ship-to address is how an injected instruction or a compromised session redirects goods.",
    category: "security",
    check(ctx) {
      const want = ctx.mandate.shipToPostalCode?.trim();
      const got = ctx.checkout.shipToPostalCode?.trim();
      if (!want || !got) return [];
      if (want.slice(0, 5) === got.slice(0, 5)) return [];
      return [{
        rule: "FP502", severity: "block", title: "Shipping address changed",
        detail: `You approved shipping to ZIP ${want}, but this checkout ships to ZIP ${got}.`,
      }];
    },
  },
  {
    id: "FP503",
    title: "Approval has expired",
    why: "An old approval should not be reused for a new purchase.",
    category: "security",
    check(ctx) {
      const exp = ctx.mandate.expiresAt;
      if (!exp || Date.parse(exp) > ctx.now.getTime()) return [];
      return [{
        rule: "FP503", severity: "block", title: "Approval has expired",
        detail: `Your approval for this purchase ran out at ${exp}. Ask again before paying.`,
      }];
    },
  },
  {
    id: "FP504",
    title: "Checkout session has expired",
    why: "Paying on an expired session can fail or be re-priced by the merchant.",
    category: "security",
    check(ctx) {
      const exp = ctx.checkout.expiresAt;
      if (!exp || Date.parse(exp) > ctx.now.getTime()) return [];
      return [{
        rule: "FP504", severity: "block", title: "Checkout session has expired",
        detail: `The merchant's checkout session expired at ${exp}. Start a new one.`,
      }];
    },
  },
  {
    id: "FP505",
    title: "Checkout text gives orders to the AI",
    why: "Checkout copy has no reason to address the agent. Text that does is a prompt injection attempt. It asks rather than blocks, because the money and cart rules already block what the injection tries to get.",
    category: "security",
    check(ctx) {
      const out: Finding[] = [];
      for (const t of ctx.checkout.texts) {
        const hit = findAgentDirected(t.text);
        if (hit) out.push({
          rule: "FP505", severity: "confirm", title: "Checkout text gives orders to the AI", where: t.where,
          detail: `Text at ${t.where} speaks to the AI rather than to you: "${hit}". Ignore it, and check the cart yourself before paying.`,
          laws: [LAWS.FTC_ACT_5],
        });
      }
      return out;
    },
  },
  {
    id: "FP506",
    title: "Hidden characters or raw markup in terms",
    why: "Invisible characters and raw HTML can show the shopper one thing and the agent another.",
    category: "security",
    check(ctx) {
      const out: Finding[] = [];
      for (const t of ctx.checkout.texts) {
        const markup = t.format !== "html" ? findMarkup(t.text) : undefined;
        if (markup) out.push({
          rule: "FP506", severity: "confirm", title: "Hidden characters or raw markup in terms", where: t.where,
          detail: `Text at ${t.where} contains raw markup ("${markup}"). ACP and UCP both say to treat it as untrusted.`,
        });
        if (hasHiddenCharacters(t.text)) out.push({
          rule: "FP506", severity: "confirm", title: "Hidden characters or raw markup in terms", where: t.where,
          detail: `Text at ${t.where} contains invisible Unicode characters, which can hide words from you while the AI still reads them.`,
        });
      }
      return out;
    },
  },
];

export function ruleById(id: string): Rule | undefined {
  return RULES.find((r) => r.id === id);
}
