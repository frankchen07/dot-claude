# 04 AI Reliability

The model API is a dependency that is slow, rate-limited, sometimes down, and returns text you didn't write. Item format: profiles · priority · owner, then **Done when**, **Check**, **Why**, **Sources**. Attacks on the AI feature belong to audit-security / redteam-agentic; this module covers whether it keeps working.

*Research: first pass 2026-12-11, cited, claims checked against the fetched pages; frank to correct. Provider specifics use Anthropic's docs as the example; for another provider, check the same behavior in its docs.*

### 4.1 Evals
`ai` · **P1** · route → `design-evals` agent
- **Done when:** there's a baseline eval set for the core AI task, run before prompt/model changes. Record design-evals' maturity-ladder placement, or `needs-evidence`.

### 4.2 Prompt injection
`ai` · **P0** if the model can call tools, read user-supplied documents/URLs, or act on another user's data; else **P1** · route → `audit-security` (AI-AND-LLM.md) for static review, `redteam-agentic` agent for a live attack
- **Done when:** audit-security reports no exploitable injection path, and (for tool-using agents) a redteam-agentic run against staging is recorded.

### 4.3 Fallback when the model API is down
`ai` · **P0** · owned
- **Done when:** on 429 / 5xx / overloaded errors the app retries with backoff and jitter (bounded), then falls back (secondary model or provider, cached answer, or a clear "try again" message). A spend-limit 429 (3.8) fails fast instead of being retried. It never shows a raw error or spins forever.
- **Check:** wrapper around the model client: retry policy, max attempts, fallback branch, user-facing error copy. Confirm spend/quota 429s are told apart from rate-limit 429s and not retried: the SDK's default retries *do* retry them, so `max_retries` or a custom retry check has to handle it. On Anthropic's Messages API, match `error.details.error_code`; outside the Messages API there's no error code, and the docs say not to match the message text.
- **Why:**
  - Overload is normal, not exotic. Anthropic returns 529 `overloaded_error` "when the API experiences high traffic across all users".
  - The official SDK already retries twice by default (3 attempts) on connection errors, timeouts, 408/409/429/5xx, honoring `x-should-retry`. So your own retry loop around it multiplies attempts; tune `max_retries` instead of stacking loops.
  - Not every 429 is retryable. A spend-cap 429 has no `retry-after` header and "keeps failing until access resumes" (`error_code: enforced_spend_limit_reached`). OpenAI likewise says retrying billing, spend or quota errors "won't restore API access".
  - Backoff needs jitter. Plain exponential backoff makes clients retry in lockstep; AWS's analysis found "Full Jitter" cuts total work and completion time.
