# 03 Security and Cost

Mostly a router. Attack questions ("can someone abuse this?") belong to `audit-security`. This module owns only what audit-security doesn't cover:
- dependency hygiene
- licenses
- the key-rotation inventory
- money controls: spend caps and billing alerts

Item format: profiles · priority · owner, then **Done when**, **Check**, **Why**, **Sources**. Routed items record the owner's verdict only.

*Research: first pass 2026-12-06, cited; frank to correct.*

### 3.1 Auth on every endpoint
`app` · **P0** · route → `audit-security` guidance mode (WEB-PROTOCOL-AND-AUTH.md; ATTACK-CLASSES.md authz)
- **Done when:** audit-security finds no route missing authn or object-level authz (IDOR). Record its verdict and the route list it checked.

### 3.2 Secrets out of code, logs and repos
`all` · **P0** · route → `audit-security` (ATTACK-CLASSES.md secrets; CLOUD-AND-DEPLOYMENT.md secret lifecycle). Anything already committed → `coding-git-history`.
- **Done when:** no secret is in the working tree, git history, client bundle, or logs. `.env` is gitignored. Every leaked secret has been **rotated, not just deleted** (3.7).

### 3.3 Rate limiting and abuse
`app` · **P1** · route → `audit-security` RESOURCE-EXHAUSTION-AND-AVAILABILITY.md
- **Done when:** audit-security finds no unthrottled expensive or auth endpoint (login, signup, password reset, anything that spends money). Per-user AI quotas are 4.8.

### 3.4 CORS, CSP, security headers, input validation
`all` · **P1** · route → `audit-security` (CLIENT-SIDE.md, ATTACK-CLASSES.md). Header *presence* is preflight `security-headers`.
- **Done when:** preflight `security-headers` passes and audit-security reports no exploitable CORS, CSP, or injection gap.

### 3.5 Dependency audit
`all` · **P1** · owned
- **Done when:** no known high or critical vulnerability in production dependencies. Automated alerts are on, so new ones surface after launch.
- **Check:**
  - `npm audit --omit=dev --audit-level=high`. It exits non-zero only at or above that level. Use `pip-audit` for Python.
  - GitHub Dependabot alerts are enabled. Dependabot *security updates* (auto PRs) are a separate toggle.
