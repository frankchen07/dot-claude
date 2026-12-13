# 06 Accounts, Legal, Email and Payments

The flows users hit when something goes wrong with their account or money, plus the pages and DNS records that keep you compliant and deliverable. Item format: profiles · priority · owner, then **Done when**, **Check**, **Why**, **Sources**. These checks confirm things **exist and work**. They are not legal advice and don't judge legal adequacy.

*Research: first pass 2026-12-11, cited, claims checked against the fetched pages; frank to correct. Laws are cited to show why an item exists, not to say whether a given project is covered by them.*

### 6.1 Privacy policy
`site` (if it collects any personal data, including analytics) / `app` · **P0** · owned
- **Done when:** a privacy policy is linked in the footer and at sign-up, and names what's actually collected and which third parties receive it (analytics, error tracker, LLM provider, payments, email).
- **Check:** page exists; compare its third-party list to SDKs in package.json.
- **Why:**
  - California's CalOPPA requires operators of commercial websites and online services that collect personally identifiable information from California residents to "conspicuously post a privacy policy and to comply with it". The policy must list the "categories of third parties with whom the operator may share the personally identifiable information".
  - GDPR Art. 13 requires telling people, at collection, the purposes of processing and "the recipients or categories of recipients". That's why the third-party list has to match the SDKs actually shipped.
