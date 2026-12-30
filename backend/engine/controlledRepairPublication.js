import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { getProjectDir } from '../projectPaths.js';
import { ARTIFACT_LIMITS } from '../artifactLimits.js';
import { ARTIFACT_IGNORED_DIRS } from '../artifactInventory.js';
import { digest, safeWorkerPath } from '../verification/workerFailures.js';
import { logWarning } from '../observability.js';
import { isProtectedOrchestrationPath, writeSourceFile } from './codeGenerator.js';

const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const HASH = /^[a-f0-9]{64}$/;
const backupName = id => `.xfactor-generated-${id}.tmp`;
const fail = message => Object.assign(new Error(message), { code: 'CONTROLLED_REPAIR_PUBLICATION_PENDING', status: 409 });

export async function prepareRepairPublication({ projectDir, changes, originals, sourceFence }) {
    const files = new Map(originals.map(file => [file.path, file.content]));
    const body = JSON.stringify(changes.map(file => ({
        path: file.path,
        original: files.has(file.path) ? Buffer.from(files.get(file.path)).toString('base64') : null
    })));
    const id = randomUUID();
    await writeSourceFile(projectDir, path.join(projectDir, backupName(id)), body, { flag: 'wx' }, sourceFence);
    return { id, sha256: digest(body) };
}

export function discardRepairPublication(projectDir, publication) {
    if (!UUID.test(publication.id)) return;
    try {
        fs.unlinkSync(path.join(projectDir, backupName(publication.id)));
    } catch (error) {
        if (error.code !== 'ENOENT') logWarning('workflow.repair_publication_cleanup_failed', error, { publicationId: publication.id });
    }
}

function readRegularFile(filename, limit) {
    let stat;
    try { stat = fs.lstatSync(filename); }
    catch (error) { if (error.code === 'ENOENT') return null; throw error; }
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > limit) throw fail('Onarım geri dönüş dosyası geçersiz.');
    const bytes = fs.readFileSync(filename);
    if (bytes.length !== stat.size) throw fail('Onarım geri dönüş dosyası okunurken değişti.');
    return { bytes, mode: stat.mode & 0o777, sha256: digest(bytes) };
}

