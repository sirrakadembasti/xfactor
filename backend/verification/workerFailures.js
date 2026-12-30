import crypto from 'node:crypto';
import { db } from '../db.js';
import { redactSensitiveText } from '../observability.js';
import { assertVerificationContext } from './verificationContext.js';

export const digest = value => crypto.createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex');
export function safeWorkerPath(value) {
    if (typeof value !== 'string') return null;
    const normalized = value.replace(/\\/g, '/').replace(/^\.\//, '');
    return normalized && !/[:\x00-\x1f]/.test(normalized) && !normalized.startsWith('/')
        && !normalized.split('/').some(part => !part || part === '.' || part === '..') ? normalized : null;
}
const TRUNCATION_MARKER_BUDGET = 48;
function bounded(value, limit) {
    const text = redactSensitiveText(String(value ?? '').replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').replace(/\r\n?/g, '\n'));
    const bytes = Buffer.from(text);
    if (bytes.length <= limit) return { text, truncated: false };
    // Failure summaries sit at the end of long output: keep head and tail, marker included in the limit.
    const keep = limit - TRUNCATION_MARKER_BUDGET;
    if (keep < TRUNCATION_MARKER_BUDGET) return { text: bytes.subarray(0, limit).toString('utf8'), truncated: true };
    const headBytes = Math.ceil(keep / 2), tailBytes = keep - headBytes;
    return { text: `${bytes.subarray(0, headBytes).toString('utf8')}\n…[kesildi: ${bytes.length - keep} bayt]…\n${bytes.subarray(bytes.length - tailBytes).toString('utf8')}`, truncated: true };
}
export function normalizeWorkerCheckLog(check, { maxStreamBytes = 16384, maxReasonBytes = 2048 } = {}) {
    const stdout = bounded(check.stdout, maxStreamBytes), stderr = bounded(check.stderr, maxStreamBytes);
    return { stdout: stdout.text, stderr: stderr.text, reason: bounded(check.reason, maxReasonBytes).text,
        stdoutTruncated: check.stdoutTruncated === true || stdout.truncated,
        stderrTruncated: check.stderrTruncated === true || stderr.truncated };
}
export function redactObservedEvidence(value, depth = 0) {
    if (depth > 12) return '[bounded]';
    if (typeof value === 'string') return bounded(value, 16384).text;
    if (Array.isArray(value)) return value.slice(0, 256).map(item => redactObservedEvidence(item, depth + 1));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).slice(0, 256)
        .map(([key, item]) => [key, redactObservedEvidence(item, depth + 1)]));
    return value;
}

