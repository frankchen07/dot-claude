# dot-claude

Personal Claude Code configuration — global instructions, skills, agents, and hooks. Shared for reference: the skills and agents here reflect one person's workflow, house style, and recurring failure modes. Adapt what's useful rather than copying wholesale — some (like `automate-youtube-content`) are templates with the original personal specifics stripped out on purpose.

---

## Structure

```
.claude/
├── CLAUDE.md                   # Global system prompt
├── settings.json               # Model, env vars, hooks wiring
├── .claudeignore                # Files Claude won't read
├── .gitignore                   # Allowlist of what's in this repo
├── setup.sh                     # Per-machine setup git can't carry
├── skills/                      # 14 skills — see below
├── agents/                      # 9 agents — see below
├── docs/solutions/              # Reusable learnings
├── agent-memory/                 # Persistent per-agent memory files (gitignored)
├── plans/                       # Plan-mode artifacts (gitignored — personal scratch)
├── read-once/                  # Token-saving read-dedup hooks
└── mods/turncard/             # End-of-turn card + audit-session-summary nudge
```

---

## Setup on another machine

The repo has to live at `~/.claude`, since hooks and skills reference that path. You need a GitHub SSH key, and `jq` for the read-once hooks.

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
The global system prompt injected into every session — personality, communication style, areas of expertise, safety rules (never commit secrets, confirm before destructive/irreversible actions), and a task-lifecycle map of which skills to reach for at which point in a task.

### `settings.json`
Runtime configuration wired at the user level.

| Key | Value | Purpose |
|-----|-------|---------|
| `model` | `sonnet` | Default model |
| `MAX_THINKING_TOKENS` | `10000` | Cap on extended thinking budget |
| `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` | `50` | Compact context at 50% full (vs default) |
| `CLAUDE_CODE_SUBAGENT_MODEL` | `haiku` | Subagents use Haiku to save cost |
| `enabledPlugins` | `vercel` | Vercel plugin active |
| `hooks.PreToolUse` | `read-once/hook.sh` on Read | Read-dedup, saves tokens on re-reads |
| `hooks.PostCompact` | `read-once/compact.sh` | Clears read cache after context compaction |

### `.claudeignore`
Tells Claude not to read certain file types when indexing or exploring a project — secrets, build artifacts, binaries, large data files, logs, and IDE config.