function assertRealAncestors(filename) {
    let cursor = path.dirname(filename);
    for (;;) {
        try {
            const stat = fs.lstatSync(cursor);
            if (!stat.isDirectory() || stat.isSymbolicLink()) throw fail('Onarım geri dönüş yolu güvenli değil.');
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
        const parent = path.dirname(cursor);
        if (parent === cursor) return;
        cursor = parent;
    }
}

function restorePreparedSources(projectDir, ledger) {
    const publication = ledger.pendingPublication;
    if (!UUID.test(publication.id) || !HASH.test(publication.sha256)) throw fail('Onarım geri dönüş kaydı geçersiz.');
    const filename = path.join(projectDir, backupName(publication.id));
    assertRealAncestors(filename);
    const backup = readRegularFile(filename, ARTIFACT_LIMITS.maxExtractedBytes * 2);
    if (backup?.sha256 !== publication.sha256) throw fail('Onarım geri dönüş görüntüsü eksik veya değişmiş.');
    const entries = JSON.parse(backup.bytes.toString('utf8'));
    const attempts = ledger.attempts.filter(attempt => attempt.phase === 'proposed' && !attempt.unchanged);
    const targets = new Map(ledger.proposal.targets.map(target => [target.path, target]));
    if (!Array.isArray(entries) || attempts.length !== entries.length || new Set(entries.map(entry => entry.path)).size !== entries.length) {
        throw fail('Onarım geri dönüş kapsamı değişmiş.');
    }
    const writes = entries.flatMap(entry => {
        const target = targets.get(entry.path);
        const attempt = attempts.find(item => item.target === entry.path && item.planHash === ledger.proposal.planHash);
        if (!target || !attempt || attempt.sourceSha256 !== target.sourceSha256 || !HASH.test(attempt.proposedOutputSha256)
            || safeWorkerPath(entry.path) !== entry.path || isProtectedOrchestrationPath(entry.path)
            || entry.path.split('/').some(part => ARTIFACT_IGNORED_DIRS.has(part))) throw fail('Onarım geri dönüş hedefi doğrulanamadı.');
        if (entry.original !== null && typeof entry.original !== 'string') throw fail('Onarım geri dönüş içeriği geçersiz.');
        const original = entry.original === null ? null : Buffer.from(entry.original, 'base64');
        if ((original === null ? null : digest(original)) !== target.sourceSha256) throw fail('Onarımın başlangıç özeti eşleşmedi.');
        const destination = path.join(projectDir, entry.path);
        assertRealAncestors(destination);
        const current = readRegularFile(destination, ARTIFACT_LIMITS.maxFileBytes);
        if ((current?.sha256 ?? null) === target.sourceSha256) return [];
        if (current?.sha256 !== attempt.proposedOutputSha256) throw fail(`Onarım hedefi dışarıdan değişmiş: ${entry.path}`);
        return [{ destination, original, current }];
    });
    for (const { destination, original, current } of writes) {
        assertRealAncestors(destination);
        if (readRegularFile(destination, ARTIFACT_LIMITS.maxFileBytes)?.sha256 !== current.sha256) throw fail('Onarım hedefi geri dönüş sırasında değişti.');
        const temporary = path.join(path.dirname(destination), backupName(randomUUID()));
        if (original === null) {
            fs.renameSync(destination, temporary);
        } else {
            fs.writeFileSync(temporary, original, { flag: 'wx', mode: current.mode });
            fs.renameSync(temporary, destination);
        }
    }
}

export function recoverRepairPublication(database, projectId) {
    const projectDir = getProjectDir(projectId);
    let publication = null;
    database.exec('BEGIN IMMEDIATE;');
    try {
        const project = database.prepare(`
            SELECT workflow_state FROM projects WHERE id = ? AND status NOT IN ('completed', 'deleting')
              AND NOT EXISTS (SELECT 1 FROM workflow_attempts WHERE project_id = projects.id AND status = 'running')
        `).get(projectId);
        const workflow = JSON.parse(project?.workflow_state || '{}');
        const ledger = workflow.controlledRepair;
        if (ledger?.pendingPublication) {
            const attempt = database.prepare("SELECT 1 FROM workflow_attempts WHERE id = ? AND project_id = ? AND status NOT IN ('running','completed')")
                .get(ledger.authorizedAttemptId, projectId);
            const contract = database.prepare("SELECT id, contract_hash, revision FROM project_contracts WHERE project_id = ? AND status = 'approved' ORDER BY revision DESC LIMIT 1")
                .get(projectId);
            if (!attempt || ledger.phase !== 'repairing' || ledger.proposal?.contractId !== contract?.id
                || ledger.proposal?.contractHash !== contract?.contract_hash || ledger.proposal?.contractRevision !== contract?.revision) {
                throw fail('Onarım geri dönüşünün sözleşme veya girişim bağı değişmiş.');
            }
            restorePreparedSources(projectDir, ledger);
            publication = ledger.pendingPublication;
            delete ledger.pendingPublication;
            database.prepare('UPDATE projects SET workflow_state = ?, revision = revision + 1 WHERE id = ?')
                .run(JSON.stringify(workflow), projectId);
            database.prepare("INSERT INTO chat_history (project_id, role, text_content) VALUES (?, 'model', ?)")
                .run(projectId, 'Kesilen sınırlı onarımın kaynak değişiklikleri geri alındı.');
        }
        database.exec('COMMIT;');
    } catch (error) {
        try { database.exec('ROLLBACK;'); } catch {}
        throw error;
    }
    if (publication) discardRepairPublication(projectDir, publication);
    return publication !== null;
}

export function recoverRepairPublications(database) {
    const pending = database.prepare(`
        SELECT id FROM projects WHERE json_valid(workflow_state)
          AND json_type(workflow_state, '$.controlledRepair.pendingPublication') = 'object'
          AND NOT EXISTS (SELECT 1 FROM workflow_attempts WHERE project_id = projects.id AND status = 'running')
    `).all();
    for (const { id } of pending) {
        try { recoverRepairPublication(database, id); }
        catch (error) { logWarning('workflow.repair_publication_recovery_failed', error, { projectId: id }); }
    }
}