// Authoritative semantic proof cannot be shortened or rewritten: its retained
// bytes are subsequently checked against the authenticated execution digests.
// Reject unsafe/oversized proof as a whole instead of manufacturing a new one.
export function retainSemanticEvidence(value) {
    let visited = 0;
    const copy = (part, depth = 0) => {
        if (++visited > 100000 || depth > 32) throw Error('Semantic evidence limit exceeded.');
        if (typeof part === 'string') {
            if (Buffer.byteLength(part) > 128 * 1024) throw Error('Semantic evidence string limit exceeded.');
            if (redactSensitiveText(part) !== part) throw Error('Semantic evidence contains sensitive data.');
            return part;
        }
        if (part === null || typeof part === 'boolean' || typeof part === 'number' && Number.isFinite(part)) return part;
        if (Array.isArray(part)) return part.map(item => copy(item, depth + 1));
        if (part && typeof part === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(part))) {
            return Object.fromEntries(Object.entries(part).filter(([, item]) => item !== undefined).map(([key, item]) => [key, copy(item, depth + 1)]));
        }
        throw Error('Invalid semantic evidence shape.');
    };
    const result = copy(value);
    if (Buffer.byteLength(JSON.stringify(result)) > 512 * 1024) throw Error('Semantic evidence byte limit exceeded.');
    return result;
}
export function parseTypecheckDiagnostics({ check, log, artifactPaths }) {
    const stop = blockerReason => ({ classification: /network|download|tool|ECONN|EAI_|npm/i.test(blockerReason) ? 'infrastructure' : 'ambiguous', blockerReason, findings: [] });
    if ((check.gateName || check.name) !== 'typecheck' || !/^npx(?:\.cmd)? tsc --noEmit$/.test(check.command || '')
        || ![1, 2].includes(check.exitCode) || check.executionObservation?.normalExit !== true
        || check.timedOut || check.executionObservation?.cancelled || log.stdoutTruncated || log.stderrTruncated
        || check.stdoutTruncated !== false || check.stderrTruncated !== false) return stop('Incomplete normal compiler process observation.');
    const output = `${log.stdout}\n${log.stderr}`;
    if (/\b(?:ECONN\w*|EAI_AGAIN|ENOTFOUND|npm (?:ERR|error)|certificate|download|not found|not recognized|ENOENT)\b/i.test(output)) return stop('Compiler invocation contains network/download/tool failure.');
    const findings = [], paths = new Set(artifactPaths);
    for (const line of output.split('\n')) {
        if (!line.trim()) continue;
        const match = line.match(/^(.+?)\((\d+),(\d+)\): error (TS\d+): (.+)$/);
        if (!match) {
            // Only compiler's indented continuation of an already parsed error.
            if (/^\s+\S/.test(line) && findings.length && !/error TS\d+/.test(line)) {
                findings.at(-1).diagnostic.message += `\n${line.trim()}`; continue;
            }
            return stop('Unaccounted compiler output; explicit revision required.');
        }
        const filePath = safeWorkerPath(match[1]);
        if (!filePath || !paths.has(filePath) || !/\.[cm]?tsx?$/.test(filePath)) return stop('Compiler source is unsafe or absent from submitted artifact.');
        findings.push({ filePath, diagnostic: { code: match[4], line: Number(match[2]), column: Number(match[3]), message: match[5] } });
        if (findings.length > 64) return stop('Compiler diagnostic budget exceeded.');
    }
    return findings.length ? { classification: 'product', findings } : stop('No exact source compiler diagnostics.');
}
// A worker job that failed because Docker hung or was unreachable ran no verification command; it says nothing about the source.
const WORKER_INFRASTRUCTURE_ERROR = /^Docker operation timed out$|failed to connect to the docker API|Cannot connect to the Docker daemon/i;
export function isWorkerInfrastructureError(error) {
    return typeof error === 'string' && WORKER_INFRASTRUCTURE_ERROR.test(error.trim());
}
export function workerInfrastructureMessage(error) {
    return `Worker altyapı hatası nedeniyle doğrulama tamamlanamadı (${bounded(error, 160).text.trim()}). Kaynaklar değiştirilmedi; Devam Ettir veya Yalnız Yeniden Doğrula ile yeniden deneyin.`;
}
export const INFRASTRUCTURE_REVERIFY = 'Son doğrulama altyapı kesintisiyle durdu. Yalnız Yeniden Doğrula ile tekrar deneyin.';

export function summarizeWorkerRejection({ identity, terminalStatus, rawChecks, records, artifactManifest, acceptanceBlockers = [], infrastructureFailure = null }) {
    const findings = [], blockers = [...acceptanceBlockers], infrastructureBlockers = infrastructureFailure ? [infrastructureFailure] : [];
    if (!['failed', 'completed'].includes(terminalStatus)) blockers.push(`Worker terminal status ${terminalStatus}.`);
    const manifest = new Map(artifactManifest.map(file => [file.path, file]));
    const knownInfrastructure = new Set();
    for (const check of rawChecks) {
        if (['passed', 'PASS', 'skipped', 'NOT_APPLICABLE'].includes(check.status)) continue;
        const gate = check.gateName || check.name;
        if (gate === 'clean_install' && check.timedOut === true) {
            infrastructureBlockers.push('clean_install: Bağımlılık kurulumu süre sınırını aştı.');
            knownInfrastructure.add(gate);
        } else if (check.evidence?.classification === 'infrastructure') {
            infrastructureBlockers.push(`${gate}: ${bounded(check.reason, 512).text}`);
            knownInfrastructure.add(gate);
        }
    }
    const infrastructureReported = infrastructureBlockers.length > 0;
    for (const check of rawChecks) {
        if (['passed', 'PASS', 'skipped', 'NOT_APPLICABLE'].includes(check.status)) continue;
        if (knownInfrastructure.has(check.gateName || check.name)) continue;
        // Gates downstream of a blocked infrastructure gate are blocked by it, not by the product.
        if (infrastructureReported && /^blocked$/i.test(check.status)) continue;
        const parsed = parseTypecheckDiagnostics({ check, log: normalizeWorkerCheckLog(check), artifactPaths: [...manifest.keys()] });
        if (parsed.classification === 'infrastructure') { infrastructureBlockers.push(`${check.gateName || check.name}: ${parsed.blockerReason}`); continue; }
        if (parsed.classification !== 'product') { blockers.push(parsed.blockerReason); continue; }
        for (const finding of parsed.findings) findings.push({ ...finding, checkId: check.id,
            sourceSha256: manifest.get(finding.filePath).sha256,
            fingerprint: digest([identity.contractId, identity.contractHash, 'typecheck', finding.filePath, finding.diagnostic.code, finding.diagnostic.message]) });
    }
    if (!findings.length && !infrastructureBlockers.length) blockers.push('No safely routable product findings.');
    for (const record of records || []) {
        if (!['FAIL', 'BLOCKED'].includes(record.status) || record.gateName === 'typecheck' || knownInfrastructure.has(record.gateName)) continue;
        // An infrastructure outage blocks the infrastructure gate itself and every
        // gate that depends on it; those BLOCKED rows are consequences, not findings.
        if (infrastructureBlockers.length && record.status === 'BLOCKED') continue;
        // Derived traceability is blocked by the known failed product gate;
        // missing runtime/other gate evidence is a separate unsafe failure.
        if (record.gateName === 'requirement_traceability' && record.status === 'BLOCKED'
            && record.evidenceJson?.kind === 'derived_gate' && findings.length) continue;
        blockers.push(`Additional unrepairable gate ${record.gateName}: ${record.status}.`);
    }
    if (findings.length > 64 || new Set(findings.map(item => item.filePath)).size > 8) blockers.push('Repair batch budget exceeded.');
    // Infrastructure is recorded as its own class only when nothing else is wrong;
    // any product finding or other blocker keeps the established ambiguous handling.
    const mixed = findings.length > 0 || blockers.length > 0;
    if (mixed) blockers.push(...infrastructureBlockers);
    return { findings, blockers: [...new Set(blockers)], infrastructureBlockers: mixed ? [] : [...new Set(infrastructureBlockers)],
        batchFingerprint: digest(findings.map(item => item.fingerprint).sort()) };
}

