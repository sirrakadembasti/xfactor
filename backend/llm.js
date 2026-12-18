import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { logError, logWarning, writeStructuredLog } from './observability.js';
import { initNetworkResolver } from './networkResolver.js';
import { createLLMProfileStore } from './llm-auth/llm.js';
import { providerFetch } from './llm-auth/providerTransport.js';

const backendDir = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(backendDir, '.env') });
dotenv.config();
initNetworkResolver();

function sleepAbortable(ms, signal) {
    if (!signal) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    if (signal.aborted) {
        return Promise.reject(new Error(`LLM sleep aborted: ${signal.reason || 'ABORTED'}`));
    }
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            signal.removeEventListener('abort', onAbort);
            resolve();
        }, ms);
        const onAbort = () => {
            clearTimeout(timer);
            signal.removeEventListener('abort', onAbort);
            reject(new Error(`LLM sleep aborted: ${signal.reason || 'ABORTED'}`));
        };
        signal.addEventListener('abort', onAbort, { once: true });
    });
}

async function fetchWithRetry(url, options, { retries = 3, signal = null } = {}) {
    let lastError;
    for (let i = 0; i < retries; i++) {
        if (signal?.aborted) {
            throw new Error(`LLM fetch aborted: ${signal.reason || 'ABORTED'}`);
        }
        try {
            const res = await providerFetch(url, { ...options, signal });
            if (res.status === 429 || res.status >= 500) {
                if (i < retries - 1 && !signal?.aborted) {
                    const backoffMs = 1000 * (i + 1);
                    logWarning('llm.fetch_retry_status', null, { status: res.status, attempt: i + 1, backoffMs });
                    await sleepAbortable(backoffMs, signal);
                    continue;
                }
            }
            return res;
        } catch (err) {
            lastError = err;
            if (signal?.aborted || err.name === 'AbortError' || err.name === 'TimeoutError') {
                throw err;
            }
            logWarning('llm.fetch_retry_failed', err, { attempt: i + 1, totalAttempts: retries });
            if (i < retries - 1 && !signal?.aborted) {
                await sleepAbortable(1000 * (i + 1), signal);
            }
        }
    }
    throw new Error(`Fetch ${retries} denemeden sonra başarısız oldu.`, { cause: lastError });
}

function boundedPositiveInteger(value, name, maximum) {
    const number = Number(value);
    if (!Number.isInteger(number) || number <= 0 || number > maximum) {
        throw new RangeError(`Invalid ${name}: must be a positive integer <= ${maximum}.`);
    }
    return number;
}

function providerHttpError(provider, status) {
    const error = new Error(`${provider.toUpperCase()} API Hatası: ${status}`);
    error.upstreamStatus = status;
    return error;
}

function createAbortError(signal) {
    const abortError = new Error(`LLM call aborted: ${signal?.reason || 'ABORTED'}`);
    abortError.name = 'AbortError';
    return abortError;
}

export function raceWithAbort(operationPromise, signal) {
    if (!signal) return Promise.resolve(operationPromise);
    if (signal.aborted) return Promise.reject(createAbortError(signal));

    let onAbort;
    const abortPromise = new Promise((_, reject) => {
        onAbort = () => reject(createAbortError(signal));
        signal.addEventListener('abort', onAbort, { once: true });
    });
    return Promise.race([operationPromise, abortPromise]).finally(() => {
        signal.removeEventListener('abort', onAbort);
    });
}

/**
 * MiniMax thinks by default and spends thinking tokens from max_tokens. MiniMax-M3.1-Flash cannot
 * disable thinking (thinking.type "disabled" and reasoning_effort "none" return 400) and defaults
 * reasoning_effort to "max"; other MiniMax models accept thinking.type "disabled".
 * Like MiMo, a Manager call on profile "auto" asks for the least thinking the model allows, so a
 * large structured answer is not starved by reasoning. A caller that already asks Gemini for low
 * thinking (the bounded repair Coder) gets the same reduction here. "enabled" keeps the default.
 */
export function minimaxReasoningControl(model, thinkingMode = 'auto', purpose, requestedLevel) {
    const reduce = thinkingMode === 'disabled'
        || (thinkingMode === 'auto' && (purpose === 'manager' || requestedLevel === 'low'));
    if (!reduce) return {};
    return /^MiniMax-M3\.1-Flash(?:$|[-.])/i.test(String(model || ''))
        ? { reasoning_effort: 'low' }
        : { thinking: { type: 'disabled' } };
}

