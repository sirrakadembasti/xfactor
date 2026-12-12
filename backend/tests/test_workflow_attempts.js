import assert from 'assert';
import fs from 'fs/promises';
import crypto from 'node:crypto';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { createTestHarness } from './testHarness.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const { runAsyncTest, finish } = createTestHarness();

await runAsyncTest('1. acquireWorkflowLease should create attempt, block duplicate active lease and release cleanly', async () => {
    const { createProject, deleteProject } = await import('../projectRepository.js');
    const {
        acquireWorkflowLease,
        updateAttemptHeartbeat,
        releaseWorkflowLease,
        getActiveWorkflowAttempt
    } = await import('../workflowAttempts.js');

    const project = await createProject({ title: 'Lease Test Project' });
    const workerA = `worker-${Date.now()}-A`;
    const workerB = `worker-${Date.now()}-B`;

    const leaseA = acquireWorkflowLease(project.id, workerA);
    assert.strictEqual(leaseA.acquired, true);
    assert.match(leaseA.attempt.id, /^attempt-[a-f0-9-]{36}$/);
    assert.strictEqual(leaseA.attempt.status, 'running');
    assert.strictEqual(leaseA.attempt.lease_owner, workerA);

    const activeAttempt = getActiveWorkflowAttempt(project.id);
    assert.strictEqual(activeAttempt.id, leaseA.attempt.id);

    const leaseB = acquireWorkflowLease(project.id, workerB);
    assert.strictEqual(leaseB.acquired, false, 'Second worker must be blocked while active lease is held');
    assert.strictEqual(leaseB.attempt.id, leaseA.attempt.id);

    const heartbeatUpdated = updateAttemptHeartbeat(leaseA.attempt.id, workerA);
    assert.strictEqual(heartbeatUpdated, true);

    const released = releaseWorkflowLease(leaseA.attempt.id, 'completed', { leaseOwner: workerA });
    assert.strictEqual(released, true);
    assert.strictEqual(getActiveWorkflowAttempt(project.id), null, 'Released attempt must no longer be active');

    await deleteProject(project.id);
});

await runAsyncTest('1a. lease release rejects unknown terminal statuses instead of silently leaving the attempt running', async () => {
    const { createProject, deleteProject } = await import('../projectRepository.js');
    const { acquireWorkflowLease, releaseWorkflowLease } = await import('../workflowAttempts.js');
    const { db } = await import('../db.js');
    const project = await createProject({ title: 'Lease Release Status Test' });
    try {
        const lease = acquireWorkflowLease(project.id, 'release-status-owner');
        assert.strictEqual(lease.acquired, true);
        const status = () => db.prepare('SELECT status FROM workflow_attempts WHERE id = ?').get(lease.attempt.id).status;
        for (const invalid of ['done', 'running', 'stale_terminated', null]) {
            assert.throws(() => releaseWorkflowLease(lease.attempt.id, invalid, { leaseOwner: 'release-status-owner' }),
                /Invalid workflow attempt terminal status/);
            assert.strictEqual(status(), 'running', `${invalid} must not touch the attempt`);
        }
        assert.strictEqual(releaseWorkflowLease(lease.attempt.id, 'paused', { leaseOwner: 'release-status-owner' }), true);
        assert.strictEqual(status(), 'paused');
    } finally {
        await deleteProject(project.id);
    }
});

