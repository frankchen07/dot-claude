# 08 Launch Ops

The human side: users can reach you, someone owns the pager, and people know what shipped. Item format: profiles · priority · owner, then **Done when**, **Check**, **Why**, **Sources**.

*Research: first pass 2026-12-11, cited, claims checked against the fetched pages (P2 items: one source, lighter check); frank to correct.*

### 8.1 Support and feedback channel
`all` · **P1** · owned
- **Done when:** a "contact / report a bug" path is visible in the app or site, and messages land somewhere frank reads daily.
- **Check:** link or widget exists; `needs-evidence` that a test message arrived.
- **Why:** Apple's review guidelines (1.5): "People need to know how to reach you with questions and support issues". Missing or stale contact info "not only frustrates customers, but may violate the law in some countries". For sites handling EU personal data, GDPR Art. 13 also requires the controller's contact details.
- **Sources:** [Apple App Review Guidelines 1.5](https://developer.apple.com/app-store/review/guidelines/) · [GDPR Art. 13](https://gdpr-info.eu/art-13-gdpr/)

### 8.2 Status page or status channel
`app` · **P2** · owned
- **Done when:** during an outage, users have one place to check (status page, pinned post, banner), and the error page links to it.
- **Check:** status URL exists, or a documented channel.
- **Sources:** [Atlassian: incident communication](https://www.atlassian.com/incident-management/incident-communication) (recommends a dedicated status page as the primary channel; "silence during downtime costs more trust")

### 8.3 Runbook
`app` · **P1** · owned
- **Done when:** a short doc covers the top 3 likely failures (provider down, DB full/slow, bad deploy), each with how to confirm it and the first 3 mitigation steps. It links to rollback (1.4) and the kill switches (1.5).
- **Check:** doc exists in repo (`docs/runbook.md` or README section).
- **Why:** Google SRE found that writing best practices down ahead of time in a playbook "produces roughly a 3x improvement in MTTR as compared to the strategy of 'winging it'". For a solo builder, the 2am version of you is the one who needs it.
- **Sources:** [Google SRE book: introduction](https://sre.google/sre-book/introduction/)

### 8.4 On-call owner
`all` · **P1** · owned
- **Done when:** one named person receives alerts (5.4) for launch week, has access to every dashboard and provider account, and knows they're on.
- **Check:** `needs-evidence`.
- **Why:** an alert routed to nobody in particular gets handled by nobody. Google SRE defines on-call as being able to act on production "within minutes", typically 5 for user-facing services. It lists "clear escalation paths" as the most important on-call resource. For a solo builder that's just you, but you have to know it, and have every login on hand.
- **Sources:** [Google SRE book: being on-call](https://sre.google/sre-book/being-on-call/)

### 8.5 Launch watch window
`all` · **P1** · owned
- **Done when:** someone actively watches errors, uptime, spend and signups for the first 24–48 hours after launch, at a time they're available (not right before a flight or weekend).
- **Check:** `needs-evidence`. Ask who and when.
- **Why:** launch is when traffic, new code and real data meet for the first time. Google's launch checklist asks how much traffic to expect "during and after the launch", especially when it's tied to a press release or promotion.
- **Sources:** [Google SRE book: reliable product launches](https://sre.google/sre-book/reliable-product-launches/)
- **Unverified:** the 24–48h window is a judgment call, not from a source.

### 8.6 Changelog / release notes
`all` · **P2** · owned
- **Done when:** user-visible changes are written down where users (or future frank) can see them.
- **Check:** CHANGELOG.md, releases, or a changelog page.
- **Sources:** [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) (a curated list of notable changes per version; "don't let your friends dump git logs into changelogs")

### 8.7 Launch comms
`all` · **P2** · owned (distribution strategy → `growth-hacker` agent)
- **Done when:** beta users/stakeholders are told before or at launch, and docs/onboarding reflect what shipped.
- **Check:** `needs-evidence`.
- **Sources:** [Google SRE book: reliable product launches](https://sre.google/sre-book/reliable-product-launches/) (Google gives launches a dedicated coordinator whose job is bringing "disparate parties together")
