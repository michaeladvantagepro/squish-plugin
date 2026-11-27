#!/usr/bin/env node
// Run by the /squish skill before it writes a handoff: adds .claude/handoffs/ to the repo's
// local ignore list (see ensureIgnored in lib.js). Always exits 0.
'use strict';

const lib = require('./lib');

try {
  lib.ensureIgnored(process.argv[2] || process.env.CLAUDE_PROJECT_DIR || process.cwd());
} catch (e) {
  // never fail
}
process.exitCode = 0;