- **Sources:** [Anthropic API errors](https://platform.claude.com/docs/en/api/errors) · [Anthropic rate limits](https://platform.claude.com/docs/en/api/rate-limits) · [OpenAI error codes](https://platform.openai.com/docs/guides/error-codes) · [AWS: Exponential backoff and jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/)

### 4.4 Timeouts sized for LLM latency
`ai` · **P0** · owned
- **Done when:** each hop's timeout is set on purpose and nested correctly: client > server route > model call. The platform's function max duration covers worst-case generation. On timeout the user sees a message, not a hang.
- **Check:** model client `timeout`; route/function `maxDuration` or equivalent; client fetch abort. Long generations stream (4.5) instead of waiting on one response.
- **Why:**
  - Generations can outlast platform limits. With fluid compute, Vercel functions default to 300s (Pro max 800s, 1800s in beta) and return 504 `FUNCTION_INVOCATION_TIMEOUT` past `maxDuration`.
  - Anthropic recommends streaming or batches for long requests, "especially those over 10 minutes". Its SDK refuses non-streaming requests expected to exceed a 10-minute timeout.
  - The API itself can return `timeout_error` (504, or 500 when the server's limit hits before the response starts).
- **Sources:** [Vercel function limits](https://vercel.com/docs/functions/limitations) · [Vercel maxDuration](https://vercel.com/docs/functions/configuring-functions/duration) · [Anthropic API errors: long requests](https://platform.claude.com/docs/en/api/errors)

### 4.5 Streaming handled end to end
`ai` · **P1** · owned (`n-a` if not streaming)
- **Done when:** the UI renders partial output and handles mid-stream errors. A user abort or navigation cancels the upstream request (no orphaned paid generation). Proxies don't buffer the stream.
- **Check:** abort signal passed through to the model call; error event handled in the stream consumer.
- **Why:**
  - A stream can fail after it started. Anthropic: "an error can occur after the API returns a 200 response", e.g. an `overloaded_error` event mid-stream. The SDK doesn't retry an error in a stream, so the app has to.
  - Canceling the UI doesn't cancel the model call unless you forward it. The AI SDK's `abortSignal` exists "to cancel a stream from the server side to the LLM API, e.g. by forwarding the abortSignal from the request".
- **Sources:** [Anthropic streaming: error events](https://platform.claude.com/docs/en/build-with-claude/streaming) · [Anthropic API errors](https://platform.claude.com/docs/en/api/errors) · [AI SDK: stopping streams](https://ai-sdk.dev/docs/advanced/stopping-streams)
- **Unverified:** proxy buffering of streams (e.g. nginx); not researched yet.

### 4.6 Token limits and context overflow
`ai` · **P1** · owned
- **Done when:** input is measured before sending, and long conversations/documents are truncated, summarized, or rejected with a message. A `max_tokens` stop (truncated output) is detected and handled, not shown as if complete.
- **Check:** token counting or length guard before the call; `stop_reason` checked after (`max_tokens`, and `model_context_window_exceeded` on Claude 4.5+).
- **Why:**
  - Overflow is a hard error, not a degradation. Input over the context window returns 400 "prompt is too long" on every Claude model. On 4.5+, if generation hits the window it stops with `stop_reason: "model_context_window_exceeded"`.
  - A `max_tokens` stop means the response was cut off; the docs say raise `max_tokens` or continue the response.
  - Measuring is cheap: Anthropic's token counting endpoint is free (rate-limited by RPM).
- **Sources:** [Anthropic context windows](https://platform.claude.com/docs/en/build-with-claude/context-windows) · [Handling stop reasons](https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons) · [Token counting](https://platform.claude.com/docs/en/build-with-claude/token-counting)

### 4.7 Output validation
`ai` · **P1** · owned
- **Done when:** structured output is schema-validated (Zod/Pydantic or the API's structured-output mode), with retry or fallback on invalid output. Whether model text reaches an unsafe HTML/command sink is routed to `audit-security` (AI-AND-LLM.md).
- **Check:** schema parse on every structured response; what happens on a parse failure or a refusal.
- **Why:** without constrained output, models return malformed JSON, missing fields and wrong types. Anthropic's structured outputs use constrained decoding to guarantee schema compliance "in most cases", but list exceptions where output might not match, e.g. a refusal (`stop_reason: "refusal"`). So keep the parse-and-handle path even with structured outputs on.
- **Sources:** [Anthropic structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs)

### 4.8 Per-user quotas
`ai` · **P0** · owned
- **Done when:** each user/tenant has a request and/or token budget per time window, enforced server-side, so one account can't burn the whole provider limit or bill. Complements the global spend cap (3.8).
- **Check:** quota check before the model call, keyed by user/tenant ID, not by IP alone.
- **Why:** OWASP's LLM Top 10 (2025) names "Denial of Wallet" under LLM10 Unbounded Consumption: an attacker "exploit[s] the cost-per-use model of cloud-based AI services". Among its listed mitigations is rate limiting "and user quotas to restrict the number of requests a single source entity can make". A global cap (3.8) stops the bill but takes the feature down for everyone; per-user quotas contain one abuser.
- **Sources:** [OWASP LLM10:2025 Unbounded Consumption](https://genai.owasp.org/llmrisk/llm102025-unbounded-consumption/)

### 4.9 Model version pinned
`ai` · **P2** · owned
- **Done when:** prod uses a model ID that maps to one fixed snapshot, its retirement date is noted, and model + prompt changes go through evals (4.1) first.
- **Check:** grep the model ID strings in config. On Claude 4.6+ the dateless ID (e.g. `claude-sonnet-4-6`) *is* the fixed snapshot. Older short aliases (e.g. `claude-haiku-4-5`) float to the latest dated snapshot, so pin the dated ID for those.
- **Sources:** [Anthropic model IDs and versions](https://platform.claude.com/docs/en/about-claude/models/model-ids-and-versions)
