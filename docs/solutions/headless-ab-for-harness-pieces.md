# Headless A/B for a harness piece

How `/audit-retro decay` tests a contested skill: replay real past tasks with and without it, and compare the end states.

## Setup that isolates one piece

- **Don't use a `Skill(name)` deny rule for the "without" arm.** The skill's description stays in the listing; only the call is blocked. The description alone changes behavior (see the result below), so a deny rule doesn't remove the piece.
- **Give each arm its own project kit instead.** Copy `skills/`, `agents/` into `<clone>/.claude/` (rsync with `--exclude <skill>` for the "without" arm), then run with `--setting-sources project,local` so the user-level copies don't load.
- **That also drops the user CLAUDE.md**, and a project `.claude/CLAUDE.md` isn't picked up under `-p`. Pass it to both arms with `--append-system-prompt-file ~/.claude/CLAUDE.md`.
- **Cut off live services:** `ENABLE_CLAUDEAI_MCP_SERVERS=false`, `--strict-mcp-config --mcp-config '{"mcpServers":{}}'`, a `mcp__*` deny, and `git remote remove origin` in each clone. Without these, a replayed task can write to the real Google Sheet through the claude.ai connector.
- **Replay from the commit before the real fix.** `git clone` the local repo into the scratchpad, `git checkout <parent>`, and `cp -cR` the `node_modules` (an APFS clone: instant, no space).
- **Measure without the copied `node_modules` and `dist/`.** Repos that don't gitignore `node_modules` otherwise show it as a 1.7M-line diff.
- **No `timeout` on macOS.** Use `perl -e 'alarm 1800; exec @ARGV' claude -p ...`.
- **Check the base commit's own type-check or tests first.** A failure every run shares (protonflow has 6 `tsc` errors at its base) is not a finding.

## Result, Dec 2026 (Opus 5.5): keep coding-native-code and coding-scope-discipline

3 tasks × 2 arms × 3 runs, $12.47. Neither skill was ever invoked in the 9 "with" runs. The effect came from their descriptions alone.

| Task | Arm | Files | Lines added | Comment lines added |
|---|---|---|---|---|
| protonflow cursor focus | with | 2.3 | 30 | 5 |
| | without | 4.3 | 67 | 12.7 |
| inventory: location column | with | 7.7 | 91 | 13.7 |
| | without | 7.7 | 97 | 21 |
| inventory: login redirect | with | 3 | 43 | 2 |
| | without | 3 | 62 | 6.3 |

- All 3 protonflow "without" runs edited `CHANGELOG.md`, which wasn't asked for. 2 of 3 also touched `dom.ts`. No "with" run did either.
- Correctness was equal: every redirect fix blocked `/\evil.com`, `/\t/evil.com`, `//evil.com` and `https://evil.com`, and the repo tests passed in all 12 inventory runs.
- Takeaway: a skill whose description names the temptation ("before adding comments, try/catch…") works as an always-on rule, even when it never loads. "Never fires" is not evidence that a skill does nothing.
