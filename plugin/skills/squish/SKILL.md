---
name: squish
description: Squish a long chat so it can keep going after /compact. Updates the project's existing docs, commits locally, writes this chat's handoff to .claude/handoffs/squish-<session id>.md, then shows a /compact line and a resume prompt. Run only when the user types /squish.
disable-model-invocation: true
argument-hint: "[next-step note]"
---

# Squish

Session id: ${CLAUDE_SESSION_ID}
Project folder: ${CLAUDE_PROJECT_DIR}
Handoff file: `${CLAUDE_PROJECT_DIR}/.claude/handoffs/squish-${CLAUDE_SESSION_ID}.md`

If the session id above is empty or starts with `$`, Claude Code did not fill it in. Stop and
tell the user; do not write a handoff under another name.

Do these five steps in this order, then stop. `$ARGUMENTS` (may be empty) is the user's note
on what comes next; use it in the handoff's next steps and in both prompt blocks.
First get the real current time with a shell command (`date -u +%Y-%m-%dT%H:%M:%SZ`, or
`(Get-Date).ToUniversalTime().ToString('s')+'Z'` in PowerShell); never invent one.

1. **Docs.** Update only docs the project already has: `README.md`, `CLAUDE.md`, files under
   `docs/`. Never create a doc. Work out what changed from what this chat did plus
   `git status` and `git diff`. Keep each file's existing format. If a file already has
   OKF/YAML frontmatter with `generated.at`, set it to that time; never add frontmatter
   to a file without it. Respect the project's rules on who edits which file (for example a
   coordinator-only `CHANGELOG.md`): skip those files and say so. If the project already keeps
   a current-state section in its docs (for example a "Coordinator state" section in the
   README), refresh that section now. No doc needs a change? Say so.
2. **Commit (local only).** Never push, never `git add -A` / `git add .`. Stage by path only
   the files this chat changed (including step 1's docs). Never stage secret-looking files
   (`.env*`, `*.pem`, `*.key`, credentials, tokens). Commit on whatever branch is checked out,
   `main` included, and say which branch. Message: a one-line summary, a blank line, a short
   body, a blank line, then the `Co-Authored-By:` trailer. Not a git repo, or nothing to
   commit? Skip the commit and say so. List untracked files you left out, except
   anything under `.claude/handoffs/`.
3. **Handoff.** First run `node "${CLAUDE_PLUGIN_ROOT}/hooks/ensure-ignore.js" "${CLAUDE_PROJECT_DIR}"`
   (it adds `.claude/handoffs/` to the repo's local git ignore list; it prints nothing and
   never fails). Then overwrite the handoff file named above (create the folder if needed).
   Never commit it, never edit `.gitignore`. Claude Code may ask the user to approve writing
   under `.claude/`; if the write is refused, say so and show the handoff in chat. Write it
   for a reader who knows nothing. **At most 6,000 characters** (about 900 words; be terse).
   After compaction only the first 6,000 characters come back, so put the most critical
   sections first and shrink the last ones if you run long. Sections, in this order:
   - `# Squish handoff — <project> — <ISO date-time>`
   - `## Goal` (one or two sentences)
   - `## Next steps` (exact, in order)
   - `## Standing instructions` (the user's own rules for this chat, quoted word for word)
   - `## In flight` (running sub-chats, sessions or background work, each with its id)
   - `## Open questions`
   - `## Already answered` (questions the user settled, so they are not asked again)
   - `## Decisions and why`
   - `## State of files` (branch, last commit, uncommitted or untracked files)
   - `## Gotchas`
   - `## Done` (short; the git log has the detail)

   If step 1 refreshed a current-state section in the project's docs, do not repeat it in
   the handoff. Point to it: the file and the section name.
4. **Prompt blocks.** Show two fenced blocks in chat (write them nowhere else):
   - (a) `/compact`. A plain `/compact` is enough: a hook saves the user's own messages and
     the git state at every compaction, and the handoff comes back by itself. The user may
     add focus text after it; if `$ARGUMENTS` is not empty, show it as
     `/compact Keep <the note>` instead.
   - (b) one line, the fallback if the handoff isn't back after compacting:
     `Read <the full handoff file path> and continue with <next step>.`
5. **Last line, always:** a brief report (docs touched, commit hash and branch or why
   skipped, files left out), then end with: **Now run `/compact` (copy block a).**
   Squish can't run `/compact` itself; it's a built-in command.
