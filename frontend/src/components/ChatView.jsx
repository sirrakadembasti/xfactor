import { useEffect, useRef, useState } from 'react';
import { Play, Pause, Send, Clock, Sparkles, Loader2, User, Copy, Check, CornerDownLeft } from 'lucide-react';
import { canResumeProject, isModelFailure, requiresManagerRevision } from '../utils/canResumeProject';

export default function ChatView({
  projectState,
  chatInput,
  setChatInput,
  handleSendMessage,
  handleApprove,
  handleRejectDraft,
  handleResume,
  handleReverify,
  handlePrepareRepair,
  handleStartRepair,
  handleReviewRepair,
  setViewMode,
  isThinking = false
}) {
  const scrollContainerRef = useRef(null);
  const [copiedIndex, setCopiedIndex] = useState(null);

  const chatHistory = projectState?.chatHistory || [];
  const historyLength = chatHistory.length;
  const lastMessageText = chatHistory[historyLength - 1]?.parts?.[0]?.text;
  const scopeIssues = projectState?.planScopeReview?.issues || [];
  const scopeBlocked = projectState?.planScopeReview?.valid === false;
  const pendingDraft = projectState?.pendingContract || null;
  const repairProposal = projectState?.workflow?.controlledRepair?.proposal;
  const repairStale = projectState?.workflow?.controlledRepair?.stale === true;

  const canPrepareRepair = projectState?.repairPreparation?.available && handlePrepareRepair;
  const repairUnavailableReason = projectState?.repairPreparation?.reason;
  const canReviewRepair = projectState?.repairSemanticReview?.available
    && projectState?.workflow?.controlledRepair?.phase === 'patched' && handleReviewRepair;
  const canReverify = projectState?.reverification?.available && handleReverify;

  useEffect(() => {
    const messages = scrollContainerRef.current;
    if (messages) messages.scrollTop = messages.scrollHeight;
  }, [projectState?.id, historyLength, lastMessageText, isThinking]);

  const handleCopy = (text, index) => {
    if (!text) return;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    setCopiedIndex(index);
    setTimeout(() => {
      setCopiedIndex(null);
    }, 2000);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isThinking && chatInput.trim()) {
        handleSendMessage();
      }
    }
  };

  return (
    <div className="flex-1 min-h-0 min-w-0 flex flex-col bg-cream-100/60 overflow-hidden h-full">
      <div role="region" aria-label="Proje işlemleri" tabIndex={0}
        className="shrink-0 max-h-[45%] overflow-y-auto overscroll-contain empty:hidden focus-visible:outline-indigo-600">
      {(canPrepareRepair || repairProposal || canReviewRepair || canReverify || repairUnavailableReason) && (
      <section aria-label="Onarım ve doğrulama" className="mx-3 sm:mx-6 mt-3 p-3 bg-white border border-cream-300 rounded-xl text-xs space-y-2">
        {repairUnavailableReason && <p role="status" className="text-amber-900">{repairUnavailableReason}</p>}
        <div className="grid gap-2 sm:grid-cols-2">
          {canPrepareRepair && <div>
            <button type="button" onClick={handlePrepareRepair} disabled={isThinking}
              aria-describedby="repair-prepare-effect"
              className="text-left px-3 py-2 rounded-lg bg-amber-800 text-white font-semibold disabled:opacity-50">Mevcut çalışmayı koruyan onarım önerisi hazırla</button>
            <p id="repair-prepare-effect" className="mt-1 text-stone-700">Yalnız hedefleri ve gerekçeleri listeler.</p>
          </div>}
          {canReviewRepair && <div>
            <button type="button" onClick={handleReviewRepair} disabled={isThinking}
              aria-describedby="repair-review-effect"
              className="text-left px-3 py-2 rounded-lg bg-amber-800 text-white font-semibold disabled:opacity-50">Mevcut düzeltmeleri incele ve yeniden kontrol et</button>
            <p id="repair-review-effect" className="mt-1 text-stone-700">Mevcut dosyalar korunur. İnceleme ve yeni bağımsız kontroller çalışır.</p>
          </div>}
          {canReverify && <div>
            <button type="button" onClick={handleReverify} disabled={isThinking}
              aria-describedby="reverify-effect"
              className="px-3 py-2 rounded-lg bg-sky-700 text-white font-semibold disabled:opacity-50">Yalnız Yeniden Doğrula</button>
            <p id="reverify-effect" className="mt-1 text-stone-700">Onaylı sözleşme {projectState.reverification.revision} ile yalnız Worker doğrulaması yapar. Kaynaklar, görevler ve kontrol noktaları korunur.</p>
          </div>}
        </div>
      {repairProposal && (
        <details className="p-2 border border-amber-200 rounded-lg">
          <summary className="font-semibold cursor-pointer">{projectState.workflow.controlledRepair.phase === 'proposed' ? 'Sınırlı onarım önerisi — henüz uygulanmadı'
            : projectState.workflow.controlledRepair.phase === 'patched' ? 'Sınırlı kaynak onarımı — kontrol sonuçlarını inceleyin' : 'Sınırlı onarım süreci'}</summary>
          <p className="mt-2">{repairProposal.summary}</p>
          <ul className="mt-2 space-y-2">{repairProposal.targets.map(target => <li key={target.path}>
            <strong>{target.path}</strong><p>{target.instructions}</p>
          </li>)}</ul>
          {!repairProposal.ready && <p role="alert" className="mt-2 text-amber-900">Kapsam bağlantısı eksik: {repairProposal.uncoveredRequirementIds.join(', ')}. Öneri başlatılamaz.</p>}
          {repairStale && <p role="status" className="mt-2 text-amber-900">{repairUnavailableReason
            ? 'Bu öneri önceki bir doğrulama koşusuna ait.'
            : 'Bu öneri yeni kontrol sonrası güncelliğini yitirdi. Son sonuçlara göre yeni bir onarım önerisi hazırlayın; eski öneri başlatılamaz.'}</p>}
          {!repairStale && repairProposal.ready && projectState.workflow.controlledRepair.phase === 'proposed' && handleStartRepair
            && ['paused', 'verification_failed', 'pending_approval'].includes(projectState.status) && (
              <button type="button" onClick={handleStartRepair} disabled={isThinking} aria-describedby="repair-start-effect"
                className="mt-3 px-3 py-2 rounded-lg bg-amber-800 text-white font-semibold disabled:opacity-50">Listelenen dosyaları onar ve yeniden kontrol et</button>
            )}
          {!repairStale && repairProposal.ready && projectState.workflow.controlledRepair.phase === 'proposed' && <p id="repair-start-effect" className="mt-1 text-stone-700">Onaylanan hedeflere yazar ve ardından kontrolleri çalıştırır.</p>}
        </details>
      )}
      </section>
      )}
      {projectState?.status === 'pending_approval' && (
        <div className="mx-3 sm:mx-6 mt-3 mb-1 p-3.5 bg-emerald-50 border border-emerald-300 rounded-xl flex flex-wrap items-center justify-between gap-2 shadow-sm shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Play size={16} />
            </div>
            <div>
              <h4 className="font-bold text-emerald-950 text-xs flex items-center gap-1.5">
                {scopeBlocked ? 'Planın onaylı kapsamında eksik veya değişiklik var' : 'Mimari Plan Hazırlandı — Onayınız Bekleniyor'}
              </h4>
              <p id="plan-approve-effect" className="text-emerald-700 text-[11px] mt-0.5">
                {scopeBlocked ? 'Önce Manager ile aşağıdaki zorunlu gereksinimleri tamamlayın. Üretim başlatılamaz.'
                  : projectState?.reverification?.available ? 'Yeni plan onayı görev önbelleğini yeniler ve kaynakları yeniden üretebilir. Mevcut üretimi korumak için Yalnız Yeniden Doğrula seçeneğini kullanın.'
                    : 'Onay üretimi başlatır. Daha önce üretilmiş kaynaklar varsa yeniden üretilebilir.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {pendingDraft && handleRejectDraft && (
              <button type="button" onClick={handleRejectDraft} disabled={isThinking}
                className="px-3 py-2 rounded-lg border border-red-300 text-red-700 bg-white hover:bg-red-50 font-semibold text-xs disabled:opacity-50">
                Taslağı Reddet
              </button>
            )}
            <button
              type="button"
              aria-describedby="plan-approve-effect"
              onClick={handleApprove}
              disabled={scopeBlocked || isThinking}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg font-bold text-xs shadow-sm flex items-center gap-2 transition shrink-0 cursor-pointer"
            >
              <Play size={14} /> Planı Onayla ve Başlat
            </button>
          </div>
        </div>
      )}
      {pendingDraft && projectState?.status !== 'pending_approval' && handleRejectDraft && (
        <div className="mx-6 mt-3 p-3 bg-amber-50 border border-amber-200 rounded-xl shrink-0 text-xs flex items-center justify-between gap-3">
          <p>Sözleşme taslağı {pendingDraft.revision} onay bekliyor. Proje onaylı sözleşmeyle duraklatıldı; taslak onaylanırsa görev önbelleği yenilenip kaynaklar yeniden üretilebilir.</p>
          <button type="button" onClick={handleRejectDraft} disabled={isThinking}
            className="px-3 py-2 rounded-lg border border-red-300 text-red-700 bg-white hover:bg-red-50 font-semibold shrink-0 disabled:opacity-50">
            Taslağı Reddet
          </button>
        </div>
      )}

      {projectState?.status === 'pending_approval' && scopeBlocked && (
        <div role="alert" className="mx-6 my-2 p-3 rounded-xl border border-amber-300 bg-amber-50 text-sm text-amber-950 shrink-0 max-h-64 overflow-y-auto">
          <p className="font-semibold">Onaylı gereksinimleri koruyun</p>
          <ul className="my-2 space-y-2">
            {scopeIssues.map(issue => <li key={issue.id}>
              <strong>{issue.id} · Onaylı ifade:</strong><p>{issue.before}</p>
              <span>Taslak: {issue.after || 'Gereksinim çıkarılmış'}</span>
            </li>)}
          </ul>
          <button type="button" className="font-semibold underline" onClick={() => setChatInput(
            'Yeni plan taslağında şu onaylı zorunlu gereksinimleri aynı kimlik ve ifadeyle geri ekle:\n'
            + scopeIssues.map(issue => `${issue.id}: ${issue.before}`).join('\n')
            + '\nDiğer onaylı kapsamı koru; hata düzeltmelerini yeni gereksinim kimlikleriyle ekle. Tam yapılandırılmış planı hazırla, henüz üretimi başlatma.'
          )}>Kapsamı tamamla — Manager mesajını hazırla</button>
        </div>
      )}

      {projectState?.status === 'pending_approval' && projectState.plan && (
        <details className="mx-6 my-2 rounded-xl border border-emerald-200 bg-white p-3 text-xs shrink-0">
          <summary className="cursor-pointer font-semibold text-emerald-900">Planın kapsamını ve kabul kriterlerini incele</summary>
          <div className="mt-3 max-h-64 overflow-y-auto space-y-3 text-gray-700">
            <p>{projectState.plan.summary}</p>
            <ul className="list-disc pl-5 space-y-1">
              {(projectState.plan.requirements || []).map((requirement, index) => (
                <li key={requirement.id || index}>{typeof requirement === 'string' ? requirement : `${requirement.id}: ${requirement.statement}`}</li>
              ))}
            </ul>
            {projectState.plan.management?.needed && (
              <>
                <p>Yönetim: {projectState.plan.management.reason}</p>
                <p>Giriş: {projectState.plan.management.authentication?.login} · Hesap oluşturma: {projectState.plan.management.authentication?.accountProvisioning}</p>
                {(projectState.plan.management.resources || []).map(resource => (
                  <p key={resource.name}><strong>{resource.name}</strong>: {resource.operations.join(', ')} · {resource.uiPath} · {resource.apiPath} · Okuma: {resource.readAccess}
                    {resource.deletionPolicy && ` · İlişkili kayıtlar: ${resource.deletionPolicy.relatedData} — ${resource.deletionPolicy.reason}${resource.deletionPolicy.retentionRule ? ` · Saklama: ${resource.deletionPolicy.retentionRule}` : ''}`}</p>
                ))}
                {(projectState.plan.management.roles || []).map(role => (
                  <p key={role.name}><strong>{role.name}</strong>: {role.permissions.map(permission => `${permission.resource} (${permission.operations.join(', ')})`).join('; ')}
                    {` · İzinli yolculuklar: ${role.journeys.positive.join('; ')} · Engellenen yolculuklar: ${role.journeys.negative.join('; ')}`}</p>
                ))}
              </>
            )}
            <p className="whitespace-pre-wrap break-words">{projectState.plan.talimatname}</p>
          </div>
        </details>
      )}

      {isModelFailure(projectState?.last_error) && projectState?.status === 'paused' && (
        <div role="alert" className="mx-6 mt-3 p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-sm text-amber-950">
          {projectState.last_error} LLM Yönetimi ekranında modeli kontrol edin, ardından aynı işlemi yeniden deneyin. Bu hata plan revizyonu gerektirmez.
        </div>
      )}
      {!repairUnavailableReason && !isModelFailure(projectState?.last_error) && (projectState?.resumeBlocked || requiresManagerRevision(projectState?.last_error)) && projectState?.status === 'paused' && (
        <div className="mx-6 mt-3 p-3.5 bg-amber-50 border border-amber-300 rounded-xl text-sm text-amber-950">
          Aynı planı yeniden sürdürmek açık onarım engelini gidermez. Mevcut çalışmayı korumak için önce Manager ile kontrol sonuçlarını değerlendirin. Yalnız Yeniden Doğrula kaynakları değiştirmeden yeni kontrol yapar; hataları onarmaz. Yeni bir plan revizyonunu onaylamak kaynakların yeniden üretilmesine yol açabilir; onaydan önce yapılacak değişiklikleri değerlendirin.
        </div>
      )}
      {canResumeProject(projectState?.status, projectState?.last_error, projectState?.resumeBlocked) && (
        <div className="mx-6 mt-3 mb-1 p-3.5 bg-amber-50 border border-amber-300 rounded-xl flex items-center justify-between shadow-sm shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-amber-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Pause size={16} />
            </div>
            <div>
              <h4 className="font-bold text-amber-950 text-xs flex items-center gap-1.5">
                Süreç Durduruldu — Müdahale / Devam Modu
              </h4>
              <p className="text-amber-700 text-[11px] mt-0.5">
                Manager ile mimariyi tartışabilir veya kaldığı görevden devam ettirebilirsiniz.
              </p>
            </div>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={() => setViewMode('flow')}
              className="bg-white hover:bg-gray-100 text-gray-700 px-3 py-1.5 rounded-lg font-semibold text-xs border border-gray-300 transition cursor-pointer"
            >
              Grafiği Gör
            </button>
            <button
              onClick={handleResume}
              className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-1.5 rounded-lg font-bold text-xs shadow-sm flex items-center gap-1.5 transition cursor-pointer"
            >
              <Play size={13} /> Devam Et (Resume)
            </button>
          </div>
        </div>
      )}

      </div>
      <div ref={scrollContainerRef} role="region" aria-label="Sohbet geçmişi" tabIndex={0}
        className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-6 py-4 space-y-4 focus-visible:outline-indigo-600">
        {chatHistory.length === 0 && !isThinking && (
          <div className="flex gap-3 justify-start">
            <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-1 text-xs">
              🏛️
            </div>
            <div className="max-w-[80%] bg-cream-50 text-stone-800 border border-cream-200 rounded-2xl rounded-tl-none p-4 shadow-sm">
              <div className="flex items-center justify-between gap-4 mb-2">
                <div className="text-[11px] font-semibold text-indigo-600">
                  Manager (Kıdemli Mimar)
                </div>
              </div>
              <div className="whitespace-pre-wrap font-sans text-sm leading-relaxed break-words">
                {projectState?.status === 'completed'
                  ? `Merhaba Boss! "${projectState?.title || 'Proje'}" projesi tamamlanmış ve tüm dosyaları hazırdır. Proje üzerinde yeni bir revizyon yapmak, değişiklik istemek veya soru sormak için buradan bana iletebilirsiniz.`
                  : `Merhaba Boss! "${projectState?.title || 'Proje'}" projesi için ben Manager (Kıdemli Mimar). Bu uygulamada tam olarak hangi özellikleri istiyorsun? Beyin fırtınasına başlayalım.`}
              </div>
            </div>
          </div>
        )}
        {chatHistory.map((msg, i) => {
          const isUser = msg.role === 'user';
          const isCopied = copiedIndex === i;
          const messageText = msg.parts?.[0]?.text || '';

          return (
            <div key={i} className={`flex gap-3 ${isUser ? 'justify-end' : 'justify-start'}`}>
              {!isUser && (
                <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-1 text-xs">
                  🏛️
                </div>
              )}

              <div
                className={`max-w-[80%] rounded-2xl p-4 shadow-sm relative group transition-all ${
                  isUser
                    ? 'bg-indigo-600 text-white rounded-tr-none'
                    : msg.isError
                    ? 'bg-red-50 text-red-900 border border-red-200 rounded-tl-none'
                    : 'bg-cream-50 text-stone-800 border border-cream-200 rounded-tl-none'
                }`}
              >
                {/* Başlık (Rol Bilgisi ve Kopyalama Butonu) */}
                <div className="flex items-center justify-between gap-4 mb-2">
                  <div
                    className={`text-[11px] font-semibold flex items-center gap-1 ${
                      isUser ? 'text-indigo-200' : 'text-indigo-600'
                    }`}
                  >
                    {isUser ? 'Siz (Boss)' : 'Manager (Kıdemli Mimar)'}
                  </div>

                  {messageText && (
                    <button
                      onClick={() => handleCopy(messageText, i)}
                      title={isCopied ? 'Kopyalandı' : 'Mesajı Kopyala'}
                      className={`p-1 rounded-md text-xs flex items-center gap-1 transition cursor-pointer ${
                        isUser
                          ? isCopied
                            ? 'bg-emerald-500/30 text-emerald-200'
                            : 'hover:bg-indigo-500/50 text-indigo-200 hover:text-white'
                          : isCopied
                            ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                            : 'hover:bg-gray-100 text-gray-400 hover:text-gray-700'
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check size={13} className={isUser ? 'text-emerald-200' : 'text-emerald-600'} />
                          <span className={`text-[10px] font-medium ${isUser ? 'text-emerald-200' : 'text-emerald-600'}`}>
                            Kopyalandı
                          </span>
                        </>
                      ) : (
                        <Copy size={13} className="shrink-0" />
                      )}
                    </button>
                  )}
                </div>

                <div className="whitespace-pre-wrap font-sans text-sm leading-relaxed break-words">
                  {messageText}
                </div>

                {msg.timestamp && (
                  <div
                    className={`text-[10px] mt-2 flex items-center gap-1 font-mono ${
                      isUser ? 'text-indigo-200 justify-end' : 'text-gray-400 justify-start'
                    }`}
                  >
                    <Clock size={10} />
                    <span>{msg.timestamp}</span>
                  </div>
                )}
              </div>

              {isUser && (
                <div className="w-8 h-8 rounded-full bg-gray-700 text-white flex items-center justify-center shrink-0 shadow-sm mt-1">
                  <User size={15} />
                </div>
              )}
            </div>
          );
        })}

        {/* GEMINI / CHATGPT STİLİ CANLI DÜŞÜNME GÖSTERGESİ */}
        {isThinking && (
          <div className="flex gap-3 justify-start items-center">
            <div className="w-8 h-8 rounded-full bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm mt-1 text-xs">
              🏛️
            </div>
            <div className="bg-cream-50 border border-indigo-200 rounded-2xl rounded-tl-none px-4 py-3 shadow-sm flex items-center gap-3">
              <div className="relative flex items-center justify-center">
                <Sparkles size={16} className="text-indigo-600 animate-spin" style={{ animationDuration: '3s' }} />
                <span className="absolute -top-1 -right-1 flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-indigo-950">
                  Manager düşünüyor ve mimariyi analiz ediyor
                </span>
                <div className="flex gap-1 items-center ml-1">
                  <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                  <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                  <span className="w-1.5 h-1.5 bg-indigo-600 rounded-full animate-bounce"></span>
                </div>
              </div>
            </div>
          </div>
        )}

      </div>

      {/* SOHBET GİRİŞ ALANI (FLOATING ELEVATED CARD CHAT INPUT) */}
      <div className="px-4 pt-2 pb-8 bg-gradient-to-t from-cream-200/80 via-cream-100/50 to-transparent shrink-0">
        <div className="max-w-xl mx-auto">
          <div className="bg-cream-50 border border-cream-300 rounded-2xl shadow-lg p-2.5 px-3.5 transition-all duration-200 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-500/20">
            <div className="flex flex-col gap-2">
              <textarea
                aria-label="Manager mesajı"
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isThinking}
                rows={2}
                placeholder={
                  isThinking
                    ? "Manager yanıt hazırlıyor, lütfen bekleyin..."
                    : "Manager ile mimariyi tartışın, isteklerinizi veya revizyonlarınızı yazın..."
                }
                className="w-full text-sm bg-transparent resize-none border-0 focus:outline-none focus:ring-0 text-gray-800 placeholder-gray-400 disabled:opacity-50 disabled:cursor-not-allowed min-h-[44px] max-h-36 leading-relaxed"
              />

              <div className="flex items-center justify-between pt-1.5 border-t border-gray-100">
                <div className="flex items-center gap-2 text-[11px] text-gray-400 select-none">
                  <CornerDownLeft size={12} className="text-gray-400" />
                  <span>Enter: Gönder • Shift+Enter: Yeni Satır</span>
                </div>

                <button
                  onClick={handleSendMessage}
                  disabled={isThinking || !chatInput.trim()}
                  className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-xl shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer flex items-center gap-2 text-xs font-semibold shrink-0"
                  title="Gönder"
                >
                  {isThinking ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Düşünüyor...</span>
                    </>
                  ) : (
                    <>
                      <Send size={15} />
                      <span>Gönder</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