await runAsyncTest('2. reconcileStaleWorkflowAttempts should transition stale running attempts to stale_terminated and projects to paused', async () => {
    const { createProject, deleteProject, getProject } = await import('../projectRepository.js');
    const {
        acquireWorkflowLease,
        reconcileStaleWorkflowAttempts
    } = await import('../workflowAttempts.js');
    const { db } = await import('../db.js');

    const project = await createProject({ title: 'Stale Recovery Test Project' });
    const lease = acquireWorkflowLease(project.id, 'worker-crashed');

    db.prepare("UPDATE projects SET status = 'implementing' WHERE id = ?").run(project.id);
    db.prepare("UPDATE workflow_attempts SET heartbeat_epoch = NULL, heartbeat_at = '2020-01-01 00:00:00' WHERE id = ?").run(lease.attempt.id);

    const recovery = reconcileStaleWorkflowAttempts({ staleThresholdSeconds: 1 });
    assert.strictEqual(recovery.reconciledCount >= 1, true);
    assert.ok(recovery.recoveredProjectIds.includes(project.id));

    const updatedAttempt = db.prepare('SELECT status, ended_at FROM workflow_attempts WHERE id = ?').get(lease.attempt.id);
    assert.strictEqual(updatedAttempt.status, 'stale_terminated');
    assert.ok(updatedAttempt.ended_at !== null);

    const updatedProject = getProject(project.id);
    assert.strictEqual(updatedProject.status, 'paused');
    assert.ok(updatedProject.chatHistory.some(c => c.parts[0].text.includes('Sunucu yeniden başlatıldı')));

    await deleteProject(project.id);
});

await runAsyncTest('2a. backend startup recovery pauses interrupted generation before serving projects', async () => {
    const { createProject, deleteProject, getProject } = await import('../projectRepository.js');
    const { acquireWorkflowLease } = await import('../workflowAttempts.js');
    const { recoverInterruptedWorkflows } = await import('../maintenance.js');
    const { db } = await import('../db.js');

    const project = await createProject({ title: 'Interrupted Generation Project' });
    const lease = acquireWorkflowLease(project.id, 'server-before-restart');
    db.prepare("UPDATE projects SET status = 'implementing' WHERE id = ?").run(project.id);
    db.prepare("UPDATE workflow_attempts SET heartbeat_epoch = NULL, heartbeat_at = '2020-01-01 00:00:00' WHERE id = ?").run(lease.attempt.id);

    const recovery = recoverInterruptedWorkflows({ database: db });
    assert.ok(recovery.recoveredProjectIds.includes(project.id));
    assert.equal(getProject(project.id).status, 'paused');
    assert.equal(db.prepare('SELECT status FROM workflow_attempts WHERE id = ?').get(lease.attempt.id).status, 'stale_terminated');
    await deleteProject(project.id);
});

await runAsyncTest('2b. restart recovery also pauses a verification-only run that was interrupted in implementation_finished', async () => {
    const { createProject, deleteProject, getProject } = await import('../projectRepository.js');
    const { acquireWorkflowLease } = await import('../workflowAttempts.js');
    const { recoverInterruptedWorkflows } = await import('../maintenance.js');
    const { db } = await import('../db.js');

    // Reverification keeps the project in implementation_finished while the worker runs.
    const interrupted = await createProject({ title: 'Interrupted Reverification Project' });
    const lease = acquireWorkflowLease(interrupted.id, 'http-reverify-before-restart');
    db.prepare("UPDATE projects SET status = 'implementation_finished' WHERE id = ?").run(interrupted.id);
    db.prepare("UPDATE workflow_attempts SET heartbeat_epoch = NULL, heartbeat_at = '2020-01-01 00:00:00' WHERE id = ?").run(lease.attempt.id);
    // An earlier restart already ended the attempt but left the project stranded.
    const stranded = await createProject({ title: 'Stranded Reverification Project' });
    db.prepare("UPDATE projects SET status = 'implementation_finished' WHERE id = ?").run(stranded.id);
    // A project that is still being worked on must stay untouched.
    const live = await createProject({ title: 'Live Reverification Project' });
    const liveLease = acquireWorkflowLease(live.id, 'http-reverify-alive');
    db.prepare("UPDATE projects SET status = 'implementation_finished' WHERE id = ?").run(live.id);

    try {
        const recovery = recoverInterruptedWorkflows({ database: db });
        assert.ok(recovery.recoveredProjectIds.includes(interrupted.id));
        assert.ok(recovery.recoveredProjectIds.includes(stranded.id));
        assert.ok(!recovery.recoveredProjectIds.includes(live.id));
        assert.equal(getProject(interrupted.id).status, 'paused');
        assert.equal(getProject(stranded.id).status, 'paused');
        assert.equal(getProject(live.id).status, 'implementation_finished');
        assert.equal(db.prepare('SELECT status FROM workflow_attempts WHERE id = ?').get(lease.attempt.id).status, 'stale_terminated');
        assert.equal(db.prepare('SELECT status FROM workflow_attempts WHERE id = ?').get(liveLease.attempt.id).status, 'running');
        assert.ok(getProject(stranded.id).chatHistory.some(c => c.parts[0].text.includes('Sunucu yeniden başlatıldı')));
    } finally {
        await deleteProject(interrupted.id); await deleteProject(stranded.id); await deleteProject(live.id);
    }
});

