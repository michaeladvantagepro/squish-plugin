---
type: readme
title: squish
description: What the squish Claude Code plugin does, how to install it from the local marketplace, and how to use /squish.
tags: [plugin, claude-code, compact, handoff]
generated:
  by: claude-code/opus-5.5
  at: 2026-11-20T02:55:21Z
---

# squish

A Claude Code plugin for long chats. Run `/squish` partway through a chat (in the desktop app, type `/squish:squish`) and it:

1. updates the docs the project already has (README, CLAUDE.md, `docs/`), never creating new ones;
2. commits this chat's changes locally (never pushes; stages by path, skips secret-looking files);
3. writes a handoff to `.claude/handoffs/squish.md` (overwritten each run, never committed);
4. shows two blocks: a ready-to-copy `/compact …` line, and a one-line resume prompt;
5. tells you to run `/compact`.

After compaction (manual or auto), a `SessionStart` hook puts the handoff back into the
context, but only if it was written less than an hour ago. Otherwise it does nothing.
If the handoff doesn't come back, paste the resume prompt.

## Install

From a terminal, with this repo at `C:\Users\admin_advantageprose\dev\localonly\squish`:

```powershell
claude plugin marketplace add C:\Users\admin_advantageprose\dev\localonly\squish
```

```powershell
claude plugin install squish@squish-dev
```

Restart Claude so new chats load it. To pick up a new version later:
`claude plugin marketplace update squish-dev`, then `claude plugin update squish@squish-dev`.

## Use

```
/squish:squish [what comes next]   # desktop app
/squish [what comes next]          # CLI
```

Then copy block (a) and run it. Squish can't run `/compact` itself, because it's a built-in command.

## Files

- `.claude-plugin/marketplace.json`: the local marketplace (`squish-dev`)
- `plugin/.claude-plugin/plugin.json`: the plugin manifest
- `plugin/skills/squish/SKILL.md`: the `/squish` procedure
- `plugin/hooks/hooks.json`, `plugin/hooks/session-start-compact.js`: the compaction hook (needs Node)
