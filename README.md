# dot-claude

Personal Claude Code configuration — global instructions, skills, agents, and hooks. Shared for reference: the skills and agents here reflect one person's workflow, house style, and recurring failure modes. Adapt what's useful rather than copying wholesale — some have personal specifics stripped out on purpose.

---

## Structure

```
.claude/
├── CLAUDE.md                   # Global system prompt
├── settings.json               # Model, permissions, sandbox, plugins
├── .claudeignore                # Files Claude won't read
├── .gitignore                   # Allowlist of what's in this repo
├── setup.sh                     # Per-machine setup git can't carry
├── skills/                      # Skills — see below
├── agents/                      # Agents — see below
├── docs/solutions/              # Reusable learnings
├── agent-memory/                 # Persistent per-agent memory files (gitignored)
├── plans/                       # Plan-mode artifacts (gitignored — personal scratch)
└── mods/turncard/             # End-of-turn card + audit-session-summary nudge
```

---

## Setup on another machine

The repo has to live at `~/.claude`, since hooks and skills reference that path. You need a GitHub SSH key.

If `~/.claude` doesn't exist yet, `git clone git@github.com:frankchen07/dot-claude.git ~/.claude`. If it does, because Claude Code has already run there or it's an older clone:

```bash
cd ~/.claude
git init -b main && git remote add origin git@github.com:frankchen07/dot-claude.git   # skip if already a clone
git fetch origin && git reset origin/main && git branch -u origin/main
git restore .   # overwrites local edits to tracked files
```

On an older clone, use this instead of `git pull` the first time. A pull stops on generated files Claude Code has changed, or deletes them from disk, including `.mcp.json`.

Then run `~/.claude/setup.sh`. It installs the pre-push secret scan, registers the marketplaces, and installs the turncard and Vercel plugins. If Claude Code rewrites `model` in `settings.json` on that first run, `git restore settings.json` undoes it and it stays undone. Memory, plans, and MCP servers stay per-machine.

The full checklist, including moving MCP servers and `agent-memory/` and the hardcoded-path check (`skills/setup-dot-claude/portable-check.sh`), is the `setup-dot-claude` skill.

---

## Core files

### `CLAUDE.md`
The global system prompt injected into every session — personality, communication style, areas of expertise, and rules with their reasons (secrets, personal data, commit/push approval, destructive actions), each pointing at the setting that enforces it where there is one. The deny rules and sandbox that enforce them live in `settings.json`.

### `settings.json`
Runtime configuration wired at the user level.

| Key | Value | Purpose |
|-----|-------|---------|
| `model` / `fallbackModel` | `opus` / `sonnet` | Default model, and what to use when it's unavailable |
| `effortLevel` | `high` | Default reasoning effort (also pinned per model in `modelSettings`) |
| `permissions.defaultMode` | `bypassPermissions` | No approval prompts; the deny rules and sandbox below are the guardrails |
| `permissions.deny` | 27 rules | Reading secrets (`.env`, `~/.ssh`, `~/.aws`, `~/.npmrc`…), editing the settings files, destructive git (`--hard`, `clean`, `restore`, `stash drop`), `git push`, PR merges, repo delete/visibility, `npm publish`, `vercel --prod`, `rm -rf` |
| `permissions.ask` | `git commit` | Commits need approval every time |
| `sandbox` | enabled, strict | Fails if unavailable, no unsandboxed commands, network limited to an allowlist (GitHub, npm, PyPI, Anthropic, Vercel, Homebrew), a messaging token hidden from commands; `gh`, `trash`, `del` run outside it |
| `enabledPlugins` | `vercel`, `turncard` | Vercel plugin; turncard end-of-turn card (`mods/turncard/`) |

### `.claudeignore`
Tells Claude not to read certain file types when indexing or exploring a project — secrets, build artifacts, binaries, large data files, logs, and IDE config.