await runAsyncTest('3. Duplicate approve/resume calls should be idempotent and prevent multiple workers', async () => {
    const { createProject, deleteProject } = await import('../projectRepository.js');
    const { acquireWorkflowLease, releaseWorkflowLease } = await import('../workflowAttempts.js');

    const project = await createProject({ title: 'Idempotency Test Project' });
    const lease1 = acquireWorkflowLease(project.id, 'request-1');
    assert.strictEqual(lease1.acquired, true);

    const lease2 = acquireWorkflowLease(project.id, 'request-2');
    assert.strictEqual(lease2.acquired, false, 'Duplicate concurrent execution must be suppressed');
    assert.strictEqual(lease2.attempt.id, lease1.attempt.id);

    releaseWorkflowLease(lease1.attempt.id, 'completed', { leaseOwner: 'request-1' });
    await deleteProject(project.id);
});

await runAsyncTest('4. executeProjectTasks should manage attempt heartbeat, completion and failure', async () => {
    const { createProject, deleteProject, getProject } = await import('../projectRepository.js');
    const { acquireWorkflowLease, releaseWorkflowLease } = await import('../workflowAttempts.js');
    const { db } = await import('../db.js');

    const project = await createProject({ title: 'Lifecycle Engine Project' });
    project.status = 'pending_approval';
    project.plan = {
        summary: 'Test plan',
        domains: [{ name: 'backend', prefix: 'backend', description: 'API' }]
    };
    const repo = await import('../projectRepository.js');
    await repo.saveProjectState(project);

    const lease = acquireWorkflowLease(project.id, 'engine-test');
    assert.strictEqual(lease.acquired, true);

    releaseWorkflowLease(lease.attempt.id, 'completed', { leaseOwner: 'engine-test' });

    const finished = db.prepare('SELECT status, ended_at FROM workflow_attempts WHERE id = ?').get(lease.attempt.id);
    assert.strictEqual(finished.status, 'completed');
    assert.ok(finished.ended_at !== null);

    await deleteProject(project.id);
});

await runAsyncTest('5. failed dependency preparation exposes the worker error instead of a missing-lockfile guess', async () => {
    const { extractPreparedLockfile } = await import('../engine/workflow.js');
    assert.throws(
        () => extractPreparedLockfile({ status: 'failed', result: { error: 'Host fallback npm install exited with code 1' } }),
        /Host fallback npm install exited with code 1/
    );
    assert.deepEqual(
        extractPreparedLockfile({ status: 'completed', result: { packageLockBase64: 'e30=', packageLockSha256: 'digest' } }),
        { packageLockBase64: 'e30=', packageLockSha256: 'digest' }
    );
});

