import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawnSync } from 'node:child_process';
import { localAppFixture } from './fixtures/localAppFixture.js';

// Same order as the worker: build once, prepare data, then run the application's own suite.
test('application tests reuse the existing build and explain a missing one', async t => {
  const probe = net.createServer().listen(0, '127.0.0.1');
  await new Promise(resolve => probe.once('listening', resolve));
  const { port } = probe.address();
  await new Promise(resolve => probe.close(resolve));
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'xfactor-build-reuse-'));
  t.after(() => fs.rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  for (const [name, bytes] of Object.entries(localAppFixture(port).files)) {
    await fs.mkdir(path.dirname(path.join(root, name)), { recursive: true });
    await fs.writeFile(path.join(root, name), bytes);
  }
  const env = { ...process.env, XFACTOR_DEMO_PASSWORD_MANAGER: 'fixture-manager', XFACTOR_DEMO_PASSWORD_VIEWER: 'fixture-viewer' };
  delete env.NODE_TEST_CONTEXT;
  const run = (...args) => spawnSync(process.execPath, args, { cwd: root, env, encoding: 'utf8', timeout: 60000 });
  assert.equal(run('seed.js').status, 0);

  const withoutBuild = run('--test', 'tests/app.test.js');
  assert.notEqual(withoutBuild.status, 0);
  assert.match(withoutBuild.stdout, /Build output is missing\. Run "npm run build" first\./);
  await assert.rejects(fs.stat(path.join(root, 'dist')), { code: 'ENOENT' }, 'the suite must not build on its own');

  assert.equal(run('build.js').status, 0);
  const output = path.join(root, 'dist/build.json');
  const before = (await fs.stat(output, { bigint: true })).mtimeNs;
  const withBuild = run('--test', 'tests/app.test.js');
  assert.equal(withBuild.status, 0, withBuild.stdout);
  assert.equal((await fs.stat(output, { bigint: true })).mtimeNs, before, 'the suite must reuse the existing build');
});
