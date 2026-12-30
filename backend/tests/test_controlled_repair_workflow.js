import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { db } from '../db.js';
import { createProject, deleteProject, getProjectDir } from '../projectRepository.js';
import { executeProjectTasks, computePlanHash } from '../engine/workflow.js';
import { normalizeManagerPlan } from '../agents/schemas.js';
import { collectArtifactFiles } from '../artifactInventory.js';
import { readControlledRepairContext } from '../engine/controlledRepairContext.js';
import { inspectControlledRepairPlan, controlledRepairSourceHash } from '../engine/controlledRepairPlan.js';
import { prepareRepairPublication, recoverRepairPublication } from '../engine/controlledRepairPublication.js';
import { bindWorkerCheck } from '../verification/artifactEvidencePolicy.js';
import { createCheck } from '../repositories/verificationRepository.js';
import { readControlledLocaleObservation } from '../engine/controlledSemanticAuthority.js';
import { acquireWorkflowLease, releaseWorkflowLease } from '../workflowAttempts.js';
import { createProjectRouter } from '../routes/projectRoutes.js';
import { digest } from '../verification/workerFailures.js';
import { runLLMTaskWithRetry } from '../engine/llmTaskRetry.js';
import { createTestHarness } from './testHarness.js';
const { runAsyncTest, finish } = createTestHarness();
async function fixture(test, { twoTargets = false, createSecond = false } = {}) {
    const project = await createProject({title:'Controlled source repair fixture'}), dir=getProjectDir(project.id);
    try {
        const plan=normalizeManagerPlan({summary:'Preserve current Express implementation',talimatname:'# Existing scope',domains:[{name:'backend',prefix:'backend'}],
            requirements:[{id:'REQ-1',statement:'Preserve existing behavior',mandatory:true,kind:'functional',priority:'high',acceptance:['Real check']}],management:{needed:false,reason:'Isolated fixture'}});
        const contractId=crypto.randomUUID(),json=JSON.stringify(plan),contractHash=digest(json),runId=crypto.randomUUID(),artifactId=crypto.randomUUID(),checkId=crypto.randomUUID();
        await fs.mkdir(process.env.ARTIFACTS_ROOT,{recursive:true});
        const artifactPath=path.join(process.env.ARTIFACTS_ROOT,`${artifactId}.zip`);await fs.writeFile(artifactPath,'fixture');
        db.prepare("INSERT INTO project_contracts(id,project_id,revision,status,contract_json,contract_hash) VALUES(?,?,1,'approved',?,?)").run(contractId,project.id,json,contractHash);
        await fs.mkdir(path.join(dir,'src'),{recursive:true});await fs.writeFile(path.join(dir,'src/app.ts'),'export const original = true;');
        if (twoTargets && !createSecond) await fs.writeFile(path.join(dir, 'src/helper.ts'), 'export const helper = true;');
        await fs.writeFile(path.join(dir,'package.json'),JSON.stringify({name:'controlled-fixture',version:'1.0.0',scripts:{test:'node --test'}}));
        await fs.writeFile(path.join(dir,'keep.txt'),'Keep unrelated bytes');
        db.prepare("INSERT INTO verification_runs(id,project_id,contract_id,status,policy_version,started_at,ended_at) VALUES(?,?,?,'failed','fixture',?,?)").run(runId,project.id,contractId,new Date().toISOString(),new Date().toISOString());
        db.prepare("INSERT INTO artifacts(id,project_id,contract_id,kind,path,sha256,size,manifest_json,status,verification_run_id) VALUES(?,?,?,'zip',?,?,0,'[]','rejected',?)").run(artifactId,project.id,contractId,artifactPath,'a'.repeat(64),runId);
        for(const file of await collectArtifactFiles(dir))db.prepare('INSERT INTO artifact_files(contract_id,artifact_id,path,sha256,size) VALUES(?,?,?,?,?)').run(contractId,artifactId,file.path,digest(file.content),file.content.length);
        db.prepare("INSERT INTO verification_checks(id,contract_id,run_id,gate_name,applicability,status,started_at,evidence_json) VALUES(?,?,?,'lint','MANDATORY','FAIL',?,'{\"reason\":\"Actual fixture error\"}')").run(checkId,contractId,runId,new Date().toISOString());
        const targets = [{ path:'src/app.ts', create:false, requirementIds:['REQ-1'], checkIds:[checkId],
            instructions:'Preserve the public export and correct its value.', referencePaths:[] }];
        if (twoTargets) targets.push({ ...targets[0], path: 'src/helper.ts', create: createSecond, referencePaths: ['src/app.ts'] });
        const proposal=inspectControlledRepairPlan({summary:'Correct only the current source',targets},await readControlledRepairContext(project.id));
        const marker={stage:'generation_finished',contractId,contractHash,planHash:computePlanHash(plan)};
        const workflow={planHash:computePlanHash(plan),generationCompletion:marker,directorSpecs:{preserved:true},teamleaderPlans:{preserved:{tasks:[]}},controlledRepair:{phase:'proposed',proposal}};
        db.prepare("UPDATE projects SET status='implementing',workflow_state=? WHERE id=?").run(JSON.stringify(workflow),project.id);
        const lease=acquireWorkflowLease(project.id,'controlled-fixture');
        workflow.controlledRepair.authorizedAttemptId=lease.attempt.id;
        db.prepare('UPDATE projects SET workflow_state=? WHERE id=?').run(JSON.stringify(workflow),project.id);
        await test({project,dir,proposal,marker,workflow,lease});
    } finally {await deleteProject(project.id);}
}
const preparedChanges = [
    { path: 'src/app.ts', content: 'export const original = false;' },
    { path: 'src/helper.ts', content: 'export const helper = false;' }
];
const readLedger = projectId => JSON.parse(db.prepare('SELECT workflow_state FROM projects WHERE id = ?').get(projectId).workflow_state).controlledRepair;

