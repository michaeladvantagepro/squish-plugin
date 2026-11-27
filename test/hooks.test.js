// Run with: node --test test/
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const lib = require('../plugin/hooks/lib');

const HOOKS = path.join(__dirname, '..', 'plugin', 'hooks');
const ID = 'sess-1234';

// Made-up transcript records, shaped like the real ones.
const user = (content, extra = {}) =>
  JSON.stringify({ type: 'user', timestamp: '2026-01-02T03:04:05Z', message: { role: 'user', content }, ...extra });
const human = { origin: { kind: 'human' } };
const FIXTURE = [
  user('first typed message', human),
  user([{ type: 'tool_result', tool_use_id: 'x', content: 'tool output' }], { toolUseResult: {} }),
  user('<system-reminder>\nhook context\n</system-reminder>'),
  user(
    [
      { type: 'text', text: '<system-reminder>\nLinked sessions now\n</system-reminder>' },
      { type: 'image', source: {} },
      { type: 'text', text: 'typed with a reminder and an image' },
    ],
    human
  ),
  user('Base directory for this skill: x', { isMeta: true }),
  user('This session is being continued ... summary', { isCompactSummary: true, isVisibleInTranscriptOnly: true }),
  user('sub-agent prompt', { isSidechain: true, ...human }),
  user('<task-notification>done</task-notification>', { origin: { kind: 'task-notification' } }),
  user('Another Claude session sent a message', { isMeta: true, origin: { kind: 'peer' } }),
  user('The app was quit while you were working.'),
  user([{ type: 'text', text: '[Request interrupted by user]' }]),
  user('<local-command-stdout>Set model</local-command-stdout>'),
  user('<command-name>/squish:squish</command-name>\n<command-message>squish</command-message>\n<command-args>do it</command-args>'),
  user('last typed message with <b>html</b>', human),
  'not json at all',
  JSON.stringify({ type: 'assistant', message: { content: [{ type: 'text', text: 'assistant words' }] } }),
].join('\n');

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'squish-test-'));
}

function run(script, input) {
  return cp.spawnSync('node', [path.join(HOOKS, script)], {
    input: typeof input === 'string' ? input : JSON.stringify(input),
    encoding: 'utf8',
    env: { ...process.env, CLAUDE_PROJECT_DIR: '' },
  });
}

test('filter keeps only what the user typed, newest first', () => {
  const texts = lib.extractMessages(FIXTURE).map((m) => m.text);
  assert.deepStrictEqual(texts, [
    'last typed message with <b>html</b>',
    '/squish:squish do it',
    'typed with a reminder and an image',
    'first typed message',
  ]);
});

test('filter on a transcript without origin marks: typed text counts, injected blocks do not', () => {
  const old = [
    user('typed in an old transcript'),
    user('<system-reminder>x</system-reminder>\nreal text after reminder'),
    user('<local-command-stdout>out</local-command-stdout>'),
    user('compact summary', { isCompactSummary: true }),
  ].join('\n');
  assert.deepStrictEqual(
    lib.extractMessages(old).map((m) => m.text),
    ['real text after reminder', 'typed in an old transcript']
  );
});

test('userMessages caps one message and the total, and throws on a missing file', () => {
  const dir = tmp();
  const file = path.join(dir, 't.jsonl');
  const lines = [];
  for (let i = 0; i < 20; i++) lines.push(user(`m${i} ` + 'x'.repeat(2500), human));
  lines.push(user('y'.repeat(9000), human));
  fs.writeFileSync(file, lines.join('\n'));
  const got = lib.userMessages(file, 30000);
  assert.ok(got[0].text.length < 3100 && got[0].text.includes('[cut: 6000 more characters]'));
  assert.ok(got.reduce((n, m) => n + m.text.length, 0) <= 30000);
  assert.ok(got.length >= 8 && got.length < 20);
  assert.throws(() => lib.userMessages(path.join(dir, 'nope.jsonl')));
});

