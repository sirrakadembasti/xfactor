import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { createWorkerServer } from '../server.js';
import { JobStore } from '../jobStore.js';
import { localAppFixture } from './fixtures/localAppFixture.js';

const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const SEMANTIC_GATES = ['requirement_assertions', 'ui_language_evidence'];
const FIXED_POLICY = localAppFixture(1).files['src/policy.js'];
const BROKEN_POLICY = FIXED_POLICY.replace('name.trim()', 'name');
const REQUIREMENT_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { can, normalizeAssetName } from '../src/policy.js';
test('varlık adı baştaki ve sondaki boşluklardan arındırılır', () => {
  assert.equal(normalizeAssetName('  Masa  '), 'Masa');
});
test('varlıklar yalnız tanımlı işlemlere açıktır', () => {
  assert.equal(can('manager', 'delete'), false);
});
test('yönetici varlık oluşturabilir', () => {
  assert.equal(can('manager', 'create'), true);
});
test('izleyici varlık oluşturamaz', () => {
  assert.equal(can('viewer', 'create'), false);
});
`;
// Written by hand like an independent review; never copied from the observed inventory.
const assertionBindings = [
  ['REQ-1', 'varlık adı baştaki ve sondaki boşluklardan arındırılır', 5, 'Ad kırpılmış olarak döner.'],
  ['MGMT-RESOURCE-1', 'varlıklar yalnız tanımlı işlemlere açıktır', 8, 'Tanımsız işlem reddedilir.'],
  ['MGMT-ROLE-1', 'yönetici varlık oluşturabilir', 11, 'Yönetici oluşturma yetkisine sahiptir.'],
  ['MGMT-ROLE-2', 'izleyici varlık oluşturamaz', 14, 'İzleyici oluşturma yetkisine sahip değildir.']
].map(([requirementId, testName, assertionLine, expectation]) => ({ requirementId, testFile: 'tests/requirements.test.js', testName, assertionLine, expectation }));
const main = 'html:nth-child(1)>body:nth-child(2)>main:nth-child(1)';
const uiLanguageCatalogue = { language: 'tr', reviewed: true, scopeDeclared: true, surfaces:
  [['manager', 'Ayşe Yılmaz', 'Yönetici'], ['viewer', 'Çağrı Öztürk', 'İzleyici']].flatMap(([role, account, roleName]) =>
    ['initial', 'before:0', 'after:0', 'outcome'].map(state => ({ route: '/', role, state, labels: [
      'Varlıklar', 'Varlığı kaydet', 'Varlıkları listele', 'Yasak işlemi dene',
      { text: account, kind: 'text', anchor: `${main}>p:nth-child(2)`, context: 'account-display' },
      { text: roleName, kind: 'text', anchor: `${main}>p:nth-child(3)`, context: 'role-display' },
      ...['Kaydedildi', 'Liste alındı', 'Erişim reddedildi'].map(text => ({ text, required: false }))
    ] }))) };

async function availablePort() {
  const listener = net.createServer();
  await new Promise((resolve, reject) => { listener.once('error', reject); listener.listen(0, '127.0.0.1', resolve); });
  const { port } = listener.address();
  await new Promise(resolve => listener.close(resolve));
  return port;
}

test('repair, diagnosis and independent review pass both semantic gates on a correct application only', {
  skip: process.env.EXECUTION_WORKER_LOCAL_INTEGRATION !== '1', timeout: 1500000
}, async t => {
  // Backend modules read their storage roots at import time, so isolate them first.
  const owned = fs.mkdtempSync(path.join(fs.realpathSync.native(os.tmpdir()), 'xfactor-semantic-'));
  const token = crypto.randomBytes(32).toString('hex');
  Object.assign(process.env, { NODE_ENV: 'test', DB_PATH: path.join(owned, 'projects.db'), PROJECTS_ROOT: path.join(owned, 'projects'),
    ARTIFACTS_ROOT: path.join(owned, 'artifacts'), TRASH_ROOT: path.join(owned, 'trash'), LLM_CONFIG_PATH: path.join(owned, 'llm.json') });
  for (const name of ['projects', 'artifacts', 'trash', 'workspaces']) fs.mkdirSync(path.join(owned, name));
  const database = await import('../../backend/db.js');
  database.initializeDatabase({ path: process.env.DB_PATH });
  const { db, closeDatabase } = database;
  const { createProject, getProjectDir } = await import('../../backend/projectRepository.js');
  const { executeProjectTasks, computePlanHash } = await import('../../backend/engine/workflow.js');
  const { normalizeManagerPlan } = await import('../../backend/agents/schemas.js');
  const { collectArtifactFiles } = await import('../../backend/artifactInventory.js');
  const { readControlledRepairContext } = await import('../../backend/engine/controlledRepairContext.js');
  const { inspectControlledRepairPlan } = await import('../../backend/engine/controlledRepairPlan.js');
  const { createProjectRouter } = await import('../../backend/routes/projectRoutes.js');
  const { createExecutionClient } = await import('../../backend/executionClient.js');
  const { executeLocalJob, probeLocalReadiness } = await import('../localRuntime.js');

  const store = new JobStore(path.join(owned, 'jobs.json'));
  const server = createWorkerServer({ config: { EXECUTION_WORKER_TOKEN: token }, store,
    executeJob: (job, options) => executeLocalJob(job, { ...options, trustLocalCode: true, baseDirectory: path.join(owned, 'workspaces') }),
    probeRuntime: () => probeLocalReadiness({ trustLocalCode: true }) });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const createClient = (_config, options) => createExecutionClient({ EXECUTION_WORKER_TOKEN: token,
    EXECUTION_WORKER_URL: `http://127.0.0.1:${server.address().port}` }, options);

  const runChain = async ({ repairedPolicy, page = value => value }) => {
    const fixture = localAppFixture(await availablePort());
    const project = await createProject({ title: 'Anlamsal kabul örneği' }), dir = getProjectDir(project.id);
    const files = { ...fixture.files, 'server.js': page(fixture.files['server.js']), 'src/policy.js': BROKEN_POLICY, 'tests/requirements.test.js': REQUIREMENT_TEST };
    for (const [name, bytes] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
      fs.writeFileSync(path.join(dir, name), bytes);
    }
    const plan = normalizeManagerPlan({ summary: 'Varlık takibi', talimatname: '# Varlık takibi', domains: [{ name: 'backend', prefix: 'backend' }],
      requirements: [{ id: 'REQ-1', statement: 'Varlık adı boşluklardan arındırılır', mandatory: true, kind: 'functional', priority: 'high', acceptance: ['Ad kırpılır'] }],
      ...fixture.contract });
    const json = JSON.stringify(plan), contractHash = digest(json), now = new Date().toISOString();
    const contractId = crypto.randomUUID(), runId = crypto.randomUUID(), artifactId = crypto.randomUUID(), checkId = crypto.randomUUID();
    db.prepare("INSERT INTO project_contracts(id,project_id,revision,status,contract_json,contract_hash) VALUES(?,?,1,'approved',?,?)").run(contractId, project.id, json, contractHash);
    for (const item of plan.requirements) db.prepare(`INSERT INTO requirements(id,contract_id,stable_key,statement,kind,priority,mandatory,status)
      VALUES(?,?,?,?,?,?,1,'approved')`).run(crypto.randomUUID(), contractId, item.id, item.statement, item.kind, item.priority);
    // The earlier failed delivery that authorizes a bounded repair of the same source.
    db.prepare("INSERT INTO verification_runs(id,project_id,contract_id,status,policy_version,started_at,ended_at) VALUES(?,?,?,'failed','fixture',?,?)").run(runId, project.id, contractId, now, now);
    db.prepare("INSERT INTO artifacts(id,project_id,contract_id,kind,path,sha256,size,manifest_json,status,verification_run_id) VALUES(?,?,?,'zip',?,?,0,'[]','rejected',?)")
      .run(artifactId, project.id, contractId, path.join(owned, 'artifacts', `${artifactId}.zip`), 'a'.repeat(64), runId);
    for (const file of await collectArtifactFiles(dir)) db.prepare('INSERT INTO artifact_files(contract_id,artifact_id,path,sha256,size) VALUES(?,?,?,?,?)').run(contractId, artifactId, file.path, digest(file.content), file.content.length);
    db.prepare(`INSERT INTO verification_checks(id,contract_id,run_id,gate_name,applicability,status,started_at,evidence_json) VALUES(?,?,?,'requirement_assertions','MANDATORY','FAIL',?,'{"reason":"Ad kırpılmıyor"}')`).run(checkId, contractId, runId, now);
    const proposal = inspectControlledRepairPlan({ summary: 'Ad kırpma düzeltilir', targets: [{ path: 'src/policy.js', create: false,
      requirementIds: plan.requirements.map(item => item.id), checkIds: [checkId], instructions: 'Varlık adını kırp.', referencePaths: [] }] },
      await readControlledRepairContext(project.id));
    db.prepare("UPDATE projects SET status='paused',workflow_state=? WHERE id=?").run(JSON.stringify({ planHash: computePlanHash(plan),
      generationCompletion: { stage: 'generation_finished', contractId, contractHash, planHash: computePlanHash(plan) },
      controlledRepair: { phase: 'proposed', proposal } }), project.id);

    // Only the model answers are scripted; routes, workflow, worker, application and browser are real.
    const callAgent = async (role, prompt) => {
      if (role === 'coder') return { files: [{ path: 'src/policy.js', content: repairedPolicy }] };
      const observationHash = /"observationHash":"([a-f0-9]{64})"/.exec(prompt)?.[1];
      return { approved: true, summary: 'Bağımsız inceleme', assertionBindings,
        ...(observationHash ? { uiLanguageCatalogue, uiLanguageObservationHash: observationHash } : {}) };
    };
    let execution;
    const router = createProjectRouter({ requireAuth: (req, _res, next) => { req.user = { id: 'owner' }; next(); }, projectAccess: () => (_req, _res, next) => next(),
      projectExecutor: (id, hub, attemptId, owner, services) => (execution = executeProjectTasks(id, hub, attemptId, owner, { ...services, callAgent, createExecutionClient: createClient })) });
    const post = async action => {
      const response = await new Promise(resolve => {
        const res = { statusCode: 200, status(code) { this.statusCode = code; return this; }, json(body) { resolve({ status: this.statusCode, body }); } };
        router.handle({ method: 'POST', url: `/${project.id}/${action}`, body: { contractId, proposalHash: proposal.planHash, planHash: proposal.planHash }, headers: {}, get: () => undefined },
          res, error => res.status(error?.status || 500).json({ error: error?.stack || 'Route missing' }));
      });
      assert.equal(response.status, 200, JSON.stringify(response.body).slice(0, 2000));
      while (!execution) await new Promise(resolve => setImmediate(resolve));
      await execution; execution = undefined;
      const run = db.prepare('SELECT id,status FROM verification_runs WHERE project_id=? ORDER BY rowid DESC LIMIT 1').get(project.id);
      const rows = db.prepare('SELECT gate_name,status,applicability,evidence_json FROM verification_checks WHERE run_id=?').all(run.id);
      const { status, workflow_state: workflow } = db.prepare('SELECT status,workflow_state FROM projects WHERE id=?').get(project.id);
      const evidence = Object.fromEntries(rows.filter(row => SEMANTIC_GATES.includes(row.gate_name)).map(row => [row.gate_name, JSON.parse(row.evidence_json)]));
      return { run, rows, status, evidence, workflow: JSON.parse(workflow), gates: Object.fromEntries(rows.filter(row => SEMANTIC_GATES.includes(row.gate_name)).map(row => [row.gate_name, row.status])),
        detail: JSON.stringify({ status, error: JSON.parse(workflow).last_error, open: rows.filter(row => row.status !== 'PASS').map(row => [row.gate_name, row.status, JSON.parse(row.evidence_json).reason, row.evidence_json.slice(0, 600)]) }) };
    };
    return { diagnosis: await post('repair'), review: await post('repair-review') };
  };

  try {
    await t.test('correct application', async () => {
      const { diagnosis, review } = await runChain({ repairedPolicy: FIXED_POLICY });
      // The assertions already pass here, but a gate counts only when the whole worker job is green,
      // and the job cannot be green before the interface has been reviewed.
      assert.equal(diagnosis.evidence.requirement_assertions.assertionExecution.exitCode, 0, diagnosis.detail);
      assert.deepEqual(diagnosis.gates, { requirement_assertions: 'BLOCKED', ui_language_evidence: 'BLOCKED' }, diagnosis.detail);
      assert.notEqual(review.run.id, diagnosis.run.id);
      assert.deepEqual(review.gates, { requirement_assertions: 'PASS', ui_language_evidence: 'PASS' }, review.detail);
      // This dependency-free fixture has no TypeScript or Prisma, so those two mandatory gates
      // (and traceability, which derives from all gates) must still keep delivery closed.
      assert.deepEqual(review.rows.filter(row => row.applicability === 'MANDATORY' && row.status !== 'PASS').map(row => row.gate_name).sort(),
        ['database_verification', 'requirement_traceability', 'typecheck'], review.detail);
      assert.notEqual(review.status, 'completed');
    });
    await t.test('broken rule and English label', async () => {
      const { diagnosis, review } = await runChain({ repairedPolicy: `${BROKEN_POLICY}\n`, page: source => source.replace('Varlıkları listele', 'Settings') });
      assert.notEqual(review.run.id, diagnosis.run.id);
      const execution = review.evidence.requirement_assertions.assertionExecution;
      assert.equal(execution.exitCode, 1, review.detail);
      assert.match(execution.stdout, /^not ok 1 - varlık adı/m);
      const seen = review.evidence.ui_language_evidence.inventory.snapshots.flatMap(snapshot => snapshot.entries.map(entry => entry.text));
      assert.ok(seen.includes('Settings'), 'the English label must be observed, not missed');
      for (const gate of SEMANTIC_GATES) assert.ok(['FAIL', 'BLOCKED'].includes(review.gates[gate]), review.detail);
      assert.notEqual(review.status, 'completed');
    });
  } finally {
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    store.close(); closeDatabase();
    fs.rmSync(owned, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
});