await runAsyncTest('a failure publishing the second file restores the first and prevents old evidence from reaching acceptance', () => fixture(async f => {
    const before = controlledRepairSourceHash(await collectArtifactFiles(f.dir));
    const rename = fsSync.renameSync;
    let attemptedSecond = false;
    fsSync.renameSync = (source, destination) => {
        if (!attemptedSecond && destination === path.join(f.dir, 'src/helper.ts')) {
            attemptedSecond = true;
            assert.equal(fsSync.readFileSync(path.join(f.dir, 'src/app.ts'), 'utf8'), preparedChanges[0].content);
            throw new Error('fixture publication interrupted');
        }
        return rename(source, destination);
    };
    const calls = [];
    let preparedLock = false;
    try {
        await executeProjectTasks(f.project.id, null, f.lease.attempt.id, 'controlled-fixture', {
            controlledRepairHash: f.proposal.planHash,
            callAgent: async (role, prompt) => {
                assert.equal(role, 'coder');
                const file = preparedChanges[calls.length];
                if (calls.length === 1) assert.ok(prompt.includes(preparedChanges[0].content));
                calls.push(file.path);
                return { files: [file] };
            },
            createExecutionClient: () => { preparedLock = true; throw new Error('Fixture must stop before package preparation'); }
        });
    } finally {
        fsSync.renameSync = rename;
    }
    assert.deepEqual(calls, preparedChanges.map(file => file.path));
    assert.equal(attemptedSecond, true);
    assert.equal(preparedLock, false);
    assert.equal(controlledRepairSourceHash(await collectArtifactFiles(f.dir)), before);
    const ledger = readLedger(f.project.id);
    assert.equal(ledger.pendingPublication, undefined);
    assert.equal(ledger.outputSourceHash, undefined);
    assert.ok(ledger.attempts.every(attempt => attempt.phase === 'proposed'));
    assert.equal(db.prepare('SELECT count(*) AS n FROM completion_receipts WHERE project_id=?').get(f.project.id).n, 0);
}, { twoTargets: true }));

async function persistInterruptedPublication(f) {
    const originals = await collectArtifactFiles(f.dir);
    const sourceFence = { projectId: f.project.id, attemptId: f.lease.attempt.id, leaseOwner: 'controlled-fixture',
        contractId: f.proposal.contractId, contractHash: f.proposal.contractHash };
    const pendingPublication = await prepareRepairPublication({ projectDir: f.dir, changes: preparedChanges, originals, sourceFence });
    const ledger = f.workflow.controlledRepair;
    Object.assign(ledger, { phase: 'repairing', pendingPublication, attempts: preparedChanges.map(file => ({
        target: file.path, phase: 'proposed', planHash: f.proposal.planHash,
        sourceSha256: f.proposal.targets.find(target => target.path === file.path).sourceSha256,
        proposedOutputSha256: digest(file.content)
    })) });
    db.prepare('UPDATE projects SET workflow_state = ? WHERE id = ?').run(JSON.stringify(f.workflow), f.project.id);
    await fs.writeFile(path.join(f.dir, preparedChanges[0].path), preparedChanges[0].content);
    return originals;
}

