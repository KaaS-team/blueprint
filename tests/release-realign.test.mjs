import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';

const SCRIPT = join(ROOT, 'scripts/release/realign-v1.1.0.sh');
const git = (cwd, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};

// A clone whose remote has v1.1.0 one commit behind the build, and a stub npm that reports that build's sha.
function setup() {
  const top = mkdtempSync(join(tmpdir(), 'realign-'));
  const remote = join(top, 'remote.git');
  const work = join(top, 'work');
  git(top, 'init', '-q', '--bare', remote);
  git(top, 'clone', '-q', remote, work);
  writeFileSync(join(work, 'package.json'), '{"version":"1.0.0"}\n');
  git(work, 'add', '-A');
  git(work, 'commit', '-qm', 'old');
  const old = git(work, 'rev-parse', 'HEAD');
  writeFileSync(join(work, 'package.json'), '{"version":"1.1.0"}\n');
  git(work, 'commit', '-qam', 'build');
  const build = git(work, 'rev-parse', 'HEAD');
  git(work, 'tag', 'v1.1.0', old);
  git(work, 'push', '-q', 'origin', 'HEAD:refs/heads/main', 'refs/tags/v1.1.0');
  const bin = join(top, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'npm'), `#!/bin/sh\necho ${build}\n`);
  chmodSync(join(bin, 'npm'), 0o755);
  const run = (...args) => {
    const r = spawnSync('sh', [SCRIPT, ...args], { cwd: work, encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` } });
    return { code: r.status, out: `${r.stdout}${r.stderr}` };
  };
  const remoteTag = () => git(remote, 'rev-parse', 'v1.1.0^{commit}');
  return { old, build, run, remoteTag };
}

test('the realign script changes nothing without --apply', () => {
  const { old, build, run, remoteTag } = setup();
  const r = run();
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, new RegExp(`would run\\n  git tag -f v1\\.1\\.0 ${build}`));
  assert.equal(remoteTag(), old);
});

test('the realign script moves the remote tag to the npm build with --apply, and a second run does nothing', () => {
  const { build, run, remoteTag } = setup();
  const r = run('--apply');
  assert.equal(r.code, 0, r.out);
  assert.equal(remoteTag(), build);
  assert.match(run('--apply').out, /already aligned/);
});
