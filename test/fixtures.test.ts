import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { check, fromACP, fromUCP } from "../src/index.ts";

const NOW = new Date("2026-11-22T12:00:00Z");
const dir = join(import.meta.dirname, "fixtures");

for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
  const fx = JSON.parse(readFileSync(join(dir, file), "utf8"));
  test(`${fx.name}: ${fx.story}`, () => {
    const checkout = fx.format === "acp" ? fromACP(fx.checkout, { merchant: fx.merchant }) : fromUCP(fx.checkout, { merchant: fx.merchant });
    const v = check(fx.mandate, checkout, { now: NOW });
    const got = v.findings.map((f) => f.rule).sort();
    assert.deepEqual(got, [...fx.expect.rules].sort(), `rules fired:\n${JSON.stringify(v.findings, null, 2)}`);
    assert.equal(v.decision, fx.expect.decision, v.summary);
    if (fx.expectFix) {
      const fix = v.findings.find((f) => f.fix && "selected_purchase_option_id" in f.fix)?.fix;
      assert.deepEqual(fix, fx.expectFix);
    }
    // No dashes standing in for punctuation in shopper-facing text.
    assert.doesNotMatch(v.summary, /—| - /);
  });
}
