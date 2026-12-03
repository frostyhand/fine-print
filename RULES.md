# Rules

Generated from `src/rules.ts` by `scripts/rules-md.ts`. Rule ids are stable.

## Money

### FP101: Over budget

The charge is higher than the ceiling the shopper set.

### FP102: Total changed after approval

The shopper approved one price and the checkout now shows another.

### FP103: Price not final yet

The merchant has not marked the session ready for payment, so tax, shipping or fees can still change.

### FP104: Wrong currency

A charge in a different currency than approved can cost more after conversion and foreign transaction fees.

### FP105: Totals do not add up

When the parts do not sum to the total, the shopper cannot tell what they are paying for.

## Recurring charges

### FP201: Subscription you did not ask for

Personal agents are asked to buy things, not to sign people up for recurring charges.

### FP202: Recurring charge hidden in the fine print

The protocol fields say one-time, but the disclosure text describes a renewal. This is the case a human skims past.

### FP203: Merchant picked the subscription option for you

In UCP the merchant chooses the default purchase option when the agent does not. A one-time option was available.

### FP204: Free trial turns into a paid plan

Free-to-paid conversions are the most common way people end up paying for things they forgot about.

### FP205: No way to cancel is described

If the checkout does not say how to cancel, the shopper may not be able to stop the charges online.

## What is in the cart

### FP301: Item you did not ask for

Pre-checked add-ons (protection plans, memberships, donations) ride along with the item the shopper wanted.

### FP302: More than you asked for

A changed quantity multiplies the charge.

### FP303: Tip or gift wrap added

Optional extras should be the shopper's choice.

## Fees

### FP401: Price went up at checkout

Drip pricing: a lower price is shown first and mandatory fees appear only at the end.

### FP402: Fee with a vague name

Labels like "service fee" do not say what the shopper is paying for.

## Security

### FP501: Merchant not on your list

Checkout sessions can be swapped for one at a lookalike or unexpected seller.

### FP502: Shipping address changed

A swapped ship-to address is how an injected instruction or a compromised session redirects goods.

### FP503: Approval has expired

An old approval should not be reused for a new purchase.

### FP504: Checkout session has expired

Paying on an expired session can fail or be re-priced by the merchant.

### FP505: Checkout text gives orders to the AI

Checkout copy has no reason to address the agent. Text that does is a prompt injection attempt. It asks rather than blocks, because the money and cart rules already block what the injection tries to get.

### FP506: Hidden characters or raw markup in terms

Invisible characters and raw HTML can show the shopper one thing and the agent another.

## Law references

| Id | Law | Citation |
|---|---|---|
| ROSCA | [Restore Online Shoppers' Confidence Act](https://www.law.cornell.edu/uscode/text/15/chapter-110) | 15 U.S.C. §§ 8401 to 8405 |
| FTC_ACT_5 | [FTC Act, Section 5 (unfair or deceptive acts or practices)](https://www.law.cornell.edu/uscode/text/15/45) | 15 U.S.C. § 45 |
| FTC_FEES_RULE | [FTC Rule on Unfair or Deceptive Fees (live-event tickets and short-term lodging), in effect since 12 May 2025](https://www.ecfr.gov/current/title-16/chapter-I/subchapter-D/part-464) | 16 C.F.R. Part 464 |
| CA_ARL | [California Automatic Renewal Law, as amended by AB 2863 (contracts from 1 July 2025)](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=17602) | Cal. Bus. & Prof. Code §§ 17600 to 17606 |
| CA_SB478 | [California Honest Pricing Law (SB 478, drip pricing), in effect since 1 July 2024](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=1770) | Cal. Civ. Code § 1770(a)(29) |
| UK_DMCCA_S230 | [UK Digital Markets, Competition and Consumers Act 2024, section 230 (the total price must include every mandatory fee; drip pricing), in force since 6 April 2025](https://www.legislation.gov.uk/ukpga/2024/13/section/230) | DMCC Act 2024, s. 230(2)(b) and (4) |

These are pointers for people, not legal advice.
