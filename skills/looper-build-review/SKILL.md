---
name: looper-build-review
description: Use when frank runs "/looper-build-review <spec path>" or asks to build from a spec and loop until the review is clean. This is the build ⇄ review half of the spec → build → review loop. It builds strictly from a looper-spec file with red/green TDD, has fresh reviewer subagents (verify-spec-match, verify-e2e-complete) check the build against the spec's acceptance criteria, fixes Critical/High findings, and repeats until clean, capped at 5 rounds. Not for writing the spec (looper-spec) or reviewing a PR (built-in /review, /code-review).
---

# Looper Build ⇄ Review

## Overview

Build from the spec, have someone else check the build against the spec, fix
what they find, and repeat until the check comes back clean. The spec is the
answer key. Two rules make the loop converge:

- **The reviewer is never the builder.** Reviews run in fresh subagents that read
  the spec and the code cold. Grading your own homework in the same context
  finds nothing.
- **"Clean" has a threshold and the loop has a cap.** Reviewers always find
  something, so looping on nitpicks never ends.

frank can step away while this runs. Interrupt him only when a stop rule fires.

## Inputs

- Spec path comes from the argument. If none is given, list the
  `docs/specs/*.md` files with `Status: ready to build` and ask which one. If no spec
  exists, stop and point to `/looper-spec`.
- Read the whole spec. If ACs are missing or untestable, or open questions remain,
  stop and send it back to `/looper-spec`. Don't build on a vague spec.
- Test command: take it from the spec's Constraints, or else from package.json,
  pyproject or the Makefile. If the project has no test setup, add the project's
  idiomatic minimal one in round 1.

## Round 1: Build (red/green TDD, strictly from the spec)

Work one AC at a time (vertical slices, never all tests first). Follow coding-tdd
for test quality. For each AC:

1. **Red:** write one test, named with the AC id
   (`test_ac3_empty_file_exits_1`, `it("AC-3: ...")`). Run it and confirm it
   fails for the right reason, not because of an import error or a typo.
2. **Green:** implement the minimum needed to pass. Follow coding-scope-discipline and
   coding-native-code. Build nothing beyond the spec. If the spec looks wrong
   mid-build, stop and ask frank. Don't silently deviate.
3. Repeat with the next test until the AC is covered, then move to the next AC.

When every AC is done, run the full suite. Everything must be green before review.

## Review

Dispatch both agents in ONE message (they're independent). Give them the spec
path, the repo root, the test command and the contract below. **Don't pass a
summary of what you built.** Reviewers verify independently.

```
Review the implementation in <repo root> against the spec at <spec path>.
Test command: <cmd>
Read the spec and code yourself; don't trust test names or comments.

<verify-spec-match only>
Check every acceptance criterion: implemented, covered by a test, and behaving
exactly as written. Flag behavior the spec doesn't ask for.

<verify-e2e-complete only>
Run it for real: the test suite AND the actual entrypoint against each AC's
given/when/then. Look for stubs, swallowed errors, and tests that pass without
exercising the behavior.

Severity is measured against the ACs, not general quality:
- Critical: an AC fails or is unimplemented; crash on an input an AC covers;
  faked or vacuous test.
- High: AC partly met; an AC's edge case is wrong; AC has no test; unrequested
  behavior that changes the output for an AC-covered input.
- Medium/Low: everything outside the ACs, including crashes on inputs no AC
  covers. List them; don't upgrade them.

End your response with exactly this block:
FINDINGS
- [Critical|High|Medium|Low] AC-<n or none> | <file:line> | <one-line problem>
(or "- none")
VERDICT: CLEAN | NOT CLEAN
CLEAN means zero Critical and zero High findings.
```

## Decide

Merge both reviewers' FINDINGS. Before acting on a Critical/High finding,
**confirm it yourself**: open the file and run the case. Reviewers can be wrong. If
you disprove a finding with evidence, drop it and log it as `disputed: <evidence>`.
If a reviewer rates an issue outside the ACs as Critical or High, downgrade it to
Medium per the contract and log the downgrade. Reviewers drift toward "everything
is critical", and following that drift means the loop never converges.

- **Clean:** zero confirmed Critical/High findings AND the full suite is green, run
  by you. Go to Finish.
- **Not clean:** first reread the `Rejected:` lines in the spec's Build log, so an
  approach that already failed doesn't come back after a compaction. Then fix only the confirmed Critical/High findings. For a behavior bug,
  write the failing test first, then fix it. Leave Medium/Low alone; they're logged
  for frank. Run the full suite, then review again with fresh agents and the
  same contract. Don't send "check that I fixed X", because that biases the reviewer
  toward the old findings and away from regressions.

## Stop rules

One round = one review pass. Round 1 = the initial build plus its first review.

- Clean → Finish.
- Round 5 still not clean → stop.
- The same finding (same AC, same problem) is confirmed in 2 consecutive rounds →
  stop early. A fix that failed twice means the spec is ambiguous or the approach
  is wrong, and more loops just churn.
- The Critical/High count fails to drop two rounds running (3 → 3 → 3, or
  2 → 4 → 4) → stop early, even when the findings differ. Fixes are creating as
  many problems as they close, so change the spec or the approach, not the code.
- Findings on the same AC pull in opposite directions across rounds (round 1:
  too loose, round 2: too strict) → fix only if one change satisfies both.
  Otherwise the spec doesn't define the term: stop and ask.
- A spec contradiction, or a decision only frank can make → stop immediately.

When you stop without a clean review, report what's left, your read of why (spec
ambiguity, wrong approach, or reviewer disagreement) and the specific question for frank.

## Log

After each review, append to the spec's `## Build log` (create the section if missing):

```markdown
### Round <n> (YYYY-MM-DD)
- Verdict: CLEAN | NOT CLEAN
- Critical/High: <count>. <AC id: one line each>
- Fixed: ...
- Disputed: ...
- Rejected: <approach tried and abandoned, or refuted by a reviewer> (<why>)
- Medium/Low (not looped on): ...
```

Close the log with the trajectory: `Critical/High per round: 4 → 1 → 0`.

## Finish

- Set the spec's Status to `built, clean after <n> rounds` or
  `stopped at round <n>, needs frank`.
- Reply with: the verdict and round count, the trajectory, an AC table
  (AC → test → pass/fail), the Medium/Low findings to triage, and the files changed.
- List **spec gaps** separately: findings the reviewers flagged as "the spec doesn't
  say". They aren't build bugs. They're questions for frank that feed the next
  `/looper-spec` version.
- Never commit or push. frank reviews the diff and decides.
