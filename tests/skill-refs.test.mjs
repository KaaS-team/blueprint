import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';

// A skill that tells the reader to run or read a file under its own plugin must name a file that ships.
const plugins = readdirSync(join(ROOT, 'plugins'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
const skills = plugins.flatMap((p) => {
  const dir = join(ROOT, 'plugins', p, 'skills');
  return existsSync(dir) ? readdirSync(dir).map((s) => ({ plugin: p, file: join(dir, s, 'SKILL.md') })).filter((s) => existsSync(s.file)) : [];
});

test('every ${CLAUDE_PLUGIN_ROOT}/path a skill names exists in its own plugin', () => {
  assert.ok(skills.length > 20, 'skills were not found');
  for (const { plugin, file } of skills) {
    for (const m of readFileSync(file, 'utf8').matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]+)/g)) {
      const rel = m[1].replace(/\/$/, '');
      assert.ok(existsSync(join(ROOT, 'plugins', plugin, rel)), `${file.slice(ROOT.length + 1)} names ${m[0]}, which plugin ${plugin} does not ship`);
    }
  }
});
