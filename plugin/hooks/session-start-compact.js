#!/usr/bin/env node
// SessionStart hook (matcher "compact"): after a manual or auto compaction, puts this chat's
// squish handoff and compaction record back into the context. Only files whose id matches
// the hook's session_id are used, however old. Total output stays under 9,500 characters
// (the hook channel carries 10,000).
// It must never block a session: everything is wrapped in try/catch and it exits 0.
'use strict';

const fs = require('fs');
const path = require('path');
const lib = require('./lib');

const TOTAL = 9500;
const HANDOFF_MAX = 6000;
const MESSAGES_MAX = 3000;
const GIT_MAX = 700;
const MIN_MESSAGES = 1000; // a long handoff may not squeeze the user's messages below this

function readFile(file) {
  try {
    return { text: fs.readFileSync(file, 'utf8'), mtime: fs.statSync(file).mtime };
  } catch (e) {
    return null;
  }
}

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
  if (!id) return;

  let hdir = null;
  let handoff = null;
  let record = null;
  const handoffPath = (d) => path.join(lib.handoffDir(d), `squish-${id}.md`);
  const recordPath = (d) => path.join(lib.handoffDir(d), `record-${id}.md`);
  for (const d of lib.projectDirs(input)) {
    handoff = readFile(handoffPath(d));
    record = readFile(recordPath(d));
    if (handoff || record) {
      hdir = lib.handoffDir(d);
      handoff = handoff && { ...handoff, file: handoffPath(d) };
      record = record && { ...record, file: recordPath(d) };
      break;
    }
  }
  if (!handoff && !record) return;
  lib.cleanOld(hdir);

  const header = [];
  if (handoff) {
    const t = lib.localTime(handoff.mtime);
    header.push(
      `Squish resume context. This chat was just compacted. The squish handoff below was written ${t}. It is the truth up to that time. Anything in the conversation after that time is newer and wins.`,
      `Start your next reply with one line: "Resumed from the squish handoff written ${t}. Next: <what is next>."`
    );
  } else {
    header.push(
      'Squish resume context. This chat was just compacted and there is no squish handoff for it.',
      'Start your next reply with one line: "Resumed after compaction without a squish handoff. I have your last messages and the git state. Next: <what is next>."'
    );
  }

  // The record: git lines, then the user's messages (newest first).
  let gitPart = '';
  let msgPart = '';
  if (record) {
    const i = record.text.indexOf('\n## User messages');
    const head = i < 0 ? record.text : record.text.slice(0, i);
    const body = i < 0 ? '' : record.text.slice(i + 1);
    // Skip the title line; keep "Written:", "Trigger:" and the git lines.
    gitPart = lib.cutAtBoundary(head.split('\n').slice(1).join('\n'), GIT_MAX, /^Status/).text;
    msgPart = body.replace(/^## [^\n]*\n/, '');
    header.push(
      `The compaction record below was written ${lib.localTime(record.mtime)}. Anything in the conversation after that is newer.`
    );
  }
  const paths = ['Files:'];
  if (handoff) paths.push(`handoff ${handoff.file}`);
  if (record) paths.push(`record ${record.file}`);

  const fixed = header.join('\n').length + gitPart.length + paths.join(' ').length + 200; // 200: labels
  const room = TOTAL - fixed;
  let handoffText = '';
  if (handoff) {
    const max = Math.min(HANDOFF_MAX, Math.max(500, room - (record ? MIN_MESSAGES : 0)));
    const cut = lib.cutAtBoundary(handoff.text.trim(), max, /^## /);
    handoffText = cut.text + (cut.cut ? `\n[Cut here. The rest is in ${handoff.file}.]` : '');
  }
  let msgText = '';
  if (record) {
    const max = Math.min(MESSAGES_MAX, room - handoffText.length);
    if (max > 200) {
      const cut = lib.cutAtBoundary(msgPart.trim(), max, /^### /);
      msgText = cut.text + (cut.cut ? `\n[Cut here. More are in ${record.file}.]` : '');
    }
  }

  const out = [header.join('\n')];
  if (handoff) out.push('## Squish handoff\n' + handoffText);
  if (record) {
    out.push('## Git state and time of the compaction\n' + gitPart);
    if (msgText) out.push("## The user's last messages, word for word (newest first)\n" + msgText);
  }
  out.push(paths.join(' '));
  write(
    JSON.stringify({
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: out.join('\n\n') },
    })
  );
}

try {
  main();
} catch (e) {
  // never block a session
}
process.exitCode = 0;
