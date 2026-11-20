---
name: looper-spec
description: Use when frank wants to spec a feature before building it — "/looper-spec", "spec this out", "interview me about this feature", "write a spec for X", or the first step of a spec → build → review loop. Interviews until nothing load-bearing is unknown, then writes a spec with numbered, testable acceptance criteria to docs/specs/<slug>.md for looper-build-review to build against. Not for refining an existing plan (plan-optimizer) or planning the implementation approach (plan mode).
---

# Looper Spec

## Overview

The spec sets the ceiling for the build loop. looper-build-review grades the
build against these acceptance criteria and nothing else, so a criterion that
is vague, missing or wrong produces a clean review of the wrong thing. This
skill's job is to get what's in frank's head onto the page. It asks; it never
guesses.

A spec says WHAT gets built and how we'll know it's done. It does not say HOW to build it.
Leave that to the build loop, or to plan mode for risky builds.

## Step 1: Read before asking

- Read the repo first: README, CLAUDE.md, the relevant code, existing `docs/specs/`.
  Learn the stack, test runner and conventions.
- Don't ask anything the code can answer.
- No repo or no code yet → note it and ask about the stack in the interview.

## Step 2: Interview

Use AskUserQuestion, ≤4 questions per batch, with options grounded in what you
found in the code. Keep going until every slot is filled:

| Slot | Filled when |
|---|---|
| Goal | One sentence: who gets what outcome, and why now |
| Users / triggers | Who or what invokes it, from where |
| Behavior | Happy path step by step, inputs → outputs |
| Edge cases | The ones that apply: empty, invalid, huge, concurrent, dependency down |
| Out of scope | An explicit list of what this is NOT |
| Constraints | Stack, perf numbers, compatibility, security, deadline |
| Done | How frank will check it himself |

- Ask about the most uncertain slot first. Its answer often fills in other slots.
- When an answer opens a new unknown, follow it before moving on.
- Put a recommended default first in each question ("(Recommended)") so frank
  can blast through the ones he doesn't care about.
- Stop when every slot is filled or marked "frank: use judgment". Usually that
  takes 2-4 batches. Past 6 batches, the feature is too big: propose splitting it into several specs.

## Step 3: Write acceptance criteria

Format: `AC-n: Given <state>, when <action>, then <observable result>.`

- **Observable** means a test or command can check it against an expected output.
  "Then the user sees an error" becomes "then exits 1 and prints
  `error: file not found: <path>` to stderr".
- One behavior per AC.
- Every edge case that matters from the interview gets its own AC.
- Keep the numbering stable, because the build loop and the reviewers cite AC ids.

## Step 4: Quality gate (before saving)

One pass, every box:

- [ ] Every AC is testable: you could write the assertion right now.
- [ ] No vague words without a number (fast, intuitive, robust, scalable,
      user-friendly, reasonable).
- [ ] Every term an AC relies on is defined. What counts as valid input
      ("a number": is `1e3` one? `1_000`? ` 5`?), sort order (case-sensitive?),
      rounding rule. Undefined terms are where reviewers disagree and the build
      loop churns.
- [ ] No two ACs contradict.
- [ ] Out of scope is non-empty.
- [ ] Every interview answer appears in an AC, a constraint or an out-of-scope line.
- [ ] No AC dictates implementation ("uses Redis") unless frank asked for that.
      Implementation demands go under Constraints.

Every failed box becomes a question to frank, never a silent fix. If you think an
edge case matters but it never came up, ask about it. Don't invent requirements.

Don't run plan-optimizer on the spec. It can't ask questions, so it fills gaps
by inventing requirements.

## Step 5: Save

Path: `<repo root>/docs/specs/<slug>.md`, with a kebab-case slug from the feature name.
Create `docs/specs/` if it's missing. If the file already exists, show it and ask
whether to overwrite it or save `<slug>-v2.md`.

```markdown
# Spec: <Feature name>

Status: ready to build
Date: YYYY-MM-DD

## Goal
<one or two sentences>

## Context
<what exists today, relevant files, why this is needed>

## Behavior
1. <happy path, step by step>

## Acceptance criteria
- AC-1: Given ..., when ..., then ...
- AC-2: ...

## Out of scope
- ...

## Constraints
- Test command: <exact command>
- ...

## Open questions
None.

## Build log
<!-- looper-build-review appends rounds here -->
```

The test command is required, because the build loop runs it.

## Step 6: Hand off

Reply with the path, the AC list and the next step:
`/looper-build-review docs/specs/<slug>.md`. Don't start building. frank kicks
off the loop.
