#!/usr/bin/env node
// SessionStart hook (matcher "compact"): after a manual or auto compaction, adds the
// project's .claude/handoffs/squish.md to the compacted context, but only if that file
// was written less than an hour ago. Otherwise it prints nothing.
// It must never block a session: everything is wrapped in try/catch and it always exits 0.
'use strict';

const fs = require('fs');
const path = require('path');

const MAX_AGE_MS = 60 * 60 * 1000;

function readInput() {
  try {
    const raw = fs.readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

function main() {
  const input = readInput();
  const dirs = [process.env.CLAUDE_PROJECT_DIR, input.cwd, process.cwd()].filter(Boolean);
  for (const dir of dirs) {
    const file = path.join(dir, '.claude', 'handoffs', 'squish.md');
    let stat;
    try {
      stat = fs.statSync(file);
    } catch (e) {
      continue;
    }
    if (Date.now() - stat.mtimeMs >= MAX_AGE_MS) return; // stale: inject nothing
    const text = fs.readFileSync(file, 'utf8');
    const context = [
      `Squish handoff (from ${file}, written ${stat.mtime.toISOString()}). ` +
        'Continue from it; the chat was just compacted.',
      '',
      text,
    ].join('\n');
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: context },
      })
    );
    return;
  }
}

try {
  main();
} catch (e) {
  // Never block a session.
}
process.exit(0);