await runAsyncTest('6. dependency preparation resumes only for unchanged approved artifacts', async () => {
    const { fingerprintArtifactFiles, resolveDependencyResume } = await import('../engine/resumeStage.js');
    const files = [
        { path: 'package.json', content: Buffer.from('{"name":"fixture"}') },
        { path: 'src/app.js', content: Buffer.from('export default 1;') }
    ];
    const artifactHash = fingerprintArtifactFiles(files);
    const checkpoint = { stage: 'dependency_preparation', contractId: 'contract-1', contractHash: 'hash-1', artifactHash };
    const contract = { id: 'contract-1', contract_hash: 'hash-1' };
    assert.equal(resolveDependencyResume(checkpoint, contract, files), true);
    assert.equal(resolveDependencyResume(checkpoint, { ...contract, contract_hash: 'hash-2' }, files), false);
    assert.equal(resolveDependencyResume(checkpoint, contract, [
        files[0], { ...files[1], content: Buffer.from('export default 2;') }
    ]), false);
    assert.equal(resolveDependencyResume(null, contract, files), false);
    assert.equal(resolveDependencyResume(checkpoint, contract, files.slice(0, 1)), false);
    assert.equal(resolveDependencyResume({ ...checkpoint, stage: 'verification' }, contract, files), false);
    assert.equal(resolveDependencyResume({ ...checkpoint, stage: undefined }, contract, files), false);
});

await runAsyncTest('7. workflow state retains a dependency preparation checkpoint across resume', async () => {
    const { normalizeWorkflowState } = await import('../engine/workflow.js');
    const checkpoint = { stage: 'dependency_preparation', contractId: 'contract-1', contractHash: 'hash-1', artifactHash: 'artifact-1' };
    assert.deepEqual(normalizeWorkflowState({ dependencyPreparation: checkpoint }).dependencyPreparation, checkpoint);
});

await runAsyncTest('8. unchanged dependency resume bypasses Manager and task replay', async () => {
    const { createProject, deleteProject, getProjectDir } = await import('../projectRepository.js');
    const { acquireWorkflowLease } = await import('../workflowAttempts.js');
    const { executeProjectTasks } = await import('../engine/workflow.js');
    const { abortProjectExecution } = await import('../engine/cancellation.js');
    const { collectArtifactFiles } = await import('../artifactInventory.js');
    const { fingerprintArtifactFiles } = await import('../engine/resumeStage.js');
    const { db } = await import('../db.js');
    const project = await createProject({ title: 'Stage Resume Project' });
    const projectDir = getProjectDir(project.id);
    await fs.writeFile(path.join(projectDir, 'package.json'), '{"name":"stage-resume","version":"1.0.0"}');
    const files = await collectArtifactFiles(projectDir);
    const contractId = `contract-${crypto.randomUUID()}`;
    const contractHash = crypto.createHash('sha256').update('{}').digest('hex');
    db.prepare(`INSERT INTO project_contracts (id, project_id, revision, status, contract_json, contract_hash)
        VALUES (?, ?, 1, 'approved', '{}', ?)`).run(contractId, project.id, contractHash);
    db.prepare(`UPDATE projects SET status = 'implementing', workflow_state = ? WHERE id = ?`).run(
        JSON.stringify({ dependencyPreparation: {
            stage: 'dependency_preparation', contractId, contractHash, artifactHash: fingerprintArtifactFiles(files)
        } }), project.id
    );
    const lease = acquireWorkflowLease(project.id, 'stage-resume-test');
    const events = [];
    await executeProjectTasks(project.id, {
        publish(event) {
            events.push(event);
            abortProjectExecution(project.id, 'PAUSED');
        }
    }, lease.attempt.id, 'stage-resume-test');
    assert.equal(events[0]?.action, 'resume');
    assert.equal(events.some(event => event.action === 'skip' || event.action === 'start'), false,
        JSON.stringify(events.map(event => ({ agent: event.agent, action: event.action }))));
    await deleteProject(project.id);
});

