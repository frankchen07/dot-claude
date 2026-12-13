# 02 Testing and UX States

Does it work, on the devices and networks real users have, and does it fail gracefully? Item format: profiles · priority · owner, then **Done when**, **Check**, **Why**, **Sources**. Routed items only record the owner's verdict.

*Research: first pass 2026-12-11, cited, claims checked against the fetched pages (P2 items: one source, lighter check); frank to correct.*

### 2.1 Unit tests on core logic
`app` · **P1** · route → `coding-tdd` (how to write them)
- **Done when:** core business logic (pricing, permissions, data transforms) has tests that run in CI (1.1). This skill only checks they exist and run; test quality is coding-tdd's job.

### 2.2 Smoke test after deploy
`all` · **P1** · owned
- **Done when:** after each prod deploy, an automated check hits the live URL and walks the critical path (page loads, sign-in, the one core action). A failure pages someone or blocks promotion.
- **Check:** a post-deploy CI step or synthetic monitor (overlaps 5.5 uptime; one monitor can do both).
- **Why:** green tests prove the build, not the deployment: env vars, DNS, third-party keys and the prod DB only meet in prod. Fowler's "synthetic monitoring" runs a subset of the automated tests "against the live production system on a regular basis" and alerts on failure, "to detect failing business requirements in production".
- **Sources:** [Martin Fowler: Synthetic Monitoring](https://martinfowler.com/bliki/SyntheticMonitoring.html)

### 2.3 Regression tests for fixed bugs
`app` · **P2** · route → `coding-diagnose-bugs` (its regression-test step) / `coding-tdd`
- **Done when:** bugs fixed before launch each have a test that would have caught them.

### 2.4 Multiple devices and browsers
`all` · **P1** · route → `test-ui` agent
- **Done when:** critical path verified on mobile Safari, mobile Chrome, and one desktop browser at minimum. Record test-ui's report, or `needs-evidence` naming the agent run.

### 2.5 Slow and flaky networks
`all` · **P1** · route → `test-ui` agent, with throttling
- **Done when:** critical path tested on throttled "Slow 4G"/3G. Requests show loading states and recover from a dropped request without a dead UI or a double submit.

### 2.6 Real 404 page
`all` · **P1** · owned
- **Done when:** unknown URLs return HTTP 404 (not 200) with a designed page that links home.
- **Check:** preflight `not-found`; load an unknown URL and look at it.
- **Why:** a "not found" page served with status 200 is a soft 404. Google flags it as an error in Search Console, and it hides real broken links from you. A real 404 tells Google to drop the URL from the index.
- **Sources:** [Google Search Central: HTTP status codes and errors](https://developers.google.com/search/docs/crawling-indexing/http-network-errors)

### 2.7 Real 500 / error state
`app` · **P1** · owned
- **Done when:** an unhandled server or render error shows a branded error page or boundary (not a stack trace or blank screen), and the error reaches error tracking (5.1).
- **Check:** framework error page or boundary present (`error.tsx`, `500.tsx`, `ErrorBoundary`, custom error handler); no stack traces in prod responses.
- **Why:** in React, an error thrown while rendering clears the UI unless an error boundary catches it. React's docs describe boundaries as the way to "display an error message instead of clearing the UI" and to report the error to a tracking service (5.1). Without one, users get a blank page.
- **Sources:** [React: catching rendering errors with an error boundary](https://react.dev/reference/react/Component)

### 2.8 Empty states
`app` · **P2** · owned
- **Done when:** every list/dashboard a new user sees with zero data explains what goes there and offers the next action.
- **Check:** walk the app as a fresh account; list views handle `length === 0`.
- **Sources:** [NN/g: Designing empty states in complex applications](https://www.nngroup.com/articles/empty-state-interface-design/)

### 2.9 Loading states
`app` · **P2** · owned
- **Done when:** every async view shows a skeleton or spinner and keeps the layout steady while loading; buttons disable while their request is in flight.
- **Check:** `loading.tsx`/Suspense fallbacks or equivalent; submit buttons have a pending state.
- **Sources:** [NN/g: Response times, the 3 important limits](https://www.nngroup.com/articles/response-times-3-important-limits/) (past ~1s users lose flow; past ~10s they need progress feedback)

### 2.10 Accessibility
`all` · **P1** (**P0** if the business has a physical location in California; see the owning skill) · route → `coding-ada-compliance`
- **Done when:** coding-ada-compliance's pre-launch checklist passes. Record its verdict.