- **Why:** OWASP's 2025 Top 10 lists Software Supply Chain Failures at #3. It replaced 2021's "Vulnerable and Outdated Components" and is broader: dependencies, build systems, CI/CD. That broader attack surface is `audit-security`'s SUPPLY-CHAIN-AND-RELEASE.md. This item is only the hygiene baseline.
- **Sources:** [npm audit docs](https://docs.npmjs.com/cli/v11/commands/npm-audit/) · [OWASP A03:2025](https://owasp.org/Top10/2025/A03_2025-Software_Supply_Chain_Failures/) · [GitHub Dependabot quickstart](https://docs.github.com/en/code-security/tutorials/secure-your-dependencies/dependabot-quickstart)
- **Unverified:** whether `--omit=dev` and `--audit-level` interact exactly as described. Each is documented on its own, not together. Also unverified: which Dependabot settings are on by default for public vs private repos. Confirm both on first real use.

### 3.6 Open-source license compliance
`all` · **P2** · owned. Flags risk only. This is not legal advice; anything flagged goes to a lawyer if it matters.
- **Done when:** no AGPL dependency is **modified** and served to users over a network without a source offer, and no GPL code ships in a distributed binary or app you don't intend to open-source.
- **Check:** `npx license-checker-rseidelsohn --production --summary`, then `npx license-checker-rseidelsohn --production --failOn "AGPL-1.0;AGPL-3.0;GPL-2.0;GPL-3.0"`. This is the maintained fork; the original `license-checker` hasn't been published since 2019. `--failOn` takes a semicolon-separated list, and the SPDX identifiers in the real output may differ, so adjust to match.
- **Why:** AGPL §13 is the SaaS clause. If you modify AGPL code and users interact with it over a network, you must offer them the corresponding source. Running it unmodified doesn't trigger §13. Commentators disagree about how far "the work" extends across services.
- **Sources:** [opensource.com on AGPLv3 source obligations](https://opensource.com/article/17/1/providing-corresponding-source-agplv3-license) · [FOSSA AGPL overview](https://fossa.com/blog/open-source-software-licenses-101-agpl-license/) · [license-checker-rseidelsohn README](https://unpkg.com/license-checker-rseidelsohn@5.0.1/README.md)

### 3.7 Key inventory and rotation
`all` · **P1** (**P0** for any key that has ever been exposed) · owned
- **Done when:** a list exists of every production credential with its owner, where it's stored, and when it was last rotated. Any key ever committed, pasted, or shared in plaintext has been revoked and reissued. Expired keys have been replaced.
- **Check:** build the list from env var names (`.env.example`, platform env settings). Ask frank about exposure history (`needs-evidence`). Cross-check against audit-security's secrets findings (3.2).
- **Why:**
  - Leaked cloud keys get found and used within minutes. Comparitech's GitHub honeypot saw AWS keys abused in about 1 minute. Orca's 2023 report says about 2 minutes.
  - So deleting a leaked key from the repo does nothing. It has to be revoked.
  - OWASP's secrets guidance covers the full lifecycle, rotation and revocation included.
- **Sources:** [Comparitech honeypot](https://comparitech.com/blog/information-security/github-honeypot) · [Orca 2023 honeypot report](https://orca.security/wp-content/uploads/2023/06/Orca-Security-2023-Honeypotting-in-the-Cloud-Report-Attacker-Tactics-and-Techniques-Revealed.pdf) · [OWASP Secrets Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html)
- **Unverified:** the exact rotation-interval wording in the OWASP cheat sheet. Only secondary summaries were read.

### 3.8 Spend caps that actually stop spend
`all` (any metered provider: LLM API, host, DB, bandwidth, email) · **P0** · owned
- **Done when:** every metered provider has a cap that **stops** spending, or, where the provider can't cap, an alert (3.9) plus a written decision accepting that. Each cap has been confirmed to trip, or its documented behavior written down.
- **Check:** list providers from package.json and env vars. For each, record the cap mechanism and its current amount (`needs-evidence` for dashboard settings).

| Provider | Cap that stops spend? | Notes |
|---|---|---|
| Anthropic | Yes: monthly org and per-workspace spend limits | Set in Console. Setting them via API is early access. |
| OpenAI | Project/org hard limit, **only if "Enforce a hard limit" is on** | Returns 429 `project_spend_limit_exceeded`. Forum reports of limits acting as alerts only, so test on a throwaway project. |
| Vercel | Yes, **only if "Pause production deployments" is turned on** for the budget | A budget alone doesn't stop usage. Checks run every few minutes, so pausing lags. Pausing doesn't stop AI Gateway or v0 spend (they have their own budgets) or storage billing. Visitors get 503 `DEPLOYMENT_PAUSED`. Resume per project by hand; raising the amount doesn't resume. |
| Railway | Yes: compute hard limit takes workloads offline | Emails at 75%, 90% and 100%. A separate Agent limit only disables Railway's agent. |
| Supabase | Partial: org-level Spend Cap (Pro) | Covers egress, disk, storage, MAUs, realtime, edge functions, logs. **Doesn't cover compute**, branching, read replicas, PITR, IPv4, custom domain. Over-quota usage is restricted, not billed. No per-item budgets or alerts. |
| AWS | No. Budgets alert by default | Budget actions can apply IAM policies/SCPs or stop EC2/RDS, nothing else. An Auto Scaling group restarts instances a budget action stopped. Attached storage keeps billing. Billing data lags up to a day. |
| Google Cloud | Partial: spend-cap budgets block new usage for **Gemini API, Vertex/Agent Platform, Cloud Run, Cloud Run functions**, one service per project | Doesn't pause persistent resources (compute, storage). Everything else: budgets only alert; the full cap is a function that disables billing and shuts down **everything** in the project. |

- **Why:**
  - A cap is the only thing between a traffic spike, a DDoS, a leaked key or a runaway loop and an open-ended bill. In Feb 2024, a user reported a $104k Netlify bill after a DDoS hit their small static site. They said support first offered to discount it to $5,000. Netlify then apologized publicly. Accounts of the final amount differ, so treat any waiver as goodwill, not a guarantee.
  - **Tradeoff:** a hard cap converts a bill into an outage, because the site or API goes down when it trips. Decide per provider which failure you'd rather have, and record that in the report.
  - When a cap trips, the app must handle it. A spend-limit 429 should fail fast with a clear message, not get retried like a rate limit (4.3).
- **Sources:** [Anthropic spend limits API](https://platform.claude.com/docs/en/api/admin/spend_limits/create) · [Anthropic workspaces](https://anthropic.com/news/workspaces) · [OpenAI spend limits](https://developers.openai.com/api/docs/guides/spend-limits) · [OpenAI forum: limits not respected](https://community.openai.com/t/project-limits-not-being-respected/1300634) · [Vercel spend management](https://vercel.com/docs/spend-management) · [Railway usage limits](https://docs.railway.com/reference/usage-limits) · [Supabase cost control](https://supabase.com/docs/guides/platform/cost-control) · [AWS budget actions](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-action-configure.html) · [GCP disable billing](https://docs.cloud.google.com/billing/docs/how-to/disable-billing-with-notifications) · [GCP spend caps](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps) · [Netlify $104K thread](https://answers.netlify.com/t/netlify-billing-horror-story/113392)
- **Unverified:** OpenAI's hard-limit enforcement (official docs and forum reports disagree), and the Anthropic Console menu path. Vercel, Supabase, Railway and GCP rows were re-checked against their docs on 2026-12-06. Providers change these often, so re-check at each audit.

### 3.9 Billing alerts
`all` · **P1** · owned
- **Done when:** every metered provider alerts a person (5.4) before the cap: at about 50% and 90% of expected monthly spend, plus on anomalies where the provider supports them. Where no cap stops spend (AWS, most of GCP), the alert is the only control, so it's **P0** there.
- **Check:** `needs-evidence` for each provider's alert settings and recipient.
- **Why:** a cap stops the bleeding, but an alert tells you it started. Railway already emails at 75% and 90% of its hard limit. Supabase's spend cap can't notify per item. GCP spend-cap budgets email at 50%, 80% and 100%. AWS budget data updates at least daily, so an alert there can fire hours after the spike.
- **Sources:** [Railway usage limits](https://docs.railway.com/reference/usage-limits) · [Supabase cost control](https://supabase.com/docs/guides/platform/cost-control) · [GCP spend caps](https://docs.cloud.google.com/billing/docs/how-to/budgets-spend-caps) · [AWS Budgets best practices](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-best-practices.html)
