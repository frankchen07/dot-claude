# 05 Observability

When it breaks at 2am, will you know, and will you be able to tell why? Item format: profiles · priority · owner, then **Done when**, **Check**, **Why**, **Sources**.

*Research: first pass 2026-12-11, cited, claims checked against the fetched pages (P2 items: one source, lighter check); frank to correct.*

### 5.1 Error tracking
`all` · **P0** · owned
- **Done when:** unhandled errors from server and client reach an error tracker with release version and source maps, and a test error thrown in prod shows up within minutes.
- **Check:** tracker SDK initialized server + client; source map upload in build; `needs-evidence` for the test error.
- **Why:** without it, you learn about errors only from the users who bother to report them. Source maps are part of "done": Sentry says you need to upload them "to enable readable stack traces" in browser errors.
- **Sources:** [Sentry: source maps for browser JavaScript](https://docs.sentry.io/platforms/javascript/sourcemaps/)

### 5.2 Structured logging
`app` · **P1** · owned
- **Done when:** server logs are structured (JSON or key=value), carry a request ID that's also on the error report, and are retained somewhere searchable for at least the platform's default window.
- **Check:** logger setup; request-ID middleware; where logs go.
- **Why:** structured fields are what make logs searchable and joinable. OpenTelemetry's log data model puts `TraceId` and `SpanId` on every record for exactly that, so one request can be followed across logs, traces and the error report.
- **Sources:** [OpenTelemetry: logs](https://opentelemetry.io/docs/concepts/signals/logs/)

### 5.3 PII kept out of logs
`app` · **P1** · owned (secrets in logs → 3.2 / `audit-security`)
- **Done when:** full emails, names, addresses, payment details and raw LLM prompts/outputs containing user content are redacted or not logged, and the error tracker scrubs request bodies.
- **Check:** grep logger calls for `req.body`, `email`, `prompt`, `messages`; tracker `beforeSend`/scrub config.
- **Why:** logs get copied, shipped to vendors and kept longer than the data they describe. OWASP lists sensitive personal data as something that "should usually not be recorded directly in the logs". It says names, phone numbers and emails need special treatment such as deletion or pseudonymization.
- **Sources:** [OWASP Logging Cheat Sheet: data to exclude](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html)

### 5.4 Alerting that reaches a human
`all` · **P1** · owned
- **Done when:** error-rate spikes, downtime and spend anomalies alert a named person (8.4) on a channel they'll actually see (push/SMS, not a shared inbox), with few enough alerts that they aren't ignored.
- **Check:** alert rules in tracker/uptime/billing; destination; `needs-evidence` that a test alert arrived.
- **Why:** an alert nobody sees is a log line. And an alert that fires too often trains people to ignore it. Google SRE: "Every page should be actionable". You can only react with urgency "a few times a day before I become fatigued", so each alert should catch something "urgent, actionable, and actively or imminently user-visible".
- **Sources:** [Google SRE book: monitoring distributed systems](https://sre.google/sre-book/monitoring-distributed-systems/)

### 5.5 Uptime monitoring
`all` · **P0** · owned
- **Done when:** an external monitor checks the prod URL (and a health endpoint that touches the DB, for `app`) every few minutes from outside your host, and alerts via 5.4.
- **Check:** monitor exists and points at prod; `needs-evidence` if dashboard-only.
- **Why:** internal metrics can look healthy while users get errors; DNS, TLS, the CDN or a dead host can all fail outside the app's own metrics (that list is reasoning, not from the source). Google SRE calls the fix black-box monitoring, "testing externally visible behavior as a user would see it". It's symptom-oriented and represents active problems: "The system isn't working correctly, right now."
- **Sources:** [Google SRE book: monitoring distributed systems](https://sre.google/sre-book/monitoring-distributed-systems/)

### 5.6 Performance monitoring
`all` · **P2** · owned
- **Done when:** real-user Core Web Vitals and server latency (p95) are collected in production, so a regression shows up as a number, not a complaint.
- **Check:** RUM/analytics with web vitals; APM or platform latency metrics.
- **Sources:** [web.dev: why lab and field data differ](https://web.dev/articles/lab-and-field-data-differences) (lab tests use fixed device/network/cache settings; only field data shows what real users get) · [Google SRE book: monitoring distributed systems](https://sre.google/sre-book/monitoring-distributed-systems/) (latency, traffic, errors, saturation)

### 5.7 Product analytics
`all` · **P2** · owned (consent side is 6.3)
- **Done when:** the 3–5 events that define activation and the core loop are tracked and visible in a funnel. Not "every click".
- **Check:** analytics SDK and named events in code.
- **Sources:** [PostHog: how we found our activation metric](https://posthog.com/product-engineers/activation-metrics)

### 5.8 AI cost and latency per request
`ai` · **P1** · owned
- **Done when:** each model call records model, input/output tokens, latency and user/tenant, so cost per user and slow calls are visible.
- **Check:** usage fields from the API response logged or sent to an LLM observability tool.
- **Why:** the data is already in every response. Anthropic returns `usage.input_tokens` and `usage.output_tokens` on each message, so per-user cost is a logging decision, not an integration project. It's what makes 4.8 quotas and 3.8 caps tunable instead of guesses.
- **Sources:** [Anthropic: working with messages](https://platform.claude.com/docs/en/build-with-claude/working-with-messages)
