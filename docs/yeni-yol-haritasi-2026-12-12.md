# XFactor | 12 Aralık 2026 bağımsız incelemesi ve yeni yol haritası

**Y20–Y28 uygulama onayı aldı.** Kalan işler sıra ile yürütülür. Her görev doğrulandıktan sonra inceleme dalına commit edilir ve push edilir. İncelenen kaynak `main@7ef80e9` (PR #13 birleşimi). Saatler TR (UTC+3). [17 Kasım yol haritası](yol-haritasi-2026-11-17.md) tarihsel kayıttır.

## A. Yönetici özeti

**XFactor’ın uçtan uca sonuç ürettiğine dair güçlü bir örnek var. Tekrarlanabilir teslim henüz gösterilemedi.** Altı projede sohbetten onaylı sözleşmeye bağlantı, dördünde kalıcı makbuz var. Bugün aynı anda kayıtlı ZIP’i, doğru paket özeti ve bağımsız Worker makbuzu bulunan tek proje otel uygulaması. Üç eski makbuzun kayıtlı ZIP’i yok. Bu, dosyaların ne zaman veya neden kaybolduğunu açıklamıyor.

`stok-takip-1` duraklatılmış, sözleşme 3 onaylı, 4 reddedilmiş. Teslim makbuzu ve doğrulanmış koşusu yok. Bu projeye ait 77 başarısız koşu genel sonucu belirgin biçimde etkiliyor. Aynı son paketle 13 denemenin yalnız biri uygulama testine ulaştı. Yeni bir onarımdan önce yanlış kabulü, yanlış koşuyu kapatmayı ve geri alınamayan kısmi yazımı önlemek gerekiyor.

| Vaat ve referans | Ölçülen sonuç | Yorum |
| --- | --- | --- |
| Manager → sözleşme, kılavuz §4 | 6/6 onaylı sözleşmenin aynı projede bir model mesajına bağı ve öncesinde kullanıcı mesajı var | Mesajın içeriğinin tüm gereksinimleri karşıladığı veya onayın nasıl verildiği bu bağdan çıkmaz |
| Bağımsız kabul, README satır 18–24 ve 177 | 112 doğrulama koşusunun 6’sı `verified`, 106’sı `failed`. Dört farklı proje makbuzlu | İki ek doğrulanmış koşu yeni teslim oluşturmuyor |
| Kanıtlı ZIP, kılavuz §11 ve §14 | 4/4 makbuzun DB’deki sözleşme, koşu, paket kimlikleri ve hash’leri tutarlı. Kayıtlı dosya ve güncel kanıt kontrolü 1/4 | Tarihsel kabul, bugünkü erişilebilirlik ve güncel kodla yeniden çalıştırma ayrı ölçümler |
| Kaynakları koruyarak devam, README satır 129–177 | Son iki stok koşusu aynı paketle farklı aşamalarda durdu. Son hata önceki ürün hatalarını gizleyebiliyor | Son kaynak bulgusu ile son işletim sonucunu birlikte göster |
| Kayıtlı tüketim, kılavuz satır 315 | 4 projede 1.227 kullanım kaydı, ortalama 24.810,9 token/kayıt. İki projede veri yok | Parasal maliyet ve teslim başına gerçek maliyet hesaplanamıyor |

### Ölçüm yöntemi ve paydalar

12 Aralık 15:09–15:27 TR arasında `C:\Users\ahmet\xfactor-data\projects.db` üzerinde kısa salt okunur SQLite okumaları yapıldı (`readOnly`, `query_only`). Başta ve son kontrolde çalışan girişim ve açık doğrulama yoktu. Ayrı sorgular tek bir donmuş yedek değildir. Altı boyut ayrı, bağlamsız incelemelerden geçti. Aşağıdaki sonuçlar ayrıca kaynak veya kayıt üzerinden kontrol edildi. **Doğrulandı** doğrudan kayıt, kod yolu veya belirtilen dar test anlamına gelir. **Hipotez** üretimde gerçekleştiği doğrulanmamış neden veya etkidir. Kısa kimlikler ilgili tablodaki UUID başlangıçlarıdır.

| Proje | Onaylı sürüm / kaynak mesajı | Girişim | Koşu başarısız / doğrulandı | Makbuz / bağlı koşu | ZIP ve kanıt |
| --- | --- | ---: | ---: | --- | --- |
| stok-takip-mvp-1 | 9 / 18 | 1 | 1 / 1 | 60aa6863 / dev-6bcb5987 | Eksik, geliştirme kaydı |
| todo-app-1 | 58 / 130 | 22 | 3 / 2 | 0439ad21 / 7835ffd0 | Eksik, komut kaydı var |
| kutuphane-takip-sistemi-2 | 22 / 203 | 5 | 11 / 2 | 2c2a938f / 64c92082 | Eksik, komut kaydı var |
| otel-yonetim-uygulamasi-1 | 9 / 451 | 22 | 7 / 1 | 783c2e38 / 993412dc | SHA-256 eşleşti, Worker makbuzu var |
| emlak-yonetim-1 | 1 / 268 | 32 | 7 / 0 | Yok | Duraklatıldı |
| stok-takip-1 | 3 / 548 | 105 | 77 / 0 | Yok | Duraklatıldı |

Kaynaklar `projects.id`, `project_contracts.source_message_id → chat_history.id`, proje başına ayrı sayılan `workflow_attempts`, `verification_runs`, `completion_receipts` ve `artifacts`. Yalnız mevcut DB’de kalan projeler sayıldı. Silinmiş projeler ve önceki DB kopyaları kapsam dışı.

- **Süre.** 187 girişim içinde 161 failed, 13 paused, 4 aborted, 4 stale_terminated, 3 rejected ve 2 completed var. Ortalama `(ended_epoch-started_epoch)/1000` 625,1 sn. İki eski teslimde `attempt_id` boş. Girişim sayısı teslim sayacı olarak kullanılamaz. Dört makbuz için onaydan tamamlanmaya ortalama takvim süresi 150.863,4 sn (41,9 saat), beklemeler dahil.
- **Doğrulama süresi.** 112 koşuda `ended_at-started_at` ortalaması 20.772,0 sn, medyan 637,9 sn. `52d7e705` 15 Kasım 21:42’de açılıp 11 Aralık 23:40’ta kapatıldı. En az bir kontrol satırı olan 101 koşuda ortalama 596,2 sn. Bu seçim hızlı başarısızlıkları da dışarıda bırakabilir. Başarısızların 11’inde satır yok, 13’ünde BLOCKED var ama FAIL yok. Başarısız koşuların tamamını kaynak kusuru saymak yanlış olur.
- **Kapılar.** `qualityPolicy.js:19–38` ve `projectRepository.js:366–371` listelerinde aynı 18 benzersiz ana ad var. Koşullu yönetim ve semantik kontroller eklenir (`projectRepository.js:461–473`). DB’de 4.644 kontrol satırı var (3.507 PASS, 477 FAIL, 657 BLOCKED, 3 NOT_APPLICABLE). Aşağıda pay, o adı en az bir kez FAIL veren farklı koşu sayısı. Payda o adı içeren farklı koşu sayısı. Aynı koşu birden çok satırda yer alabilir. Sonuçlar geçmiş kod sürümlerini de içerir.

| Kontrol | Tüm projeler | stok-takip-1 | Ne ölçüyor |
| --- | ---: | ---: | --- |
| smoke_gate | 65/101 | 45/68 | Birleşik çalışma sonucu |
| test_infrastructure | 35/101 | 22/68 | Test betiği ve yürütme |
| smoke_liveness_probe | 32/72 | 16/44 | Servis yanıtı |
| framework_build | 30/90 | 17/61 | Derleme |
| typecheck | 28/72 | 16/45 | Tip kontrolü |
| test_suite_execution | 28/47 | 21/27 | Uygulama test komutu |
| clean_install | 18/90 | 16/61 | Temiz kurulum |

`detail:smoke_gate` 51/68 ayrı ayrıntı kaydı dizisidir, üst kapıya eklenmedi. `smoke_gate` için 71 FAIL satırı 65 koşuya karşılık gelir. Tekrar üretim sorgusu aşağıdadır.

```sql
SELECT gate_name,
       COUNT(DISTINCT CASE WHEN c.status='FAIL' THEN c.run_id END) AS failed_runs,
       COUNT(DISTINCT c.run_id) AS observed_runs
FROM verification_checks c JOIN verification_runs v ON v.id=c.run_id
GROUP BY gate_name ORDER BY failed_runs DESC;
```

## B. Boyut bazlı bulgular

### 1. Vaat ve teslim kanıtı

**V1 · Yüksek · Doğrulandı — Makbuzlar aynı kanıt düzeyinde değil.** `completion-60aa6863…` koşusunda 18 PASS satırının tamamı `plan-2-dev-delivery`, kaynak kontrol kimliği kendisi, komut sayısı sıfır. Örnek `clean_install` kontrolü `90b42b96…`. Bugünkü `devVerificationRunner.js:100–106` çalıştırılmayan kapıları BLOCKED başlatıyor. `backend/projectRepository.js:475–490` döngüyü reddediyor. Todo ve kütüphanede komutlar var, ayrı Worker makbuzu yok. Bu geçmiş kayıtlar güncel sürümde sahte teslim üretilebildiğini kanıtlamıyor. **Y20** ile kanıt düzeylerini ayır.

**V2 · Yüksek · Doğrulandı — Dört teslimden üçünde kayıtlı dosya yok.** `backend/data/artifacts` altında makbuza bağlı ZIP’lerde üç ENOENT görüldü. Aynı proje ve hash için kayıtlı diğer yollarda da eşleşme bulunmadı. Otel ZIP’i 209.843 bayt. `artifactEvidencePolicy.js:34` ve devamındaki makbuz doğrulayıcılarıyla 193 bağlı kontrol özeti eşleşti, profil `local-trusted`. `projectRepository.js:366–391,414–542` ve `repositories/artifactRepository.js:24–40,98–104` işlevlerini salt okunur bağlantıya bağlayarak yapılan yerel kontrolde yalnız otel kabul edildi. MVP’de ilk ret döngü, diğer ikisinde eksik dosya. HTTP indirmesi veya yeniden çalıştırma yapılmadı (`routes/projectTraceabilityRoutes.js:221–231`). Kayıp nedeni bilinmiyor. **Y20** kapsamında envanter ve geri yükleme provası yap.

**V3 · Orta · Doğrulandı — Maliyet ölçümü eksik.** `backend/projectTokenUsage.js:7–30` sağlayıcı toplamını önceliyor. `project_llm_usage` toplamı 30.442.940, giriş + çıkış 29.271.139. 827 satırda fark var. Stokta 365 kayıt, 15.510.986 toplam, ortalama 42.495,9 token. Google 180 kayıtta 6.151.195, MiniMax 185 kayıtta 9.359.791. Toplamı doğrudan giriş + çıkış diye tanımlayan kılavuz satır 315 eksik. Model sürümü, tarife, faturalandırma ayrımı ve girişim bağı yok (`backend/db/migrations.js:573–583`). Farkın nedeni ve para karşılığı doğrulanmadı. **Y27** ile raporla.

### 2. Mimari ve kurtarma

**M1 · Yüksek · Doğrulandı — Kesinti temizliği geçersiz bir geçiş seçiyor.** `backend/verification/artifactVerifier.js:259–269` önce queued kayıt oluşturuyor. `backend/repositories/verificationRepository.js:25–44,133–147` yalnız id ve contract_id seçip `run.status` okuyor. Böylece queued → blocked dalı seçilemiyor, queued → failed reddediliyor ve döngü kesiliyor. `test_interrupted_verification_cleanup.js:15–36` çalışan koşuları sınar. **Hipotez** eski girişimin gecikmiş temizliği yeni koşuyu kapatabilir. `engine/workflow.js:921–936` lease bırakıldıktan sonra yalnız proje kimliğiyle temizliyor. **Y21** işlem içinde sahiplik ve durum doğrulasın.

**M2 · Yüksek · Doğrulandı — Duraklatmanın iki kalıcı adımı ayrık.** `backend/routes/projectRoutes.js:1090–1132` durum ve sohbeti commit ettikten sonra `engine/cancellation.js:18–27` ile yetkiyi geri alıyor. İkinci adım hata verirse HTTP yanıtı yine başarılı olabiliyor. `engine/stateMachine.js:55–68` geçiş izni tek başına iptal kanıtı sağlamıyor. **Y21** aynı girişimin durum ve yetki güncellemesini birlikte yapmalı, Worker’ın sonlanmasını ayrıca göstermeli.

**M3 · Yüksek · Doğrulandı — Yeniden başlatmada kontrol tek seferlik.** `backend/server.js:336`, `maintenance.js:25–49`, `workflowAttempts.js:12,421–447` taze kalp atışını koruyor. Periyodik bakım bayat girişim denetimini yinelemiyor. Ayrıca açık koşu temizliğinin çağrısı eski sürecin finally bloğunda. **Hipotez** varsayılan 30 sn dolmadan yeniden açılışta sahipsiz iş kalabilir. Halka 56 iki proje durumunu kapsıyor. Tüm girişim ve koşu durumlarının kurtarıldığı doğrulanmadı. **Y21** süre dolunca yeniden değerlendir.

**M4 · Yüksek · Doğrulandı — Tek dosya koruması toplu geri dönüş sağlamıyor.** `backend/engine/controlledRepairs.js:145–157,222–236` başlangıç özetlerini kaydedip her hedefi ayrı yazıyor. `0ac94194…` geçmişinde beş hedef kaydı ve repairing aşaması var. Sonraki hata önceki yazımları geri çevirmiyor. **Y22** eski Y9’u canlı değişiklikten önceye almalı.

**M5 · Orta · Doğrulandı — SQLite işlem hataları ve yükü.** `backend/services/reconciliationService.js:621–627,1013–1039` BEGIN hatasını koşulsuz yutuyor. Dış işlem ve gerçek kilit hatası ayırt edilmiyor. Kısmi yazım olasılığı hipotez. `projects.workflow_state` stokta 633.090 bayt, bunun JSON içindeki lineage kısmı 557.360 bayt (`length(cast(... as blob))`). `workflowHeartbeatConnection.js:9–14` ayrı bağlantıda NORMAL ve otomatik checkpoint kapalı. Bu boyutun geçmiş lease kayıplarına neden olduğu kanıtlanmadı. **Y21/Y28** önce işlemi koru, kilit ve yazım zamanlarını aynı girişimde ölç.

**M6 · Orta · Doğrulandı — Aynı kararın parçaları farklı katmanlarda.** `backend/engine/workflow.js:119–122,216–294,839` mod, yetki ve yürütmeyi, `routes/projectRoutes.js:127–173,313–336` kullanıcı ve Manager eylemlerini, `engine/stages/acceptanceStage.js:230–285` kabul ve hata metnini yönetiyor. `agents/tester.js:208,781,1087,1207,1264` AST denetiminden istem ve yanıt yorumuna uzanıyor. Uzlaştırma hem disk okuyor hem geçmiş yazıyor. Graphify’daki workflow → aşama ve depo bağlantıları kaynakla uyumlu. **Y28** önce ortak kararları ve testleri çıkar, salt dosya uzunluğuna göre bölme.

### 3. Kullanıcı yolculuğu ve erişilebilirlik

**T1 · Yüksek · Doğrulandı — İnceleme sonrasında yeni onarım yapılmış gibi bilgi veriliyor.** `backend/routes/projectRepairRoutes.js:124,292,349,449,464` dört eylemi ayırıyor. `engine/workflow.js:119–122,244,270–293` incelemede Coder yazımını atlıyor. `acceptanceStage.js:69,279–285` iki modda da onarımdan söz ediyor. Örnek log 5886 ve sohbet 1026–1027. 19 Kasım 13:08 TR tarihli `2e302b63…` defterindeki yedi hedefin girdi ve çıktı özetleri farklı. 12 Aralık incelemesinde paket değişmedi. **Y23** gerçek eylemi ve son yazım tarihini göster.

| Kullanıcının eylemi | Kaynak etkisi | Beklenen sonuç |
| --- | --- | --- |
| Öneri hazırla | Dosya yazmaz | Hedef listesi, gerekçe ve uygulanabilirlik |
| Listelenen dosyaları onar | Onaylanan hedefleri yazabilir | Değişen ve değişmeyen dosyalar, yeni kontrol |
| Önceki düzeltmeleri incele | Mevcut yama üzerinde inceleme | Yeni inceleme ve bağımsız kanıt, kabul ayrıca değerlendirilir |
| Yalnız yeniden doğrula | Üretimi ve görevleri korur | Yeni koşu, tanılama tek başına teslim oluşturmaz |

**T2 · Yüksek · Doğrulandı — Öneri eyleminin beklenen koşulu sağlanıyor.** Kullanıcı yenileme sonrasında düğmeyi görmediğini bildirdi. `backend/routes/projectRoutes.js:144–168,492–495` için onaylı sözleşme ve DB’deki üretim işaretiyle `normalizeManagerPlan`, `computePlanHash` ve `resolveGenerationResume` kontrolü true verdi. Durum paused, aktif girişim yok, son koşu failed. `patched` öneri düğmesini doğrudan engellemiyor. `frontend/src/services/api.js:245 → App.jsx:255–265,1004–1017 → components/ChatView.jsx:70–76` ayrıntı yanıtını kullanıyor. Gerçek HTTP yanıtı ile hesaplanan koşul ayrı kanıtlardır.

**T3 · Orta · Doğrulandı — Sabit kartlar sohbet alanıyla yarışıyor.** `ChatView.jsx:34–45,68–108,199–204,237,370` dışta overflow-hidden, açık hedef listesi, küçülmeyen kartlar ve ayrı mesaj kaydırması kullanıyor. Mesaj sonuna scrollIntoView çağrılıyor. Chrome’da oturum açıkken 127.0.0.1:5173 yenilendi. 1088 × 707 CSS pikselinde öneri düğmesi DOM’da vardı. Dış panelin üstü 59, altı 708, içerik yüksekliği 946 ve scrollTop değeri 298,9 pikseldi. Düğme y = −170…−136 aralığında kırpılmıştı. İnceleme y = 214…248 ve yeniden doğrulama y = 331…365 aralığında görünüyordu. **Görünmeme nedeni doğrulandı.** Canlı Süreç Logları sekme düğmesinden Tab ile ilerleyince scrollTop sıfıra, öneri düğmesi y = 129…163 aralığına geldi. Eylem çalıştırılmadı. Bu geçici görünüm düzeltmesidir. Kaydırmayı başlatan çağrının tek başına scrollIntoView olduğu hipotez. Ham API yanıtı okunmadı. **Y23** tek eylem alanı, katlanır geçmiş, kısa engel özeti ve klavyeyle ulaşılabilen akış sağlamalı.

**T4 · Yüksek · Doğrulandı — Onay ve proje kapsamı tutarsız.** `App.jsx:69,304–326,635–648` sohbet girişini proje geçişinde sıfırlamıyor, gönderim yeni etkin kimliği kullanıyor. `Header.jsx:101–109` DAG ve Log’da aynı onayı Sohbet’teki yeniden üretim açıklaması olmadan sunuyor (`ChatView.jsx:117–122`). `App.jsx:667–688` yanıt öncesi log ve DAG görünümünü boşaltıyor. Yanlış gönderim yaşandığı doğrulanmadı. **Y23** taslağı proje ile ilişkilendir, etkileri tüm girişlerde göster, ret halinde görünümü koru.

**T5 · Orta · Doğrulandı — Ekranların güncellik kaynakları farklı.** `DashboardView.jsx:110–131,263–270,340` seçili koşu, satır sayıları ve canlı ilerlemeyi ayırıyor. `App.jsx:326–334,365–373,397–413` ilk log hatasını konsola yazıyor, yeniden bağlantıda abone oluyor, kaçırılan logları istemiyor. Eksik DAG/Log olasılığı hipotez. `Sidebar.jsx:105–113,136–143` proje seçimini yalnız tıklanabilir div ile sunuyor. **Y23/Y27** klavye seçim düğmesi, veri tazeliği ve eksik olayları tamamlama ekle.

### 4. Mantık, kabul ve onarım

**D1 · Yüksek · Doğrulandı — Test sayısı başarı yerine geçebiliyor.** `backend/verification/testInfrastructureVerifier.js:15–26,101–110` TAP dışındaki bazı metinlerde toplam test sayısını yeterli görüyor. Saf işlev denemesinde `1 test skipped` true, `0 tests` ve TAP içinde sıfır PASS false döndü. Başarılı süreç çıkışıyla yanlış pozitif test kontrolü mümkün. Canlıda sahte teslim doğrulanmadı. **Y20** çalıştırıcıya özgü, tamamlanmış başarılı vaka ara. Worker makbuzu, zorunlu kapılar, izlenebilirlik ve dosya hash denetimlerini koru.

**D2 · Yüksek · Doğrulandı — Son uygulama testi tek bir nedene indirgenemez.** `verification-6348bcba-364a-4475-abd4-47c06c832439`, girişim `094b11cf…`, 12 Aralık 11:11:32–11:22:11. Kurulum 48,37 sn. 83 PASS satırı 54 farklı PASS adı içeriyor. Dört FAIL satırı `test_suite_execution`, `detail:smoke_gate`, `smoke_gate`, `test_infrastructure`. Üç BLOCKED satırı gereksinim iddiaları, arayüz dili ve izlenebilirlik. `smokeVerifier.js:169–217` ve `qualityPolicy.js:49–81` alt sonuçları tekrar topluyor. Detayda dil kanıtı eksikliği de var. Dört bağımsız kök hata sonucuna varılamaz.

`verification_checks.id=07428dd9…` içinde npm test çıkışı 1. TAP 39 vaka, 24 geçti, 6 başarısız, 9 iptal, 0 atlama. Ortadan 2.595 bayt kesilmiş. Aşağıdaki konumlar üretilen uygulamanın kayıtlı test çıktısındandır. [Revizyon notu](revizyon-notu-stok-takip-1-2026-12-12.md) bir öneridir.

| Kanıt | Yorum ve öneri |
| --- | --- |
| `tests/browser-journey.test.js` ilk vaka EADDRINUSE 127.0.0.1:3001, devamında iptaller | **Doğrulandı.** Docker API servisi aynı portta başlatılmış (`8968f127…`), /health yanıt vermiş (`26915d98…`), kapanış öncesi exited=false. `smokeVerifier.js:104–110,171–196`, `execution/runtime.js:327,391` servisler açıkken aynı ortamda test başlatıyor. **Güçlü hipotez** çatışan dinleyici bu API. O anki soket sahibi ve testin port seçim kodu görülmedi. Y24 ayrı ortam ve serbest portla sınasın. |
| `tests/repair-fixture.ts:17`, `requirements-repair.test.js`, ERR_REQUIRE_ASYNC_MODULE | **Doğrulandı.** tsx’in CJS çıktısı üst düzey await’i yükleyemedi. Y24 yardımcı başlatmayı açık async yaşam döngüsüne taşıyacak model talimatını ve gerçek yükleyiciyle doğrulamayı sınasın. |
| `requirements.test.js:165,477`, `test-helper.ts:520` beklenen 201, gerçek 400 | **Doğrulandı.** Kategori ve ürün oluşturma akışı için önce maskelenmiş yanıt ve istek alanlarını karşılaştır. **Hipotez** eksik minQuantity. Kesilen bölüm ve yanıt gövdesi olmadan tüm nedenler bilinmiyor. Y26’da doğrulamayı gevşetme. |

**D3 · Yüksek · Doğrulandı — Açık kayıt sayısı hem tekrar hem farklı sorun içeriyor.** Tüm DB’de 143 açık kayıt (stok 110, emlak 22, kütüphane 11). Stokta 58 farklı fingerprint, sözleşme 3’te 109 satır ve 57 fingerprint, sözleşme 1’de bir satır. Stok toplamının 106’sı worker_rejection (65 ambiguous, 40 product, 1 infrastructure), 4’ü verification_blocker. İki altyapı satırı resolved. `verification/workerFailures.js:114,145–156,169–189` kimliğe koşu ve tanı konumu katıyor. Gruplama anahtarı bazı konumları dışarıda bırakıyor. Aynı hatanın farklı koşularda saklanması geçmişi koruyor.

- `aead670926c96ca…` aynı engel özetiyle 15 koşuda 6 paket hash’ine yayılıyor. `1b0c892cef96d8b…` 8 koşuda 5 hash’te görülüyor. `tests/test-helper.ts` TS2345 tek başına 5 koşuda 22 açık satır. Ne fingerprint ne satır sayısı tekil kök neden sayısıdır.
- `workflow_state.controlledRepair.lineage[*].attempts` ve mevcut attempts içinde 86 patched hedef kaydı var. test-helper 15, requirements ve browser-journey 14’er kez geçiyor. Sıkıştırılmış eski geçmiş dahil tüm zamanların yazım sayısı değildir. `controlledRepairs.js:217` değişmeyen hedefi de patched işaretleyebilir. Tekrarın model kaynaklı olduğu kanıtlanmadı.
- `artifactVerifier.js:260–267` yeni koşuda yalnız eski altyapı sınıfını çözüyor. `engine/controlledRepairAcceptance.js:75–97,133–179` doğrulanmış kökene bağlı kayıtları kapatıyor. `projectRepository.js:536–541` aynı sözleşmedeki açıklar varken teslimi reddediyor. **Y25** geçmişi koruyarak etkinlik ve çözülebilirlik dökümü çıkarmalı. 109 kaydın hepsinin kalıcı olarak çözümsüz olduğu doğrulanmadı.

**D4 · Yüksek · Doğrulandı — Altyapı ve eski ret gerekçesi aynı mesaja giriyor.** `942a3ae4…` 12:14:49–12:17:33, girişim `0926de85…`. 4 PASS, 9 BLOCKED, sıfır FAIL, test yok. `repair-worker-b8414835…` Docker operation timed out için infrastructure. Buna rağmen `projects.workflow_state.last_error` ve sohbet 1027 Manager revizyonu öneki içeriyor. `engine/workflow.js:231` önceki engelleri okuyor, `acceptanceStage.js:260–275` altyapı gerekçesinin önüne bu öneki ekliyor. Halka 43/49’daki iyileştirme eski açıklar varken mesajı ayırmıyor. **Y25** iki nedeni ve izin verilen eylemleri ayrı alanlara taşısın.

**D5 · Orta · Doğrulandı — Modelin derleyici ve test bağlamı eksik.** `backend/routes/projectRepairRoutes.js:32,232–256` en çok iki öneri düzeltmesi veriyor. `engine/controlledRepairs.js:16–24,172–180,205–218` 192 KiB bağlam, modül olarak parse ve sözdizimi tekrarı kullanıyor. tests/ altındaki yardımcılar da üst düzey node:test vakası istemini alıyor. Babel kabulü gerçek tsx/CJS yüklenmesini garanti etmiyor. `llm.js:109–115,396` otomatik MiniMax ayarını amaç ve model adına göre değiştiriyor. Bu, model başarı ölçümü sağlamıyor. `39be2bde…` kontrolü `aae11897…` içinde React 18 uyarısı katı eşitlik hatasına eşlik ediyor (20 vakanın 19’u geçti). **Y24** yardımcı, gerçek test ve servis rollerini ayırıp davranışa bağlı beklentileri aynı görevlerde karşılaştırmalı.

### 5. Güvenilirlik ve işletim

**İ1 · Yüksek · Doğrulandı — Aynı pakette çoğu deneme testlere erişemedi.** `artifacts.verification_run_id` ile `verification_runs.id` birleşiminde `69765140ab0b…` için 19 Kasım–12 Aralık arasında 13 başarısız koşu var. Altı temiz kurulum FAIL (beşinde timed_out=1), üç Docker zaman aşımı, üç kontrol satırsız koşu ve bir test yürütmesi. `6348bcba…` için 48,37 sn kurulum doğrulandı. Halka 57’deki 479/486 önbellek isabeti bu incelemede ham proxy kayıtlarından doğrulanmadı. 479 kurulu paket isabet sayısı değildir.

`backend/verification/packageVerifier.js:246–319` varsayılan kurulumu 900.000 ms ile sınırlar. Zaman aşımını geçici registry yeniden denemesinden hariç tutar. İkinci geçici hata altyapı sayılabilir. Stokta timed_out=1 olan clean_install ile bağlı 10 açık kayıt ambiguous. Örnek `fc6249ab…`. `a0e40be7…` eski E502 örneği. Yeni kodun her 502’yi yanlış ele aldığı doğrulanmadı. **Y25** zaman aşımını otomatik kaynak onarımına çevirmeden belirsiz ortam kesintisi olarak kaydetmeli.

**İ2 · Yüksek · Doğrulandı — İstek, başlangıç ve iş süreleri farklı.** `backend/executionClient.js:56–76,140–160` istek süresini sınırlar, iş son tarihini iletişim hatasında kontrol eder. Başarılı ama sürekli running yanıtında bekleme uzayabilir. `execution/runtime.js:75–82,199,281` Docker işlemi ve READY beklemesinde farklı sınırlar kullanıyor. Başlangıç iş süresinin tamamını tüketebilir, ara logs hataları kaybolabilir. `execution/server.js:37–53` işleri sırayla işler. **Hipotez** yavaş disk, az RAM veya Docker gecikmesinin son kesintideki payı. **Y25/Y27** son aşama, kalan süre ve kaynak ölçümünü sakla. Koşu kimliğiyle eşleşmeyen makine gözleminden kök neden çıkarma.

**İ3 · Orta · Doğrulandı — Windows alt süreç kuralı eski kaynakları dönüştürmüyor.** `cf9d06d6…` ve `958ce7f2…` test çıktılarında spawn npm ENOENT var. `execution/localProcesses.js:56,106` yerel araç ve ortamı kuruyor. `x-agents/coder.md:26` Node giriş noktası kullanmayı istiyor. Bugünkü stok dosyaları incelenmedi, Windows’ta yeniden üretim yapılmadı. **Y24** geçici fikstürde her iki profili gerçek alt süreçle sınasın.

**İ4 · Orta · Doğrulandı — Kalıcılık ve testler zamanlamaya duyarlı.** `execution/jobStore.js:71–90` birleştirilmiş yazımı zamanlayıcıdan senkron gerçekleştiriyor. Yazım hatasında süreç kesintisi hipotez. `execution/registryProxy.js:36–54,110–116,271` yanıt sonunda asenkron kaydediyor, kota için meta dosyalarını tarıyor. İki yeniden adlandırma arasında kesinti sahipsiz veri bırakabilir. `execution/tests/registryProxyCache.test.js:48–51,178–182` ve `jobBoundary.test.js:236–248` hazır olma koşulu yerine 100 ms bekliyor. Windows’ta ilk koşuda önbellek kota testinin kapanışında ENOTEMPTY görüldü. Tekil tekrar geçti. Kesin yarış nedeni ve önceki macOS olayı doğrulanmadı. **Y27** kaydetme ve kuyruk doluluk sinyali beklesin.

**İ5 · Orta · Doğrulandı — Komut süresi ölçümü yanıltıcı.** 47 test_suite_execution satırının 46’sında başlangıç ve bitiş eşit. `07428dd9…` için DB farkı sıfır, TAP süresi 237.629 ms. `testInfrastructureVerifier.js:101–106` zaman bilgisi eksikse ikisini de işten sonra üretebiliyor. **Y27** ölçülmeyen süreyi bilinmiyor göster, gerçek komut sınırında ölç.

### 6. Güvenlik ve veri bütünlüğü

Bu bölüm mevcut korumaların tasarım ve kayıt incelemesidir. Üretim ortamının güvenliğine ilişkin sertifika veya saldırı testi sonucu içermez.

**G1 · Yüksek · Doğrulandı — Çalıştırma profilinin güven sınırı farklı.** `execution/localRuntime.js:14` yerel güvenilen profilde OS izolasyonu sağlamıyor. Otel kanıtının profili de bu. Docker’da `execution/runtime.js:35–54,274–290` CPU, bellek, süreç, salt okunur kök, yetki ve kurulum ağı sınırları tanımlıyor. Başlangıçta `scripts/dev-worker-profile.mjs` seçili profile göre Worker ortamını kuruyor. **Y20** makbuz ve ekranda profili açıkça göster, hedef ortamda gerçek profil kanıtını doğrula.

**G2 · Orta · Doğrulandı — Yetki ve istek doğrulamasının kapsamı.** `backend/auth.js:398–409` üyeliği project_owners üzerinden okuyor. `routes/projectRoutes.js:492,576,755` okuma, sohbet ve onayı farklı rollerle sınırlıyor. `projectRepairRoutes.js:124,292,349,464` sahip rolü istiyor. `server.js:173` ve `security.js:32–39` değiştirici isteklerde izinli Origin ve sabit başlık denetliyor. Kılavuz satır 508’deki CSRF token yönetimi tarifi bu ayrımı vermiyor. **Y28** kılavuzu ve rol testlerini eşleştir.

**G3 · Yüksek · Doğrulandı — Üretim ve veri konumu kanıtı ayrı tutulmalı.** `backend/config.js:90–118`, `server.js:334`, `auth.js:313–326,546–558` üretim ayarlarını, yönetici ve MFA koşullarını kontrol ediyor. `observability.js:32–51` metin maskelemesi uyguluyor. Sırlar okunmadı, üretim ayarları ve geri yükleme denenmedi. `db.js:32,95–127` DB_PATH yoksa depo içi yolu seçiyor. `db/migrations.js:610–620` son migrasyon 18. SSD veritabanında sürüm 18, foreign_key_check ihlal satırı 0, owner kayıtsız proje 0. Bu kontroller ZIP mevcudiyetini garanti etmiyor. **Y20/Y28** DB ve paketleri birlikte, yalıtılmış kopyada doğrula.

## C. Önerilen iş sırası

Numara önceliği belirtir. Bağımsız işler birbirini beklemek zorunda değil. Uygulama kayıtları [Halka 59](faz-arsiv.md#halka-59--12-aralık-kabul-kanıtı-ve-kesinti-kurtarması) ve [Halka 60](faz-arsiv.md#halka-60--12-aralık-kesilen-sınırlı-onarımın-geri-alınması) altında.

| Öncelik | İş | Bağımlılık | Bitti ölçütü |
| --- | --- | --- | --- |
| Y20 | Kabul doğruluğu ve teslim envanteri (V1–2, D1, G1, G3) | Yok | Dört eski makbuzun kanıt türü, ZIP varlığı, hash ve profil sonucu ayrı gösterilir. Döngü, yalnız atlama, eksik dosya ve yanlış hash kabul edilmez. Geçerli örnek kabul edilir. Eski makbuzlar değişmez. |
| Y21 | Girişim sahipliği ve kesinti kurtarması (M1–3, M5) | Yok | queued ve running kesintileri yasal terminal duruma geçer. A’nın geç temizliği B’yi etkilemez. İkinci temizleme etkisizdir. Hızlı yeniden başlatmada canlı iş korunur, sahipsiz iş süre sonunda kapanır. İptal yazımı reddinde başarı dönmez. |
| Y22 | Geri alınabilir sınırlı onarım (M4, eski Y9) | Y21 | İkinci hedefte hata ve yeniden başlatma testinde ilk dosyaların hash’leri korunur veya onaylı geri dönüşle aynen sağlanır. Eşzamanlı farklı kaynak ezilmez. Eski kabul kanıtı kullanılamaz. |
| Y23 | Sohbet, onay ve erişilebilir kurtarma (T1–5) | Yok, Y25 sonucu ile son mesaj testi | Aynı patched durumda 1088 × 707 ve dar görünümde yenileme sonrası öneri, mesaj ve giriş klavyeyle erişilebilir. Dört eylemin etkisi görünür. İnceleme sıfır yazım bildirir. Proje değişiminde taslak taşınmaz. Ret DAG ve logları korur. |
| Y24 | Test ortamı ve model çıktısı (D2, D5, İ3) | Y20 | Aynı portu isteyen iki servis izole çalışır. Hatalı başlangıçta temizlik tamamlanır. Yardımcı dosya gerçek tsx ile yüklenir. Windows ve Docker alt süreç testi geçer. MiniMax ve karşılaştırma profili aynı görev ve bütçede sözdizimi, davranış ve değişen hedeflerle ölçülür. |
| Y25 | Altyapı, ürün bulgusu ve tekrar ayrımı (D3–4, İ1–2) | Y21 | 110 satırın her biri sözleşme, köken ve kapanış kanıtına eşlenir ya da açık gerekçe alır. 502, kurulum süresi, Docker kesintisi, ürün derleme hatası ve karma geçmiş ayrı sonuç verir. Eski retler korunur. Son kesinti yeni kaynak onarımı önermemeli. Sürekli running yanıtı sürede sonlanır. |
| Y26 | Stok için kontrollü teslim denemesi | Y20–Y25 ve canlı işlem için kullanıcı onayı | Sözleşme 3 korunur. Önce salt tanı ile port ve 400 gövdesi doğrulanır. Öneri ve varsa yeni taslak kullanıcıya gösterilir. Onaylı hedefler dışında yazım olmaz. Yeni bağımsız koşuda zorunlu kapılar, gerçek testler, Türkçe arayüz ve gereksinim bağları geçer. Açık engel kalmaz. completed, güncel makbuz ve hash’i eşleşen indirilebilir ZIP birlikte gösterilir. |
| Y27 | İşletim ölçümü ve test kararlılığı (V3, T5, İ2–5) | Yok | Yavaş disk ve 100 ms üstü gecikmede kapasite ve önbellek testleri koşula dayalı geçer. Yazım hatası görünür, kalıcılık yoksa başarı yok. Soğuk/sıcak kurulum, süre, RAM ve token kapsamı raporlanır. Yeniden bağlantıda eksik olaylar bir kez görünür. |
| Y28 | Modül sorumlulukları ve işletim kılavuzu (M5–6, G2–3) | Y21, Y23, Y25 | Durum ve eylem kararları ortak örneklerle doğrulanır. Rol, CSRF, profil ve DB yolu kılavuzla eşleşir. Yedekten ayrı kopyada FK ve ZIP denetimi geçer. İşlem gecikmesi ölçülmeden yeni tablo önerilmez. |

**Y24 uygulama kaydı (16 Aralık):** Servis temizliği ve portun yeniden kullanımı gerçek Docker kapsayıcısında, TypeScript yardımcı dosyası Windows ve Docker’da doğrulandı. Eşit bütçeli model denemesi MiniMax HTTP 402 ve MiMo HTTP 401 ile durdu. Çıktı ölçümü sağlayıcı erişimine bağlı açık kabul maddesidir. [Faz arşivi](faz-arsiv.md#halka-62--16-aralık-çalışma-zamanı-ve-uygulama-testi-aşamalarının-ayrılması)

**Y25 uygulama kaydı (16–17 Aralık):** Son altyapı kesintisi yalnız yeniden doğrulama yolunu açar. Süre sınırı Worker durum sorgularını da kapsar. Canlı stok takip geçmişindeki 110 açık satırın kapanış gerekçeleri ve 30 tekrarı kayda alındı. [Bulgu envanteri](y25-stok-bulgu-kaydi-2026-12-16.md)

**Y26 uygulama kaydı (17 Aralık, açık):** Sözleşme 3 ile port temizliği ve SKU sınırı kanıtlandı. Sınırlı onarımın ardından bağımsız koşu 83 PASS, 4 FAIL, 3 BLOCKED ile kapandı. Kalan API fikstürü, tsx yüklemesi ve kaynak bağlı kabul kanıtları üzerinde çalışılıyor. Teslim makbuzu henüz yok. [Faz arşivi](faz-arsiv.md#halka-64--17-aralık-stok-sözleşme-3-ile-kontrollü-teslim-denemesi)

**Y26 yeniden doğrulama (19 Aralık, açık).** Yedi yayımlanmış dosyayı içeren aynı ZIP sözleşme 3 ile sınandı. TypeScript ve yönetim tarayıcı kontrolleri geçti. Uygulama testinin içindeki ikinci üretim derlemesi test süresini tüketti ve izole servisler başlatılamadı. Bağımsız gereksinim ve Türkçe arayüz kanıtları açık, teslim makbuzu yok. [Koşu ve süre ölçümleri](faz-arsiv.md#halka-64--17-aralık-stok-sözleşme-3-ile-kontrollü-teslim-denemesi)

**Y26 izole tanı ve sınırlı onarım denemesi (19 Aralık, açık).** Tarayıcı testinin mevcut `.next` çıktısını dışlayıp yeniden derleme istediği ve iki derleme ortamında aynı API yönlendirmesini kullandığı doğrulandı. Tek dosyalık onarım Coder zaman aşımında durdu. Canlı yedi dosyanın özeti aynı. Yeni kaynak, onarım sonrası doğrulama ve makbuz oluşmadı. [İzole tanı ve girişimler](faz-arsiv.md#halka-64--17-aralık-stok-sözleşme-3-ile-kontrollü-teslim-denemesi)

### Önceki planla farklar

- [17 Kasım §6–7](yol-haritasi-2026-11-17.md) ve CLAUDE.md §5 tarihsel dal durumunu taşıyor. PR #13 birleşti. Y1, Y4, Y7 ve kalp atışı değişikliklerinin kodu incelenen ana dalda mevcut. B-1’in eski engellerle birlikte kullanıcıya yansıması açık. Y4 baş ve kuyruğu koruyor, ortayı kaybedebiliyor.
- Eski Y5 teslim hedefi Y26’ya taşındı. Eski Y9 artık teslim sonrasına kalmıyor. Y6 kapsamında toplu kapatma yerine Y25 ile her kaydın kökeni izleniyor. Y3b için yeni şema kararı yok.
- [5 Kasım röntgeni](rontgen-2026-11-05.md) ve [Halka 42–57](faz-arsiv.md) tarihsel bağlamdır. Halka 57’deki “ilk kez” son paket için geçerli. Önceki paketlerde de gerçek test var. Önbellek bir başarılı kurulumu açıklayabilir, kalıcı çözüm kanıtı yok.

## D. Bu aşamada yapılmayacaklar

- Hataları saklayan PASS, test atlama, kapı gevşetme veya eski makbuzu yeniden etiketleme yapılmayacak. Sonuçların karşılaştırılabilirliği korunmalı.
- Açık kayıtlar toplu kapatılmayacak. Kayıt tekrarları kanıt zincirinin parçası. DB şeması değişmeyecek, dosya silinmeyecek, kayıp ZIP yerine başka baytlar konmayacak.
- Üretilen dizine elle girilmeyecek. Manager’a not gönderilmeyecek, plan onaylanmayacak. Yeniden doğrulama veya ücretli model denemesi başlatılmayacak. Aynı kaynağın gerekçesiz tekrarı yeni bilgi sağlamayabilir.
- Kaynak değişikliği, toplu refactor, bağımlılık ekleme, commit ve push yapılmayacak. README ve kılavuz düzeltmeleri yazma kapsamı dışında, çelişkiler burada kaydedildi.

## E. Açık ölçümler ve doğrulama sınırı

1. Son Docker hatası için hangi işlem, kuyruk süresi, süreç belleği, disk gecikmesi, ağ ve önbellek isabeti aynı zaman aralığında ölçülebiliyor? Başarılı hazır olma kontrolü geçmiş zaman aşımını açıklamaz.
2. Son paket için çakışma anında dinleyen süreç, maskelenmiş 400 gövdesi, kesilen TAP bölümü ve bağımsız inceleme sonucu eksik. Sabit port, minQuantity ve model etkisi kesin neden olarak kullanılamaz.
3. Eksik ZIP’lerin doğrulanmış yedeği, geçmiş teslimlerin bugünkü çalışabilirliği ve ücret tarifeleri bilinmiyor. Gerçek teslim başarısı için yeni projelerde aynı politika, ortam ve bütçe altında uçtan uca ölçüm gerekiyor.

### Bu incelemede çalıştırılanlar

- Kaynak ve Git karşılaştırması, Graphify JSON/HTML incelemesi, salt okunur SQL, kayıtlı arşivlerin SHA-256 kontrolü ve dar işlev denemeleri. Graphify CLI sorgusu yerel uv başlatıcısında çalışmadı. İlişkiler doğrudan graph.json üzerinden okundu.
- Backend’in izole koşucusunda 14 seçili süit geçti. Kapsam kesinti, girişimler, Worker sorgulama, şema, geliştirme yolu, altyapı, onarım, token, kalite politikası ve yeniden doğrulama. Geçici DB ve sahte Worker içeren testler canlı ürün kanıtı sağlamaz.
- Windows’ta jobBoundary, registryProxyCache, jobStoreLightweight ve jobStoreRecovery birlikte 40/41 geçti. Kuyruk testi geçti. Kota testinde ENOTEMPTY görüldü. registryProxyCache tek başına 12/12 geçti. İlk başarısızlık açık.
- Kullanıcı talebiyle Docker Desktop ve SSD yolu kullanılarak dev:docker başlatıldı. Chrome’da mevcut oturumla stok Sohbet ekranında ölçüm yapıldı. Diğer ekranlar koddan incelendi. Tam backend, frontend, E2E, macOS, canlı uygulama testleri, ZIP HTTP indirmesi ve yeni Worker işi yapılmadı.
- Hazırlık yanıtı önce 503, sonra ready oldu. 15:50 TR civarında yeniden 503 görüldü. Sonraki iki ready yanıtı 5.385 ve 3.929 ms sürdü. Ayrı bir docker info çağrısı 8.817 ms sürdü. Bir anlık Node os.freemem ölçümü toplam 8.112 MiB içinde 516 MiB boş bellek gösterdi. `execution/runtime.js:89–91` Docker ve imajı sorguluyor. `execution/limits.js:4` varsayılan hazırlık süresi 10.000 ms. Bu ölçümler aynı istekten gelmiyor ve geçmiş Docker hatasının nedenini kanıtlamıyor.
- 15:50 TR son DB kontrolünde girişim ve koşu sayılarında yeni hareket yoktu. Stok projesi paused, sözleşme 3 onaylı, 77 doğrulama koşusu ve 110 açık onarım kaydı vardı. `npm run graph` ve izole `test_graphify.js`, `test_p9_runner_inventory.js` kapanış denetimleri geçti.
