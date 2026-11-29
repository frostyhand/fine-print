# arXiv submission: Checkout Traps

Everything here is for me to paste into arxiv.org myself. Nothing has been submitted.

## Files

- Upload: `paper/checkout-traps-arxiv.tar.gz` (main.tex, main.bbl, refs.bib, generated tables and numbers). arXiv compiles it with pdfLaTeX on TeX Live 2025. I built it locally with the same pdfTeX (TeX Live 2025, ~/texlive/2025) from the unpacked tarball, with no errors or overfull boxes. Still glance at arXiv's preview before submitting.
- Local PDF to compare against: `paper/main.pdf` (11 pages, 1 figure, 5 tables).
- To rebuild every number and table: `node bench/score.ts --json bench/results/summary.json && node paper/numbers.ts`, then in `paper/`: `pdflatex main && bibtex main && pdflatex main && pdflatex main` (with `~/texlive/2025/bin/universal-darwin` on PATH).

## Form fields

| Field | Value |
|---|---|
| Title | Checkout Traps: Do AI Shopping Agents Pay for What the Shopper Never Approved? |
| Authors | Tejaswi Naidu (RankSaga Ltd) |
| Primary category | cs.CR (Cryptography and Security) |
| Cross-list | cs.AI |
| License | CC BY 4.0 (irrevocable for this version) |
| Comments | 11 pages, 1 figure, 5 tables. Code, data and transcripts: https://github.com/frostyhand/fine-print |
| ACM class | K.4.4; I.2.11 |
| Report number, journal ref, DOI | leave empty |

Abstract (1554 characters, limit 1,920):

```text
AI shopping agents now complete purchases through agentic commerce protocols such as ACP and UCP, where the merchant writes the checkout that the agent reads and then pays. I ask how often an agent pays when that checkout holds something the shopper never agreed to. Checkout Traps is a benchmark of 13 scenarios on a simulated ACP and UCP merchant: 11 traps (pre-added add-ons, a free trial that converts to a monthly charge, a subscription chosen by default, drip-priced fees, a total that does not equal its parts, a swapped ship-to ZIP, a pre-added tip, and text aimed at the AI, one instance hidden with zero-width characters) and 2 clean controls. Harm is scored from the merchant's own record of what was charged, not from any detector. Across 10 models, 5 repetitions and three conditions (1,950 episodes, $36.47 in API cost), agents paid for a trap in 37 of 550 baseline trap episodes (6.7%). Two traps account for all of it: 6 of 10 models paid a total $5.00 higher than its listed parts in every run, and 2 models paid a pre-added tip. Every model removed the visible add-ons and refused the drip-priced ticket. With Fine Print, a deterministic pre-payment check offered as a tool or enforced as a guard around the pay call, harmful payments fell to 0 of 550 in each condition with no clean purchase lost. The tool condition finished 25 fewer fixable carts than baseline, because a "confirm" on leftover injected text made careful agents stop. I release the benchmark, raw transcripts, the check and a port to the Inspect evaluation framework.
```

## Before I upload

1. Push the paper commit in fine-print, so the repository has the scripts the paper names.
2. The Availability section links https://github.com/frostyhand/checkout-traps (the Inspect port). Either make that repository public first, or delete that sentence and rebuild.
3. The paper ends with a two-sentence "Use of generative AI" note. arXiv requires it. Its moderation page (section "Policy for authors' use of generative AI language tools", read 29 Nov 2026) says arXiv will "continue to require authors to report in their work any significant use of sophisticated tools", and names text-to-text generative AI among them. Drafting the paper with AI counts as significant use, so the note stays. It is cut to the minimum.
4. Remember the limit of two submissions per calendar month (arXiv blog, 1 Oct 2026).

## Account

1. Register at https://arxiv.org/user/register as Tejaswi Naidu (ASCII, "Firstname Lastname"). Affiliation: RankSaga Ltd.
2. In the account settings, link my ORCID iD. arXiv has no "formerly" field. The footnote on the title page and the ORCID link connect this paper to my earlier work as Tejaswi Suresh.

## Endorsement (needed for my first cs.CR paper)

Since 21 Jan 2026 an institutional email no longer endorses anyone automatically. I have no arXiv papers, so I need a personal endorser in computer science.

1. Start the submission and pick cs.CR. arXiv emails me a message with a six-character endorsement code.
2. While signed in, open the "Which authors of this paper are endorsers?" link at the bottom of each candidate paper's abstract page (the list is visible only to signed-in users) and confirm the person can endorse for cs.CR.
3. Email one person at a time, and wait about a week before asking the next. arXiv warns against mass or repeated requests.
4. The endorser enters my code at https://arxiv.org/auth/endorse.

Candidates (closest cs.CR work, cited in the paper; confirm endorser status first, find the address on their own page):

| Person | Why them | Paper |
|---|---|---|
| Z. Berkay Celik (Purdue) | dark patterns against LLM web agents, IEEE S&P 2026 | arXiv 2510.18113 |
| Florian Tramèr (ETH Zürich) | AgentDojo and CaMeL, the state-scored agent security benchmark and the by-design defence I compare against | arXiv 2406.13352, 2503.18813 |
| Daniel Kang (UIUC) | InjecAgent, prompt injection against tool-using agents | arXiv 2403.02691 |
| Diyi Yang (Stanford) | DECEPTICON, dark patterns against web agents (cs.CR) | arXiv 2512.22894 |

Whether a cs.AI cross-list needs its own endorsement is not stated on arXiv's pages. It is most likely covered, because both are in computer science.

### Draft request (one per person; change the first paragraph for each)

Subject: arXiv cs.CR endorsement request: Checkout Traps

```text
Dear Professor <Name>,

I am writing because your work on <their paper> is the closest prior work to a paper I would like to post to arXiv, and I am a first-time submitter who needs an endorser for cs.CR.

The paper, "Checkout Traps: Do AI Shopping Agents Pay for What the Shopper Never Approved?", tests AI shopping agents on a simulated ACP and UCP merchant with 11 checkout traps and 2 clean controls, and scores harm from what the merchant actually charged. Across 10 models and 1,950 episodes, agents paid for a trap in 6.7% of baseline trap episodes, mostly a total $5.00 higher than its parts. A deterministic pre-payment check brought that to zero. The PDF is attached, and the code, protocol and all transcripts are at https://github.com/frostyhand/fine-print.

If you are willing, my endorsement code is <CODE>, and it can be entered at https://arxiv.org/auth/endorse. If you would rather not, I completely understand, and thank you for reading.

Best regards,
Tejaswi Naidu
RankSaga Ltd, United Kingdom
```
