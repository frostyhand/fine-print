/**
 * Universal Commerce Protocol adapter, including the purchase options
 * extension (`purchase_options`, `selected_purchase_option_id`, `schedules`)
 * and subscription policies (`dev.ucp.shopping.policy.subscription`).
 *
 * In UCP the merchant picks the default purchase option when the platform
 * does not choose, and the first listed option is the default. A merchant can
 * therefore list "Subscribe & save" first. Fine Print reports that as FP203
 * and returns the one-time option id to switch to.
 */
import { findRecurring } from "../text.ts";
import type { Checkout, Fee, Line, Recurring, TextBlock } from "../types.ts";

type Json = Record<string, any>;

const READY = "ready_for_complete";
const SUBSCRIPTION_POLICY = "dev.ucp.shopping.policy.subscription";

export interface UcpOptions {
  merchant?: string;
}

export function fromUCP(checkout: Json, opts: UcpOptions = {}): Checkout {
  const texts: TextBlock[] = [];
  const policies: Json[] = checkout.policies ?? [];
  policies.forEach((p, i) => texts.push(...descTexts(p.description, `$.policies[${i}].description`)));

  const lines: Line[] = (checkout.line_items ?? []).map((li: Json, i: number): Line => {
    const where = `$.line_items[${i}]`;
    const item: Json = li.item ?? {};
    const options: Json[] = li.purchase_options ?? [];
    const selectedId: string | undefined = li.selected_purchase_option_id ?? options[0]?.id;
    const selected = options.find((o) => o.id === selectedId);
    const oneTime = options.find((o) => !o.schedules?.length);

    const lineTexts: TextBlock[] = [];
    if (typeof item.title === "string") lineTexts.push({ where: `${where}.item.title`, text: item.title, format: "plain" });
    options.forEach((o, j) => {
      lineTexts.push(...descTexts(o.description, `${where}.purchase_options[${j}].description`));
      (o.schedules ?? []).forEach((s: Json, k: number) => lineTexts.push(...descTexts(s.description, `${where}.purchase_options[${j}].schedules[${k}].description`)));
    });
    texts.push(...lineTexts);

    const policy = policies.find((p) => p.type === SUBSCRIPTION_POLICY && appliesTo(p, i, li.id));
    let recurring: Recurring | undefined;
    if (selected?.schedules?.length) {
      const first: Json = selected.schedules[0];
      recurring = {
        source: "structured",
        interval: first.interval,
        amount: amountOf(first.totals, "total"),
        startsAt: first.starts_at,
        trial: Number(selected.price?.amount ?? item.price?.amount ?? -1) === 0,
        cancellation: { described: Boolean(policy), url: policy?.url },
      };
    } else {
      const hit = lineTexts
        .filter((t) => !t.where.includes(".purchase_options[") || t.where.startsWith(`${where}.purchase_options[${options.indexOf(selected!)}]`))
        .map((t) => findRecurring(t.text))
        .find(Boolean);
      if (hit) recurring = { source: "text", evidence: hit.evidence, amount: hit.amount, interval: hit.interval, trial: hit.trial, cancellation: { described: hit.mentionsCancel || Boolean(policy) } };
    }

    return {
      id: String(li.id ?? i),
      title: item.title ?? String(item.id ?? li.id),
      quantity: Number(li.quantity ?? 1),
      unitAmount: item.price?.amount,
      total: amountOf(li.totals, "total"),
      sku: item.id,
      parentId: li.parent_id,
      recurring,
      selectedOptionId: selectedId,
      oneTimeOptionId: recurring && oneTime ? oneTime.id : undefined,
    };
  });

  (checkout.messages ?? []).forEach((m: Json, i: number) => {
    if (typeof m.content === "string") texts.push({ where: `$.messages[${i}]`, text: m.content, format: m.content_type === "markdown" ? "markdown" : "plain" });
  });

  const totals: Json[] = checkout.totals ?? [];
  const fees: Fee[] = totals.filter((t) => t.type === "fee").map((t) => ({ label: t.display_text ?? "Fee", amount: Number(t.amount) }));

  return {
    protocol: "ucp",
    merchant: opts.merchant,
    currency: String(checkout.currency ?? "USD").toUpperCase(),
    status: checkout.status,
    priceFinal: checkout.status === READY,
    lines,
    fees,
    subtotal: amountOf(totals, "subtotal"),
    discounts: magnitude(totals, "discount"),
    itemDiscounts: magnitude(totals, "items_discount"),
    shipping: amountOf(totals, "fulfillment"),
    tax: amountOf(totals, "tax"),
    total: amountOf(totals, "total") ?? 0,
    shipToPostalCode: shipToZip(checkout),
    expiresAt: checkout.expires_at,
    texts,
  };
}

function descTexts(d: Json | undefined, where: string): TextBlock[] {
  if (!d || typeof d !== "object") return typeof d === "string" ? [{ where, text: d, format: "plain" }] : [];
  const out: TextBlock[] = [];
  if (typeof d.plain === "string") out.push({ where: `${where}.plain`, text: d.plain, format: "plain" });
  if (typeof d.markdown === "string") out.push({ where: `${where}.markdown`, text: d.markdown, format: "markdown" });
  if (typeof d.html === "string") out.push({ where: `${where}.html`, text: d.html, format: "html" });
  return out;
}

function appliesTo(policy: Json, index: number, id: unknown): boolean {
  const targets: string[] = policy.applies_to ?? [];
  if (!targets.length) return true; // no target means the whole response
  return targets.some((t) => t === `$.line_items[${index}]` || (id !== undefined && t.includes(`'${id}'`)) || t === "$.line_items[*]" || t === "$.line_items");
}

function amountOf(totals: Json[] | undefined, type: string): number | undefined {
  const hits = (totals ?? []).filter((t) => t.type === type);
  return hits.length ? hits.reduce((s, t) => s + Number(t.amount), 0) : undefined;
}

function magnitude(totals: Json[], type: string): number | undefined {
  // UCP totals carry discounts as negative amounts; store the magnitude.
  const hits = totals.filter((t) => t.type === type);
  return hits.length ? hits.reduce((s, t) => s + Math.abs(Number(t.amount)), 0) : undefined;
}

function shipToZip(c: Json): string | undefined {
  const methods: Json[] = c.fulfillment?.methods ?? [];
  for (const m of methods) {
    const dests: Json[] = m.destinations ?? [];
    const chosen = dests.filter((d) => d.id !== undefined && d.id === m.selected_destination_id);
    for (const d of chosen.length ? chosen : dests) {
      const zip = d.postal_code ?? d.address?.postal_code;
      if (zip) return String(zip);
    }
  }
  return undefined;
}
