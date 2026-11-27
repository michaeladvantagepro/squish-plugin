#!/usr/bin/env node
// PreCompact hook (manual and auto). Does two things before every compaction:
//  1. writes .claude/handoffs/record-<session_id>.md: time, trigger, git state and the
//     user's own messages word for word, newest first;
//  2. prints a short instruction on stdout for the compaction summary.
// It must never block or slow a session: everything is wrapped in try/catch and it exits 0.
'use strict';

const fs = require('fs');
const path = require('path');
const lib = require('./lib');

function write(text) {
  try {
    fs.writeSync(1, text);
  } catch (e) {
    process.stdout.write(text);
  }
}

function main() {
  const input = lib.readInput();
  const id = lib.safeId(input.session_id);
  if (!id) return; // no session id, nothing to tie a file to

  const dirs = lib.projectDirs(input);
  const dir =
    dirs.find((d) => fs.existsSync(path.join(lib.handoffDir(d), `squish-${id}.md`))) || dirs[0];
  const hdir = lib.handoffDir(dir);
  const handoff = path.join(hdir, `squish-${id}.md`);

  // Instruction for the summarizer. Safe whether it adds to or replaces the defaults.
  const lines = [
    'Write a full working summary of this conversation: goal, what is done, decisions and why, files touched, open questions, next steps.',
  ];
  try {
    const t = lib.localTime(fs.statSync(handoff).mtime);
    lines.push(
      `A squish handoff for this chat exists at ${handoff}, written ${t}. It is the truth up to that time. Anything in the conversation after that time is newer and wins.`
    );
  } catch (e) {
    // no handoff for this session: leave the handoff lines out
  }
  lines.push(
    'Do not list finished items as pending.',
    "Keep the user's standing instructions word for word."
  );
  if (typeof input.custom_instructions === 'string' && input.custom_instructions.trim()) {
    lines.push(`The user also asked for this focus: ${input.custom_instructions.trim()}`);
  }
  write(lines.join('\n') + '\n');

  try {
    fs.mkdirSync(hdir, { recursive: true });
    lib.ensureIgnored(dir);
    lib.cleanOld(hdir);
    const now = new Date();
    let messages = [];
    try {
      messages = lib.userMessages(input.transcript_path);
    } catch (e) {
      // transcript missing or unreadable: write the record without messages
    }
    const git = lib.gitInfo(dir);
    const out = [
      `# Squish record, session ${id}`,
      `Written: ${now.toISOString()} (${lib.localTime(now)})`,
      `Trigger: ${input.trigger || 'unknown'}`,
      git,
      '## User messages (newest first)',
      messages.length
        ? messages.map((m) => `### ${m.time}\n${m.text}`).join('\n\n')
        : '(none found in the transcript)',
    ].filter(Boolean);
    fs.writeFileSync(path.join(hdir, `record-${id}.md`), out.join('\n') + '\n');
  } catch (e) {
    // never block compaction
  }
}

try {
  main();
} catch (e) {
  // never block a session
}
process.exitCode = 0;
