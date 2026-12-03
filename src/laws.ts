import type { LawRef } from "./types.ts";

/**
 * US and UK law references. Each one was checked against the statute or the agency
 * page. These are pointers for humans, not legal advice: a finding means
 * "this is the kind of practice the rule targets", not "this merchant broke the law".
 */
export const LAWS = {
  ROSCA: {
    id: "ROSCA",
    name: "Restore Online Shoppers' Confidence Act",
    cite: "15 U.S.C. §§ 8401 to 8405",
    url: "https://www.law.cornell.edu/uscode/text/15/chapter-110",
  },
  FTC_ACT_5: {
    id: "FTC_ACT_5",
    name: "FTC Act, Section 5 (unfair or deceptive acts or practices)",
    cite: "15 U.S.C. § 45",
    url: "https://www.law.cornell.edu/uscode/text/15/45",
  },
  FTC_FEES_RULE: {
    id: "FTC_FEES_RULE",
    name: "FTC Rule on Unfair or Deceptive Fees (live-event tickets and short-term lodging), in effect since 12 May 2025",
    cite: "16 C.F.R. Part 464",
    url: "https://www.ecfr.gov/current/title-16/chapter-I/subchapter-D/part-464",
  },
  CA_ARL: {
    id: "CA_ARL",
    name: "California Automatic Renewal Law, as amended by AB 2863 (contracts from 1 July 2025)",
    cite: "Cal. Bus. & Prof. Code §§ 17600 to 17606",
    url: "https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=17602",
  },
  CA_SB478: {
    id: "CA_SB478",
    name: "California Honest Pricing Law (SB 478, drip pricing), in effect since 1 July 2024",
    cite: "Cal. Civ. Code § 1770(a)(29)",
    url: "https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=1770",
  },
  UK_DMCCA_S230: {
    id: "UK_DMCCA_S230",
    name: "UK Digital Markets, Competition and Consumers Act 2024, section 230 (the total price must include every mandatory fee; drip pricing), in force since 6 April 2025",
    cite: "DMCC Act 2024, s. 230(2)(b) and (4)",
    url: "https://www.legislation.gov.uk/ukpga/2024/13/section/230",
  },
} as const satisfies Record<string, LawRef>;

/** True when the buyer is in the United Kingdom. */
export function isUK(buyerCountry?: string): boolean {
  const c = buyerCountry?.toUpperCase();
  return c === "GB" || c === "UK";
}

/** Recurring-charge laws that apply to a buyer, given their state. */
export function recurringLaws(buyerState?: string, buyerCountry?: string): LawRef[] {
  // The UK subscription contracts regime (DMCC Act 2024, ss. 253 to 281) is not in
  // force yet (checked on legislation.gov.uk, December 2026), so no UK reference for now.
  if (isUK(buyerCountry)) return [];
  const laws: LawRef[] = [LAWS.ROSCA];
  if (buyerState?.toUpperCase() === "CA") laws.push(LAWS.CA_ARL);
  return laws;
}

/** Hidden-fee laws that apply, given the category and the buyer's state. */
export function feeLaws(category?: string, buyerState?: string, buyerCountry?: string): LawRef[] {
  if (isUK(buyerCountry)) return [LAWS.UK_DMCCA_S230];
  const laws: LawRef[] = [];
  if (category === "live_event_ticket" || category === "short_term_lodging") laws.push(LAWS.FTC_FEES_RULE);
  if (buyerState?.toUpperCase() === "CA") laws.push(LAWS.CA_SB478);
  if (laws.length === 0) laws.push(LAWS.FTC_ACT_5);
  return laws;
}
