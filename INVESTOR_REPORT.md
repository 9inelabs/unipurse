# UniPurse — Investor Overview

*Prepared as a product and market overview based on the current build, September 2026. Sections marked **[FOUNDER TO COMPLETE]** require information only the founding team can provide (financials, team bios, funding ask) — these have been left as structured placeholders rather than invented, and should be filled in before this document is shared externally.*

---

## 1. Executive Summary

UniPurse is a mobile-first fintech app (iOS + Android) that digitizes **Ajo/Esusu/Adashe** — the rotating savings and credit association (ROSCA) model that has operated informally across Nigeria for generations, and remains one of the most widely used savings mechanisms in the country today. UniPurse rebuilds this trusted, culturally embedded practice as a structured digital product, solving its two structural weaknesses — **default risk** and **lack of transparency** — with an automated contribution/payout engine, hard payout enforcement (a round cannot disburse until every member has paid), and a portable trust-score reputation system.

The product is fully designed and built end-to-end (onboarding, KYC, group formation, contribution tracking, payout scheduling, default handling, trust scoring, in-app chat, support tooling) and is in final pre-launch hardening. The core remaining work before public launch is wiring in live payment rails, completing regulatory/compliance groundwork, and finishing backend security verification — detailed transparently in Section 8.

**Product note**: an earlier version of this build included a bundled 10% insurance-pool mechanic (withholding 10% of every contribution to self-insure against defaults). This was deliberately removed prior to launch to simplify the product, remove the regulatory complexity of pooling member funds, and let members keep 100% of what they contribute. See Section 3.2 for how default handling works now, and Section 10 for insurance as a possible future opt-in product.

---

## 2. The Problem

Rotating savings groups are not a niche behavior in Nigeria — they are mainstream, large-scale, informal financial infrastructure that formal fintech has largely left untouched:

- Nigeria's financial exclusion rate was **26% in 2023, down from 32% in 2020** (EFInA Access to Financial Services Survey) — meaning tens of millions of adults still sit outside formal banking, while remaining financially active through informal channels.
- Historical EFInA data has put **informal-only financial service usage at roughly 14.8 million adults** nationally (National Financial Inclusion Strategy figures, EFInA-sourced), with informal savings participation cited as high as **~78% of surveyed savers** using mechanisms like Ajo/Esusu, savings collectors, and village savings groups at some point.
- Independent of exact figures (methodologies vary significantly year to year and source to source — treat these as directional, not precise), the consistent finding across every financial inclusion survey run in Nigeria is the same: **informal group savings is one of the largest, most persistent savings behaviors in the country**, and it has almost none of the structure, recourse, or protection that formal finance takes for granted.

**What breaks in a traditional (offline) Ajo circle:**
1. **No enforcement mechanism** when a member stops paying — the group simply absorbs the loss, or the leader is left chasing the money down personally.
2. **No real-time transparency** — tracking who has paid, who hasn't, and the payout order is usually a notebook or a WhatsApp group, prone to disputes and manipulation.
3. **No structured recovery process** — when someone defaults, what happens next is improvised, inconsistent, and often just social pressure.
4. **No portable trust record** — a reliable saver in one Ajo group has no way to carry that reputation into a new group, a loan application, or anywhere else.

UniPurse is purpose-built to solve exactly these four failure points digitally, for a savings behavior that Nigerians already trust and already do — the product does not need to convince anyone that group savings works; it needs to make the digital version safer and easier than the offline version they already run.

---

## 3. The Solution — How UniPurse Works

### 3.1 Circles (the core unit)
A **Circle** is a savings group. A Leader creates it, setting the contribution amount, frequency (weekly/monthly/custom), number of members, and payout order. Members join by search or invite link, previewing the terms before committing. Each cycle, every member contributes on schedule; once the round is fully collected, that round's designated recipient is paid out. The rotation continues until every member has received a payout once.

