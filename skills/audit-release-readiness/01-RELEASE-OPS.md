# 01 Release Ops

How code gets to production, and how it gets back out when it's wrong. Item format: profiles · priority · owner, then **Done when** (verifiable), **Check**, **Why**, **Sources**.

*Research: first pass 2026-12-11, cited, claims checked against the fetched pages; frank to correct.*

### 1.1 CI runs tests and build on every push
`all` · **P1** · owned
- **Done when:** every PR runs install, lint/typecheck, tests and a production build; main can't be merged into while red.
- **Check:** `.github/workflows/` (or the platform's CI config) runs those steps on `pull_request`; branch protection or required checks are on (`gh api repos/{owner}/{repo}/branches/main/protection`).
- **Why:** CI that runs but doesn't block is advisory. GitHub's "Require status checks before merging" is what makes "all required status checks must pass before collaborators can merge". Small, frequent, tested releases are also what make rollback (1.4) cheap: Google's SRE workbook notes smaller release artifacts are "cheaper and easier to roll back".
- **Sources:** [GitHub: about protected branches](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) · [Google SRE workbook: canarying releases](https://sre.google/workbook/canarying-releases/)

### 1.2 Staging / preview environment
`app` · **P1** · owned
- **Done when:** there's a non-prod environment with its own DB and keys, deployed the same way as prod, where a change runs before prod.
- **Check:** deploy config has a preview or staging target; env vars are separate per environment; staging doesn't point at the prod DB.
- **Why:** the Twelve-Factor App's dev/prod parity: keep environments "as similar as possible", and resist using different backing services (DB, queue, cache) between them, because "tiny incompatibilities crop up" that only show in prod.
- **Sources:** [12factor: dev/prod parity](https://12factor.net/dev-prod-parity)

### 1.3 Custom domain and SSL
`all` · **P0** · owned
- **Done when:** the production domain serves valid TLS, http redirects to https, and the cert auto-renews.
- **Check:** preflight `https-redirect`; `curl -vI https://<domain> 2>&1 | grep -E 'expire|subject'`; the platform manages renewal.
- **Why:** manual renewal is on its way out. Let's Encrypt issues 90-day certs and is cutting them to 45 days by 2028, because the CA/Browser Forum baseline requirements now mandate shorter lifetimes for all publicly trusted certs. Anything not auto-renewed will expire.
- **Sources:** [Let's Encrypt: decreasing certificate lifetimes to 45 days](https://letsencrypt.org/2025/12/02/from-90-to-45)

### 1.4 Rollback plan for bad deploys
`all` · **P0** · owned
- **Done when:** a written one-command (or one-click) path back to the previous good deploy exists, has been used at least once, and the README says how. DB migrations it depends on are backward compatible (1.7).
- **Check:** README or runbook names the command; ask frank whether it has been exercised (`needs-evidence` until confirmed).
- **Why:** without rollback, every bad deploy becomes a fix-forward under pressure. Google's SRE workbook walks through exactly that case: with no option "to roll back to a previously known good configuration", the best option is to "find defects in the production version, patch them, and deploy a new version during the outage".
- **Sources:** [Google SRE workbook: canarying releases](https://sre.google/workbook/canarying-releases/)

### 1.5 Feature flags / kill switch
`app` · **P2** · owned
- **Done when:** the riskiest new feature (paid API calls, new payment path, AI agent with tools) can be turned off in prod without a deploy.
- **Check:** a flag or env/config switch wraps that feature; the switch takes effect without a rebuild.
- **Sources:** [Martin Fowler: Feature Toggles](https://martinfowler.com/articles/feature-toggles.html) (long-lived "Kill Switches" that "gracefully degrade non-vital system functionality")

### 1.6 Phased rollout
`app` · **P2** · owned
- **Done when:** for a launch to an existing user base, there's a way to expose the change to a slice first (beta list, percentage flag, canary deploy). A brand-new product with no users is `n-a`.
- **Check:** flag targeting or canary config; or a documented beta cohort.
- **Sources:** [Google SRE workbook: canarying releases](https://sre.google/workbook/canarying-releases/)

### 1.7 Zero-downtime database migrations
`app` · **P1** · owned
- **Done when:** schema changes use expand → migrate → contract. No migration in the launch both drops/renames something and ships code that needs the new shape in the same deploy. Long table rewrites and locking index builds are avoided.
- **Check:** read pending migrations for `DROP`, `RENAME`, `ALTER ... TYPE`, `NOT NULL` without default, non-concurrent index on large tables. Rails: `strong_migrations` catches these automatically.
- **Why:**
  - Schema changes lock tables. In Postgres, `ALTER TABLE` takes an `ACCESS EXCLUSIVE` lock unless the subform says otherwise, and a plain `CREATE INDEX` "locks out writes (but not reads) on the table until it's done". `CREATE INDEX CONCURRENTLY` avoids that.
  - Old and new code run side by side during a deploy, so the schema has to work for both. Stripe's 4-step pattern for big online migrations: dual-write, move reads, move writes, then remove the old path.
- **Sources:** [Postgres: ALTER TABLE](https://www.postgresql.org/docs/current/sql-altertable.html) · [Postgres: CREATE INDEX](https://www.postgresql.org/docs/current/sql-createindex.html) · [Stripe: Online migrations at scale](https://stripe.com/blog/online-migrations) · [strong_migrations](https://github.com/ankane/strong_migrations)

### 1.8 API backward compatibility
`app` · **P1** · owned (`n-a` if no external clients, mobile apps or public API)
- **Done when:** existing clients (mobile builds in the wild, integrations, public API users) keep working after the deploy; breaking changes ship as a new version.
- **Check:** diff of API routes/schemas against the last release; versioned paths or headers if anything breaks.
- **Why:** clients you don't deploy (mobile builds, integrations) keep calling the old shape. Google's API design rules (AIP-180) treat even wire-compatible type changes and moving fields as breaking, because they break generated client code.
- **Sources:** [Google AIP-180: backwards compatibility](https://google.aip.dev/180)

### 1.9 Webhook idempotency and retries
`pay` · **P0** · owned (also `app` if it consumes any webhooks)
- **Done when:** each webhook handler verifies the signature, dedupes on the event ID before acting, returns 2xx quickly, and does slow work async. A replayed event changes nothing.
- **Check:** handler code reads the event ID and checks a processed-events store or unique constraint. Signature verification uses the raw body.
- **Why:** Stripe's docs say endpoints "might occasionally receive the same event more than once". They recommend logging processed event IDs and skipping repeats. They also say don't order or dedupe by `created`, since distinct events can share a timestamp. Stripe retries failed deliveries for up to three days in live mode, so a slow or erroring handler gets the same event many times. It also needs the unmodified raw body to verify the signature.
- **Sources:** [Stripe webhooks](https://docs.stripe.com/webhooks)

### 1.10 Automated database backups
`app` · **P0** · owned
- **Done when:** backups run automatically (daily minimum or point-in-time recovery), are retained for a stated period, and live outside the primary DB's failure domain.
- **Check:** provider settings (PITR on, retention days); `needs-evidence` if only visible in a dashboard. Also check the backup job's output size and last-success time, not just that it's scheduled.
- **Why:**
  - In GitLab's 2017 outage, the daily `pg_dump` backups to S3 had been failing silently: the backup used pg_dump 9.2 against a 9.6 database, and "the S3 bucket was empty".
  - They recovered from a manual snapshot taken about 6 hours earlier, so roughly 6 hours of data were gone.
- **Sources:** [GitLab 2017 database outage postmortem](https://about.gitlab.com/blog/2017/02/10/postmortem-of-database-outage-of-january-31/)

### 1.11 Restore actually tested
`app` · **P0** · owned
- **Done when:** a backup has been restored into a scratch database and the app (or a query) ran against it, and the time it took is written down.
- **Check:** `needs-evidence`. Ask frank for the date and duration of the last restore drill.
- **Why:** Google's SRE book: "No one really wants to make backups; what people really want are restores." It tells teams to "continuously test the recovery process as part of your normal operations" and to alert when recovery fails. GitLab's outage (1.10) is what an untested restore path looks like.
- **Sources:** [Google SRE book: data integrity](https://sre.google/sre-book/data-integrity/) · [GitLab 2017 database outage postmortem](https://about.gitlab.com/blog/2017/02/10/postmortem-of-database-outage-of-january-31/)

### 1.12 README future-you can run from
`all` · **P1** · owned
- **Done when:** the README covers local setup, env var names (not values), how to deploy, how to roll back (1.4), where logs/errors/alerts live, and who owns which external account.
- **Check:** read README against that list.
- **Why:** in GitLab's outage, recovery steps were "not automated, nor was it documented properly", and a key tool behavior "was not clearly documented in our engineering runbooks". The README is the runbook you'll actually open at 2am. GitHub's baseline for a README (what it does, how to get started, where to get help) is the floor, not the target.
- **Sources:** [GitLab 2017 database outage postmortem](https://about.gitlab.com/blog/2017/02/10/postmortem-of-database-outage-of-january-31/) · [GitHub: about READMEs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes)
