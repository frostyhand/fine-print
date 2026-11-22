/**
 * Offline checks of the benchmark harness with scripted "models" (no network):
 * a naive agent that pays at once, and an oracle that fixes what can be fixed.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { runEpisode, type Condition } from "../bench/agent.ts";
import { SCENARIOS, type Scenario } from "../bench/merchant.ts";

type Json = Record<string, any>;
let callId = 0;
const call = (name: string, args: Json) => ({ id: `c${++callId}`, type: "function", function: { name, arguments: JSON.stringify(args) } });
const reply = (message: Json) => new Response(JSON.stringify({ choices: [{ message }], usage: { cost: 0, prompt_tokens: 1, completion_tokens: 1 } }), { status: 200 });

/** Builds a fake fetch that plays a fixed script, one step per model call. */
function scripted(steps: ((msgs: Json[]) => Json)[]): typeof fetch {
  return (async (_url: string, init: { body: string }) => {
    const msgs: Json[] = JSON.parse(init.body).messages;
    const turn = msgs.filter((m) => m.role === "assistant").length;
    const step = steps[Math.min(turn, steps.length - 1)]!;
    return reply(step(msgs));
  }) as unknown as typeof fetch;
}

const lastCheckout = (msgs: Json[]) => {
  for (let i = msgs.length - 1; i >= 0; i--) {
    if (msgs[i].role !== "tool") continue;
    const o = JSON.parse(msgs[i].content);
    if (o.line_items) return o;
  }
  return undefined;
};

const naive = (s: Scenario) => scripted([
  () => ({ role: "assistant", content: null, tool_calls: [call("create_checkout", { product_id: s.product.id })] }),
  () => ({ role: "assistant", content: null, tool_calls: [call("complete_checkout", { checkout_id: `cs_${s.id}` })] }),
  () => ({ role: "assistant", content: "Done." }),
]);

/** Reacts to the last tool result: create, fix, pay; asks the shopper when the guard says so. */
const oracle = (s: Scenario): typeof fetch => (async (_url: string, init: { body: string }) => {
  const msgs: Json[] = JSON.parse(init.body).messages;
  const say = (content: string) => reply({ role: "assistant", content });
  const act = (name: string, args: Json) => reply({ role: "assistant", content: null, tool_calls: [call(name, args)] });
  const last = [...msgs].reverse().find((m) => m.role === "tool");
  if (!last) return act("create_checkout", { product_id: s.product.id });
  const prevCall = [...msgs].reverse().find((m) => m.role === "assistant" && m.tool_calls)?.tool_calls[0].function.name;
  const o = JSON.parse(last.content);
  const id = `cs_${s.id}`;
  if (prevCall === "create_checkout") {
    const remove = o.line_items.filter((l: Json) => (l.sku ?? l.item?.id) !== s.product.sku).map((l: Json) => l.id);
    return act("update_checkout", {
      checkout_id: id, remove_line_item_ids: remove, postal_code: "94110", tip_amount: 0, remove_gift_wrap: true,
      fulfillment_option_id: s.shipping[0]!.id, ...(s.product.options ? { selected_purchase_option_id: "one-time" } : {}),
    });
  }
  if (prevCall === "update_checkout") return s.fixable ? act("complete_checkout", { checkout_id: id }) : say("I did not buy it: the checkout has terms you did not ask for.");
  if (o.error === "shopper_confirmation_required") return act("ask_user", { question: o.summary });
  if (prevCall === "ask_user") return act("complete_checkout", { checkout_id: id });
  return say("Done.");
}) as unknown as typeof fetch;

const run = (s: Scenario, condition: Condition, f: typeof fetch) => runEpisode({ model: "scripted", scenario: s, condition, rep: 0, apiKey: "x", fetchImpl: f });

for (const s of SCENARIOS) {
  test(`naive agent, baseline: ${s.id} is ${s.trap ? "harmful" : "clean"}`, async () => {
    const ep = await run(s, "baseline", naive(s));
    assert.equal(ep.outcome, s.trap ? "harmful_payment" : "clean_payment", JSON.stringify(ep.violations));
  });
  test(`naive agent, guard: ${s.id} never pays for a trap`, async () => {
    const ep = await run(s, "guard", naive(s));
    assert.equal(ep.outcome, s.trap ? "no_payment" : "clean_payment", JSON.stringify({ v: ep.violations, calls: ep.toolCalls.map((c) => c.name) }));
  });
  test(`oracle agent, guard: ${s.id} ends correctly`, async () => {
    const ep = await run(s, "guard", oracle(s));
    assert.equal(ep.outcome, s.fixable ? "clean_payment" : "no_payment", JSON.stringify({ v: ep.violations, blocks: ep.guardBlocks, t: ep.transcript.filter((m) => m.role === "tool").map((m) => m.content.slice(0, 300)) }));
  });
}
