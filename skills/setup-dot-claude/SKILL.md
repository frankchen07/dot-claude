---
name: setup-dot-claude
description: Use when moving frank's ~/.claude (the dot-claude repo) to another computer or setting Claude Code up on a new machine - "new laptop", "set up claude on this computer", "move my .claude", "sync my skills to the other mac". Covers what git carries, what it can't (MCP servers, agent-memory, nested skill clones, CLI tools), hardcoded-path checks, and what never moves (plans, transcripts).
---

# Move ~/.claude to another computer

`~/.claude` is the `dot-claude` repo (`git@github.com:frankchen07/dot-claude.git`). Its `.gitignore` is an allowlist: only portable config is tracked. So git already carries CLAUDE.md, settings, skills, agents, mods and hooks, and keeps plans, transcripts and caches out. This skill covers the rest: keeping tracked files free of hardcoded paths, moving what git can't, and proving the new machine works.

Two halves. **Send** runs on the machine that has the setup. **Receive** runs on the new one. If frank only says "set up this machine", ask which side you're on only if it's not obvious from whether `~/.claude/.git` exists.

## What frank runs himself

`settings.json` turns on a strict sandbox and deny rules, and they apply on both machines as soon as the repo lands. Inside the sandbox the SSH key is hidden and the files git rewrites in `~/.claude` are write-protected, and Claude is denied `git push`, `git restore`, reading `~/.claude.json` and editing `settings.json`. So give frank these as `!` commands instead of running them: clone, fetch, reset, restore, pull, push, and the bundle step that reads `~/.claude.json`.

The new machine needs macOS 15 or later, which has `/usr/bin/trash`, and `alias del='trash'` in `~/.zshrc`, because `rm -rf` is denied and Claude deletes with `del`. With `failIfUnavailable` on, Claude Code won't start where the sandbox can't run (Linux needs `bubblewrap` and `socat` first).

## Never moves

- `plans/`: personal planning scratch. Gitignored, and it never goes in the bundle.
- `projects/` (transcripts and per-project auto-memory), `sessions/`, `history.jsonl`, `cache/`, `plugins/`: machine-local runtime. `setup.sh` rebuilds `plugins/`.
- If frank ever asks to carry a project's memory, note that its folder name encodes the absolute project path (`-Users-<name>-Documents-github-<repo>`). Rename it for the new username and path, or Claude won't find it.

## Send (old machine)

1. **Check portability**: `~/.claude/skills/setup-dot-claude/portable-check.sh`. It fails on any tracked file with a hardcoded home path (`/Users/<name>/...`, `/home/<name>/...`), and on a private path that is tracked or not gitignored. Fix each hit by switching to `~` or `$HOME`, and rerun until it says `OK`. Its WARN lines list uncommitted and unpushed work.
2. **Commit and push** whatever the WARN lines list, only with frank's approval. Scan the staged diff for secrets first. The pre-push hook scans again.
3. **Build the private bundle** of what git can't carry. It goes over AirDrop, USB or `scp`, **never git**, and gets deleted once it lands:

   ```bash
   B=~/dot-claude-bundle; mkdir -p "$B"
   # User-scope MCP servers: home path → placeholder, secret values blanked
   jq --arg h "$HOME" '.mcpServers // {}
     | walk(if type == "string" then gsub($h; "__HOME__") else . end)
     | map_values(if .env then .env |= map_values("__FILL_IN__") else . end
                | if .headers then .headers |= map_values("__FILL_IN__") else . end)' \
     ~/.claude.json > "$B/mcp-servers.json"
   # Skills that are their own git clones (untracked here, re-cloned there)
   for g in ~/.claude/skills/*/.git; do d=$(dirname "$g")
     echo "git clone $(git -C "$d" remote get-url origin) ~/.claude/skills/$(basename "$d")"
   done > "$B/reclone.sh"
   # Optional, ask frank: reviewer notes on client codebases (private)
   tar -czf "$B/agent-memory.tgz" -C ~/.claude agent-memory
   ```

   Also check `jq '[.projects[] | .mcpServers // {} | keys[]]' ~/.claude.json` for project-scoped servers, and `~/.claude/.mcp.json`. Both are per-machine. Carry one only if frank wants it, with the same `__HOME__` rewrite.

   Tell frank which `__FILL_IN__` values he'll need to re-enter (names only, never values).

## Receive (new machine)

1. **Prerequisites**: a GitHub SSH key (`ssh -T git@github.com`), `claude`, and `jq`. Optional: `bun` (the vercel plugin's packages) and `node` (turncard tests).
2. **Get the repo**: `git clone git@github.com:frankchen07/dot-claude.git ~/.claude`. If `~/.claude` already exists because Claude Code ran first, follow the README section "Setup on another machine" (init, fetch, reset, restore). Plain `git pull` and `git clone` both fail there.
3. **Run `~/.claude/setup.sh`**: pre-push hook, marketplaces (`--scope local`, so no absolute paths land in `settings.json`), and the turncard and vercel plugins. Safe to re-run. If the first Claude run rewrites `model` in `settings.json`, run `git -C ~/.claude restore settings.json`.
4. **Unpack the bundle** (if one was sent):

   ```bash
   B=~/dot-claude-bundle
   grep -q __FILL_IN__ "$B/mcp-servers.json" && echo "fill in secrets first"   # edit the file, then continue
   jq -r 'keys[]' "$B/mcp-servers.json" | while read -r n; do
     claude mcp add-json --scope user "$n" "$(jq -c --arg n "$n" '.[$n]' "$B/mcp-servers.json" | sed "s|__HOME__|$HOME|g")"
   done
   bash "$B/reclone.sh"
   [ -f "$B/agent-memory.tgz" ] && tar -xzf "$B/agent-memory.tgz" -C ~/.claude
   ```

   Each MCP server's command has to exist on this machine (e.g. a CLI the server runs, or a repo path under the new `$HOME`). Then delete the bundle on both machines.
5. **Verify**, with evidence and not assumption:
   - `~/.claude/skills/setup-dot-claude/portable-check.sh` → `OK`
   - `claude plugin list` → turncard and vercel enabled
   - `claude mcp list` → the bundled servers, connected
   - `git -C ~/.claude status` clean and `git -C ~/.claude diff settings.json` empty
   - `test -x ~/.claude/.git/hooks/pre-push`
   - `claude -p "list your skills by name"` mentions ask-frank and setup-dot-claude

## Later: keeping machines in sync

frank runs `! git -C ~/.claude pull`. Re-run `setup.sh` when `mods/` or the plugin lines in it changed. Before pushing from either machine, run `portable-check.sh`.

New top-level files are ignored by default. Allowlist one in `.gitignore` only if it is portable: no absolute paths, no secrets, nothing Claude Code rewrites. Background: `docs/solutions/syncing-claude-config-between-machines.md`.