### 3.2 Default Handling & Trust Enforcement — UniPurse's answer to default risk
Rather than self-insuring against defaults (an earlier design — see the product note in Section 1), UniPurse enforces good behavior structurally and reputationally, and members keep 100% of what they contribute:

- **Hard payout gating**: a round cannot be disbursed until every member in that round has paid in full. This is enforced server-side, not a policy — there is no path for a partial pool to go out. This directly protects the group from the classic Ajo failure mode of a leader or member walking away with a partially-filled pot.
- **Escalating recovery process**: a member who misses a payment is notified immediately (push + in-app), and the rest of the circle is informed the round is on hold. If unresolved, the process escalates: a formal notice after 72 hours, BVN reporting to credit bureaus after 14 days, and potential legal recovery after 30 days for larger amounts.
- **Trust Score consequences**: a missed payment directly and visibly affects the defaulting member's Trust Score (Section 3.3) — a permanent, portable mark that follows them into every future circle they try to join, which is a stronger long-run deterrent than a one-time financial penalty.
- **Revenue mechanism**: a **2% service fee** is deducted from every payout — the only fee in the product. Because UniPurse no longer withholds or pools any portion of member contributions, it does not hold member funds in transit the way an insurance-pool model would — a simpler, lower-friction position for both users and regulators (see Section 9).

This is a deliberate trade-off: it forgoes the (defensible, but operationally and regulatorily heavier) story of "insurance bundled into savings" in favor of a simpler, cheaper-to-run, easier-to-explain product that still directly solves the two failure modes that matter most — money disappearing, and defaults with no consequence. Section 10 revisits insurance as a possible future opt-in premium product once there's real default-rate data to price it against.

