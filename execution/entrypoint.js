const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const mode = process.argv[2];

function checkWorkspacePath(value) {
  if (typeof value !== 'string' || !value.startsWith('/workspace/') && value !== '/workspace') {
    throw new Error('Path is outside /workspace');
  }
  const base = '/workspace';
  const relative = value === base ? '' : value.slice(base.length + 1);
  let current = base;
  for (const segment of relative.split('/').filter(Boolean)) {
    if (segment === '.' || segment === '..' || segment.includes('\0')) throw new Error('Invalid workspace path');
    current = path.join(current, segment);
    let stat;
    try { stat = fs.lstatSync(current); } catch (error) {
      if (error.code === 'ENOENT') break;
      throw error;
    }
    if (stat.isSymbolicLink()) throw new Error('Symlinks are not permitted in workspace paths');
    const canonical = fs.realpathSync(current);
    if (canonical !== current && !canonical.startsWith(`${base}/`)) throw new Error('Workspace path escapes owned workspace');
  }
}

async function stopRuntimeProcesses(keeperPid) {
  const { setTimeout: delay } = require('node:timers/promises');
  const init = fs.readFileSync('/proc/1/cmdline', 'utf8').split('\0').filter(Boolean);
  if (path.basename(init[0] || '') !== 'docker-init' || init.at(-2) !== '/opt/worker/entrypoint.js' || init.at(-1) !== 'serve') {
    throw new Error('İş kapsamındaki Docker süreç alanı doğrulanamadı.');
  }
  if (!Number.isSafeInteger(keeperPid) || keeperPid <= 1 || keeperPid === process.pid) {
    throw new Error('Geçersiz Worker kapsayıcısı süreç kimliği.');
  }
  const keeper = fs.readFileSync(`/proc/${keeperPid}/cmdline`, 'utf8').split('\0').filter(Boolean);
  if (keeper.at(-2) !== '/opt/worker/entrypoint.js' || keeper.at(-1) !== 'serve') {
    throw new Error('Worker kapsayıcısının ana süreci doğrulanamadı.');
  }
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    let live = false;
    for (const entry of fs.readdirSync('/proc')) {
      if (!/^\d+$/.test(entry)) continue;
      const pid = Number(entry);
      if (pid <= 1 || pid === keeperPid || pid === process.pid) continue;
      try {
        const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
        const state = stat[stat.lastIndexOf(')') + 2];
        if (state === 'Z' || state === 'X') continue;
        process.kill(pid, 'SIGKILL');
        live = true;
      } catch (error) {
        if (error.code !== 'ENOENT' && error.code !== 'ESRCH') throw error;
      }
    }
    if (!live) return;
    await delay(25);
  }
  throw new Error('Worker kapsayıcısındaki servis süreçleri zamanında kapanmadı.');
}

if (mode === 'check-path') {
  try { checkWorkspacePath(process.argv[3]); process.exit(0); }
  catch (error) { console.error(error.message); process.exit(13); }
}

// Readiness probe / keep-alive mode
if (mode === 'serve') {
  console.log(`READY ${process.pid}`);
  setInterval(() => {}, 1000 * 60 * 60);
} else if (mode === 'stop-runtime-processes') {
  stopRuntimeProcesses(Number(process.argv[3])).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
} else {
  let executable = process.argv[2];
  if (executable && executable.endsWith('.cmd')) executable = executable.slice(0, -4);
  const allowlist = ['NODE_ENV', 'PATH', 'CI', 'NODE_OPTIONS', 'NPM_CONFIG_REGISTRY', 'NPM_CONFIG_IGNORE_SCRIPTS', 'NPM_CONFIG_CACHE', 'PRISMA_ENGINES_MIRROR', 'DATABASE_URL', 'AUTH_SECRET', 'NEXTAUTH_SECRET', 'NEXTAUTH_URL'];
  const safeEnv = {};
  for (const key of allowlist) if (process.env[key] !== undefined) safeEnv[key] = process.env[key];
  // The outer runtime supplies only a per-run secret. Revalidate at this final
  // boundary rather than dropping the service's port/auth configuration.
  const port = process.env.PORT;
  if (typeof port === 'string' && /^\d{4,5}$/.test(port) && String(Number(port)) === port && Number(port) >= 1024 && Number(port) <= 65535) safeEnv.PORT = port;
  const jwtSecret = process.env.JWT_SECRET;
  if (typeof jwtSecret === 'string' && jwtSecret.length === 64 && /^[a-f0-9]+$/.test(jwtSecret)) safeEnv.JWT_SECRET = jwtSecret;
  const args = process.argv.slice(3);
  const result = spawnSync(executable, args, { stdio: 'inherit', env: safeEnv });
  if (result.error) { console.error(`Execution error: ${result.error.message}`); process.exit(127); }
  process.exit(result.status === null ? 1 : result.status);
}
