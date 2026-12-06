---
name: audit-retro
description: Retrospective on a coding session - suggests improvements to the agent's environment (automated checks, CLAUDE.md, skills, agents, tooling, information access) so future sessions go better. Only when frank types /audit-retro.
disable-model-invocation: true
metadata:
  credits: Adapted from Matt Pocock's retro skill (MIT), https://github.com/mattpocock/skills/tree/main/skills/engineering/retro
---

# Retro

frank asked for a **retrospective**. You suggest improvements to the coding agent's **environment** (not the code) so future runs go better. Suggest only: apply nothing until frank picks what to do.

Not the same as compound-capture: that one fires automatically and writes one learning into the current repo. Retro is on demand and looks at the whole environment, global setup included.

## Steps

1. **Read the primary sources** for the session frank names; default to the current one. Past sessions live in `~/.claude/projects/<project-dir>/*.jsonl`. Read what actually happened (tool calls, errors, retries, corrections from frank), not a summary of it.

2. **Look for candidates** in these categories:

- **Navigation**: how hard was it to find the right files? Hidden dependencies between files? Would a **navigation pointer** (one line in the repo's CLAUDE.md pointing at a doc or directory) help? _Use when_ the session spent a long time finding something.
- **Automated checks**: could a lint rule, type check, test, or filesystem check have caught a mistake the agent made? Read the repo's own check commands first (`package.json` scripts, Makefile, CI workflow), so a check that exists but sits unwired or broken is the finding, not a reinvention. A repo with no **guardrail** (no pre-commit hook and no CI job running lint/typecheck/test) is itself a finding. _Use when_ the agent made a mistake a check could catch, or the repo has no guardrail.
- **Review rules**: should one of the reviewer agents (codereview-antipatterns, codereview-overengineering, codereview-claudemd) enforce a new rule, or drop or clarify an existing one? Classify the violation first: a **mechanical** one (fixed syntactic pattern, banned API, import shape, file location) gets a deterministic check, not a rule. Prefer building the check over writing the rule. Reserve reviewer rules for genuine **judgement calls**. _Use when_ a review missed a mistake.
- **CLAUDE.md weight**: global `~/.claude/CLAUDE.md` and the repo's CLAUDE.md load into every session, so they should hold only what must always be in context: rules, plus navigation pointers. Should anything move into a skill, a reviewer rule, or an automated check? _Use when_ a CLAUDE.md is large or an instruction there only matters for one kind of task.
- **Skills and agents**: did a skill fail to trigger when it should have (description too narrow), trigger when it shouldn't (too broad), or give guidance that was ignored or wrong? Did two skills conflict? _Use when_ the agent followed the wrong playbook or none.
- **Tool economy**: expensive or repeated tool calls that could be streamlined? Token-hungry custom tooling (CLIs, MCPs)? _Use when_ a tool call was expensive.
- **No-ops**: instructions in steering files that don't change the agent's behavior. _Use when_ steering files are large and unwieldy.
- **Information access**: could the agent have had information it lacked? Teeing dev server logs to a file, read-only access to a third-party service, a captured fixture. _Use when_ a crucial piece of information was unavailable.

3. **Present candidates ranked by severity** (what cost the most time, tokens, or correctness first). For each one: what happened (with evidence from the session), the proposed change, and where it goes (file path). Keep it scannable.

## Reference

### Implementation vs review

Work goes through two stages. The implementation agent carries the most **context pressure**: exploration, writing code, debugging. The review agent gets a diff and carries the least. So **coding standards belong in review** (reviewer agents, automated checks), not in instructions the implementer must hold in its head.

### Where things go

- **CLAUDE.md (global or repo)**: always in context, so use sparingly. Rules that apply to every session, plus navigation pointers.
- **Skills** (`~/.claude/skills/<prefix>-<name>/SKILL.md`): guidance for one kind of task. Only the description is always in context, so the description must say exactly when to trigger. Match the house style of the existing skills.
- **Agents** (`~/.claude/agents/*.md`): isolated workers and reviewers with a fresh context.
- **Docs**: reference files pointed at from the above. Look for existing docs before writing new ones.
- **Automated checks**: anything mechanical. A check never forgets; an instruction does.