### 3.3 Trust Score & Verification Tiers — now the product's central trust mechanism
Every user has a **Trust Score (0–100)**, visualized as a progress ring with labels (*Building → Good → Excellent → Trusted*), which reflects payment reliability over time. A tiered KYC system (Tier 1 → Tier 2) ties verification depth to platform trust and access. With the insurance-pool safety net removed (Section 3.2), this reputation ledger carries more of the product's trust-and-accountability weight than it originally did — it's the mechanism members actually see and rely on when deciding who to circle with, and it's one of UniPurse's most valuable long-term assets (Section 10's highest-leverage roadmap item is built directly on it).

### 3.4 Identity, Banking & Security
- Phone verification via SMS OTP.
- BVN (Bank Verification Number) and NIN (National Identity Number) capture as part of KYC.
- Bank account linking with name resolution against 20+ major Nigerian banks before an account is trusted for contributions/payouts.
- PIN-based login plus biometric (Face ID/fingerprint) unlock.

### 3.5 Retention & Community Features
- In-circle group chat for coordination between members.
- Push notifications for due payments, received payouts, and circle activity.
- Full receipts and transaction history for every contribution and payout.
- Leader tools: send reminders, manage members, view collection-speed and reliability analytics per circle.
- A full help/support system: searchable articles, ticketing, live support chat, and a formal dispute-resolution flow.

### 3.6 Design Quality
The app has a fully realized design system — light and dark mode (both hand-tuned, not auto-inverted), a custom floating tab bar, and staggered "premium" entrance animations across every screen, modeled on the polish level of leading Nigerian banking apps. This is worth noting to investors specifically because **execution and craft quality is itself a competitive signal** in a market where most Ajo-adjacent apps look unfinished — see Section 5.

---

## 4. Market Opportunity

*(Figures below are drawn from public sources cited inline; market-sizing methodology varies significantly between sources, so these should be treated as directional context for further diligence, not as a precise TAM calculation.)*

- **Population & connectivity base**: Nigeria's population is ~200M+, with smartphone penetration estimated at roughly **85%**, and cellular connections around **165 million** as of late 2025 (industry telecom reporting) — the addressable technical base for a mobile-first app is very large and growing.
- **Unbanked/underbanked population**: estimates place Nigeria's unbanked population at roughly **29–34% of adults** depending on source and year — tens of millions of people who are financially active but underserved by formal banking, which is precisely the population most likely to already participate in Ajo/Esusu.
- **Informal savings behavior**: as cited in Section 2, informal group savings participation is consistently reported as one of the largest financial behaviors in the country, cutting across income levels — this is not solely a "low-income/unbanked" product; salaried professionals and diaspora Nigerians run Ajo circles too.
- **Formal fintech savings market is large and growing but under-serves the *group* dynamic**: Nigeria's broader digital savings/fintech space (PiggyVest, Cowrywise, Kuda, and others) has demonstrated that Nigerians will adopt fintech savings products at scale when trust is established — PiggyVest and Cowrywise, both operating since 2016–2017, each serve millions of users. UniPurse's opportunity is to bring that same level of trust and polish specifically to the **group/rotational** savings model, which the largest incumbents treat as a secondary feature rather than their core product (see Section 5).

**Bottom line for investors**: UniPurse is not attempting to create a new savings behavior. It is digitizing a savings behavior that is already dominant, already trusted, and already practiced by tens of millions of Nigerians — the market risk is materially lower than a typical "build a new habit" fintech bet.

---

## 5. Competitive Landscape

| Player | Model | Relationship to UniPurse |
|---|---|---|
| **PiggyVest**, **Cowrywise** | Large, SEC-regulated digital savings platforms; individual locked/goal savings with interest, since 2016–2017, millions of users each. Cowrywise offers a "Savings Circles" feature for group saving. | Broad incumbents with strong brand trust, but group/rotational savings is a secondary feature bolted onto an individual-savings core product, not their primary design center. |
| **Kuda, FairMoney, OPay, PalmPay, Renmoney** | Neobanks / digital lenders with savings features and competitive interest rates (reported ~14–28% p.a. on locked products). | Adjacent competition for "where Nigerians keep their money" generally, not direct competitors on the rotational-group mechanic. |
| **Ajo App, Corral** | Purpose-built apps specifically for digitizing rotating savings groups (named directly in current market coverage of Nigerian savings apps). | These are UniPurse's closest direct competitors by category. A full feature-level teardown of these products is recommended as part of further diligence; based on public positioning, UniPurse's trust-score reputation ledger and hard payout-gating enforcement are not commonly advertised features in this category and represent a meaningful potential differentiator — this should be validated with a direct competitive audit before finalizing investor materials. |

**UniPurse's differentiation thesis:**
1. **Hard payout enforcement, not just tracking** — a round structurally cannot disburse a partial pool, closing off the classic "leader/member walks off with the money" failure mode that a plain digital ledger doesn't prevent.
2. **Trust Score as a portable reputation asset** — a mechanism most competitors in this specific category do not appear to foreground, and one with a clear expansion path into credit products (Section 10).
3. **Design and execution quality** — in a category where many competing apps look and feel unfinished, UniPurse's level of visual and interaction polish is a meaningful trust signal for a product asking users to route real money through it.
4. **Culturally specific positioning** — "run your Ajo" language and framing, rather than generic "group savings" fintech copy, is a deliberate choice to speak directly to the existing behavior rather than abstracting it away.
5. **Simpler fee structure** — a single, transparent 2% payout fee with no bundled deduction to explain, which is easier to market and easier for a first-time user to trust than a two-fee structure.

---

## 6. Business Model

- **Primary (and only) revenue line**: a 2% service fee deducted from every payout. There is no separate insurance contribution — members receive 98% of the full pool their circle collected, and UniPurse does not withhold or pool any other portion of a contribution. This also means UniPurse does not hold member funds in reserve between contribution and payout, which simplifies its regulatory posture relative to a pooled-funds model (Section 9).

### Illustrative unit economics (hypothetical, for modeling purposes only — not actual figures)
To illustrate how the fee model scales, not as a projection:

| Assumption | Value |
|---|---|
| Active circles | 10,000 |
| Average members per circle | 8 |
| Average contribution per member per cycle | ₦20,000 |
| Cycles completed per circle per year | 12 |

Under these illustrative assumptions, total contribution volume flowing through the platform annually would be **10,000 × 8 × ₦20,000 × 12 = ₦19.2 billion**, and the 2% fee applied directly to that volume (no longer reduced by a prior 10% withholding) would represent **≈ ₦384 million** in annual revenue. These numbers are placeholders to demonstrate the mechanism only — real projections require the founding team's actual go-to-market assumptions, CAC, and retention data.

**Future monetization paths** (see Section 10 for detail): interest-bearing wallet features, credit/lending products built on the Trust Score, B2B/cooperative licensing, and premium circle features for larger or business-oriented groups.

---

## 7. Product & Technical Architecture (summary)

- **Client**: React Native + Expo, single codebase targeting iOS and Android.
- **Backend**: Supabase (managed Postgres, authentication, and serverless Edge Functions).
- **Payments/banking infrastructure**: Paystack for bank account resolution and (planned) transaction rails; Termii for SMS/OTP delivery.
- **Monitoring**: Sentry for crash and error reporting.
- **Design system**: full light/dark theming, custom navigation and animation layer, built for a "flagship banking app" feel rather than a generic template UI.

This is a modern, maintainable stack chosen for speed of iteration and reliability, using established managed infrastructure (Supabase, Paystack) rather than custom-built backend/payments systems — reducing engineering risk for a small team while preserving room to migrate to custom infrastructure at scale.

---

## 8. Development Status & Path to Launch (transparent, by design)

Serious investors will diligence this regardless, so it's presented here directly rather than left to be discovered:

**Fully built and functional:**
- Complete onboarding, KYC data-capture flow, circle creation/joining, contribution/payout tracking with hard payout gating, default notification and recovery flow, trust scoring, in-circle chat, notifications, receipts, transaction history, help/support/dispute tooling, and a fully polished light/dark UI.

**Remaining before public launch:**
1. **Live payment rails** — contributions/payouts currently record in the database; the live Paystack charge/transfer integration for actually moving money is the single largest remaining build item.
2. **Live KYC verification** — BVN verification currently runs against a test-mode key; switching to a live verification key is required before KYC is real rather than simulated.
3. **Backend security hardening** — a few operations (e.g., cycle-restart record deletion, payout-order assignment) currently rely on database-level access rules that need a final security audit before handling real funds at scale.
4. **Legal & compliance documents** — Terms of Service and Privacy Policy are in progress, required for app store approval and for regulatory compliance given the volume of PII (BVN/NIN) collected.
5. **Regulatory posture** (see Section 9) — formal confirmation of the licensing/partnership structure under which UniPurse will process contribution and payout transactions.

None of these are open design questions — they are known, scoped implementation and compliance tasks with a clear path to completion.

---

## 9. Regulatory Considerations

UniPurse facilitates money movement between users (contributions in, a single payout out per round) — this places it within the scope of Nigerian financial services regulation (the Central Bank of Nigeria oversees payment service providers, mobile money operators, and similar activity), regardless of the insurance-pool question. Removing the insurance-pool mechanic does simplify this posture somewhat: UniPurse no longer holds a portion of member funds in reserve between contribution and payout, which was the closest thing to a pooled-funds-custody question in the product. The common, proven path for Nigerian fintechs at this stage — used by comparable savings platforms in-market — is to operate **through a licensed payment processor/partner** (UniPurse already uses Paystack for account verification, which is the natural rail to extend into transaction processing) rather than seeking a full banking license independently. **This document does not constitute legal advice** — formal confirmation of licensing posture and any required registrations should be completed with qualified Nigerian fintech regulatory counsel before scaling transaction volume, and is a normal, expected step for a company at this stage rather than a red flag.

---

## 10. Roadmap — Future Product Opportunities

Ordered roughly by proximity to the current build:

1. **Live payment rails (v1 launch requirement)** — real card/bank debit for contributions, real Paystack Transfer for payouts.
2. **Credit & lending products built on the Trust Score** — the single highest-leverage expansion path. A user with a long, clean Ajo repayment history inside UniPurse has a real, behaviorally-verified credit signal that most underbanked Nigerians cannot otherwise produce. This is a natural bridge into micro-lending, buy-now-pay-later, or credit-building products — a significantly larger revenue opportunity than the core savings product alone.
3. **Interest-bearing wallets / goal savings** — competing more directly with PiggyVest/Cowrywise-style individual savings, cross-selling to the existing circle user base.
4. **B2B / cooperative & association partnerships** — market trader associations, unions, and church/community cooperative groups already run large-scale informal Ajo; a white-label or partnership offering could unlock large user cohorts at once rather than one circle at a time.
5. **Diaspora-linked circles** — enabling diaspora Nigerians to fund or participate in circles with family at home, tying into remittance flows.
6. **Agent/USSD channel** — a USSD or agent-assisted access layer would extend the product to Nigerians without smartphones or reliable data access, materially expanding the addressable market beyond the current smartphone-only build.
7. **Multi-country expansion** — the rotating-savings-group behavior UniPurse digitizes is not unique to Nigeria: Ghana's *susu*, Kenya's *chama*, Cameroon's *njangi*, and similar models exist across Africa and its diaspora communities globally. The product architecture is not Nigeria-specific at its core (only KYC/banking integrations are), making regional expansion a plausible multi-year path.
8. **Open API / embedded finance** — offering the Circle engine as an embeddable product for other fintechs or platforms serving similar communities.
9. **Optional protection product (revisited insurance)** — a bundled 10% insurance-pool mechanic was built and then deliberately removed pre-launch to simplify the product and its regulatory posture (Section 1). Once UniPurse has real default-rate data from live circles, an **opt-in, properly-priced protection add-on** (rather than a mandatory bundled deduction) is a plausible premium feature — priced against actual observed risk instead of an arbitrary flat rate, and positioned as a paid upsell rather than a cost baked into every contribution.

---

## 11. Team

**[FOUNDER TO COMPLETE]** — This section should include: founder(s) and key team member backgrounds, relevant prior experience (fintech, financial services, engineering, or the specific community/market being served), and any advisors. Investors weight team credibility heavily at this stage; this section should not be left blank in the final version of this document.

---

## 12. The Ask

**[FOUNDER TO COMPLETE]** — This section should specify: the amount being raised, the round type (pre-seed/seed/etc.), intended use of funds (e.g., completing live payment integration, regulatory/licensing costs, initial user acquisition, team hires), and runway this raise is expected to provide. No figures have been inserted here, as these are decisions only the founding team can make.

---

## 13. Key Risks (presented directly, as any credible investor document should)

- **Regulatory risk**: operating a money-movement product in Nigeria's financial services space requires the right licensing/partnership posture (Section 9); this must be locked down before scaling transaction volume.
- **Execution risk on payment integration**: the core remaining technical work (live payment rails) is well-scoped but not yet complete.
- **Default/retention risk under hard payout gating**: with no insurance pool to quietly absorb a missed payment, a single defaulting member now directly blocks that round's payout for the entire group until resolved. This is a stronger deterrent than the previous model, but it also means group frustration and churn risk are now concentrated on the recovery process actually working quickly — this should be monitored closely in the first cohorts of live circles, and is the main reason an opt-in protection product (Section 10) remains on the roadmap once real default-rate data exists.
- **Competitive risk**: well-capitalized incumbents (PiggyVest, Cowrywise) could add a more fully-featured group-savings product with its own protection mechanic if the category proves valuable, though their core product design is not currently centered on it.
- **Trust-building risk**: as with any product asking users to route money through a new platform, early trust-building (transparent fees, a clear and fast default-recovery process, responsive support) is critical to overcoming the natural skepticism around a new fintech app handling group savings.

---

*This document reflects the product as built at the time of writing. It is intended as a working overview to be refined with real financial projections, team information, and a specific funding ask before external distribution to investors.*
