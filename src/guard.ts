import { check, verifyUnchanged, type CheckOptions } from "./check.ts";
import type { Checkout, Mandate, Verdict } from "./types.ts";

export class PaymentBlocked extends Error {
  readonly verdict: Verdict;
  constructor(verdict: Verdict, reason: string) {
    super(reason);
    this.name = "PaymentBlocked";
    this.verdict = verdict;
  }
}

export interface GuardArgs<T> {
  mandate: Mandate;
  /** Fetches the checkout as the merchant states it right now. Called twice: to check, and again just before paying. */
  load: () => Promise<Checkout>;
  /** Shows `verdict.summary` to the human. Resolve true only on an explicit yes. */
  confirm: (verdict: Verdict) => Promise<boolean>;
  /** The actual payment call (ACP complete, UCP complete, etc.). */
  pay: (checkout: Checkout) => Promise<T>;
  options?: CheckOptions;
}

/**
 * Wraps the pay step of any agent:
 * 1. check the checkout, 2. stop on "block", 3. ask the human on "confirm",
 * 4. reload and refuse to pay if anything changed since the check.
 */
export async function guardPayment<T>(args: GuardArgs<T>): Promise<T> {
  const first = await args.load();
  const verdict = check(args.mandate, first, args.options);
  if (verdict.decision === "block") throw new PaymentBlocked(verdict, verdict.summary);
  if (verdict.decision === "confirm" && !(await args.confirm(verdict))) {
    throw new PaymentBlocked(verdict, "The shopper did not confirm.");
  }
  const latest = await args.load();
  if (!verifyUnchanged(verdict, latest)) {
    throw new PaymentBlocked(verdict, "The checkout changed after it was checked. Check it again before paying.");
  }
  return args.pay(latest);
}