- **Sources:** [CA AG: Making Your Privacy Practices Public (CalOPPA)](https://oag.ca.gov/sites/all/files/agweb/pdfs/cybersecurity/making_your_privacy_practices_public.pdf) · [GDPR Art. 13](https://gdpr-info.eu/art-13-gdpr/)

### 6.2 Terms of service
`app` / `pay` · **P1** · owned
- **Done when:** terms are linked at sign-up/checkout and in the footer.
- **Check:** page exists and is linked, and sign-up/checkout has an explicit action (button or checkbox) next to a visible link to the terms, not just a footer link.
- **Why:** terms are how you limit liability, set acceptable use and reserve the right to close abusive accounts, but only if they bind. The Ninth Circuit (*Berman v. Freedom Financial*, 2022) enforces online terms only if (1) the site gives "reasonably conspicuous notice of the terms" and (2) the user "takes some action, such as clicking a button or checking a box, that unambiguously manifests his or her assent". A footer link alone fails that test.
- **Sources:** [Berman v. Freedom Financial Network, 9th Cir. 2022](https://www.govinfo.gov/content/pkg/USCOURTS-ca9-20-16900/pdf/USCOURTS-ca9-20-16900-0.pdf)

### 6.3 Cookie consent
`site` · **P1** · owned (`n-a` if only strictly necessary cookies)
- **Done when:** non-essential cookies/trackers (analytics, ads, session replay) don't load until consent where consent is required, and the choice can be changed later.
- **Check:** load the site in a fresh profile; watch network and cookies before clicking anything.
- **Why:** the EU ePrivacy Directive Art. 5(3) only allows storing or reading information on a user's device if they've "given his or her consent, having been provided with clear and comprehensive information". The exception is storage "strictly necessary" to provide a service the user explicitly requested. Analytics and ads aren't that.
- **Sources:** [ePrivacy Directive 2002/58/EC, Art. 5(3) (consolidated)](https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:02002L0058-20091219)
- **Unverified:** current UK (ICO/PECR) guidance, including any analytics exemption. The ICO pages didn't render for fetching; check them in a browser if you have UK users.

### 6.4 Account and data deletion
`app` · **P0** · owned (whether deleted data leaks via backups/caches/search → `audit-security` DATA-ISOLATION-AND-LIFECYCLE)
- **Done when:** a user can delete their account in-app (or via a documented request path where in-app isn't required; Google Play apps need **both** an in-app path and a web link). Their data is deleted or anonymized across the DB, storage, and third parties (payment customer, email list, analytics), within a stated window.
- **Check:** delete flow exists; trace which tables/services it touches.
- **Why:**
  - App stores require it. Apple: "If your app supports account creation, you must also offer account deletion within the app." Google Play requires an in-app path *and* a web link where users can request account and data deletion.
  - Privacy law gives users the right. GDPR Art. 17: erasure "without undue delay" on listed grounds. CCPA: the right to request deletion, with the business telling its service providers to do the same (CCPA applies only above its thresholds, e.g. annual revenue over $26.6M in 2025–26, rising to $28.49M on 2027-01-01).
- **Sources:** [Apple App Review Guidelines 5.1.1(v)](https://developer.apple.com/app-store/review/guidelines/) · [Google Play account deletion](https://support.google.com/googleplay/android-developer/answer/13327111) · [GDPR Art. 17](https://gdpr-info.eu/art-17-gdpr/) · [CA AG: CCPA](https://oag.ca.gov/privacy/ccpa) · [CPPA: CPI-adjusted thresholds](https://cppa.ca.gov/regulations/cpi_adjustment.html)

### 6.5 Password reset works
`app` · **P0** · owned (token security → `audit-security` WEB-PROTOCOL-AND-AUTH account-transition)
- **Done when:** reset works end to end on prod: the email arrives (6.8), the link opens, and the user can sign in with the new password. Token single-use, expiry, session revocation and account enumeration are routed to `audit-security`. `n-a` if passwordless/OAuth-only.
- **Check:** run the flow on prod or staging; `needs-evidence` otherwise.
- **Why:** reset is the recovery path for every locked-out user, and it rides on email. OWASP's guidance sends the reset through "a side-channel", so a reset that's correct in code still fails if the email never arrives (6.7, 6.8).
- **Sources:** [OWASP Forgot Password Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html)

### 6.6 Email verification works
`app` · **P0** · owned
- **Done when:** sign-up sends a verification email that arrives and works, unverified accounts are limited as intended, and the resend link works.
- **Check:** run the flow; read where `emailVerified` (or equivalent) gates access.
- **Why:** unverified addresses are where typos and fake sign-ups go, and mail to them bounces. Gmail tells senders to slow down when bounces rise and to keep reported spam below 0.3% (its best practice target is under 0.10%), so a bad list hurts delivery of your reset and verification mail too.
- **Sources:** [Google email sender guidelines](https://support.google.com/a/answer/81126)
- **Unverified:** no source measured how much unverified sign-ups move bounce or spam rates. The link is reasoning, not data.

### 6.7 SPF, DKIM, DMARC
`email` · **P0** · owned
- **Done when:** the sending domain has exactly one SPF record that includes the email provider, DKIM is published for the provider's selector, a DMARC record exists, and the From domain aligns with the SPF or DKIM domain so DMARC passes.
- **Check:** preflight `--domain <d> --dkim-selector <s>` → `spf`, `dkim`, `dmarc`. Preflight only counts SPF records; read the record to confirm it includes the actual email provider.
- **Why:**
  - Since Feb 2024, Gmail requires *all* senders to have SPF or DKIM; mail without it "might be marked as spam or rejected with a 5.7.26 error".
  - Senders of 5,000+ messages/day to Gmail need SPF **and** DKIM **and** DMARC (`p=none` is acceptable), plus From-domain alignment and one-click unsubscribe on marketing mail. Yahoo's bulk-sender rules match, and add that DMARC must pass (Yahoo states no volume threshold).
  - Requiring all three here is stricter than the all-senders floor on purpose: it's cheap, and you'll cross the bulk line without noticing.
- **Sources:** [Google email sender guidelines](https://support.google.com/a/answer/81126) · [Yahoo sender best practices](https://senders.yahooinc.com/best-practices/)

### 6.8 Transactional email lands in the inbox
`email` · **P1** · owned
- **Done when:** reset and verification emails sent from prod arrive in a Gmail and an Outlook inbox (not spam) within a minute.
- **Check:** `needs-evidence`; send to test accounts and check. After launch, watch spam rate in Google Postmaster Tools.
- **Why:** passing DNS checks doesn't mean inbox placement. Gmail and Yahoo both require keeping reported spam below 0.3%, and senders above it get filtered.
- **Sources:** [Google email sender guidelines](https://support.google.com/a/answer/81126) · [Yahoo sender best practices](https://senders.yahooinc.com/best-practices/)

### 6.9 Payment edge cases
`pay` · **P1** · owned (webhook sync itself is 1.9)
- **Done when:** in test mode these work and leave the user's access correct: declined card, card needing 3-D Secure, upgrade, downgrade, cancel, refund, failed renewal (dunning).
- **Check:** `needs-evidence`, run with the provider's test cards; read the subscription-state handling code.
- **Why:**
  - Stripe ships test cards precisely for these paths: declines, fraud, invalid data, disputes, refunds, and 3D Secure authentication.
  - Subscription state isn't binary. A first payment that fails on a card error or needs authentication leaves the subscription `incomplete`; a later failure moves it to `past_due` or `unpaid`. Access logic that only checks `active` mishandles all of these.
- **Sources:** [Stripe testing](https://docs.stripe.com/testing) · [Stripe subscriptions overview](https://docs.stripe.com/billing/subscriptions/overview)
