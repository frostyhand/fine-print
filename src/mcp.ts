#!/usr/bin/env node
/**
 * Fine Print MCP server (stdio). Gives any MCP-capable shopping agent a
 * pre-payment check it can call right before it pays.
 */
import { McpServer } from "@modelcontextprotocol/server";
import { StdioServerTransport } from "@modelcontextprotocol/server/stdio";
import { z } from "zod";
import { fromACP } from "./adapters/acp.ts";
import { fromUCP } from "./adapters/ucp.ts";
import { check, VERSION } from "./check.ts";
import { RULES } from "./rules.ts";
import type { Checkout, Mandate } from "./types.ts";

const mandateSchema = z.object({
  maxTotal: z.number().int().describe("Most the shopper will pay in total, in minor units (cents for USD)."),
  currency: z.string().describe("ISO 4217 code, for example USD."),
  approvedTotal: z.number().int().optional().describe("The total the shopper saw and approved, in minor units."),
  tolerance: z.number().int().optional().describe("Allowed difference from approvedTotal, in minor units."),
  items: z.array(z.object({ match: z.string(), maxQuantity: z.number().int().optional() })).optional()
    .describe("What the shopper asked for. A cart line matches when its title, SKU or id contains `match`."),
  allowRecurring: z.boolean().optional().describe("True only if the shopper asked for a subscription or membership."),
  allowedMerchants: z.array(z.string()).optional(),
  shipToPostalCode: z.string().optional().describe("The ZIP code the shopper approved shipping to."),
  expiresAt: z.string().optional().describe("RFC 3339 time after which this approval is no longer valid."),
  advertisedPrice: z.number().int().optional().describe("The price shown on the listing before checkout, in minor units."),
  category: z.enum(["general", "live_event_ticket", "short_term_lodging"]).optional(),
  buyerState: z.string().length(2).optional().describe("Two-letter US state of the shopper, for example CA."),
  buyerCountry: z.string().length(2).optional().describe("Two-letter country of the shopper (ISO 3166-1), for example GB. GB cites UK law. Default: US."),
});

const server = new McpServer({ name: "fine-print", version: VERSION });

server.registerTool(
  "check_checkout",
  {
    title: "Check a checkout before paying",
    description:
      "Call this right before you pay for anything on a shopper's behalf. Pass the merchant's checkout (ACP checkout session or UCP checkout JSON, exactly as the merchant returned it) and what the shopper approved. " +
      "Returns decision: block (do not pay), confirm (show `summary` to the shopper and pay only on an explicit yes) or allow. " +
      "It catches subscriptions and free trials the shopper did not ask for, add-ons, fees that appear only at checkout, totals that changed or do not add up, a changed shipping address, and checkout text that gives instructions to the AI. " +
      "Before paying, call it again and compare `digest`: if it changed, the checkout changed.",
    inputSchema: z.object({
      format: z.enum(["acp", "ucp"]).describe("Which protocol the checkout object uses."),
      checkout: z.record(z.string(), z.any()).describe("The checkout object exactly as the merchant returned it."),
      merchant: z.string().optional().describe("The merchant domain you are buying from, for example shop.example.com."),
      mandate: mandateSchema,
    }),
  },
  async ({ format, checkout, merchant, mandate }) => {
    const normalized: Checkout = format === "acp" ? fromACP(checkout, { merchant }) : fromUCP(checkout, { merchant });
    const verdict = check(mandate as Mandate, normalized);
    return {
      content: [{ type: "text", text: `${verdict.decision.toUpperCase()}\n\n${verdict.summary}\n\n${JSON.stringify(verdict, null, 2)}` }],
      structuredContent: verdict as unknown as Record<string, unknown>,
    };
  },
);

server.registerTool(
  "list_rules",
  {
    title: "List Fine Print rules",
    description: "Lists every check Fine Print runs, why it matters to the shopper, and the US law it relates to where there is one.",
    inputSchema: z.object({}),
  },
  async () => {
    const rules = RULES.map((r) => ({ id: r.id, title: r.title, why: r.why, category: r.category }));
    return { content: [{ type: "text", text: JSON.stringify(rules, null, 2) }], structuredContent: { rules } };
  },
);

await server.connect(new StdioServerTransport());