await runAsyncTest('a new backend process recovers a partially published repair and preserves unrelated edits', () => fixture(async f => {
    const originals = await persistInterruptedPublication(f);
    const old = Date.now() - 60_000;
    db.prepare('UPDATE workflow_attempts SET heartbeat_at = ?, heartbeat_epoch = ? WHERE id = ?')
        .run(new Date(old).toISOString(), old, f.lease.attempt.id);
    await fs.writeFile(path.join(f.dir, 'keep.txt'), 'External edit must stay');
    const restarted = spawnSync(process.execPath, ['--input-type=module', '-e', `
        import { db, initializeDatabase } from './backend/db.js';
        import { recoverInterruptedWorkflows } from './backend/maintenance.js';
        initializeDatabase({ path: process.env.DB_PATH });
        recoverInterruptedWorkflows({ database: db });
    `], { cwd: path.resolve(import.meta.dirname, '../..'), encoding: 'utf8', timeout: 30_000 });
    assert.equal(restarted.status, 0, restarted.error?.message || restarted.stderr);
    for (const { path: target } of preparedChanges) {
        assert.deepEqual(await fs.readFile(path.join(f.dir, target)), originals.find(file => file.path === target).content);
    }
    assert.equal(await fs.readFile(path.join(f.dir, 'keep.txt'), 'utf8'), 'External edit must stay');
    assert.equal(readLedger(f.project.id).pendingPublication, undefined);
    assert.equal(recoverRepairPublication(db, f.project.id), false);
}, { twoTargets: true }));

