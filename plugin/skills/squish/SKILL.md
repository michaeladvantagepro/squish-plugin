---
name: squish
description: Squish a long chat so it can keep going after /compact. Updates the project's existing docs, commits locally, writes .claude/handoffs/squish.md, then shows a /compact line and a resume prompt. Run only when the user types /squish.
disable-model-invocation: true
argument-hint: "[next-step note]"
---

# Squish

Do these five steps in this order, then stop. `$ARGUMENTS` (may be empty) is the user's note
on what comes next; use it in the handoff's next steps and in both prompt blocks.
First get the real current time with a shell command (`date -u +%Y-%m-%dT%H:%M:%SZ`, or
`(Get-Date).ToUniversalTime().ToString('s')+'Z'` in PowerShell); never invent one.

1. **Docs.** Update only docs the project already has: `README.md`, `CLAUDE.md`, files under
   `docs/`. Never create a doc. Work out what changed from what this chat did plus
   `git status` and `git diff`. Keep each file's existing format. If a file already has
   OKF/YAML frontmatter with `generated.at`, set it to that time; never add frontmatter
   to a file without it. Respect the project's rules on who edits which file (for example a
   coordinator-only `CHANGELOG.md`): skip those files and say so. No doc needs a change? Say so.
2. **Commit (local only).** Never push, never `git add -A` / `git add .`. Stage by path only
   the files this chat changed (including step 1's docs). Never stage secret-looking files
   (`.env*`, `*.pem`, `*.key`, credentials, tokens). Commit on whatever branch is checked out,
   `main` included, and say which branch. Message: a one-line summary, a blank line, a short
   body, a blank line, then the `Co-Authored-By:` trailer. Not a git repo, or nothing to
   commit? Skip the commit and say so. List untracked files you left out, except
   `.claude/handoffs/squish.md`.
3. **Handoff.** Overwrite `.claude/handoffs/squish.md` (create the folder if needed). Never
   commit it, never edit `.gitignore`. Claude Code may ask the user to approve writing
   under `.claude/`; if the write is refused, say so and show the handoff in chat. Write it for a reader who knows nothing, under about
   5k tokens (roughly 3,500 words; be terse), with these sections:
   `# Squish handoff — <project> — <ISO date-time>`, then `## Goal`, `## Done`,
   `## Decisions and why`, `## State of files` (branch, last commit, uncommitted or
   untracked files), `## Open questions`, `## Next steps` (exact, in order), `## Gotchas`.
4. **Prompt blocks.** Show two fenced blocks in chat (write them nowhere else):
   - (a) one line: `/compact Keep <goal, current step, key decisions, open questions>. Handoff: .claude/handoffs/squish.md`
   - (b) one line, the fallback if the handoff isn't back after compacting:
     `Read .claude/handoffs/squish.md and continue with <next step>.`
5. **Last line, always:** a brief report (docs touched, commit hash and branch or why
   skipped, files left out), then end with: **Now run `/compact` (copy block a).**
   Squish can't run `/compact` itself; it's a built-in command.
