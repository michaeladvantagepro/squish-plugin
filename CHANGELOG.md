# Changelog

- 2026-11-19 #repo Created squish repo with .gitignore and CHANGELOG.md (00b58ba)
- 2026-11-19 #plugin Built squish plugin v0.1.0: /squish skill, SessionStart compact hook, squish-dev marketplace, README (39f5ca3)
- 2026-11-19 #plugin Skill reads the real clock and shows the handoff in chat if the .claude/ write is refused (00681f3)
- 2026-11-19 #repo Merged squish v0.1.0 into main (2935219)
- 2026-11-19 #repo Ignored .claude/worktrees/ (b736ab1)
- 2026-11-20 #plugin Desktop hook test passed; README documents /squish:squish for the desktop app; bumped to 0.1.1 (984480b)
- 2026-11-20 #repo Merged squish v0.1.1 into main (c12acb4)
- 2026-11-27 #plugin Built squish v0.2.0: handoff tied to the chat (squish-<session id>.md, no age limit), PreCompact hook that saves the user's messages and git state and steers the summary, 6,000-character handoff with new sections, resume line (b627b4b)
- 2026-11-27 #plugin .claude/handoffs/ is added to the repo's local git ignore list (746c18b)
- 2026-11-27 #repo Merged squish v0.2.0 into main (27b1610)
- 2026-11-27 #test Live test of squish 0.2.0 in the desktop app passed all five checks (a)–(e); the record file is correct (no commit)
- 2026-11-27 #repo Added scripts/publish-private.sh, pinned to michaeladvantagepro/squish-plugin and that account; organization install by default (e06afc3)
- 2026-11-30 #repo Published main (8e699cc) to the private repo michaeladvantagepro/squish-plugin with scripts/publish-private.sh
- 2026-11-30 #repo Added michaeladvantagepro/squish-plugin to the organization library (Sync from GitHub, sync automatically, installed by default); synced 0.2.0 at 8e699cc with a warning: the skill description has angle brackets (no commit)
- 2026-11-30 #plugin squish 0.2.1: skill description without angle brackets, for the organization library sync warning (a36673c)
- 2026-11-30 #repo Coordinator plugin updated to 0.4.13: new briefs for both standing chats, .open-questions renamed with its live count (no commit)
- 2026-11-30 #repo Open-questions sync set up: coordinator-sync branch and worktree at .claude/coordinator-sync/ (ffd0bc4), state copy in COORDINATOR-STATE.md (c5c17e1), worktree ignored on main (8356f44); not pushed, since squish has no origin remote here
