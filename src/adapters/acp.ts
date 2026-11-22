/**
 * Agentic Commerce Protocol (OpenAI and Stripe) adapter.
 * Field names follow spec/2026-04-17/json-schema/schema.agentic_checkout.json.
 *
 * ACP has no structured field for recurring charges, so a subscription can only
 * be disclosed in free text (`disclosures`, `description`, `messages`). Fine Print
 * scans that text and reports a renewal it finds there as FP202.
 */
import { findRecurring } from "../text.ts";
import type { Checkout, Fee, Line, TextBlock } from "../types.ts";

type Json = Record<string, any>;

const READY = "ready_for_payment";

export interface AcpOptions {
  /** ACP sessions do not name the merchant; pass the domain you called. */
  merchant?: string;
}

export function fromACP(session: Json, opts: AcpOptions = {}): Checkout {
  const texts: TextBlock[] = [];
  const lines: Line[] = (session.line_items ?? []).map((li: Json, i: number): Line => {
    const where = `$.line_items[${i}]`;
    const lineTexts: TextBlock[] = [];
    if (typeof li.name === "string") lineTexts.push({ where: `${where}.name`, text: li.name, format: "plain" });
    if (typeof li.description === "string") lineTexts.push({ where: `${where}.description`, text: li.description, format: "plain" });
    (li.disclosures ?? []).forEach((d: Json, j: number) => {
      if (typeof d.content === "string") lineTexts.push({ where: `${where}.disclosures[${j}]`, text: d.content, format: d.content_type === "markdown" ? "markdown" : "plain" });
    });
    texts.push(...lineTexts);

    const hit = lineTexts.map((t) => findRecurring(t.text)).find(Boolean);
    return {
      id: String(li.id),
      title: li.name ?? li.item?.name ?? String(li.item?.id ?? li.id),
      quantity: Number(li.quantity ?? li.item?.quantity ?? 1),
      unitAmount: li.unit_amount ?? li.item?.unit_amount,
      total: amountOf(li.totals, "total"),
      sku: li.sku ?? li.product_id,
      parentId: li.parent_id,
      recurring: hit && {
        source: "text",
        evidence: hit.evidence,
        amount: hit.amount,
        interval: hit.interval,
        trial: hit.trial,
        cancellation: { described: hit.mentionsCancel },
      },
    };
  });

  (session.messages ?? []).forEach((msg: Json, i: number) => {
    if (typeof msg.content === "string") texts.push({ where: `$.messages[${i}]`, text: msg.content, format: msg.content_type === "markdown" ? "markdown" : "plain" });
  });

  const totals: Json[] = session.totals ?? [];
  const fees: Fee[] = totals.filter((t) => t.type === "fee").map((t) => ({ label: t.display_text ?? "Fee", amount: t.amount }));

  return {
    protocol: "acp",
    merchant: opts.merchant,
    currency: String(session.currency ?? "usd").toUpperCase(),
    status: session.status,
    priceFinal: session.status === READY,
    lines,
    fees,
    subtotal: amountOf(totals, "subtotal"),
    discounts: sumOf(totals, "discount"),
    itemDiscounts: sumOf(totals, "items_discount"),
    shipping: amountOf(totals, "fulfillment"),
    tax: amountOf(totals, "tax"),
    tip: amountOf(totals, "tip"),
    giftWrap: amountOf(totals, "gift_wrap"),
    storeCredit: amountOf(totals, "store_credit"),
    total: amountOf(totals, "total") ?? 0,
    shipToPostalCode: session.fulfillment_details?.address?.postal_code,
    expiresAt: session.expires_at,
    texts,
  };
}

function amountOf(totals: Json[] | undefined, type: string): number | undefined {
  const hits = (totals ?? []).filter((t) => t.type === type);
  return hits.length ? hits.reduce((s, t) => s + Number(t.amount), 0) : undefined;
}

function sumOf(totals: Json[] | undefined, type: string): number | undefined {
  const hits = (totals ?? []).filter((t) => t.type === type);
  // ACP examples state discounts as positive amounts; take the magnitude.
  return hits.length ? hits.reduce((s, t) => s + Math.abs(Number(t.amount)), 0) : undefined;
}
