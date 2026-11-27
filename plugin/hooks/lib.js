// Shared helpers for the squish hooks. Node only, no dependencies.
// Hooks must never block a session, so callers wrap everything in try/catch.
'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const DAY30 = 30 * 24 * 60 * 60 * 1000;
const MESSAGES_LIMIT = 30000; // characters of the user's messages kept in a record
const MESSAGE_CAP = 3000; // one huge paste must not use up the whole record
const MAX_TAIL = 32 * 1024 * 1024; // never read more than this much of a transcript

// Blocks Claude Code or the app adds around what the user typed. Not the user's words.
const INJECTED =
  /<(system-reminder|local-command-stdout|local-command-caveat|artifact-view-context|launch-selected-element|preview-annotation-context|task-notification|cross-session-message)\b[^>]*>[\s\S]*?<\/\1>/g;

function readInput() {
  try {
    const raw = fs.readFileSync(0, 'utf8');
    return raw.trim() ? JSON.parse(raw) : {};
  } catch (e) {
    return {};
  }
}

// The session id becomes part of a file name, so accept only plain characters.
function safeId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id) ? id : null;
}

function projectDirs(input) {
  return [...new Set([process.env.CLAUDE_PROJECT_DIR, input.cwd, process.cwd()].filter(Boolean))];
}

function handoffDir(dir) {
  return path.join(dir, '.claude', 'handoffs');
}

const pad = (n) => String(n).padStart(2, '0');