### `.gitignore`
An allowlist: ignores everything at the top level, then opts in what travels between machines, so new runtime files stay out by default — see [What's Not Here](#whats-not-here) below.

---

## Skills (`skills/`)

Grouped by what they govern. Each is a `SKILL.md` with a `description` frontmatter field the model matches against — Claude Code decides when to load one, it isn't a manual menu.

**Coding**
- **`coding-native-code`** — Keeps generated code in the voice of the file it's added to: match existing naming, error-handling idiom, and comment density instead of importing personal habits like defensive try/catch, doc comments, or narrating what was deliberately left out. Comments are for constraints the code can't show, not narration of the change.
- **`coding-scope-discipline`** — Guards against scope creep inside a requested change: implement exactly what was asked, at the right altitude, with adjacency ("same file," "same function") explicitly not counted as authorization. Real discoveries and adjacent improvements go in the report for the user to decide on, not into the diff.
- **`coding-git-history`** — Removes a secret, large binary, or otherwise-shouldn't-be-tracked file from git history using `git filter-repo`, not just a follow-up delete commit (which only stops future tracking). Covers blast-radius checks, backup-before-rewrite, re-adding the `origin` remote `filter-repo` strips, `--force-with-lease` over plain `--force`, and verifying against a fresh clone rather than trusting exit codes.
- **`coding-git-priv-pub`** — The audit-and-decide layer for making any repo safe to publish: finds secrets, PII, and business/personal-sensitive content — including content already sitting in git history, and content still reachable under a path a file was renamed away from — decides what to delete/anonymize/exclude, and hands off to `coding-git-history` for the actual purge. Ships a companion `pre-push-secret-scan.sh` git hook for standing protection against the next accidental secret commit.

**Communication & output**
- **`comms-outcome-first`** — Governs how replies are written: the first sentence answers the question actually asked, structure (headers/bullets) is earned by the content rather than applied by default, and thoroughness shows in the answer's quality rather than the report's length. Bans meta-preamble ("This is a judgment question...") and sycophantic openers.
- **`output-do-the-work`** — A turn ends when the work is done or genuinely blocked on something only the user can provide — not because of an error, a "want me to?" impulse, or session length. Reversible, in-scope work gets done without a checkpoint; errors are the start of investigation, not a stopping point.
- **`output-prove-it`** — Distinguishes three rungs of a claim — written, runs, verified — and requires naming which one you're actually on before saying something is "fixed" or "done." Verification has to be an action taken this session (running the test, hitting the endpoint), not re-reading the code or inferring from a changed error message.

**Process**
- **`explore-effective-efficiency`** — Context-spending discipline for multi-step tasks: batch independent reads/searches into one parallel block, read targeted sections instead of whole files, delegate broad sweeps to a search subagent but keep direct lookups direct, and stop exploring once another pass wouldn't change the next action.
- **`audit-session-summary`** — Prints a short status readout of every Skill and Agent used in a turn — name, why it was reached for, and the outcome — right before ending a turn or entering plan-mode approval. Backed by the turncard mod's `classic.Stop` hook rather than left to memory, since a purely prompt-based version reliably got skipped under context pressure or after compaction.
- **`compound-capture`** — After a non-trivial task is confirmed done, captures one reusable learning (root-caused bug, real tradeoff, framework gotcha, hard-won convention) into the current project's `docs/solutions/`, with a pointer added to that repo's own `CLAUDE.md`. Self-checks first and no-ops on trivial/mechanical changes — one learning per novel task, not one per task. Distinct from `agent-memory/` (global, agent-scoped) and the cross-project personal memory system (about the user, not the codebase).

**Setup / integrations**
- **`setup-ocr-pipeline`** — Building a photo/scan → structured-data pipeline with a vision LLM that fails loudly instead of quietly: a schema with `confidence`/`ambiguous`/`notes` and blank-vs-unreadable kept apart, an extraction prompt that flags values missing a unit even when the digit read is confident, a ground-truth diff script as the regression test, a human confirm step, "needs review" buckets so nulls never vanish from lists, and guards on the calculations built on top. Includes a hand-audit method (crop, cross-reference the same handwriting, plausibility-gate corrections) and an error taxonomy.
- **`use-railway`** — Comprehensive operating guide for Railway infrastructure: projects, services, environments, buckets, deployments, feature flags, domains, and agent/MCP tooling setup, including the account creation/sign-in flow (browser vs. device-code) and routing between the CLI, remote MCP, and GraphQL depending on the task.
- **`setup-shopify-headless`** — Debugging checklist and architecture guidance for headless Shopify Storefront API integrations: the token-type-confusion / password-protected-store / stale-API-version auth-failure checklist, the B2B+subscription pattern, running multiple headless channels off one store, and why client-side cart mutations need a client-exposed Storefront token.
- **`setup-vercel-integration`** — Flags a specific `vercel integration add <provider>` gotcha: it defaults to auto-provisioning a brand-new sandbox resource rather than connecting to a provider account the user already has, which is easy to misread as "successfully connected." Covers choosing between claiming the sandbox or connecting the real existing resource, plus cleanup if the wrong path was already taken.

---

## Agents (`agents/`)

Subagents invoked via the `Agent` tool — each runs with its own context window and (usually) a narrower tool set.

**Code review**
- **`codereview-antipatterns`** — Static reviewer for LLM-specific and recycled-failure anti-patterns after a feature, fix, or refactor: hardcoded decision trees that should be dynamic, unconfigured token limits, functionality deleted instead of fixed, and the same broken approach retried with cosmetic changes. Keeps a persistent per-codebase memory (`agent-memory/codereview-antipatterns/`) of recurring patterns and known-brittle areas.
- **`codereview-claudemd`** — Checks recent changes against the rules in a project's `CLAUDE.md` — file-creation policy, documentation restrictions, architecture/tech-stack requirements — and reports specific violations with the exact rule quoted, a severity rating, and a concrete fix.
- **`codereview-overengineering`** — Reviews recent code for unnecessary complexity relative to the actual problem: enterprise patterns in small projects, intrusive automation/hooks, boilerplate infra nobody asked for, and requirements met with a heavier solution than the task needed.

**Verification**
- **`verify-e2e-complete`** — Independently checks whether a claimed-done feature is actually done, both structurally (no stubs, swallowed errors, or missing pieces) and in reality (it actually runs and works when executed). Matches its output to the size of the ask and only pulls in sibling agents when doing so would materially change the answer.
- **`verify-spec-match`** — Independently verifies that an implementation matches its written specification by examining the actual codebase rather than trusting a report of what was built, producing a gap analysis (missing / extra / incomplete / incorrect) with file:line evidence and severity ratings.

**Debugging & testing**
- **`debug-root-cause`** — Deep, systematic root-cause debugging for production issues, intermittent failures, and environment-specific bugs: reproduce, trace the full call stack, form and test a hypothesis, then fix the root cause with verification in the exact failing scenario before declaring it solved.
- **`test-ui`** — Thorough UI testing across web and mobile, auto-selecting Puppeteer, Playwright, or Mobile MCP based on platform. Specifically guards against the "no visual change" trap: content-only/data-swap changes are the highest-risk case for a silent rendering regression, so it screenshots and checks every mapped/looked-up value individually rather than trusting a passing build.

**Personal automation (templates)**
- **`automate-youtube-content`** — Template for a recurring video-processing/publishing pipeline: scan a drop folder, propose a canonical rename plan, compress via a fixed `ffmpeg` command, split into platform-ready and archive copies, and apply a location/schedule-based rule for a secondary "teaching" copy. Shipped with placeholder paths/channel/schedule in place of the original personal workflow it was built from.
- **`summarize-content-persona`** — Distills a person's knowledge, philosophy, or expertise from a collection of source material into a compressed advisor-persona file (frameworks, vocabulary, blind spots, contradictions, signature advice patterns).
- **`summarize-content-skill`** — Converts a body of source material (several books, a course, articles, notes) into a draft Claude Skill directory (`SKILL.md` + optional `references/`/`scripts/`), rewriting the source's frameworks and principles as imperative procedure rather than a knowledge summary. Hands off to the official `skill-creator` plugin (or manual dogfooding) for testing and description tuning.

---

## Hooks

### `read-once/` — token-saving read dedup
- **`hook.sh`** (`PreToolUse` on `Read`) — tracks every file read in a session; a same-content re-read within a TTL (default 20 min) is blocked with an advisory (or hard-denied, configurable) instead of re-sent. A changed file can show just the diff instead of the full content. Config via `READ_ONCE_MODE`, `READ_ONCE_TTL`, `READ_ONCE_DIFF`, `READ_ONCE_DISABLED`.
- **`compact.sh`** (`PostCompact`) — clears the read-once cache immediately after context compaction, since compaction drops file contents from context and the TTL alone would leave a stale window.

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

Only `CLAUDE.md`, `README.md`, `settings.json`, `setup.sh`, `.claudeignore`, `.gitignore`, `agents/`, `docs/`, `mods/`, `read-once/`, and `skills/` are tracked. Everything else is gitignored, including:

- `projects/` — session transcripts (`.jsonl`) and auto-memory — full raw conversation history, the highest-density sensitive-content category in this repo
- `daemon/`, `jobs/` — Claude Code's local background-daemon and job-queue runtime state (PIDs, session IDs, control tokens)
- `plans/` — personal planning scratch (see above)
- `session-env/`, `sessions/`, `shell-snapshots/`, `tasks/`, `todos/` — per-session runtime state
- `backups/`, `cache/`, `telemetry/`, `statsig/` — internal Claude Code runtime
- `read-once/session-*.jsonl`, `read-once/stats.jsonl` — this repo's own hooks' runtime caches (the scripts themselves are tracked)
- `plugins/` — written by Claude Code, with machine-specific paths; `setup.sh` rebuilds what's needed
- `skills/synced/` — re-downloaded from the claude.ai account
- `.mcp.json` — MCP servers point at machine-specific paths
- `settings.local.json`, `history.jsonl` — machine-specific / conversation-log data

If you're forking this: run `coding-git-priv-pub` before making your own version public — several rounds of exactly this audit were needed to catch content that didn't look sensitive by filename alone.
