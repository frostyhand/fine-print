/**
 * Every ACP fixture must be a valid CheckoutSession under the published
 * ACP 2026-04-17 schema (vendored in test/schemas, Apache-2.0, from
 * github.com/agentic-commerce-protocol/agentic-commerce-protocol).
 * The traps are things a spec-valid merchant can send, not malformed input.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const here = import.meta.dirname;
const schema = JSON.parse(readFileSync(join(here, "schemas", "acp-2026-04-17.agentic_checkout.json"), "utf8"));
const ajv = new Ajv2020({ strict: false, allErrors: true });
(addFormats as unknown as (a: Ajv2020) => void)(ajv);
ajv.addSchema(schema, "acp");
const validate = ajv.getSchema("acp#/$defs/CheckoutSession")!;

for (const file of readdirSync(join(here, "fixtures")).filter((f) => f.startsWith("acp-")).sort()) {
  const fx = JSON.parse(readFileSync(join(here, "fixtures", file), "utf8"));
  test(`${fx.name} is a valid ACP 2026-04-17 CheckoutSession`, () => {
    const ok = validate(fx.checkout);
    assert.ok(ok, JSON.stringify(validate.errors?.slice(0, 5), null, 2));
  });
}