// Caller holds the verification-context transaction that rejects the artifact.
export function recordWorkerRejection(context, { identity, terminalStatus, artifact, summary }, database = db) {
    assertVerificationContext(context, database);
    const run = database.prepare('SELECT * FROM verification_runs WHERE id=? AND project_id=? AND contract_id=?').get(identity.runId, context.projectId, context.contractId);
    const stored = database.prepare('SELECT * FROM artifacts WHERE id=? AND project_id=? AND contract_id=?').get(artifact.id, context.projectId, context.contractId);
    if (!run || !stored || stored.sha256 !== identity.inputSha256) throw new Error('Rejection provenance mismatch.');
    const common = { version: 1, producer: 'artifact-verifier', contractHash: context.contractHash,
        contractRevision: context.revision, artifactId: artifact.id, artifactSha256: artifact.sha256,
        runId: identity.runId, jobId: identity.jobId, nonce: identity.nonce, terminalStatus, authenticatedWorker: true };
    const entries = summary.findings.map(finding => ({ ...common, ...finding, kind: 'worker_product_failure', classification: 'product', gateName: 'typecheck' }));
    if (summary.blockers.length) entries.push({ ...common, kind: 'worker_verification_blocker', classification: 'ambiguous',
        reason: summary.blockers.join('; '), fingerprint: digest(summary.blockers) });
    else if (summary.infrastructureBlockers?.length) entries.push({ ...common, kind: 'worker_verification_blocker', classification: 'infrastructure',
        reason: summary.infrastructureBlockers.join('; '), fingerprint: digest(['infrastructure', ...summary.infrastructureBlockers]) });
    for (const detail of entries) {
        if (detail.checkId && !database.prepare('SELECT id FROM verification_checks WHERE id=? AND run_id=? AND contract_id=?').get(detail.checkId, identity.runId, context.contractId)) throw new Error('Rejection check provenance mismatch.');
        const id = `repair-worker-${digest([context.projectId, context.contractId, identity.runId, detail.fingerprint, detail.diagnostic?.line, detail.diagnostic?.column])}`;
        database.prepare(`INSERT INTO repair_issues (id,project_id,contract_id,run_id,fingerprint,severity,status,detail_json,attempt_id,lease_owner,origin)
            VALUES (?,?,?,?,?,'high','open',?,?,?,'worker_rejection') ON CONFLICT(id) DO NOTHING`).run(id, context.projectId, context.contractId,
            identity.runId, detail.fingerprint, JSON.stringify(detail), context.attemptId ?? null, context.leaseOwner ?? null);
    }
}
export function recordVerificationBlocker(context, { expectedIdentity, reason, errorCode }, database = db) {
    assertVerificationContext(context, database);
    const fingerprint = digest([context.contractId, context.contractHash, String(reason)]);
    const runId = ['WORKER_JOB_DEADLINE', 'WORKER_REQUEST_TIMEOUT'].includes(errorCode) && expectedIdentity?.runId
        ? database.prepare('SELECT id FROM verification_runs WHERE id=? AND project_id=? AND contract_id=?')
            .get(expectedIdentity.runId, context.projectId, context.contractId)?.id ?? null : null;
    const detail = { version: 1, kind: 'verification_controller_blocker', authenticatedWorker: false,
        contractHash: context.contractHash, expectedIdentity, reason: bounded(reason, 2048).text,
        ...(runId ? { classification: 'infrastructure', errorCode } : {}) };
    const id = `repair-worker-${runId ? digest([fingerprint, runId]) : fingerprint}`;
    database.prepare(`INSERT INTO repair_issues (id,project_id,contract_id,run_id,fingerprint,severity,status,detail_json,attempt_id,lease_owner,origin)
        VALUES (?,?,?,?,?,'high','open',?,?,?,'verification_blocker') ON CONFLICT(id) DO NOTHING`).run(id, context.projectId,
        context.contractId, runId, fingerprint, JSON.stringify(detail), context.attemptId ?? null, context.leaseOwner ?? null);
}
export function loadOpenWorkerRepairBatch({ projectId, contractId, contractHash }, database = db) {
    const issues = [], infrastructureIssues = [];
    for (const row of database.prepare("SELECT * FROM repair_issues WHERE project_id=? AND contract_id=? AND status='open' ORDER BY created_at,id").all(projectId, contractId)) {
        let detail; try { detail = JSON.parse(row.detail_json); } catch {}
        if (!['worker_product_failure', 'worker_verification_blocker', 'verification_controller_blocker'].includes(detail?.kind)) {
            const workerOrigin = row.id.startsWith('repair-worker-') || (row.run_id && database.prepare(
                'SELECT id FROM verification_runs WHERE id=? AND project_id=? AND contract_id=?').get(row.run_id, projectId, contractId));
            if (workerOrigin) issues.push({ ...row, detail: { kind: 'worker_verification_blocker', reason: 'Malformed or unsupported worker repair provenance.' } });
            continue;
        }
        let valid = detail.version === 1 && detail.contractHash === contractHash;
        if (detail.authenticatedWorker === true) {
            const artifact = database.prepare('SELECT * FROM artifacts WHERE id=? AND project_id=? AND contract_id=?').get(detail.artifactId, projectId, contractId);
            const run = database.prepare('SELECT * FROM verification_runs WHERE id=? AND project_id=? AND contract_id=?').get(row.run_id, projectId, contractId);
            valid &&= Boolean(artifact && run?.status === 'failed' && artifact.sha256 === detail.artifactSha256 && artifact.verification_run_id === row.run_id);
            if (detail.kind === 'worker_product_failure') valid &&= Boolean(database.prepare("SELECT id FROM verification_checks WHERE id=? AND contract_id=? AND run_id=? AND status='FAIL'").get(detail.checkId, contractId, row.run_id));
        } else {
            valid &&= detail.kind === 'verification_controller_blocker' && row.origin === 'verification_blocker';
            if (detail.classification === 'infrastructure') valid &&= Boolean(row.run_id && row.run_id === detail.expectedIdentity?.runId
                && ['WORKER_JOB_DEADLINE', 'WORKER_REQUEST_TIMEOUT'].includes(detail.errorCode));
        }
        const entry = { ...row, detail: valid ? detail : { kind: 'worker_verification_blocker', reason: 'Malformed worker repair provenance.' } };
        // Validated infrastructure outages never need a Manager revision or a source repair.
        (valid && detail.classification === 'infrastructure' ? infrastructureIssues : issues).push(entry);
    }
    return { issues, infrastructureIssues, batchFingerprint: digest([...new Set(issues.map(row => row.fingerprint))].sort()) };
}

export function latestRunInfrastructureIssue(context, database = db) {
    const { projectId, contractId } = context;
    const run = database.prepare('SELECT id,status FROM verification_runs WHERE project_id=? AND contract_id=? ORDER BY started_at DESC,rowid DESC LIMIT 1').get(projectId, contractId);
    if (run?.status !== 'failed') return null;
    const batch = loadOpenWorkerRepairBatch(context, database);
    if (batch.issues.some(issue => (issue.run_id ?? issue.detail.expectedIdentity?.runId) === run.id)) return null;
    return batch.infrastructureIssues.find(issue => issue.run_id === run.id) ?? null;
}
