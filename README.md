---
type: readme
title: squish
description: What the squish Claude Code plugin does, how to install it from the local marketplace, and how to use /squish.
tags: [plugin, claude-code, compact, handoff]
generated:
  by: claude-code/opus-5.5
  at: "2026-12-11T13:11:19Z"
---

# squish

A Claude Code plugin for long chats. Compaction keeps a summary, and a summary loses detail. Squish keeps two files of its own so the chat can carry on.

## What it does

Run `/squish` partway through a chat (in the desktop app, type `/squish:squish`) and it:

1. updates the docs the project already has (README, CLAUDE.md, `docs/`), never creating new ones, and refreshes a current-state section if the project keeps one;
2. commits this chat's changes locally (never pushes; stages by path, skips secret-looking files);
3. writes this chat's handoff to `.claude/handoffs/squish-<session id>.md` (at most 6,000 characters, most important sections first, never committed);
4. shows two blocks: `/compact`, and a one-line resume prompt;
5. tells you to run `/compact`.

A plain `/compact` is enough. You can add focus text after it.

## What the hooks do

- **Before every compaction** (manual or auto, even if you never ran `/squish`), a `PreCompact` hook writes `.claude/handoffs/record-<session id>.md`. It holds the time, the git branch, the last 5 commits, `git status --short`, and your own typed messages word for word, newest first (about 30,000 characters). It also tells the summarizer where the handoff is and that newer conversation wins.
- **After every compaction**, a `SessionStart` hook puts this chat's handoff and the newest part of the record back into the context (under 9,500 characters in all). The next reply starts with one line saying what was resumed. If you see that line, the files came back.

Both files are matched to the chat by session id, so two chats in one folder do not mix. They come back however old they are. Files older than 30 days are deleted. The old `.claude/handoffs/squish.md` is no longer read.

Whenever squish writes into `.claude/handoffs/` inside a git repo, it adds `.claude/handoffs/` to that repo's local ignore list (`info/exclude`, never `.gitignore`), so `git add -A` can't pick the files up. It never commits them and does not untrack anything already committed.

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

## Publish

Push only with `scripts/publish-private.sh`. It pins the public repo `michaeladvantagepro/squish-plugin` and that GitHub account, creates the repo on the first run, and pushes `main`. A push to `main` releases squish to the organization library (Sync from GitHub, installed by default). Members need Node for the hooks.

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
- `plugin/hooks/hooks.json`: wires the two hooks (needs Node)
- `plugin/hooks/precompact-record.js`: the `PreCompact` hook (writes the record, steers the summary)
- `plugin/hooks/session-start-compact.js`: the `SessionStart` hook (brings the files back)
- `plugin/hooks/ensure-ignore.js`: run by the skill to add the local ignore line
- `plugin/hooks/lib.js`: helpers shared by both hooks, including the filter for your typed messages
- `test/hooks.test.js`: run `node --test test/hooks.test.js`

## License

MIT. See `LICENSE`.
