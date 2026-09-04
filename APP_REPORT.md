# UniPurse — Full App Report

*A reference document for marketing, content, and social strategy. Written from the actual product build as of August 2026.*

---

## 1. What UniPurse Is

**UniPurse** is a mobile app (iOS + Android) that digitizes **Ajo / Esusu / Adashe** — the rotating savings and credit group that has existed in Nigerian communities for generations. A group of people agree to contribute a fixed amount on a fixed schedule; each cycle, one member receives the full pooled amount; the rotation continues until everyone has been paid out once.

UniPurse takes that trusted, culturally deep-rooted practice and rebuilds it as a structured, automated, insured digital product — removing the two things that make traditional Ajo risky: **manual tracking** and **member default with no recourse**.

**Tagline used in the app itself:** *"Run your Ajo with zero drama."*
**Core promise (onboarding copy):** *"Create or join a savings group. Contributions are automatic. Payouts are guaranteed."*

In the app, a savings group is called a **Circle**.

---

## 2. Who It's Built For

- **Nigerians who already save in Ajo/Esusu/thrift groups** with family, coworkers, church/mosque groups, or trader associations, but are tired of the trust problems: someone missing their contribution, disputes over who's next, no paper trail, no protection if a member disappears.
- **Young professionals and salary earners** who want a disciplined, automatic way to save toward a goal (rent, a big purchase, a business restock) without relying on willpower alone.
- **Market women, traders, and cooperative/thrift groups** — the demographic that has run informal Ajo/Adashe for decades and stands to benefit most from digitized transparency and insurance.
- **Diaspora Nigerians** who want to run or join a savings circle with family back home without needing to be physically present to track contributions.
- **Anyone who's been burned by a defaulting member in a traditional Ajo** — the insurance system is UniPurse's direct answer to "what happens when someone doesn't pay."

The app is built **Nigeria-first**: Naira (₦) currency throughout, Nigerian bank account linking, BVN/NIN identity verification, +234 phone numbers, and local payment infrastructure (Paystack for bank resolution, Termii for SMS).

---

## 3. The Core Problem UniPurse Solves

Traditional Ajo/Esusu runs on trust and a notebook. That breaks down in predictable ways:
1. **No enforcement** — a member can simply stop paying, and there's no structured recovery process.
2. **No transparency** — members often don't have real-time visibility into who's paid, who hasn't, and how much is in the pool.
3. **No protection** — if someone defaults right before their turn, the group absorbs the loss with no safety net.
4. **Manual everything** — tracking who's paid, whose turn is next, and reminding people is entirely on the group leader.

UniPurse's answer to each:
1. Missed payments trigger a defined recovery process (see Section 5).
2. Every member sees live contribution status, pool balance, and payout schedule in the app.
3. A two-layer insurance system (see Section 5) means a default doesn't delay anyone's payout.
4. Contributions, reminders, payout order, and scheduling are automated by the app.

---

## 4. Core Features (What's Actually Built)

### Circles (the savings groups)
- **Create a Circle**: set contribution amount, frequency (weekly/monthly/custom interval), number of members, payout order, and start date, in a guided multi-step wizard.
- **Join a Circle**: via search or invite link, with a preview screen before committing.
- **Payout order/slots**: each member is assigned a turn in the rotation.
- **Circle roles**: Leader (creator/admin of the circle) vs. Member — leaders get management controls (edit settings, assign payout order, remove members, send reminders).
- **Filter your circles**: "All," "Leading," or "Member" views.

### Dashboard (home screen)
- Shows **total contributed this month** across all circles, with a month-over-month comparison.
- **Active circles** count, split by "leading" vs. "member."
- **Upcoming payout alerts** — surfaces when a payout is coming and how much.
- **Circle chat** shortcut and unread badges.
- Recent **activity feed** (contributions, payouts, joins).

### Contributions & Payouts
- Members contribute on schedule; the app tracks paid/unpaid status per round in real time.
- Each round's pool fills as members pay; once complete, the assigned recipient is paid out.
- **Receipts** are generated for every contribution and every payout (shareable/viewable detail screens).
- **Transaction/Activity history** with filters, mirrored on both the Dashboard and a dedicated Activity tab.
- Leaders can **send payment reminders** to members who haven't paid yet, with channel selection (in-app/SMS-style messaging).

### The Insurance System — UniPurse's key differentiator
Two layers of protection, explained directly to users during onboarding:
- **Layer 1 — Circle Insurance Pool**: 10% of every member's contribution is automatically pooled into that circle's own insurance fund.
  - If a full cycle completes with **no defaults**, every member gets their 10% share **refunded**.
  - If a member **misses a payment**, the pool covers the shortfall so the payout schedule is never delayed for anyone else.
- **Layer 2 — UniPurse Central Reserve (UCR)**: if a circle's own pool isn't enough to cover a default, UniPurse's own platform-funded reserve covers the rest — **never funded by members**, only by UniPurse.
- **Default recovery process** (disclosed to users up front): the defaulting member is notified 3 times before the due date; if still unpaid, the insurance fund covers it; recovery then proceeds through phone/SMS contact, BVN reporting to credit bureaus, and potential legal action for large amounts.
- **Service fee**: a 2% fee is deducted from every payout to fund platform operations, fraud prevention, and support.
- Users must explicitly read and agree to this policy ("Our Promise to You") before signing up — it's presented as a core trust document, on par with Terms of Service.