test('cutAtBoundary cuts at a section start', () => {
  const t = '## A\n' + 'a'.repeat(50) + '\n## B\n' + 'b'.repeat(50);
  const r = lib.cutAtBoundary(t, 70, /^## /);
  assert.strictEqual(r.cut, true);
  assert.ok(r.text.startsWith('## A') && !r.text.includes('## B'));
  assert.strictEqual(lib.cutAtBoundary('short', 70, /^## /).cut, false);
});

test('PreCompact writes the record and the instruction, with and without a handoff', () => {
  const proj = tmp();
  const tpath = path.join(proj, 't.jsonl');
  fs.writeFileSync(tpath, FIXTURE);
  const input = { session_id: ID, transcript_path: tpath, cwd: proj, trigger: 'auto', custom_instructions: null };

  let r = run('precompact-record.js', input);
  assert.strictEqual(r.status, 0);
  assert.ok(!r.stdout.includes('squish handoff'), 'no handoff lines without a handoff');
  assert.ok(r.stdout.includes('Do not list finished items as pending'));
  const rec = fs.readFileSync(path.join(proj, '.claude', 'handoffs', `record-${ID}.md`), 'utf8');
  assert.ok(rec.includes('Trigger: auto') && rec.includes('first typed message'));
  assert.ok(!rec.includes('tool output') && !rec.includes('sub-agent prompt') && !rec.includes('assistant words'));
  assert.ok(rec.indexOf('last typed message') < rec.indexOf('first typed message'));

  fs.writeFileSync(path.join(proj, '.claude', 'handoffs', `squish-${ID}.md`), '# h');
  r = run('precompact-record.js', { ...input, trigger: 'manual', custom_instructions: 'focus on tests' });
  assert.ok(r.stdout.includes(`squish-${ID}.md`) && r.stdout.includes('newer and wins'));
  assert.ok(r.stdout.includes('focus on tests'));
});

test('PreCompact never fails: bad input, missing transcript', () => {
  const proj = tmp();
  const inputs = ['', 'not json', { session_id: ID, transcript_path: path.join(proj, 'none'), cwd: proj }, { cwd: proj }];
  for (const input of inputs) assert.strictEqual(run('precompact-record.js', input).status, 0);
});

test('SessionStart: matching session only, under 9,500 characters, old files deleted, no age limit', () => {
  const proj = tmp();
  const hdir = path.join(proj, '.claude', 'handoffs');
  fs.mkdirSync(hdir, { recursive: true });
  const sections = ['Goal', 'Done', 'Decisions', 'State of files', 'Open questions', 'Next steps'];
  const big = '# Squish handoff\n' + sections.map((s) => `## ${s}\n${'w'.repeat(1500)}\n`).join('');
  fs.writeFileSync(path.join(hdir, `squish-${ID}.md`), big);
  fs.writeFileSync(path.join(hdir, 'squish-other.md'), 'OTHER SESSION HANDOFF');
  fs.writeFileSync(path.join(hdir, 'squish.md'), 'OLD STYLE HANDOFF');
  const tpath = path.join(proj, 't.jsonl');
  const many = Array.from({ length: 40 }, (_, i) => user(`msg ${i} ` + 'z'.repeat(900), human));
  fs.writeFileSync(tpath, many.join('\n'));
  run('precompact-record.js', { session_id: ID, transcript_path: tpath, cwd: proj, trigger: 'manual' });
  const oldFile = path.join(hdir, 'record-ancient.md');
  fs.writeFileSync(oldFile, 'x');
  const past = new Date(Date.now() - 31 * 86400000);
  fs.utimesSync(oldFile, past, past);

  const r = run('session-start-compact.js', { session_id: ID, cwd: proj, source: 'compact' });
  assert.strictEqual(r.status, 0);
  const ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  assert.ok(ctx.length < 9500, `length ${ctx.length}`);
  assert.ok(ctx.includes('Resumed from the squish handoff written') && ctx.includes('newer and wins'));
  assert.ok(ctx.includes('[Cut here. The rest is in') && ctx.includes(`squish-${ID}.md`));
  assert.ok(ctx.includes('msg 39'), 'newest user message is present');
  assert.ok(!ctx.includes('OTHER SESSION') && !ctx.includes('OLD STYLE'));
  assert.ok(!fs.existsSync(oldFile), 'files older than 30 days are deleted');
  assert.ok(fs.existsSync(path.join(hdir, 'squish-other.md')));

  const aged = path.join(hdir, 'squish-old1.md');
  fs.writeFileSync(aged, '# old\n## Goal\nstill here');
  const tenDays = new Date(Date.now() - 10 * 86400000);
  fs.utimesSync(aged, tenDays, tenDays);
  const r2 = run('session-start-compact.js', { session_id: 'old1', cwd: proj });
  assert.ok(JSON.parse(r2.stdout).hookSpecificOutput.additionalContext.includes('still here'));
});

test('SessionStart with only a record says so; with nothing it prints nothing', () => {
  const proj = tmp();
  const tpath = path.join(proj, 't.jsonl');
  fs.writeFileSync(tpath, FIXTURE);
  run('precompact-record.js', { session_id: ID, transcript_path: tpath, cwd: proj, trigger: 'auto' });
  const r = run('session-start-compact.js', { session_id: ID, cwd: proj });
  const ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  assert.ok(ctx.includes('Resumed after compaction without a squish handoff'));
  assert.ok(ctx.includes('last typed message') && !ctx.includes('## Squish handoff'));
  const none = run('session-start-compact.js', { session_id: 'nothing-here', cwd: proj });
  assert.strictEqual(none.stdout, '');
  assert.strictEqual(none.status, 0);
});

function sh(cwd, ...args) {
  return cp.execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' }).trim();
}

test('PreCompact adds .claude/handoffs/ to the local ignore list once, in a repo and in a worktree', () => {
  const repo = fs.realpathSync(tmp());
  sh(repo, 'init', '-q');
  fs.writeFileSync(path.join(repo, '.gitignore'), 'node_modules/\n');
  sh(repo, 'add', '.gitignore');
  sh(repo, 'commit', '-q', '-m', 'init');
  const tpath = path.join(repo, 't.jsonl');
  fs.writeFileSync(tpath, FIXTURE);
  const input = { session_id: ID, transcript_path: tpath, cwd: repo, trigger: 'auto' };
  const exclude = path.join(repo, '.git', 'info', 'exclude');

  run('precompact-record.js', input);
  run('precompact-record.js', input);
  const lines = fs.readFileSync(exclude, 'utf8').split('\n').filter((l) => l === '.claude/handoffs/');
  assert.strictEqual(lines.length, 1, 'added once, not twice');
  assert.ok(!sh(repo, 'status', '--short').includes('.claude'), 'handoffs are ignored by git');
  assert.strictEqual(fs.readFileSync(path.join(repo, '.gitignore'), 'utf8'), 'node_modules/\n');

  // Existing exclude file without a final newline keeps its content.
  fs.writeFileSync(exclude, '# mine\nfoo');
  run('precompact-record.js', input);
  assert.strictEqual(fs.readFileSync(exclude, 'utf8'), '# mine\nfoo\n.claude/handoffs/\n');

  // Worktree: the line goes to the shared list and the worktree's handoffs are ignored.
  fs.writeFileSync(exclude, '');
  const wt = path.join(tmp(), 'wt');
  sh(repo, 'worktree', 'add', '-q', wt, '-b', 'wt-branch');
  run('precompact-record.js', { ...input, cwd: wt });
  assert.strictEqual(fs.readFileSync(exclude, 'utf8'), '.claude/handoffs/\n');
  assert.ok(fs.existsSync(path.join(wt, '.claude', 'handoffs', `record-${ID}.md`)));
  assert.ok(!sh(wt, 'status', '--short').includes('.claude'));
});

test('ensure-ignore.js works for the skill, and does nothing outside a git repo', () => {
  const repo = fs.realpathSync(tmp());
  sh(repo, 'init', '-q');
  let r = cp.spawnSync('node', [path.join(HOOKS, 'ensure-ignore.js'), repo], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0);
  assert.strictEqual(r.stdout, '');
  assert.ok(fs.readFileSync(path.join(repo, '.git', 'info', 'exclude'), 'utf8').includes('.claude/handoffs/'));

  const plain = tmp();
  r = cp.spawnSync('node', [path.join(HOOKS, 'ensure-ignore.js'), plain], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0);
  assert.deepStrictEqual(fs.readdirSync(plain), []);
});
