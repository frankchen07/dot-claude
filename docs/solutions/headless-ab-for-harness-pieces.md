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
- **Hide the future.** A plain clone carries every later commit, so a run can `git log main` and find the real fix (2 of 42 runs did; one declined to redo work it found on `main`). Build the run directory from `git archive <base> | tar -x` plus a fresh `git init` and commit, so no later history exists.
- **Score the whole conversation, not just the `result` field.** A run that started a background job gives a short follow-up as its last message, while its full answer sits in an earlier assistant turn.
- **Run the control twice before believing a gap.** The same setup on protonflow added 30 lines one round and 63 the next. With 3 runs per cell, trust only effects that repeat across tasks and rounds.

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
- **Replication (round 2's base arm is this setup):**
  - The login-redirect and location-column results held: comment lines came out at 2.0 then 2.3, and 13.7 then 13.7.
  - The protonflow results didn't: 63 lines added instead of 30, and `CHANGELOG.md` touched in 2 of 3 runs instead of 0.
  - So the evidence for native-code (comments) is solid; the scope-discipline evidence is weak.

## Result, Dec 2026 round 2: comms-outcome-first, output-do-the-work, explore-effective-efficiency stay cut

These 3 were added back as a bundle on top of the current setup: 4 tasks (the 3 above, plus an exploration question about instant-recipe's storage) × 3 runs, $14.78. None of them was invoked.

- **No arm showed the behavior they guard against.** Across all 24 runs, no run ended on "want me to…" or a similar offer, opened with praise or a restatement, used headers, read a file over 300 lines whole, or re-read a file. With the current CLAUDE.md, the model already does all of this unprompted.
- **Reply length and tool calls were mixed.** Reply length went down on 3 tasks and up on 1. Tool calls, parallel batching and tokens showed no consistent direction.
- **One bundle run made no change,** but for a good reason (it found the fix already on `main`; see "Hide the future").