### Trust Score & Tiers
- Every user has a **Trust Score (0–100)** with labels: *Building* (<40) → *Good* (40–69) → *Excellent* (70–89) → *Trusted* (90+), shown as a circular progress ring in-app.
- A **tiered verification system** (Tier 1 → Tier 2 upgrade flow) ties identity verification depth to platform trust/limits — encouraging users to complete fuller KYC for more access.

### Identity Verification & Banking
- **Phone verification** via SMS OTP (6-digit code).
- **BVN verification** (Bank Verification Number — the standard Nigerian financial identity check).
- **NIN** (National Identity Number) capture as part of KYC.
- **Bank account linking**: users link a Nigerian bank account, resolved/verified against the account holder's name before it's trusted for contributions/payouts. Supports linking multiple accounts with a designated primary.
- **Searchable bank picker** covering 20+ major Nigerian banks.

### Security
- **PIN-based login** (numeric PIN, set at signup) plus **biometric login** (Face ID/fingerprint) as a fast-unlock option.
- PIN reset/recovery flow for forgotten PINs.
- Session security notices and device-level protections communicated to users throughout signup.

### Community & Support
- **In-circle chat**: each circle has its own group chat for members to coordinate.
- **Notifications**: push notifications for payments due, payouts received, chat messages, and circle activity.
- **Help & Support center**: searchable help articles, a support ticket system, live support chat, and a formal **dispute** flow for contested transactions.
- **Circle analytics**: collection-speed and member-reliability insights for circle leaders.

### Design & Feel
- Full **light and dark mode**, both carefully tuned (not just an inverted palette).
- A custom floating tab bar and polished iconography throughout.
- **Premium, staggered entrance animations** on every major screen — sections cascade into view on load (inspired by the leading Nigerian banking apps' loading feel) rather than popping in all at once, reinforcing a fast, high-craft, "this is a serious financial product" impression.
- Brand accent color: a vivid neon green (`#74ff5e`) against warm near-black (dark mode) or clean off-white (light mode) — modern fintech, not traditional "bank" visual language.

---

## 5. Brand Voice & Tone (as written in the actual product)

- **Warm, direct, culturally fluent** — the app says "Ajo," not "rotating savings group," in its own onboarding headline. It speaks to Nigerian users in their own financial vocabulary, not translated fintech-speak.
- **Confident, not corporate** — "zero drama," "payouts are guaranteed," "you are protected." Short, declarative, reassuring sentences.
- **Transparent about the mechanics** — the app doesn't hide how the insurance/fee system works; it explains it plainly and asks for informed agreement, which builds trust rather than burying terms.
- **Trust and protection are the emotional core of the brand** — nearly every screen that isn't pure utility (Dashboard, Circle list) is reinforcing "you are safe here": trust scores, insurance layers, verified identities, transparent fees.

---

## 6. Business Model

- **2% service fee** on every payout — the primary revenue mechanism.
- Refundable insurance contributions (10% per contribution) are *not* revenue — they're returned to members if a cycle completes clean; they only get drawn down to cover an actual default.

---

## 7. Platform & Technical Snapshot (light detail, for context only)

- Built with **React Native + Expo**, targeting both **iOS and Android** from one codebase.
- Backend on **Supabase** (Postgres + Auth + Edge Functions).
- Bank/account verification via **Paystack**; SMS delivery via **Termii**.
- Crash/error monitoring via **Sentry**.

---

## 8. Current Product Stage — Important Context for Marketing Timing

This matters for anyone planning a content calendar, so campaigns don't promise something the product can't yet back up:

- The **full product experience is built and polished** — onboarding, KYC, circles, chat, insurance explainer, trust scores, receipts, dark mode, notifications, support — and is in **pre-launch / final hardening** stage.
- **Not yet wired up**: real money movement. Today, contributing/paying out records the transaction in the app but does not yet charge a card or move a bank transfer — that integration is the final piece before a public launch. Marketing/content created *now* should build anticipation, explain the concept, and grow a waitlist/community rather than claim "start saving today" until real payments are live.
- **Legal/compliance groundwork** (Terms of Service, Privacy Policy, store-listing requirements) is in progress, not yet public.
- Good early-marketing angle: this is the moment for **founder story, problem/solution education content, and building an early-access waitlist** — not yet the moment for "download now and save" performance marketing.

---

## 9. Suggested Angles to Seed a Content Calendar (optional inspiration, not exhaustive)

- Educational: "What is Ajo/Esusu and why does it still matter in 2026?"
- Pain-point storytelling: "That one Ajo member who never pays" — relatable, shareable.
- Trust/insurance explainer content: "What happens if someone in your circle doesn't pay?"
- Behind-the-build: showing the polish (dark mode, animations, trust score UI) as proof of seriousness/quality.
- Community-building: early-access waitlist, founder-led content, "we're building this for you" framing.
- Cultural specificity: leaning into Nigerian financial culture and language rather than generic "savings app" positioning — this is UniPurse's biggest differentiator against generic fintech.

---

*End of report.*
