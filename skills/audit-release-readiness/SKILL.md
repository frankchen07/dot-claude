---
name: audit-release-readiness
description: >-
  Pre-launch Go/No-Go gate for a web app, site, or AI product: checks that ops, testing, cost controls,
  AI reliability, observability, accounts/legal/email, SEO and launch ops exist and work, and routes
  security, accessibility, evals and device testing to the skills that own them. Use for a first launch
  or major release, not every deploy. Triggers: ready to launch, go live, pre-launch, before we launch,
  launch checklist, release checklist, production readiness, ready for prod, is this ready to ship, go/no-go.
---

# Release Readiness

A launch gate. It asks **"does X exist and actually work?"** It does not ask "can an attacker abuse X?"; that is `audit-security`'s question. Where another skill or agent owns an item, this skill routes to it and records its verdict. It never re-checks that item itself.

Item detail lives in eight module files. Load only the ones the project's profiles need.

## Step 1: Profile the project

Read the repo (package.json / pyproject, routes, auth library, LLM SDKs, Stripe, DB client, email provider, deploy config) and tag every profile that applies:

| Profile | Applies when |
|---|---|
| `site` | public web pages anyone can load |
| `app` | user accounts, server code, or a database |
| `ai` | calls an LLM or other model API |
| `pay` | takes payments or runs subscriptions |
| `email` | sends email from its own domain (auth emails count) |

Every item is tagged `all` or with profiles. Skip items whose profiles don't match and mark them `n-a`. Load modules by profile:

| Module | Load when |
|---|---|
| [01-RELEASE-OPS.md](01-RELEASE-OPS.md): CI/CD, staging, SSL, rollback, flags, migrations, webhooks, backups | always |
| [02-TESTING-UX.md](02-TESTING-UX.md): tests, devices, slow networks, error/empty/loading states, a11y | always |
| [03-SECURITY-COST.md](03-SECURITY-COST.md): routes to audit-security; deps, licenses, keys, spend caps | always |
| [04-AI-RELIABILITY.md](04-AI-RELIABILITY.md): fallback, timeouts, streaming, tokens, output validation, quotas | `ai` |
| [05-OBSERVABILITY.md](05-OBSERVABILITY.md): errors, logs, alerting, uptime, perf, analytics | always |
| [06-ACCOUNTS-LEGAL.md](06-ACCOUNTS-LEGAL.md): legal pages, consent, deletion, reset, verify, email DNS, payments | `app`, `pay`, `email`, or `site` that collects personal data |
| [07-SEO-PERF.md](07-SEO-PERF.md): robots, sitemap, structured data, OG, images, caching, CWV | `site` |
| [08-LAUNCH-OPS.md](08-LAUNCH-OPS.md): support, status, runbook, on-call, changelog, comms | always |

Then check `stacks/` for a file per stack the project uses (vercel.md, railway.md, ...) and load those too.

## Step 2: Pick the mode

- **Audit** (default; "is this ready?"): run every loaded item and write the report below. Change no code.
- **Implement** ("run module 04", "fix the P0s"): one module or item at a time, through the normal main flow (coding-tdd → reviewer pair → output-prove-it). Small PRs. Re-run the audit for that module afterwards.

## Step 3: Run the checks (audit mode)

1. **Mechanical.** Run `node <this skill's dir>/scripts/preflight.cjs --url <url> [--domain <sending domain> --dkim-selector <sel>]` (Node 18+, no install). Only point it at frank's own URLs.
   - **Which URL:** the production domain if it's live. Before first launch, use a preview, but expect `robots`/`noindex` to fail there by design (previews should be noindex), and expect 401s on everything if deployment protection is on. Record those as `needs-evidence` for prod, not as fails.
   - **Output:** JSON `{results: [{id, status, detail}]}`. Exit 0 = no `fail`; 1 = at least one `fail` (but `missing` also exits 0, so read the statuses, not the exit code); 2 = bad arguments. Network/TLS/DNS errors come back as per-check `fail` with the cause (e.g. `CERT_HAS_EXPIRED`).
   - **Limits:** it reads server HTML only, so a client-rendered SPA can fail `og-tags`/`json-ld`/`noindex` falsely. Check those by hand in that case.
   - **Map ids to items**, and mark any id whose profile doesn't apply as `n-a`:

| Preflight id | Item | Profile |
|---|---|---|
| `https-redirect` | 1.3 | all |
| `not-found` | 2.6 | all |
| `security-headers` | 3.4 | all |
| `robots`, `noindex` | 7.1 | site |
| `sitemap` | 7.2 | site |
| `json-ld` | 7.4 | site |
| `og-tags` | 7.6 (partial: image size and preview are manual) | site |
| `favicon` | 7.7 (partial: apple-touch-icon is manual) | site |
| `spf`, `dmarc`, `dkim` | 6.7 (partial: SPF including the right provider is manual) | email |
2. **Code.** Read the repo for each owned item's **Check** line.
3. **Routed items.** Follow each item's **Route** line:
   - Inline skills (`audit-security` in guidance mode, `coding-ada-compliance`): run the focused check. Reuse a result from this session if one exists. One audit-security pass covers 3.1–3.4 together.
   - Agents (`test-ui`, `redteam-agentic`, `design-evals`) are expensive. Don't launch them in an audit. Mark the item `needs-evidence` with the exact agent to run, unless frank asks you to run it. One test-ui run covers 2.4 and 2.5 together.
4. **Practice items.** Some things can't be seen in code: a restore drill, spend caps set in a dashboard, an on-call owner. Ask frank once, batched, for all of them. Anything unconfirmed stays `needs-evidence`. Never mark one `pass` on assumption.

## Step 4: Write the report

Write to `docs/release-readiness.md` in the target repo (overwrite on re-run; git shows the diff). Carry forward evidence frank confirmed earlier, with its date.

```markdown
# Release readiness: <project> (<YYYY-MM-DD>)
**Verdict:** NO-GO | CONDITIONAL | GO    **Profiles:** app, ai    **URL:** <url>

## Blockers (P0 not passing)
| ID | Item | Status | Evidence | Fix / route |

## All items
| ID | Item | P | Status | Evidence |
```

- **Statuses:** `pass`, `fail`, `missing`, `needs-evidence`, `n-a`. Every `pass` cites its evidence: file:line, a preflight result id, an owning skill's verdict, or "frank confirmed <date>".
- **Verdict:**
  - **NO-GO** if any P0 is `fail` or `missing`.
  - **CONDITIONAL** if the only open P0s are `needs-evidence`.
  - **GO** otherwise.
- **Priorities:** P0 = blocks launch, P1 = fix this week, P2 = polish. To list every P0, including conditional ones ("P0 if ..."): `grep -n "\*\*P0\*\*" <skill dir>/0*.md`. For conditional ones, check whether the condition holds for this project.
- Legal items check that something exists, not that it's legally adequate. Say so in the report; this is not legal advice.

## Step 5: Grow the skill

- **New stack.** If the project uses a stack with no `stacks/<name>.md` (Vercel, Railway, Supabase, Stripe, ...), add one after the audit. Put in it the stack-specific commands and gotchas you needed, keyed by item ID. See [stacks/README.md](stacks/README.md).
- **Wrong item.** If an item was noise or wrong for a real project, tell frank and propose the edit. Don't edit it silently.
