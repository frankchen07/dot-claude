---
name: setup-long-running-repo
description: Use when frank wants a code repo ready for long-running or cloud Claude sessions he can leave unattended - "set this repo up for cloud sessions", "make this safe to hand off", "add a stop hook / check.sh / CI gate", "set up REVIEW.md", "harden this repo for Claude". Audits the repo against the Dec 2026 "Rethinking Claude Code best practices" setup (instructions, deny rules, checks, Stop hook, CI, review, cloud env, Projects), asks what it can't find, fixes the agreed gaps on a new branch, and proves the hook in a fresh clone. Not for ~/.claude itself (global settings, sandbox, CLAUDE.md voice are already done there).
metadata:
  source: https://claude.dev/blog/rethinking-claude-code-best-practices/ (Lydia Hallie, 2026-12-16), setup prompt adapted
---

# Set up a repo for long-running sessions

Goal: frank hands a big task to a cloud session, leaves it running, and can trust the PR that comes back. Done when the gaps he agrees to are committed on a new branch, the checks are shown working, and he has a list of what's left for him.

Claude Code changes fast. Check each setting against the installed version (`claude --version`) and the docs at code.claude.com. Where they disagree with this file, follow the docs and say so.

## What frank's global setup already covers
Global settings are in `~/.claude/settings.json`: bypass mode, deny rules for `.env`, `~/.ssh` and `~/.aws`, the destructive git commands, `git push`, merges and publishes, plus a strict sandbox. Don't repeat those in the repo. But cloud sessions don't get `~/.claude`, so anything that has to hold in the cloud goes in the repo's `.claude/settings.json`. Bypass mode means `autoMode` config does nothing, so skip it. frank works solo, so there's no code-owner review requirement. Many of his repos are public, so nothing secret goes in tracked files.

## What a good setup looks like
1. **Instructions.** The repo's CLAUDE.md only holds what can't be seen from the code, plus the exact test command. No folder tours, no all caps, and a why on every rule. A rule that can't be broken becomes a deny rule, a hook or a CI check.
2. **Repo deny rules** (`.claude/settings.json`, so they ride along to cloud sessions): a Read rule for every ignored file that holds a secret (`git ls-files --others --ignored --exclude-standard --directory`), and Bash rules for what can't be undone here: deploys, publishes, DB drops, merges. Bash rules only match command text, so list the variants they miss.
3. **Cloud environment.** Limited network with only the domains needed, a setup script under five minutes, test values as env vars, and real keys only as network secrets with the smallest scope.
4. **Checks.** Acceptance tests for the first task, which frank reviews before any code changes. Prefer end-to-end, property or differential tests over unit tests. A `.claude/skills/verify/SKILL.md` for really running the project from a fresh clone, headless, with test data. A `scripts/check.sh` that works on Ubuntu from a fresh clone, starts its own services, stays under ~2 minutes, runs every check, and exits non-zero if any fails.
5. **Stop hook.** A command hook on Stop in `.claude/settings.json`:
   ```json
   {"hooks": {"Stop": [{"hooks": [{"type": "command", "command": "bash", "args": ["${CLAUDE_PROJECT_DIR}/.claude/hooks/on-stop.sh"]}]}]}}
   ```
   Copy `on-stop.sh` from this skill's folder exactly as it is. It only runs when `CLAUDE_CODE_REMOTE=true`, because hooks run outside the sandbox. Exit 2 sends Claude back; exit 1 would count as a broken hook. Edit deny rules protect `/.claude/hooks/**`, `/.claude/settings*.json`, `/scripts/check.sh` and the acceptance tests.
6. **CI.** A GitHub Actions job runs `scripts/check.sh` on every PR, plus the slow checks, with no `if:` condition and no deploy secrets. CODEOWNERS lists every file that decides what passes, plus the risky paths. The default branch requires a PR, the CI job by name (pinned to GitHub Actions), resolved conversations and an up-to-date branch, with admins included and frank off the bypass list. Deploy keys live in a GitHub environment that only the default branch can use. Private repos need a paid GitHub plan for this.
7. **Review.** A Claude reviewer on PRs (`/install-github-app` review workflow, or Code Review on Team/Enterprise), and a short REVIEW.md: what failure means here, a file and line as evidence for each claim, skip what CI already checks, nits capped at five.
8. **Projects.** Cloud threads don't load the repo's deny rules or hooks. The project instructions say what done means and what's off limits, and CI catches the rest.

## How to work
**Look first.** Read CLAUDE.md, `.claude/`, how tests and CI run, CODEOWNERS, and the default branch's rules (`gh api repos/{owner}/{repo}/rules/branches/main`, read-only). Leave `.env` files closed. For `settings.local.json`, list keys and count rules with jq. Give one short table covering each of the 8 points (have / missing / n/a), and name the three riskiest gaps and why.

**Ask what you can't find,** one question at a time, each with your best guess: plan tier, what can't be undone here, the risky paths, whether a merge or a comment can start a deploy, and the first task to hand over and what done means for it. Then propose what to fix and what to skip. A small setup frank understands beats a complete one.

**Fix it on a new branch,** riskiest first, after checking `git status` is clean. For each change, say in two sentences what it protects against, show the diff, and commit only when frank says yes. Add the Edit deny rules last, in one edit, because they bind you immediately. Leave pushing and GitHub settings to frank, and give him the steps. If something gets blocked, say so instead of working around it.

**Prove it** in a fresh clone in a temp folder, so no ignored files come along. Run `on-stop.sh` with `CLAUDE_CODE_REMOTE=true` and `CLAUDE_PROJECT_DIR` set to the clone, once as is and once with a test broken on purpose. Show the output and exit codes (expect 0, then 2), then `rm -f /tmp/check.tries`. Only fake secrets, and nothing that publishes, pushes or deploys. If check.sh needs Ubuntu-only pieces, give frank a prompt to run the proof in a cloud session instead.

**End with what frank does next:** the commands (`/install-github-app`, `/remote-env`), the GitHub settings, the cloud environment values, a `prompt.txt` for the first task (what, why, out of scope, done when check.sh passes, open a PR and leave the merge to him), and project instructions if he uses Projects. Say what you couldn't check.
