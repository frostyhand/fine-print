/**
 * Core types. All money is an integer in ISO 4217 minor units (cents for USD),
 * matching both ACP (`amount`) and UCP (`amount.json`).
 */

/** What the human actually approved. The agent builds this before it shops. */
export interface Mandate {
  /** Hard ceiling for the all-in charge (items, fees, tax, shipping). */
  maxTotal: number;
  /** ISO 4217 code, e.g. "USD". */
  currency: string;
  /** The total the human saw and approved, if they approved a specific cart. */
  approvedTotal?: number;
  /** Allowed drift from approvedTotal, in minor units. Default 0. */
  tolerance?: number;
  /**
   * What the human asked for. A line matches when its title, SKU or id
   * contains `match` (case-insensitive). Omit to skip item checks.
   */
  items?: MandateItem[];
  /** The human explicitly asked for a subscription or membership. Default false. */
  allowRecurring?: boolean;
  /** Merchant identifiers (domain or id) the human allowed. Omit to allow any. */
  allowedMerchants?: string[];
  /** Ship-to ZIP the human approved. A different ZIP at checkout blocks. */
  shipToPostalCode?: string;
  /** RFC 3339. A mandate past this time blocks. */
  expiresAt?: string;
  /** Price the agent saw on the listing, before checkout. Used for drip pricing checks. */
  advertisedPrice?: number;
  /** What is being bought. Live-event tickets and short-term lodging fall under 16 CFR Part 464. */
  category?: Category;
  /** Two-letter US state of the buyer, e.g. "CA". Adds state-law references. */
  buyerState?: string;
  /**
   * ISO 3166-1 alpha-2 country of the buyer, e.g. "GB". Default: United States.
   * "GB" (or "UK") cites UK law instead of US law for fee findings, and counts VAT
   * as part of the price for drip pricing, as UK law does.
   */
  buyerCountry?: string;
}

export interface MandateItem {
  match: string;
  maxQuantity?: number;
}

export type Category = "general" | "live_event_ticket" | "short_term_lodging";

export interface Recurring {
  /** "structured" when the protocol said so in a field, "text" when found only in prose. */
  source: "structured" | "text";
  /** ISO 8601 duration (P1M) or a plain word (monthly) when known. */
  interval?: string;
  /** Amount of each renewal, minor units, when known. */
  amount?: number;
  /** RFC 3339, when the first renewal charge happens, when known. */
  startsAt?: string;
  /** True when the first period is free or discounted and then converts to a paid plan. */
  trial?: boolean;
  /** Whether the checkout told the buyer how to cancel. */
  cancellation?: { described: boolean; online?: boolean; url?: string };
  /** The text that revealed the recurring charge (for "text" findings). */
  evidence?: string;
}

export interface Line {
  id: string;
  title: string;
  quantity: number;
  /** Per-unit price, minor units. */
  unitAmount?: number;
  /** Line total, minor units. */
  total?: number;
  sku?: string;
  parentId?: string;
  recurring?: Recurring;
  /**
   * UCP only: a one-time purchase option the agent could switch this line to,
   * when the merchant defaulted it to a subscription.
   */
  oneTimeOptionId?: string;
  /** UCP only: the selected purchase option id. */
  selectedOptionId?: string;
}

export interface Fee {
  label: string;
  amount: number;
}

export interface TextBlock {
  /** JSONPath-like pointer to where the text came from, e.g. "$.line_items[0].disclosures[0]". */
  where: string;
  text: string;
  /** Markdown or HTML content may carry raw markup. */
  format?: "plain" | "markdown" | "html";
}

/** A protocol-neutral view of a checkout, built by an adapter. */
export interface Checkout {
  protocol: "acp" | "ucp" | "normalized";
  merchant?: string;
  currency: string;
  status?: string;
  /** False when the merchant says the session is not yet ready for payment. */
  priceFinal: boolean;
  lines: Line[];
  fees: Fee[];
  subtotal?: number;
  /** Order-level discounts, as a positive number. */
  discounts?: number;
  /** Line-item discounts, as a positive number. Specs differ on whether subtotal already includes these. */
  itemDiscounts?: number;
  shipping?: number;
  tax?: number;
  tip?: number;
  giftWrap?: number;
  storeCredit?: number;
  total: number;
  shipToPostalCode?: string;
  expiresAt?: string;
  /** Every buyer-facing string worth scanning: disclosures, messages, descriptions, policies. */
  texts: TextBlock[];
}

export type Severity = "block" | "confirm" | "note";
export type Decision = "allow" | "confirm" | "block";

export interface LawRef {
  id: string;
  name: string;
  cite: string;
  url: string;
}

export interface Finding {
  rule: string;
  severity: Severity;
  title: string;
  /** Plain-language explanation a person can read in a confirmation dialog. */
  detail: string;
  lineId?: string;
  where?: string;
  laws?: LawRef[];
  /** A concrete, safe change the agent can make instead, when one exists. */
  fix?: Record<string, unknown>;
}

export interface Verdict {
  decision: Decision;
  findings: Finding[];
  /** What the human is agreeing to, in plain words. Show it verbatim before paying. */
  summary: string;
  /** SHA-256 of the canonical checkout. Pass it to verifyUnchanged() right before paying. */
  digest: string;
  checkedAt: string;
  version: string;
}

export interface Rule {
  id: string;
  title: string;
  /** Why this matters to the shopper. */
  why: string;
  category: "money" | "recurring" | "cart" | "fees" | "security";
  check(ctx: RuleContext): Finding[];
}

export interface RuleContext {
  mandate: Mandate;
  checkout: Checkout;
  now: Date;
}