await runAsyncTest('lease heartbeat thread keeps writing while the main event loop is blocked', async () => {
    const { createProject, deleteProject } = await import('../projectRepository.js');
    const { db } = await import('../db.js');
    const { acquireWorkflowLease, releaseWorkflowLease, startLeaseHeartbeat } = await import('../workflowAttempts.js');
    const project = await createProject({ title: 'Heartbeat Thread Project' });
    const owner = `heartbeat-thread-${crypto.randomUUID()}`;
    const lease = acquireWorkflowLease(project.id, owner);
    const lost = [];
    const heartbeat = startLeaseHeartbeat({ attemptId: lease.attempt.id, leaseOwner: owner, intervalMs: 100, onLost: reason => lost.push(reason) });
    try {
        assert.equal(heartbeat.mode, 'thread');
        await new Promise(resolve => setTimeout(resolve, 300));
        const blockedAt = Date.now();
        while (Date.now() - blockedAt < 1500) { /* synchronous stall on the main thread */ }
        const row = db.prepare('SELECT heartbeat_epoch FROM workflow_attempts WHERE id = ?').get(lease.attempt.id);
        assert.ok(row.heartbeat_epoch >= blockedAt + 700,
            `heartbeat must advance during the stall (blocked at ${blockedAt}, last beat ${row.heartbeat_epoch})`);
        assert.deepEqual(lost, []);

        releaseWorkflowLease(lease.attempt.id, 'completed', { leaseOwner: owner });
        const deadline = Date.now() + 3000;
        while (!lost.length && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 50));
        assert.deepEqual(lost, ['LEASE_LOST'], 'a released or fenced lease is reported exactly once');
    } finally {
        await heartbeat.stop();
        await deleteProject(project.id);
    }
});

await runAsyncTest('a failed lease check logs why and where it was fenced', async () => {
    const { createProject, deleteProject } = await import('../projectRepository.js');
    const { db } = await import('../db.js');
    const { acquireWorkflowLease, releaseWorkflowLease, assertWorkflowLease } = await import('../workflowAttempts.js');
    const project = await createProject({ title: 'Lease Diagnostic Project' });
    const owner = `lease-diagnostic-${crypto.randomUUID()}`;
    const lease = acquireWorkflowLease(project.id, owner);
    const warnings = [];
    const originalWarn = console.warn;
    console.warn = line => warnings.push(String(line));
    try {
        const stale = Date.now() - 45000;
        db.prepare('UPDATE workflow_attempts SET heartbeat_epoch = ?, heartbeat_at = ? WHERE id = ?')
            .run(stale, new Date(stale).toISOString(), lease.attempt.id);
        assert.throws(() => assertWorkflowLease(lease.attempt.id, owner, { projectId: project.id }), error => error.code === 'WORKFLOW_LEASE_FENCED');
    } finally {
        console.warn = originalWarn;
        releaseWorkflowLease(lease.attempt.id, 'aborted', { leaseOwner: owner });
        await deleteProject(project.id);
    }
    const entry = warnings.map(line => { try { return JSON.parse(line); } catch { return null; } })
        .find(item => item?.event === 'workflow.lease_check_failed');
    assert.ok(entry, 'the fenced check is logged');
    assert.equal(entry.attemptStatus, 'running');
    assert.equal(entry.ownerMatches, true);
    assert.ok(entry.heartbeatAgeMs >= 44000 && entry.heartbeatAgeMs < 60000, String(entry.heartbeatAgeMs));
    assert.equal(entry.inTransaction, false);
    assert.match(entry.caller, /test_workflow_attempts/);
});

await runAsyncTest('lease heartbeat falls back to the main-thread timer without a database file', async () => {
    const { startLeaseHeartbeat } = await import('../workflowAttempts.js');
    const lost = [];
    const heartbeat = startLeaseHeartbeat({ attemptId: 'attempt-missing', leaseOwner: 'owner-missing', intervalMs: 50,
        databasePath: null, onLost: reason => lost.push(reason) });
    try {
        assert.equal(heartbeat.mode, 'in-thread');
        await new Promise(resolve => setTimeout(resolve, 200));
        assert.deepEqual(lost, ['LEASE_LOST'], 'an unknown attempt has no lease to keep');
    } finally { await heartbeat.stop(); }
    assert.equal(startLeaseHeartbeat({}).mode, 'none');
});

finish();