await runAsyncTest('rollback refuses to overwrite a newer write to an approved target', () => fixture(async f => {
    await persistInterruptedPublication(f);
    assert.equal(releaseWorkflowLease(f.lease.attempt.id, 'failed', { leaseOwner: 'controlled-fixture' }), true);
    await fs.writeFile(path.join(f.dir, 'src/app.ts'), 'export const userChange = true;');
    assert.throws(() => recoverRepairPublication(db, f.project.id), /dışarıdan değişmiş/);
    assert.throws(() => acquireWorkflowLease(f.project.id, 'replacement-owner'), /kaynak geri dönüşü bekleniyor/);
    assert.equal(await fs.readFile(path.join(f.dir, 'src/app.ts'), 'utf8'), 'export const userChange = true;');
    assert.equal(await fs.readFile(path.join(f.dir, 'src/helper.ts'), 'utf8'), 'export const helper = true;');
    assert.ok(readLedger(f.project.id).pendingPublication);
}, { twoTargets: true }));
await runAsyncTest('interrupted publication restores the original inventory when it had created an approved file', () => fixture(async f => {
    const originals = await persistInterruptedPublication(f);
    const created = path.join(f.dir, preparedChanges[1].path);
    await fs.writeFile(created, preparedChanges[1].content, { flag: 'wx' });
    assert.equal(releaseWorkflowLease(f.lease.attempt.id, 'failed', { leaseOwner: 'controlled-fixture' }), true);
    assert.equal(recoverRepairPublication(db, f.project.id), true);
    await assert.rejects(fs.stat(created), { code: 'ENOENT' });
    assert.equal(controlledRepairSourceHash(await collectArtifactFiles(f.dir)), controlledRepairSourceHash(originals));
}, { twoTargets: true, createSecond: true }));
await runAsyncTest('controlled workflow uses the real fenced writer and fresh review/testing without scaffold, DAG or cache regeneration',()=>fixture(async f=>{
    const calls=[],llmOptions=[];let preparations=0;
    await executeProjectTasks(f.project.id,null,f.lease.attempt.id,'controlled-fixture',{
        controlledRepairHash:f.proposal.planHash,
        callAgent:async(role,_prompt,options)=>{calls.push(role);llmOptions.push({role,timeoutMs:options?.timeoutMs,googleThinkingLevel:options?.googleThinkingLevel,formatRetry:typeof options?.formatRetryMessage==='string'&&options.formatRetryMessage.includes('src/app.ts')});if(role==='coder')return {files:[{path:'src/app.ts',content:'export const original = false;'}]};return {approved:true,summary:'Fresh fixture acceptance',issues:[]};},
        createExecutionClient:()=>({prepareDependencies:async()=>{assert.deepEqual(calls,['coder'],'reviews must wait for the final worker lock');preparations++;return {status:'completed',result:{packageLockBase64:Buffer.from('{"lockfileVersion":3,"packages":{}}').toString('base64')}};}}),
        verifyArtifactAndProject:async({options,complete})=>{assert.equal(complete,false);assert.ok(options.verificationPlan?.sourceHash);return {passed:false,completed:false,error:'fixture diagnostic boundary'};}
    });
    assert.deepEqual(calls,['coder','reviewer','tester']);assert.equal(preparations,1);
    // Coder and both independent reviews get the same bounded budget and low-thinking request.
    assert.deepEqual(llmOptions,['coder','reviewer','tester'].map(role=>({role,timeoutMs:240000,googleThinkingLevel:'low',formatRetry:role==='coder'})));
    assert.equal(await fs.readFile(path.join(f.dir,'src/app.ts'),'utf8'),'export const original = false;');
    assert.equal(await fs.readFile(path.join(f.dir,'keep.txt'),'utf8'),'Keep unrelated bytes');
    const saved=JSON.parse(db.prepare('SELECT workflow_state FROM projects WHERE id=?').get(f.project.id).workflow_state);
    assert.deepEqual(saved.generationCompletion,f.marker);assert.deepEqual(saved.directorSpecs,f.workflow.directorSpecs);assert.deepEqual(saved.teamleaderPlans,f.workflow.teamleaderPlans);
    assert.equal(saved.controlledRepair.validations.filter(item=>item.phase==='passed').length,2);
}));
const runWithOldBlocker = async (f, callAgent) => {
    db.prepare("INSERT INTO repair_issues (id,project_id,contract_id,fingerprint,severity,status,detail_json,origin) VALUES (?,?,?,?,'high','open',?,'verification_blocker')")
        .run(`repair-worker-${f.project.id}`, f.project.id, f.proposal.contractId, 'old-blocker', JSON.stringify({ kind: 'worker_verification_blocker', reason: 'old blocker' }));
    await executeProjectTasks(f.project.id, null, f.lease.attempt.id, 'controlled-fixture', { controlledRepairHash: f.proposal.planHash, callAgent });
    assert.equal(db.prepare('SELECT status FROM repair_issues WHERE id=?').get(`repair-worker-${f.project.id}`).status, 'open');
    return {
        lastError: JSON.parse(db.prepare('SELECT workflow_state FROM projects WHERE id=?').get(f.project.id).workflow_state).last_error,
        attemptError: db.prepare('SELECT error FROM workflow_attempts WHERE id=?').get(f.lease.attempt.id).error,
        chat: db.prepare("SELECT text_content FROM chat_history WHERE project_id=? AND role='model'").all(f.project.id).map(row => row.text_content).join('\n')
    };
};
for (const [code, error] of [
    ['LLM_TIMEOUT', () => new DOMException('The operation was aborted due to timeout', 'TimeoutError')],
    ['LLM_RATE_LIMIT', () => Object.assign(new Error('GOOGLE API Hatası: 429'), { upstreamStatus: 429 })],
    ['LLM_CREDIT', () => Object.assign(new Error('MINIMAX API Hatası: 402'), { upstreamStatus: 402 })],
    ['LLM_AUTH', () => Object.assign(new Error('XIAOMI_MIMO API Hatası: 401'), { upstreamStatus: 401 })]
]) await runAsyncTest(`${code} with an old blocker asks to check the model, not for a Manager revision`, () => fixture(async f => {
    const result = await runWithOldBlocker(f, role => runLLMTaskWithRetry({ agentRole: role, messages: [], maxAttempts: 1, generate: async () => { throw error(); } }));
    assert.match(result.lastError, new RegExp(`^Model hatası \\(${code}\\):`));
    assert.match(result.attemptError, new RegExp(code));
    assert.match(result.chat, /LLM Yönetimi.*yeniden deneyin/s);
    assert.doesNotMatch(`${result.lastError}\n${result.chat}`, /Manager revision|plan revizyonunu onaylamak/);
}));
await runAsyncTest('a product failure with an old blocker keeps the Manager revision veto', () => fixture(async f => {
    const result = await runWithOldBlocker(f, async () => ({ files: [{ path: 'src/other.ts', content: 'export {};' }] }));
    assert.match(result.lastError, /^Worker repair requires Manager revision:/);
}));
await runAsyncTest('a stale authorized proposal hash cannot fall through to ordinary generation',()=>fixture(async f=>{
    let calls=0;const original=await fs.readFile(path.join(f.dir,'src/app.ts'),'utf8');
    await executeProjectTasks(f.project.id,null,f.lease.attempt.id,'controlled-fixture',{controlledRepairHash:'f'.repeat(64),callAgent:async()=>{calls++;throw new Error('No dispatch allowed');}});
    assert.equal(calls,0);assert.equal(await fs.readFile(path.join(f.dir,'src/app.ts'),'utf8'),original);
}));
await runAsyncTest('explicit semantic continuation reviews authenticated snapshots without Coder and binds catalogue to a fresh worker run',()=>fixture(async f=>{
    const files=await collectArtifactFiles(f.dir),lock='{"lockfileVersion":3,"packages":{}}';
    const sourceHash=controlledRepairSourceHash([...files,{path:'package-lock.json',content:lock}]);
    const inventory={version:1,truncated:false,snapshots:[{route:'/',role:'anonymous',state:'initial',truncated:false,entries:[{kind:'text',text:'Giriş yap'}]}]};
    const catalogue={language:'tr',reviewed:true,scopeDeclared:true,surfaces:[{route:'/',role:'anonymous',state:'initial',labels:['Giriş yap']}]};
    const identity={version:1,operation:'verify_artifact',projectId:f.project.id,contractId:f.proposal.contractId,contractHash:f.proposal.contractHash,revision:1,
        jobId:'diagnostic-job',nonce:'diagnostic-nonce',artifactId:f.proposal.baselineArtifactId,inputSha256:f.proposal.baselineArtifactSha256,runId:f.proposal.baselineRunId};
    db.prepare("UPDATE verification_runs SET status='running' WHERE id=?").run(identity.runId);
    createCheck(bindWorkerCheck({id:crypto.randomUUID(),contractId:identity.contractId,runId:identity.runId,gateName:'ui_language_evidence',status:'BLOCKED',applicability:'MANDATORY',startedAt:new Date().toISOString(),endedAt:new Date().toISOString(),stdoutDigest:digest(''),stderrDigest:digest(''),
        evidenceJson:{controlledSemanticSourceHash:sourceHash,controlledSemanticPlanHash:f.proposal.planHash,advisory:true,needsReview:true,inventory,
            observationBinding:{sourceHash,artifactHash:identity.inputSha256,contractId:identity.contractId,runId:identity.runId}}},identity));
    db.prepare("UPDATE verification_runs SET status='failed' WHERE id=?").run(identity.runId);
    assert.ok(readControlledLocaleObservation(db,{projectId:f.project.id,contractId:identity.contractId,sourceHash,artifactId:identity.artifactId,runId:identity.runId}));
    const ledger=f.workflow.controlledRepair;
    Object.assign(ledger,{phase:'patched',controlledAcceptancePolicy:'controlled-acceptance-v1',outputSourceHash:controlledRepairSourceHash(files),reviewedArtifactSourceHash:sourceHash,
        validations:[{id:'diagnostic-reservation',stage:'worker_verification',artifactId:identity.artifactId,artifactSha256:identity.inputSha256,runId:identity.runId}]});
    db.prepare('UPDATE projects SET workflow_state=? WHERE id=?').run(JSON.stringify(f.workflow),f.project.id);
    const calls=[];let workerCalls=0;
    await executeProjectTasks(f.project.id,null,f.lease.attempt.id,'controlled-fixture',{
        controlledRepairHash:f.proposal.planHash,controlledRepairSemanticReview:true,loadRecordedDependencyLock:async()=>null,
        callAgent:async(role,prompt)=>{calls.push(role);assert.notEqual(role,'coder');assert.match(prompt,/uiLanguageObservation/);return {approved:true,summary:'Independent observed labels',uiLanguageCatalogue:catalogue,uiLanguageObservationHash:digest(inventory)};},
        createExecutionClient:()=>({prepareDependencies:async()=>({status:'completed',result:{packageLockBase64:Buffer.from(lock).toString('base64')}})}),
        verifyArtifactAndProject:async({options,complete})=>{workerCalls++;assert.equal(complete,false,'missing real assertions remains diagnostic');assert.ok(options.verificationPlan.uiLanguageReview);
            assert.equal(options.verificationPlan.uiLanguageReview.binding.runId,options.runId);assert.notEqual(options.runId,identity.runId);return {passed:false,completed:false,error:'Real assertions are absent.'};}
    });
    assert.deepEqual(calls,['reviewer','tester']);assert.equal(workerCalls,1);assert.equal(controlledRepairSourceHash(await collectArtifactFiles(f.dir)),ledger.outputSourceHash);
    const saved=JSON.parse(db.prepare('SELECT workflow_state FROM projects WHERE id=?').get(f.project.id).workflow_state);
    assert.equal(saved.controlledRepair.semanticReviewHistory.length,1);assert.equal(saved.controlledRepair.validations.filter(row=>row.stage==='worker_verification').length,1);
    const messages = db.prepare("SELECT text_content FROM chat_history WHERE project_id=? AND role='model'").all(f.project.id);
    assert.ok(messages.some(row => row.text_content.includes('Bu incelemede 0 kaynak dosyası yazıldı.')));
    assert.ok(messages.every(row => !row.text_content.includes('Listelenen dosyalara onarım uygulandı')));
}));
await runAsyncTest('source changes after fresh reviews cannot reach worker verification under those reviews',()=>fixture(async f=>{
    let verifications=0;
    await executeProjectTasks(f.project.id,null,f.lease.attempt.id,'controlled-fixture',{
        controlledRepairHash:f.proposal.planHash,
        callAgent:async role=>role==='coder'?{files:[{path:'src/app.ts',content:'export const original = false;'}]}:{approved:true,summary:'Fresh acceptance',issues:[]},
        createExecutionClient:()=>({prepareDependencies:async()=>{await fs.writeFile(path.join(f.dir,'keep.txt'),'concurrent source edit');return {status:'completed',result:{packageLockBase64:Buffer.from('{"lockfileVersion":3,"packages":{}}').toString('base64')}};}}),
        verifyArtifactAndProject:async()=>{verifications++;return {passed:true,completed:false};}
    });
    assert.equal(verifications,0,'worker must not verify source changed after the pinned reviews');
}));
await runAsyncTest('the separate owner action authorizes only the exact proposal and preserves normal planning metadata; double click dispatches once',()=>fixture(async f=>{
    releaseWorkflowLease(f.lease.attempt.id,'failed',{leaseOwner:'controlled-fixture',error:'fixture setup complete'});
    db.prepare("UPDATE projects SET status='paused' WHERE id=?").run(f.project.id);
    let dispatches=0,invocation;
    const router=createProjectRouter({requireAuth:(req,_res,next)=>{req.user={id:'owner'};next();},projectAccess:level=>(_req,_res,next)=>{assert.equal(level,'owner');next();},
        projectExecutor:async(...args)=>{dispatches++;invocation=args;}});
    const request=body=>new Promise(resolve=>{
        const req={method:'POST',url:`/${f.project.id}/repair`,body,headers:{},get:()=>undefined};
        const res={statusCode:200,status(code){this.statusCode=code;return this;},json(value){resolve({status:this.statusCode,value});}};
        router.handle(req,res,error=>res.status(error?.status||500).json({error:error?.message||'Route missing'}));
    });
    const stale=await request({contractId:'other',proposalHash:f.proposal.planHash});assert.equal(stale.status,409);assert.equal(dispatches,0);
    const result=await request({contractId:f.proposal.contractId,proposalHash:f.proposal.planHash});
    assert.equal(result.status,200,JSON.stringify(result));assert.equal(invocation?.[4]?.controlledRepairHash,f.proposal.planHash);assert.equal(dispatches,1);
    const again=await request({contractId:f.proposal.contractId,proposalHash:f.proposal.planHash});assert.equal(again.status,200);assert.equal(again.value.idempotent,true);assert.equal(dispatches,1);
    assert.match(again.value.workflow.controlledRepair.proposal.summary,/öneriliyor/);
    assert.equal(again.value.workflow.controlledRepair.authorizedAttemptId,undefined,'idempotent response must keep the internal ledger private');
    const saved=JSON.parse(db.prepare('SELECT workflow_state FROM projects WHERE id=?').get(f.project.id).workflow_state);
    assert.deepEqual(saved.generationCompletion,f.marker);assert.deepEqual(saved.teamleaderPlans,f.workflow.teamleaderPlans);
    assert.equal(saved.controlledRepair.authorizedAttemptId,invocation[2]);
    releaseWorkflowLease(invocation[2],'failed',{leaseOwner:invocation[3],error:'fixture action complete'});
}));
finish();