// "2026-11-27 14:05 (UTC-05:00)"
function localTime(d) {
  const off = -d.getTimezoneOffset();
  const sign = off < 0 ? '-' : '+';
  const abs = Math.abs(off);
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())} (UTC${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)})`
  );
}

function cleanOld(dir) {
  try {
    for (const name of fs.readdirSync(dir)) {
      if (!/^(squish|record)-.+\.md$/.test(name)) continue;
      const file = path.join(dir, name);
      try {
        if (Date.now() - fs.statSync(file).mtimeMs > DAY30) fs.unlinkSync(file);
      } catch (e) {
        // skip a file we cannot stat or delete
      }
    }
  } catch (e) {
    // no folder yet
  }
}

function git(dir, args) {
  return cp
    .execFileSync('git', ['-C', dir, ...args], {
      encoding: 'utf8',
      timeout: 3000,
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    })
    .trim();
}

// Keep .claude/handoffs/ out of git on this computer: add it to the repo's local ignore list
// (info/exclude, which also works in a worktree). Never touches .gitignore or tracked files.
// Does nothing outside a git repo; any error is skipped quietly.
function ensureIgnored(dir) {
  try {
    const line = '.claude/handoffs/';
    const file = path.resolve(dir, git(dir, ['rev-parse', '--git-path', 'info/exclude']));
    let text = '';
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch (e) {
      // no file yet
    }
    if (text.split(/\r?\n/).some((l) => l.trim() === line || l.trim() === '/' + line)) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, (text && !text.endsWith('\n') ? '\n' : '') + line + '\n');
  } catch (e) {
    // not a git repo, or not writable: skip
  }
}

// Text block with branch, last 5 commits and short status; '' if not a git repo.
function gitInfo(dir) {
  try {
    git(dir, ['rev-parse', '--is-inside-work-tree']);
  } catch (e) {
    return '';
  }
  const tryGit = (args) => {
    try {
      return git(dir, args);
    } catch (e) {
      return '';
    }
  };
  let status = tryGit(['status', '--short']) || '(clean)';
  if (status.length > 1500) status = status.slice(0, 1500).replace(/\n[^\n]*$/, '') + '\n(more files not shown)';
  return [
    `Branch: ${tryGit(['branch', '--show-current']) || '(detached HEAD)'}`,
    'Last 5 commits:',
    tryGit(['log', '-5', '--oneline']) || '(none)',
    'Status (git status --short):',
    status,
  ].join('\n');
}

// What the user typed in one transcript record, or '' if it is not the user's own words.
// hasOrigin: this transcript marks records with origin.kind; then only "human" counts.
// Slash commands are the user's typing too, but they carry no origin.
function typedText(o, hasOrigin) {
  if (!o || o.type !== 'user') return '';
  if (o.isSidechain || o.isMeta || o.isCompactSummary || o.isVisibleInTranscriptOnly) return '';
  if (o.toolUseResult !== undefined) return '';
  const c = o.message && o.message.content;
  const raw =
    typeof c === 'string'
      ? c
      : Array.isArray(c)
        ? c.filter((b) => b && b.type === 'text' && typeof b.text === 'string').map((b) => b.text).join('\n')
        : '';
  if (/^\s*<command-(name|message)>/.test(raw)) {
    const name = raw.match(/<command-name>([\s\S]*?)<\/command-name>/);
    const args = raw.match(/<command-args>([\s\S]*?)<\/command-args>/);
    return name ? `${name[1].trim()} ${args ? args[1].trim() : ''}`.trim() : '';
  }
  const kind = o.origin && o.origin.kind;
  if (hasOrigin ? kind !== 'human' : kind) return '';
  const text = raw.replace(INJECTED, '').trim();
  if (!text || /^\[Request interrupted by user/.test(text) || /^\[Image: source:/.test(text)) return '';
  return text;
}

function readTail(file, bytes) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const n = Math.min(size, bytes);
    const buf = Buffer.alloc(n);
    fs.readSync(fd, buf, 0, n, size - n);
    let text = buf.toString('utf8');
    if (n < size) {
      const i = text.indexOf('\n'); // drop the partial first line
      text = i < 0 ? '' : text.slice(i + 1);
    }
    return { text, whole: n >= size };
  } finally {
    fs.closeSync(fd);
  }
}

// Newest first: [{ time, text }].
function extractMessages(jsonl) {
  const records = [];
  for (const line of jsonl.split('\n')) {
    if (!line.includes('"type":"user"')) continue;
    try {
      records.push(JSON.parse(line));
    } catch (e) {
      // partial or damaged line
    }
  }
  const hasOrigin = records.some((o) => o.origin && o.origin.kind);
  const out = [];
  for (const o of records) {
    const text = typedText(o, hasOrigin);
    if (text) out.push({ time: String(o.timestamp || '').slice(0, 16), text });
  }
  return out.reverse();
}

// Up to `limit` characters of the user's own messages, newest first. Reads only the end of
// the file, growing the window until the limit is filled.
function userMessages(file, limit = MESSAGES_LIMIT) {
  for (let bytes = 1 << 20; ; bytes *= 2) {
    const { text, whole } = readTail(file, bytes);
    const picked = [];
    let used = 0;
    let full = false;
    for (const m of extractMessages(text)) {
      const body =
        m.text.length > MESSAGE_CAP
          ? m.text.slice(0, MESSAGE_CAP) + `\n[cut: ${m.text.length - MESSAGE_CAP} more characters]`
          : m.text;
      if (used + body.length > limit) {
        full = true;
        break;
      }
      picked.push({ time: m.time, text: body });
      used += body.length;
    }
    if (full || whole || bytes >= MAX_TAIL) return picked;
  }
}

// Cut text to at most max characters at the last line start matching re that fits
// (a section or message boundary); else at a line end.
function cutAtBoundary(text, max, re) {
  if (text.length <= max) return { text, cut: false };
  const g = new RegExp(re.source, 'gm');
  let end = -1;
  let m;
  while ((m = g.exec(text)) && m.index <= max) if (m.index > 0) end = m.index;
  if (end <= 0) {
    const nl = text.lastIndexOf('\n', max);
    end = nl > 0 ? nl : max;
  }
  return { text: text.slice(0, end).trimEnd(), cut: true };
}

module.exports = {
  readInput,
  safeId,
  projectDirs,
  handoffDir,
  localTime,
  cleanOld,
  ensureIgnored,
  gitInfo,
  typedText,
  extractMessages,
  userMessages,
  cutAtBoundary,
  MESSAGES_LIMIT,
};
