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

const projectId = 'interrupted-project';
const contractId = 'interrupted-contract';
db.prepare("INSERT INTO projects (id, title, status) VALUES (?, 'Interrupted', 'paused')").run(projectId);
db.prepare("INSERT INTO project_contracts (id, project_id, revision, status, contract_json, contract_hash, approved_at) VALUES (?, ?, 1, 'approved', '{}', 'hash', CURRENT_TIMESTAMP)").run(contractId, projectId);

function openRun(runId, artifactId) {
    verificationRepository.createRun({ id: runId, projectId, contractId, status: 'queued', policyVersion: '2.0' });
    artifactRepository.createArtifact({ id: artifactId, projectId, contractId, kind: 'source_snapshot', path: `${artifactId}.zip`, sha256: artifactId, size: 1, status: 'draft' });
    artifactRepository.updateArtifactStatus({ projectId, contractId, artifactId, status: 'verification_pending', verificationRunId: runId });
    verificationRepository.updateRunStatus(runId, 'running');
}

function test(name, fn) {
    try { fn(); console.log(`[PASS] ${name}`); }
    catch (error) { console.error(`[FAIL] ${name}: ${error.message}`); throw error; }
}

test('closeInterruptedVerification fails open runs and rejects their pending artifacts', () => {
    openRun('run-a', 'artifact-a');
    openRun('run-b', 'artifact-b');
    const closed = verificationRepository.closeInterruptedVerification(projectId);
    assert.strictEqual(closed.length, 2);
    for (const [runId, artifactId] of [['run-a', 'artifact-a'], ['run-b', 'artifact-b']]) {
        const run = db.prepare('SELECT status, ended_at FROM verification_runs WHERE id = ?').get(runId);
        assert.strictEqual(run.status, 'failed');
        assert.ok(run.ended_at, 'interrupted run is finalized');
        assert.strictEqual(artifactRepository.getArtifact({ projectId, contractId, artifactId }).status, 'rejected');
    }
});

test('closeInterruptedVerification leaves finalized runs and other projects untouched', () => {
    db.prepare("INSERT INTO projects (id, title, status) VALUES ('other-project', 'Other', 'implementing')").run();
    db.prepare("INSERT INTO project_contracts (id, project_id, revision, status, contract_json, contract_hash, approved_at) VALUES ('other-contract', 'other-project', 1, 'approved', '{}', 'hash', CURRENT_TIMESTAMP)").run();
    verificationRepository.createRun({ id: 'other-run', projectId: 'other-project', contractId: 'other-contract', status: 'queued', policyVersion: '2.0' });
    verificationRepository.updateRunStatus('other-run', 'running');
    assert.deepStrictEqual(verificationRepository.closeInterruptedVerification(projectId), []);
    assert.strictEqual(db.prepare("SELECT status FROM verification_runs WHERE id = 'other-run'").get().status, 'running');
    assert.strictEqual(db.prepare("SELECT status FROM verification_runs WHERE id = 'run-a'").get().status, 'failed');
});
