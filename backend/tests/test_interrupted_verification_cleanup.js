import assert from 'assert';
import path from 'path';
import { setupIsolatedTestDb } from './isolatedDb.js';

const isolated = await setupIsolatedTestDb('interrupted-verification-cleanup');
process.env.DB_PATH = isolated.dbPath;
process.env.PROJECTS_ROOT = path.join(path.dirname(isolated.dbPath), 'projects');
const { db } = await import('../db.js');
isolated.registerDatabase(db);
const verificationRepository = await import('../repositories/verificationRepository.js');
const artifactRepository = await import('../repositories/artifactRepository.js');
const { recoverInterruptedWorkflows, createMaintenanceScheduler } = await import('../maintenance.js');

const projectId = 'interrupted-project';
const contractId = 'interrupted-contract';
db.prepare("INSERT INTO projects (id, title, status) VALUES (?, 'Interrupted', 'paused')").run(projectId);
db.prepare("INSERT INTO project_contracts (id, project_id, revision, status, contract_json, contract_hash, approved_at) VALUES (?, ?, 1, 'approved', '{}', 'hash', CURRENT_TIMESTAMP)").run(contractId, projectId);

function addAttempt(id, status, now = Date.now()) {
    const at = new Date(now).toISOString();
    db.prepare(`INSERT INTO workflow_attempts (id, project_id, status, lease_owner, started_at, started_epoch, heartbeat_at, heartbeat_epoch, ended_at, ended_epoch)
        VALUES (?, ?, ?, 'owner', ?, ?, ?, ?, ?, ?)`).run(id, projectId, status, at, now, at, now,
        status === 'running' ? null : at, status === 'running' ? null : now);
}

function openRun(runId, artifactId, status = 'running') {
    verificationRepository.createRun({ id: runId, projectId, contractId, status: 'queued', policyVersion: '2.0' });
    artifactRepository.createArtifact({ id: artifactId, projectId, contractId, kind: 'source_snapshot', path: `${artifactId}.zip`, sha256: artifactId, size: 1, status: 'draft' });
    artifactRepository.updateArtifactStatus({ projectId, contractId, artifactId, status: 'verification_pending', verificationRunId: runId });
    if (status === 'running') verificationRepository.updateRunStatus(runId, 'running');
}

function test(name, fn) {
    try { fn(); console.log(`[PASS] ${name}`); }
    catch (error) { console.error(`[FAIL] ${name}: ${error.message}`); throw error; }
}

test('interrupted verification closes only its own queued or running run', () => {
    addAttempt('attempt-a', 'paused');
    addAttempt('attempt-b', 'aborted');
    addAttempt('attempt-c', 'running');
    openRun('verification-attempt-a', 'artifact-a');
    openRun('verification-attempt-b', 'artifact-b', 'queued');
    openRun('verification-attempt-c', 'artifact-c');
    const close = (attemptId, leaseOwner = 'owner') => verificationRepository.closeInterruptedVerification({ projectId, attemptId, leaseOwner });
    assert.deepStrictEqual(close('attempt-a', 'wrong-owner'), []);
    assert.deepStrictEqual(close('attempt-c'), []);
    assert.deepStrictEqual(close('attempt-a'), ['verification-attempt-a']);
    assert.deepStrictEqual(close('attempt-b'), ['verification-attempt-b']);
    assert.deepStrictEqual(close('attempt-a'), []);
    for (const [runId, artifactId, status] of [['verification-attempt-a', 'artifact-a', 'failed'], ['verification-attempt-b', 'artifact-b', 'blocked']]) {
        const run = db.prepare('SELECT status, ended_at FROM verification_runs WHERE id = ?').get(runId);
        assert.strictEqual(run.status, status);
        assert.ok(run.ended_at, 'interrupted run is finalized');
        assert.strictEqual(artifactRepository.getArtifact({ projectId, contractId, artifactId }).status, 'rejected');
    }
    assert.strictEqual(db.prepare("SELECT status FROM verification_runs WHERE id='verification-attempt-c'").get().status, 'running');
});

test('closeInterruptedVerification leaves finalized runs and other projects untouched', () => {
    db.prepare("INSERT INTO projects (id, title, status) VALUES ('other-project', 'Other', 'implementing')").run();
    db.prepare("INSERT INTO project_contracts (id, project_id, revision, status, contract_json, contract_hash, approved_at) VALUES ('other-contract', 'other-project', 1, 'approved', '{}', 'hash', CURRENT_TIMESTAMP)").run();
    verificationRepository.createRun({ id: 'other-run', projectId: 'other-project', contractId: 'other-contract', status: 'queued', policyVersion: '2.0' });
    verificationRepository.updateRunStatus('other-run', 'running');
    assert.deepStrictEqual(verificationRepository.closeInterruptedVerification({ projectId, attemptId: 'attempt-a', leaseOwner: 'owner' }), []);
    assert.strictEqual(db.prepare("SELECT status FROM verification_runs WHERE id = 'other-run'").get().status, 'running');
    assert.strictEqual(db.prepare("SELECT status FROM verification_runs WHERE id = 'verification-attempt-a'").get().status, 'failed');
});

test('a quick restart preserves a fresh lease and scheduled recovery closes it once stale', () => {
    db.prepare("UPDATE projects SET status = 'verification_running' WHERE id = ?").run(projectId);
    openRun('legacy-unbound-run', 'legacy-artifact');
    const getStatus = id => db.prepare('SELECT status FROM verification_runs WHERE id = ?').get(id).status;
    recoverInterruptedWorkflows({ database: db });
    assert.strictEqual(getStatus('verification-attempt-c'), 'running');
    assert.strictEqual(db.prepare('SELECT status FROM projects WHERE id = ?').get(projectId).status, 'verification_running');

    const timers = [];
    const scheduler = createMaintenanceScheduler({
        database: db,
        setTimeoutFn: () => null,
        setIntervalFn: callback => timers.push(callback),
        clearTimeoutFn: () => {},
        clearIntervalFn: () => {}
    });
    try {
        const past = Date.now() - 60_000;
        db.prepare("UPDATE workflow_attempts SET heartbeat_at = ?, heartbeat_epoch = ? WHERE id = 'attempt-c'")
            .run(new Date(past).toISOString(), past);
        timers[1]();
        assert.strictEqual(getStatus('verification-attempt-c'), 'failed');
        assert.strictEqual(getStatus('legacy-unbound-run'), 'running');
        assert.strictEqual(getStatus('other-run'), 'running');
        assert.strictEqual(db.prepare('SELECT status FROM projects WHERE id = ?').get(projectId).status, 'paused');
        assert.strictEqual(db.prepare("SELECT status FROM workflow_attempts WHERE id='attempt-c'").get().status, 'stale_terminated');
        const chatCount = db.prepare('SELECT count(*) AS n FROM chat_history WHERE project_id = ?');
        const afterRecovery = chatCount.get(projectId).n;
        timers[1]();
        assert.strictEqual(chatCount.get(projectId).n, afterRecovery);
    } finally {
        scheduler.stop();
    }
});
