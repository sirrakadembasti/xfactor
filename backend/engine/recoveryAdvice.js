import { classifyLLMError } from '../../llm-yonetimi/src/runtime.js';

// Only the LLM task boundary knows that the provider, not the product, failed; the mark survives wrapping through cause.
const modelFailures = new WeakMap();
export function markModelFailure(error) {
    if (error && typeof error === 'object') modelFailures.set(error, classifyLLMError(error));
}

export function modelFailureMessage(error) {
    for (let current = error, depth = 0; current && depth < 5; current = current.cause, depth++) {
        const failure = modelFailures.get(current);
        if (failure) return `Model hatası (${failure.code}): ${failure.error}`;
    }
    return null;
}

export function isModelFailure(error) {
    return /^Model hatası \(LLM_[A-Z_]+\):/.test(String(error || ''));
}

// A worker revision veto cannot be resolved by replaying the same contract.
export function requiresManagerRevision(error) {
    return /Worker repair requires Manager revision:/i.test(String(error || ''));
}

export function workflowRecoveryAdvice(error) {
    if (isModelFailure(error)) return 'LLM Yönetimi ekranında modeli kontrol edin, ardından aynı işlemi yeniden deneyin. Bu hata plan revizyonu gerektirmez.';
    return requiresManagerRevision(error)
        ? 'Aynı planı yeniden sürdürmek açık onarım engelini gidermez. Mevcut çalışmayı korumak için önce Manager ile kontrol sonuçlarını değerlendirin. Yalnız Yeniden Doğrula kaynakları değiştirmeden yeni kontrol yapar; hataları onarmaz. Yeni bir plan revizyonunu onaylamak kaynakların yeniden üretilmesine yol açabilir; onaydan önce yapılacak değişiklikleri değerlendirin.'
        : 'Manager ile hata kaydını değerlendirebilir veya Devam Et (Resume) ile kayıtlı görevlerden sürdürebilirsiniz.';
}