export function getCurrentLLMProvider() {
    return createLLMProfileStore().getActive()?.provider || process.env.AI_PROVIDER || 'google';
}

function mockAgentRole(messages) {
    const systemText = String(messages.find(message => message.role === 'system')?.content || '');
    // Shared policy mentions every role. Only its explicit specialization header
    // identifies this invocation; user task/source content cannot select a role.
    const markers = [...systemText.matchAll(/^ROL TALİMATI \(([^;\r\n]+); tam metin\):\r?$/gm)];
    if (markers.length) {
        const role = markers.length === 1 ? markers[0][1] : null;
        return ['manager', 'director', 'teamleader', 'coder', 'reviewer', 'tester'].includes(role) ? role : null;
    }
    // Compatibility with older, uncomposed trusted system prompts.
    if (/\breviewer\b/i.test(systemText)) return 'reviewer';
    if (/\bcoder\b/i.test(systemText)) return 'coder';
    return null;
}

export async function generateLLMResponse(messages, options = {}) {
    if (options.provider === undefined && options.apiKey === undefined && options.useManagedProfile !== false) {
        const activeProfile = createLLMProfileStore().getActive();
        if (activeProfile) options = { ...activeProfile, ...options };
    }

    const allowMockFallback = options.allowMockFallback === true || process.env.ALLOW_MOCK_FALLBACK === 'true';
    const provider = (options.provider || process.env.AI_PROVIDER || 'google').toLowerCase().trim();
    
    // Model belirleme (Sağlayıcıya özel model veya genel AI_MODEL)
    let aiModel = options.model?.trim() || process.env[`${provider.toUpperCase()}_MODEL`]?.trim() || process.env.AI_MODEL?.trim() || 'gemini-3.6-flash';
    
    let apiKey = options.apiKey !== undefined ? options.apiKey?.trim() : '';
    let baseURL = options.baseURL?.trim() || '';
    // Profile validation sets the user-facing lower bounds; direct calls may use short test deadlines.
    const timeoutMs = boundedPositiveInteger(options.timeoutMs ?? process.env.LLM_TIMEOUT_MS ?? 60000, 'timeoutMs', 300000);
    const maxOutputTokens = boundedPositiveInteger(options.maxOutputTokens ?? 8192, 'maxOutputTokens', 32768);
    const maxTransportAttempts = boundedPositiveInteger(options.maxTransportAttempts ?? 3, 'maxTransportAttempts', 3);
    const transportOptions = { retries: maxTransportAttempts };
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const combineSignals = options.signalCombiner || (signals => AbortSignal.any(signals));
    const mergedSignal = options.signal ? combineSignals([options.signal, timeoutSignal]) : timeoutSignal;

    if (mergedSignal.aborted) {
        const preflightErr = new Error(`LLM call aborted: ${mergedSignal.reason || 'ABORTED'}`);
        preflightErr.name = 'AbortError';
        throw preflightErr;
    }

    if (options.apiKey === undefined) {
        if (provider === 'google') {
            apiKey = process.env.GOOGLE_API_KEY?.trim() || '';
        }
        else if (provider === 'openai') {
            apiKey = process.env.OPENAI_API_KEY?.trim() || '';
            baseURL = process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1/chat/completions";
            if (!aiModel) aiModel = 'gpt-5.6-sol';
        }
        else if (provider === 'openrouter') {
            apiKey = process.env.OPENROUTER_API_KEY?.trim() || '';
            baseURL = process.env.OPENROUTER_BASE_URL?.trim() || "https://openrouter.ai/api/v1/chat/completions";
            if (!aiModel) aiModel = 'google/gemini-3.6-flash';
        }
        else if (provider === 'deepseek') {
            apiKey = process.env.DEEPSEEK_API_KEY?.trim() || '';
            baseURL = process.env.DEEPSEEK_BASE_URL?.trim() || "https://api.deepseek.com/chat/completions";
            if (!aiModel) aiModel = 'deepseek-chat';
        }
        else if (provider === 'qwen') {
            apiKey = process.env.QWEN_API_KEY?.trim() || '';
            baseURL = process.env.QWEN_BASE_URL?.trim() || "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions";
            if (!aiModel) aiModel = 'qwen3-max';
        }
        else if (provider === 'minimax') {
            apiKey = process.env.MINIMAX_API_KEY?.trim() || '';
            baseURL = process.env.MINIMAX_BASE_URL?.trim() || "https://api.minimax.io/v1/chat/completions";
            if (!aiModel) aiModel = 'abab7-chat';
        }
        else if (provider === 'kimi') {
            apiKey = process.env.KIMI_API_KEY?.trim() || '';
            baseURL = process.env.KIMI_BASE_URL?.trim() || "https://api.moonshot.ai/v1/chat/completions";
            if (!aiModel) aiModel = 'moonshot-v1-32k';
        }
        else if (provider === 'xiaomi_mimo') {
            apiKey = process.env.XIAOMI_MIMO_API_KEY?.trim() || '';
            baseURL = process.env.XIAOMI_MIMO_BASE_URL?.trim() || 'https://token-plan-sgp.xiaomimimo.com/v1';
        }
    }

    if (!baseURL && process.env.AI_BASE_URL?.trim()) {
        baseURL = process.env.AI_BASE_URL.trim();
    }

    // API Key Kontrolü: güvenli fail-closed davranışı; yalnızca açıkça allowMockFallback=true ise mock döner.
    if (!apiKey || apiKey === 'your_gemini_api_key_here' || apiKey.startsWith('your_')) {
        if (allowMockFallback) {
            const role = mockAgentRole(messages);
            if (role === 'reviewer') {
                return JSON.stringify({
                    approved: true,
                    summary: "Simüle Edilen LLM Yanıtı: Reviewer onayladı.",
                    feedback: "Kod inceleme onaylandı.",
                    issues: []
                });
            }
            if (role === 'coder') {
                const taskText = messages.filter(message => message.role === 'user').map(message => String(message.content || '')).join('\n');
                const targetFilesMatch = taskText.match(/Hedef Dosyalar:\s*(\[[^\]]*\])/);
                let targetFiles = ['src/valid.js'];
                if (targetFilesMatch) {
                    try { targetFiles = JSON.parse(targetFilesMatch[1]); } catch {}
                }
                return JSON.stringify({
                    summary: "Simüle Edilen LLM Yanıtı: Coder çıktısı.",
                    files: targetFiles.map(tf => ({ path: tf, content: '// Simüle Edilen LLM Yanıtı: Kod içeriği' }))
                });
            }
            return "(Simüle Edilen LLM Yanıtı: Geçerli bir API_KEY bulunamadığı için simülasyon olarak kod üretilmiştir. console.log('Hello Boss!');)";
        }
        throw new Error(`Missing or invalid ${provider.toUpperCase()} API key. Set the provider secret in the environment or enable ALLOW_MOCK_FALLBACK=true for explicit local testing only.`);
    }

    // =========================================================================
    // 1. GOOGLE GEMINI PROVIDER (Resmi SDK ve Yerel REST API Çağrısı)
    // =========================================================================
    if (provider === 'google') {
        const generationConfig = { maxOutputTokens,
            ...(/^gemini-[34](?:\.|-)/.test(aiModel) && options.googleThinkingLevel === 'low' && options.thinking !== 'enabled'
                ? { thinkingConfig: { thinkingLevel: 'low' } } : {}) };
        // Önce Resmi SDK'yı dene
        // Agent tasks already own a bounded retry loop. Use the native REST
        // path directly when its budget is explicit: SDK fallback would add
        // requests below that boundary and can leave an ignored SDK call live.
        if (!baseURL && options.maxTransportAttempts === undefined) {
        try {
            const genAI = new GoogleGenerativeAI(apiKey);
            
            const systemMsg = messages.find(m => m.role === 'system');
            const systemInstruction = systemMsg ? systemMsg.content : undefined;

            const model = genAI.getGenerativeModel({
                model: aiModel,
                systemInstruction: systemInstruction,
                generationConfig
            });

            let contents = messages
                .filter(m => m.role !== 'system')
                .map(m => ({
                    role: m.role === 'assistant' ? 'model' : 'user',
                    parts: [{ text: (m.content || '').trim() || 'Lütfen göreve devam ediniz.' }]
                }));

            if (contents.length === 0) {
                const sys = messages.find(m => m.role === 'system');
                contents = [{
                    role: 'user',
                    parts: [{ text: sys?.content || 'Lütfen görevi tamamlayınız.' }]
                }];
            }
            // Pass signal or race with mergedSignal for SDK
            const generatePromise = model.generateContent({ contents });
            const result = await raceWithAbort(generatePromise, mergedSignal);
            const candidate = result.response.candidates?.[0];
            if (candidate?.finishReason === 'MAX_TOKENS') {
                writeStructuredLog('warn', 'llm.response_truncated', { provider: 'google', transport: 'sdk', tokenLimit: maxOutputTokens });
                if (options.allowTruncated !== true) throw Object.assign(new Error('Model yanıtı token sınırında kesildi.'), { code: 'LLM_TRUNCATED' });
            }
            const responseText = result.response.text();
            if (responseText) {
                options.onUsage?.(result.response.usageMetadata ?? null);
                return responseText;
            }
        } catch (sdkError) {
            if (sdkError.code === 'LLM_TRUNCATED' || mergedSignal?.aborted || sdkError.name === 'AbortError' || sdkError.name === 'TimeoutError') {
                throw sdkError;
            }
            logWarning('llm.google_sdk_failed', sdkError, { fallback: 'rest' });
        }
        }
        // SDK Başarısız olursa Doğrudan Google Native REST API Fallback
        try {
            const nativeBase = (baseURL || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
            const nativeUrl = `${nativeBase}/models/${encodeURIComponent(aiModel)}:generateContent`;
            
            const systemMsg = messages.find(m => m.role === 'system');
            let contents = messages
                .filter(m => m.role !== 'system')
                .map(m => ({
                    role: m.role === 'assistant' ? 'model' : 'user',
                    parts: [{ text: (m.content || '').trim() || 'Lütfen göreve devam ediniz.' }]
                }));

            if (contents.length === 0) {
                contents = [{ role: 'user', parts: [{ text: systemMsg?.content || 'Lütfen görevi tamamlayınız.' }] }];
            }

            const requestPayload = { contents, generationConfig };
            if (systemMsg) {
                requestPayload.systemInstruction = { parts: [{ text: systemMsg.content }] };
            }

            const restOptions = {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
                body: JSON.stringify(requestPayload)
            };
            const response = await fetchWithRetry(nativeUrl, restOptions, { ...transportOptions, signal: mergedSignal });
            if (!response.ok) {
                throw providerHttpError(provider, response.status);
            }
            const data = await response.json();
            const candidate = data.candidates?.[0];
            if (candidate?.finishReason === 'MAX_TOKENS') {
                writeStructuredLog('warn', 'llm.response_truncated', { provider: 'google', transport: 'rest' });
                if (options.allowTruncated !== true) throw Object.assign(new Error('Model yanıtı token sınırında kesildi.'), { code: 'LLM_TRUNCATED' });
            }
            const textPart = candidate?.content?.parts?.[0]?.text;
            if (textPart) {
                options.onUsage?.(data.usageMetadata ?? null);
                return textPart;
            }
            throw Object.assign(new Error('GOOGLE API boş içerik döndürdü.'), { code: 'LLM_EMPTY_RESPONSE' });
        } catch (restError) {
            if (mergedSignal?.aborted || restError.name === 'AbortError' || restError.name === 'TimeoutError') {
                throw restError;
            }
            logError('llm.google_rest_failed', restError);
            if (allowMockFallback) {
                return '(Sistem Mesajı: Yapay zekâ sunucusuna erişilemedi. Ancak mimari planınız onaylandı, varsayılan şablonla üretime geçebilirsiniz.)';
            }
            throw restError;
        }
    }

    if (provider === 'anthropic') {
        const system = messages.filter(item => item.role === 'system').map(item => item.content).join('\n');
        const conversation = messages.filter(item => item.role !== 'system').map(item => ({
            role: item.role === 'assistant' ? 'assistant' : 'user', content: String(item.content || '')
        }));
        const endpoint = `${(baseURL || 'https://api.anthropic.com/v1').replace(/\/+$/, '').replace(/\/messages$/, '')}/messages`;
        const response = await fetchWithRetry(endpoint, {
            method: 'POST',
            headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
            body: JSON.stringify({ model: aiModel, max_tokens: maxOutputTokens, ...(system ? { system } : {}), messages: conversation.length ? conversation : [{ role: 'user', content: system || 'Devam et.' }] })
        }, { ...transportOptions, signal: mergedSignal });
        if (!response.ok) throw providerHttpError(provider, response.status);
        const body = await response.json();
        if (body.stop_reason === 'max_tokens' && options.allowTruncated !== true) throw Object.assign(new Error('Model yanıtı token sınırında kesildi.'), { code: 'LLM_TRUNCATED' });
        const content = body.content?.filter(item => item.type === 'text').map(item => item.text).join('\n');
        if (!content) throw new Error('ANTHROPIC API boş içerik döndürdü.');
        options.onUsage?.(body.usage ?? null);
        return content;
    }

    // =========================================================================
    // 2. OPENAI UYUMLU REST API ÇAĞRISI (OpenAI, OpenRouter, DeepSeek, Qwen vb.)
    // =========================================================================
    if (baseURL && !baseURL.endsWith('/chat/completions')) {
        baseURL = baseURL.replace(/\/+$/, '') + '/chat/completions';
    }

    const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`
    };

    const tokenLimit = ['openai', 'xiaomi_mimo'].includes(provider)
        ? { max_completion_tokens: maxOutputTokens } : { max_tokens: maxOutputTokens };
    const thinkingMode = options.thinking ?? 'auto';
    const mimoThinking = provider === 'xiaomi_mimo'
        ? (thinkingMode === 'auto' ? (options.purpose === 'manager' ? 'disabled' : null) : thinkingMode)
        : null;
    const openRouterLowReasoning = provider === 'openrouter' && /^z-ai\/glm-5\.3(?::free)?$/i.test(aiModel)
        && thinkingMode === 'auto' && options.googleThinkingLevel === 'low';
    const requestBody = JSON.stringify({ model: aiModel, messages: messages, ...tokenLimit,
        ...(['enabled', 'disabled'].includes(mimoThinking) ? { thinking: { type: mimoThinking } } : {}),
        ...(openRouterLowReasoning ? { reasoning: { effort: 'low' } } : {}),
        ...(provider === 'minimax' ? minimaxReasoningControl(aiModel, thinkingMode, options.purpose, options.googleThinkingLevel) : {}) });

    let response;
    try {
        response = await fetchWithRetry(baseURL, {
            method: 'POST',
            headers: headers,
            body: requestBody
        }, { ...transportOptions, signal: mergedSignal });
    } catch (err) {
        if (mergedSignal?.aborted || err.name === 'AbortError' || err.name === 'TimeoutError') {
            throw err;
        }
        if (allowMockFallback) {
            logWarning('llm.mock_fallback_used', err, { provider });
            return '(Sistem Mesajı: Yapay zekâ sunucusuna erişilemedi. Ancak mimari planınız onaylandı, varsayılan şablonla üretime geçebilirsiniz.)';
        }
        throw new Error('Yapay zeka sunucusuna bağlanılamadı. Ağ/DNS Hatası. Lütfen İnternet/VPN/Proxy bağlantınızı kontrol edin.', { cause: err });
    }

    if (!response.ok) {
        throw providerHttpError(provider, response.status);
    }

    const data = await response.json();
    
    if (Array.isArray(data) && data[0]?.error) {
        throw new Error(`${provider.toUpperCase()} API Hatası: ${data[0].error.message || JSON.stringify(data[0].error)}`);
    }
    if (data.error) {
        throw new Error(`${provider.toUpperCase()} API Hatası: ${data.error.message || JSON.stringify(data.error)}`);
    }

    const choice = data.choices?.[0];
    if (choice?.finish_reason === 'length') {
        writeStructuredLog('warn', 'llm.response_truncated', { provider });
        if (options.allowTruncated !== true) throw Object.assign(new Error('Model yanıtı token sınırında kesildi.'), { code: 'LLM_TRUNCATED' });
    }

    const content = choice?.message?.content;
    if (!content) {
        throw new Error(`${provider.toUpperCase()} API boş içerik döndürdü.`);
    }
    options.onUsage?.(data.usage ?? null);
    return content;
}