### `.gitignore`
An allowlist: ignores everything at the top level, then opts in what travels between machines, so new runtime files stay out by default — see [What's Not Here](#whats-not-here) below.

---

## Skills (`skills/`)

Grouped by what they govern. Each is a `SKILL.md` with a `description` frontmatter field the model matches against — Claude Code decides when to load one, it isn't a manual menu.

**Coding**
- **`coding-tdd`** — Red/green TDD for new behavior and known-cause bugs: what a good test is, where tests go (seams), the anti-patterns, and the rules of the loop.
- **`coding-diagnose-bugs`** — Diagnosis loop for bugs with an unknown cause: build a command that goes red on this bug, minimise, hypothesise, instrument, fix with a regression test, clean up.
- **`coding-ada-compliance`** — ADA/WCAG/Unruh Act checks before a customer-facing site ships, with extra care for California locations.
- **`coding-native-code`** — Keeps generated code in the voice of the file it's added to: match existing naming, error-handling idiom, and comment density instead of importing personal habits like defensive try/catch, doc comments, or narrating what was deliberately left out. Comments are for constraints the code can't show, not narration of the change.
- **`coding-scope-discipline`** — Guards against scope creep inside a requested change: implement exactly what was asked, at the right altitude, with adjacency ("same file," "same function") explicitly not counted as authorization. Real discoveries and adjacent improvements go in the report for the user to decide on, not into the diff.
- **`coding-git-history`** — Removes a secret, large binary, or otherwise-shouldn't-be-tracked file from git history using `git filter-repo`, not just a follow-up delete commit (which only stops future tracking). Covers blast-radius checks, backup-before-rewrite, re-adding the `origin` remote `filter-repo` strips, `--force-with-lease` over plain `--force`, and verifying against a fresh clone rather than trusting exit codes.
- **`coding-git-priv-pub`** — The audit-and-decide layer for making any repo safe to publish: finds secrets, PII, and business/personal-sensitive content — including content already sitting in git history, and content still reachable under a path a file was renamed away from — decides what to delete/anonymize/exclude, and hands off to `coding-git-history` for the actual purge. Ships a companion `pre-push-secret-scan.sh` git hook for standing protection against the next accidental secret commit.

**Output**
- **`output-prove-it`** — Distinguishes three rungs of a claim — written, runs, verified — and requires naming which one you're actually on before saying something is "fixed" or "done." Verification has to be an action taken this session (running the test, hitting the endpoint), not re-reading the code or inferring from a changed error message.

**Process**
- **`looper-spec`** — Interviews frank until nothing load-bearing is unknown, then writes a spec with numbered, testable acceptance criteria to `docs/specs/<slug>.md`.
- **`looper-build-review`** — Builds from a looper spec with TDD, has fresh reviewer agents check it against the acceptance criteria, fixes Critical/High findings, and repeats (max 5 rounds).
- **`plan-optimizer`** — Scores a plan against a rubric, critiques it, and rewrites it until the score plateaus.
- **`ask-frank`** — Router over these skills and agents: which one fits, and what path runs through them. Only when frank types `/ask-frank`.
- **`audit-session-summary`** — Prints a short status readout of every Skill and Agent used in a turn — name, why it was reached for, and the outcome — right before ending a turn or entering plan-mode approval. Backed by the turncard mod's `classic.Stop` hook rather than left to memory, since a purely prompt-based version reliably got skipped under context pressure or after compaction.
- **`compound-capture`** — After a non-trivial task is confirmed done, captures one reusable learning (root-caused bug, real tradeoff, framework gotcha, hard-won convention) into the current project's `docs/solutions/`, with a pointer added to that repo's own `CLAUDE.md`. Self-checks first and no-ops on trivial/mechanical changes — one learning per novel task, not one per task. Distinct from `agent-memory/` (global, agent-scoped) and the cross-project personal memory system (about the user, not the codebase).

**Audits**
- **`audit-retro`** — On-demand retrospective that suggests environment changes (checks, CLAUDE.md, skills, agents). `/audit-retro decay` audits the whole harness for pieces the current model no longer needs.
- **`audit-security`** — Security guidance and vulnerability review for code, APIs, services and CLIs; a full six-phase audit only when asked.
- **`audit-malware`** — Read-only triage of a Mac for malware, spyware, suspicious persistence or unauthorized access.
- **`audit-release-readiness`** — Pre-launch Go/No-Go gate for a web app or AI product: ops, testing, cost controls, AI reliability, observability.

**Setup / integrations**
- **`setup-advisor-context`** — Context architecture for a local AI advisor project (AGENTS.md plus books and notes): source inventory, cited extraction, a retrieval policy, a citation checker and headless evals.
- **`setup-claude-mcp-connector`** — Building a self-hosted MCP server and connecting it to Claude.ai as a custom connector.
- **`setup-long-running-repo`** — Readies a repo for unattended or cloud Claude sessions: instructions, deny rules, checks, a Stop hook, CI gate and REVIEW.md.
- **`setup-ocr-pipeline`** — Building a photo/scan → structured-data pipeline with a vision LLM that fails loudly instead of quietly: a schema with `confidence`/`ambiguous`/`notes` and blank-vs-unreadable kept apart, an extraction prompt that flags values missing a unit even when the digit read is confident, a ground-truth diff script as the regression test, a human confirm step, "needs review" buckets so nulls never vanish from lists, and guards on the calculations built on top. Includes a hand-audit method (crop, cross-reference the same handwriting, plausibility-gate corrections) and an error taxonomy.
- **`setup-shopify-headless`** — Debugging checklist and architecture guidance for headless Shopify Storefront API integrations: the token-type-confusion / password-protected-store / stale-API-version auth-failure checklist, the B2B+subscription pattern, running multiple headless channels off one store, and why client-side cart mutations need a client-exposed Storefront token.
- **`setup-vercel-integration`** — Flags a specific `vercel integration add <provider>` gotcha: it defaults to auto-provisioning a brand-new sandbox resource rather than connecting to a provider account the user already has, which is easy to misread as "successfully connected." Covers choosing between claiming the sandbox or connecting the real existing resource, plus cleanup if the wrong path was already taken.

---

## Agents (`agents/`)

Subagents invoked via the `Agent` tool — each runs with its own context window and (usually) a narrower tool set. Every agent pins `model: opus`: a cheap judge is a generous one.

**Code review**
- **`codereview-antipatterns`** — Static reviewer for LLM-specific and recycled-failure anti-patterns after a feature, fix, or refactor: hardcoded decision trees that should be dynamic, unconfigured token limits, functionality deleted instead of fixed, and the same broken approach retried with cosmetic changes. Keeps a persistent per-codebase memory (`agent-memory/codereview-antipatterns/`) of recurring patterns and known-brittle areas.
- **`codereview-overengineering`** — Reviews recent code for unnecessary complexity relative to the actual problem: enterprise patterns in small projects, intrusive automation/hooks, boilerplate infra nobody asked for, and requirements met with a heavier solution than the task needed.

**Verification**
- **`verify-e2e-complete`** — Independently checks whether a claimed-done feature is actually done, both structurally (no stubs, swallowed errors, or missing pieces) and in reality (it actually runs and works when executed). Matches its output to the size of the ask and only pulls in sibling agents when doing so would materially change the answer.
- **`verify-spec-match`** — Independently verifies that an implementation matches its written specification by examining the actual codebase rather than trusting a report of what was built, producing a gap analysis (missing / extra / incomplete / incorrect) with file:line evidence and severity ratings.

**Debugging & testing**
- **`debug-root-cause`** — Deep, systematic root-cause debugging for production issues, intermittent failures, and environment-specific bugs: reproduce, trace the full call stack, form and test a hypothesis, then fix the root cause with verification in the exact failing scenario before declaring it solved.
- **`redteam-agentic`** — Attacks a live AI or agentic app (prompt injection, jailbreaks, tool/MCP abuse, memory poisoning, goal hijacking) instead of reading its code.
- **`design-evals`** — Designs evals for an LLM app grounded in real traces and human labels: places it on a maturity ladder and returns evaluator specs, dataset plans and judge-validation plans.
- **`test-ui`** — Thorough UI testing across web and mobile, auto-selecting Puppeteer, Playwright, or Mobile MCP based on platform. Specifically guards against the "no visual change" trap: content-only/data-swap changes are the highest-risk case for a silent rendering regression, so it screenshots and checks every mapped/looked-up value individually rather than trusting a passing build.

**Content & business**
- **`growth-hacker`** — Growth advisor for indie apps and SaaS built from 19 Starter Story founder interviews: reads the repo, picks one channel, and returns steps with founder citations.
- **`summarize-content-persona`** — Distills a person's knowledge, philosophy, or expertise from a collection of source material into a compressed advisor-persona file (frameworks, vocabulary, blind spots, contradictions, signature advice patterns).
- **`summarize-content-skill`** — Converts a body of source material (several books, a course, articles, notes) into a draft Claude Skill directory (`SKILL.md` + optional `references/`/`scripts/`), rewriting the source's frameworks and principles as imperative procedure rather than a knowledge summary. Hands off to the official `skill-creator` plugin (or manual dogfooding) for testing and description tuning.

---

## Hooks

### `mods/turncard/` — end-of-turn card
A Claude Code mod that draws a box above the prompt after each turn: skills, agents (model, tokens), tool counts, time, cost, tokens and context. The model only supplies short outcome notes via `audit-session-summary` args, and the mod's own `classic.Stop` hook blocks a turn from ending until it has (at most twice per turn; "no audit summary" / "audit summary on" turn it off and on). `/turns` lists the conversation's turns. See `mods/turncard/README.md`.

### `coding-git-priv-pub/pre-push-secret-scan.sh` — real git hook, not a Claude Code hook
Not wired through `settings.json` — this is a standard `git` `pre-push` hook, installed per-repo (`cp` into `.git/hooks/pre-push`, `chmod +x`) so it fires on any push regardless of whether it goes through Claude Code, a terminal, or an IDE. Scans outgoing commits for secret-shaped strings and blocks the push with the specific match if found. Patterns are tiered rather than flat, because a flat list cries wolf on documentation and trains you to reach for `--no-verify` reflexively: unambiguous shapes (`AKIA…`, private key headers, `sk_live_…`, `xox[baprs]-…`, raw JWTs) always block, while heuristics (bearer headers, `scheme://<user>:<pass>@host` URLs, generic `token = …` assignments) are cleared by an env-var reference (`postgres://$USER:$PASSWORD@host`), an obvious placeholder, an assignment whose value is code (`token = header.slice(7)`), or an explicit `pragma: allowlist secret` comment on the line. Prefer that pragma over `--no-verify` — it's narrow, reviewable, and stays visible in the diff.

---

## `agent-memory/`

Persistent, per-agent memory that survives across sessions — currently used by `codereview-antipatterns` to record recurring anti-patterns, known-brittle areas, and intentional-but-anti-pattern-looking design decisions for a given codebase, so repeat reviews don't re-flag the same false positive. `MEMORY.md` in each subdirectory is a one-line-per-file index; individual memory files use frontmatter (`name`, `description`, `type`).

## `plans/`

Plan-mode artifacts — auto-named files from past planning sessions. **Gitignored, not published.** Auto-generated filenames turned out to be a poor proxy for content sensitivity: this directory accumulates real working context over time (business specifics, personal infrastructure detail) regardless of how generic it looks at a glance, so it's treated as private scratch by default rather than audited file-by-file.

---

## What's Not Here

Only `CLAUDE.md`, `README.md`, `settings.json`, `setup.sh`, `.claudeignore`, `.gitignore`, `agents/`, `docs/`, `mods/`, and `skills/` are tracked. Everything else is gitignored, including:

- `projects/` — session transcripts (`.jsonl`) and auto-memory — full raw conversation history, the highest-density sensitive-content category in this repo
- `daemon/`, `jobs/` — Claude Code's local background-daemon and job-queue runtime state (PIDs, session IDs, control tokens)
- `plans/` — personal planning scratch (see above)
- `session-env/`, `sessions/`, `shell-snapshots/`, `tasks/`, `todos/` — per-session runtime state
- `backups/`, `cache/`, `telemetry/`, `statsig/` — internal Claude Code runtime
- `plugins/` — written by Claude Code, with machine-specific paths; `setup.sh` rebuilds what's needed
- `skills/synced/` — re-downloaded from the claude.ai account
- `.mcp.json` — MCP servers point at machine-specific paths
- `settings.local.json`, `history.jsonl` — machine-specific / conversation-log data

If you're forking this: run `coding-git-priv-pub` before making your own version public — several rounds of exactly this audit were needed to catch content that didn't look sensitive by filename alone.
