---
name: ask-frank
description: Router over frank's skills and agents - which one fits this situation, and what path runs through them. Only when frank types /ask-frank.
disable-model-invocation: true
metadata:
  credits: Structure modeled on Matt Pocock's ask-matt (MIT), https://github.com/mattpocock/skills/tree/main/skills/engineering/ask-matt
---

# Ask Frank

frank doesn't remember every skill, so he asks. Answer with the path: which skill or agent to use, in what order, and why. Lead with the recommendation.

**Before recommending a skill or agent, or recommending one be skipped, read its file**: `~/.claude/skills/<name>/SKILL.md` or `~/.claude/agents/<name>.md`. The one-liners here are for orientation only. If nothing here fits, say so instead of stretching a skill to cover it.

A **flow** is a path through the skills. Most work runs along the **main flow**; **on-ramps** merge onto it; the rest is domain-specific or standalone. Underneath sits an **always-on layer** frank never has to route to.

## The main flow: idea → ship

1. **Sharpen.**
   - A feature with fuzzy edges → **`/looper-spec`**: interviews until nothing load-bearing is unknown, then writes a spec with numbered, testable acceptance criteria to `docs/specs/<slug>.md`.
   - A plan (rollout, GTM, study, implementation) that needs hardening → plan mode, then **plan-optimizer** (score → critique → rewrite until it plateaus).
   - Small and already clear → skip to Build.
2. **Build.**
   - From a looper spec → **`/looper-build-review <spec>`**: builds one AC at a time with TDD, then fresh reviewers check it against the spec and it fixes and repeats (max 5 rounds).
   - Ad hoc → **coding-tdd** (red → green, one slice at a time, at named seams) with **coding-scope-discipline** and **coding-native-code**.
3. **Review** (agents, run the independent ones in one message).
   - Default pair: **codereview-antipatterns** + **codereview-overengineering**.
   - Add **verify-spec-match** when there's a spec, **codereview-claudemd** after significant changes, **test-ui** for UI changes.
   - Built-ins: **`/code-review`** (correctness bugs in a diff or PR), **`/simplify`** (applies cleanups; this is where refactoring happens, never mid-TDD-loop).
4. **Prove.** **output-prove-it** (evidence before claims) → **verify-e2e-complete** (actually runs it, hunts stubs and swallowed errors).
5. **Launch gate** (first launch or major release only, not every PR) → **audit-release-readiness**: Go/No-Go report in `docs/release-readiness.md`; routes security, a11y, evals and device testing to the skills and agents that own them.
6. **Ship.** frank types **`/ship`** (commit, push, PR, watch CI and reviews) or **`/steward`** (watch an existing PR). Never call these yourself.
7. **Learn.** **compound-capture** fires on its own after real work and saves one learning to the repo. **`/audit-retro`** is on demand: after a session that went sideways, it suggests changes to the whole environment (checks, CLAUDE.md, skills, agents).

### Closing tiers: how much of steps 3-4 to run

- **Trivial** (one-liner, rename, config or doc tweak) → output-prove-it only.
- **Normal** feature or fix → reviewer pair + verify-e2e-complete.
- **Big, or built from a spec** → add codereview-claudemd and verify-spec-match.

## On-ramps

- **Something's broken** (throwing, failing, flaky, slow) and the cause is unknown → **coding-diagnose-bugs**: no theory until one command goes red on this bug, then minimise → hypothesise → instrument → regression test → cleanup. Cause already known → straight to **coding-tdd**. Stuck after 1-2 attempts, or the hunt would flood the context → **debug-root-cause** agent (same skill, fresh context; pass it the loop and ruled-out hypotheses). Afterwards, **`/audit-retro`** asks what would have prevented it.
- **Is this code secure?** → **audit-security**. Guidance mode for questions and focused reviews; the full six-phase audit (writes to `~/audit-security-skill/`) only when frank asks for a full audit or pen test. Built-in **`/security-review`** for a quick pass on a diff.
- **Is this Mac compromised?** → **audit-malware** (read-only triage; frank runs the sudo steps).
- **Codebase feels messy** → **coding-codebase-cleanup**: safe no-behavior-change cleanup now, behavior changes written up as a plan.
- **Going public** (open-sourcing a repo, sharing dotfiles or skills) → **coding-git-priv-pub** audit → **coding-git-history** to purge what's already in history.
- **Committed a secret or a huge file** → **coding-git-history**.
- **New computer, or moving this setup to another one** → **setup-dot-claude** (portable-path check, `setup.sh`, MCP servers and agent-memory via a private bundle).

## Domain builds

Reach for these when the work touches the domain, alongside the main flow:

- **Vercel**: the `vercel:*` plugin skills (deploy, env, functions, storage, AI SDK, and more). Before `vercel integration add` with an existing provider account → **setup-vercel-integration**.
- **Railway** → **use-railway**.
- **Shopify headless storefront** → **setup-shopify-headless**.
- **Claude.ai custom connector / self-hosted MCP server** → **setup-claude-mcp-connector**.
- **Photos or scans of sheets → structured data** → **setup-ocr-pipeline**.
- **Local AI advisor project** (AGENTS.md + books/notes) → **setup-advisor-context**.
- **Customer-facing website** about to ship → **coding-ada-compliance** (WCAG, Unruh Act exposure in California).
- **Charts and dashboards** → **dataviz** (method and palette) + **data-minimal-visualization** (frank's style rules).
- **Evaluating an AI app** → **design-evals** agent. **Attacking a live agent** → **redteam-agentic** agent.

## Content and business

- **Growth for an app or SaaS** (first users, channel, pricing, onboarding, LTDs, pivot) → **growth-hacker** agent: reads the repo, picks one channel, cites founders from 19 Starter Story interviews.
- **Distill someone's thinking into an advisor persona** → **summarize-content-persona** agent. **Turn source material into a skill** → **summarize-content-skill** agent.
- **Video processing and YouTube upload** → **automate-youtube-content** agent.
- **Deep research with citations** → **anthropic-skills:deep-research**.

## Always-on layer (never route to these)

CLAUDE.md fires these on its own: **explore-effective-efficiency** (start of multi-step work), **output-do-the-work** and **comms-outcome-first** (end of turn), **audit-session-summary** (turn card). If frank asks about one, explain it; don't recommend invoking it.
