// The version stamp: what publishing writes, and what the app says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { versionText } from '../js/views/sheet.js';
import { backupHTML } from '../js/views/backup.js';
import { VERSION } from '../js/version.js';

test('publishing writes a stamp the app can read: the short commit and its date', async () => {
  const line = readFileSync('.github/workflows/pages.yml', 'utf8').match(/^\s*(git log .*) > _site\/js\/version\.js$/m);
  assert.ok(line, 'expected the workflow to write js/version.js');
  const written = await import('data:text/javascript,' + encodeURIComponent(execSync(line[1], { encoding: 'utf8' })));
  const head = execSync('git log -1 --format=%H', { encoding: 'utf8' });
  assert.ok(written.VERSION.commit.length >= 7 && head.startsWith(written.VERSION.commit), written.VERSION.commit);
  assert.match(written.VERSION.date, /^\d{4}-\d\d-\d\d$/);
  assert.ok(versionText(written.VERSION).includes(written.VERSION.commit));
});

test('the stamp reads as a commit and a date, and a copy that was never published says so', () => {
  assert.equal(versionText({ commit: 'a3dd1e7', date: '2026-12-16' }), 'Version a3dd1e7, 16 December 2026');
  assert.equal(VERSION, null, 'only publishing fills this in');
  assert.equal(versionText(), 'Not a published version');
  assert.match(backupHTML({ plans: 1, kitchens: 1 }), /<p class="version">Not a published version<\/p>\s*$/, 'expected the stamp at the foot of Back up');
});
