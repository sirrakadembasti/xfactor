# CLAUDE.md — XFactor Proje Anayasası ve Geliştirici Rehberi

> **ZORUNLU OTURUM VE ÇALIŞMA KURALI:**
> - **Her oturum başında graph (`graphify-out/`), doküman (`README.md`, `kullanici-kilavuzu.md`) ve faz arşivi (`docs/faz-arsiv.md`) güncelliğini git ile kontrol et; iş bitince ilgili kaynakları güncelle.**
> - Onay olmadan dosya silme, DB şeması değiştirme, toplu refactor yok; commit atma.
> - Değişiklikten önce ne yapacağını bir cümleyle söyle; mevcut stile uy, gereksiz kütüphane ekleme, kök nedeni çöz.
> - Bitince değişen dosyaları ve test yöntemini özetle.
> - Doküman veya *.md ile kod arasında çelişki varsa **KOD DOĞRUDUR**; çelişkiyi bildir ve dokümanı koda göre hizala.

---

## 1. Uygulamayı Güncel Kaynaklardan Öğrenme (Zorunlu)

Bu dosya çalışma kurallarını ve kısa devralma kaydını tutar. Ayrıntılı mimari, kullanım ve tarihsel kayıtlar aşağıdaki kaynaklardadır. Uygulama hakkında karar vermeden önce göreve ilişkin kaynakları oku:

1. **`README.md`:** Uygulamanın amacı, güncel yetenekleri, mimarisi, kurulum/çalıştırma akışı ve doğrulama kapsamı.
2. **`kullanici-kilavuzu.md`:** Kullanıcı yolculukları, onay/revizyon, hata ve kurtarma davranışları, arayüz ve teslim kuralları.
3. **`graphify-out/`:** `graphify-bilgi-notu.md`, `graphify-rules.md` ve `GRAPH_REPORT.md` dosyalarını oku; `graph.json` üzerinden ilgili düğüm ve ilişkileri incele. `graph.html` ilişki haritasını ve `GRAPH_TREE.html` dosya ağacını kullanarak modülleri ve bağımlılıkları anla. Güncelliği git geçmişi ve raporun üretim tarihiyle kontrol et. `manifest.json`/Python cache çıktısını ana mimari haritanın güncellik kanıtı sayma.
4. **Git geçmişi:** `git status --porcelain`, `git log` ve ilgili commit'lerin `git show` çıktılarıyla çalışma ağacını, son değişiklikleri ve ana dala alınan işleri incele. Commit başlığı tek başına davranış veya başarılı test kanıtı değildir.
5. **Göreve ilişkin belgeler ve kod:** Yukarıdaki kaynakların yönlendirdiği `docs/` kılavuzlarını, kayıtlarını ve ilgili kaynak dosyalarını oku. Gerektiğinde ajan talimatları için `x-agents/`, çalışma/test komutları ve sürümler için ilgili `package.json`, lockfile ve test koşucularına başvur.

- Okumayı dosya adlarını listelemekle sınırlama; ana akışları, güvenlik/kanıt sınırlarını, hata sonrası davranışları ve değişikliğin etkileyeceği modülleri anlamadan uygulamaya geçme.
- Belgeler veya grafik ile kod çelişirse ilgili kod yolunu incele; **kod otoritedir**. Çelişkiyi bildir ve ilgili dokümanı koda göre hizala. Grafiğin statik ilişkileri çalışma zamanı başarısını kanıtlamaz.
- Tarihli test raporlarını yeni çalıştırılmış sonuç gibi sunma. Atlanan kontrolleri ve doğrulamanın kapsamını koru.
- **Sayısal bilgi doğrulama:** Kapı, kontrol, test, modül, migrasyon, süre, sürüm veya limit sayısını yalnız dokümandan alıp güncel gerçek gibi sunma. Önce ilgili kod sabitlerini, koşullu üretim yollarını ve testleri incele; mümkünse sayıyı koddan hesapla ve ilgili testleri çalıştır. Sayının neyi saydığını açıkla: ana politika kapısı, koşullu zorunlu kontrol, benzersiz kontrol adı, koşu kanıt satırı, test dosyası/süiti veya test vakası birbirinin yerine kullanılamaz. Kaynak dosya/simgeyi, doğrulanan commit veya tarihi ve testin gerçek/mock/atlanmış kapsamını belirt. Canlı bir koşunun toplamı soruluyorsa o koşunun kayıtlarını incele; statik liste veya fixture beklentisinden canlı toplam çıkarma. Doğrulanamayan sayıyı belirsiz veya tarihsel olarak etiketle.
- Mimari ve iş kurallarını bu dosyaya yeniden kopyalamak yerine ilgili güncel kaynakları kullan; mevcut güvenlik, kabul, kurtarma ve veri bütünlüğü garantilerini zayıflatma.

---

## 2. Test ve Graphify Çalışma Kuralları

Kurulum, servis başlatma ve ortam yapılandırması için güncel README/kılavuzu izle; komutları ilgili `package.json` üzerinden doğrula.

### Test Komutları ve Kritik Test Kuralları
> **KRİTİK TEST KURALI:**
> 1. **Asla çıplak `node --test backend/tests/...` çalıştırma!** Backend testleri `backend/tests/preloadDatabase.js` ve `backend/tests/test_runner.js` tarafından sağlanan izole geçici ortam değişkenlerine (`DB_PATH`, `PROJECTS_ROOT`, `ARTIFACTS_ROOT`, `TRASH_ROOT`, `XFACTOR_TEMPLATE_DB_PATH`) ihtiyaç duyar.
> 2. `backend/tests/` altına yeni bir `test_*.js` dosyası eklersen **mutlaka `backend/tests/testInventory.js` içindeki `names` dizisine ekle**, aksi halde `assertCompleteTestInventory` anında hata fırlatır.

```powershell
# Tekil veya seçili backend testlerini hızlı çalıştırma (PowerShell):
$env:XFACTOR_TEST_RUNNER_FILES="test_project_state_rehydration.js,test_graphify.js"; npm --prefix backend test; Remove-Item Env:\XFACTOR_TEST_RUNNER_FILES

# Tam Backend test süiti:
npm --prefix backend test

# Execution Worker birim testleri:
npm --prefix execution test

# Gerçek Local Worker entegrasyon:
npm run test:local-worker

# Frontend birim testleri ve üretim build'i:
npm --prefix frontend run test:unit
npm --prefix frontend run build

# Playwright E2E testleri:
npm run test:e2e
```

### Bilgi Grafiği (Graphify) Güncelleme ve Sorgulama
```powershell
# Kaynak kod veya doküman değiştiğinde bilgi grafiğini yeniden üret (AST tabanlı, LLM maliyeti yok):
npm run graph

# Kurulu CLI sürümünün desteğini doğrulayarak odaklı sorgulama:
graphify query "<soru>"
graphify path "<BaşlangıçDüğümü>" "<HedefDüğüm>"
graphify explain "<DüğümAdı>"
```
- **Uyarı:** Python `graphify` CLI aracının cache/update mekanizması `graphify-out/graph.json`, `graph.html`, `GRAPH_TREE.html` ve `GRAPH_REPORT.md` dosyalarını üretmez; bu 4 dosyayı her zaman `npm run graph` (`backend/scripts/generate_graph.js`) üretir.

---

## 3. Kod Stili ve Geliştirme Kuralları

- **Runtime & Modül:** Runtime ve paket yöneticisi sürümlerini ilgili `package.json` ve lockfile üzerinden doğrula; mevcut ESM (`import`/`export`) modül düzenine uy.
- **Biçimlendirme:** Noktalı virgül (`;`) zorunlu, tek tırnak (`'...'`), LF satır sonu (`.gitattributes`), backend'de 4 boşluk / frontend'de 2 boşluk girinti.
- **Dil:** Arayüz metinleri, hata mesajları ve ajan yönergeleri Türkçe; kod sembolleri, durum sabitleri ve teknik log anahtarları İngilizce.
- **Geriye Dönük Uyumluluk Yasağı (Temiz Mimari):** Bozuk/eski verileri veya geçersiz durumları kurtarmak için sahte PASS veya gevşek shim bırakılmaz; tek kanonik şema ve fail-closed doğrulama uygulanır.
- **Modül Ayrıştırma Disiplini:** Modül taşırken mevcut dışa aktarımları ve çağrı noktalarını koru; gerekli yeniden dışa aktarımları (`export { ... } from ...`) ve ilgili test/Graphify bağlantılarını sürdür.
- **Bağımlılık Disiplini:** Kullanıcı onayı olmadan yeni npm paketi eklenmez; yerleşik Node.js modülleri (`node:crypto`, `node:sqlite`, `node:fs/promises`, `node:test`) tercih edilir.

---

## 4. Oturum Başı ve Oturum Sonu Kontrol Listesi

### Oturum Başında Çalıştırılacak Güncellik Kontrolü
```powershell
# 1. Son commit ve çalışma ağacı durumu
git status --porcelain
git log -5 --format="%h %ci %s"

# 2. Kaynakların (Graph, Dokümanlar) son commit zamanları
foreach ($f in 'CLAUDE.md','README.md','kullanici-kilavuzu.md','docs/faz-arsiv.md','graphify-out/graphify-bilgi-notu.md','graphify-out/graph.json','graphify-out/graph.html','graphify-out/GRAPH_TREE.html','graphify-out/GRAPH_REPORT.md') {
    "$f => " + (git log -1 --format="%h %ci" -- $f)
}
```
- Herhangi bir kaynak dosyadan sonra kod değişmişse veya `graphify-out/GRAPH_REPORT.md` üretim tarihi son kod değişikliğinden eskiyse o kaynağı **"eskimiş"** işaretle ve önce `npm run graph` ile grafiği güncelle.

### İş Bitiminde Zorunlu Kapanış Adımları
1. İlgili birim/entegrasyon testlerini çalıştır (`$env:XFACTOR_TEST_RUNNER_FILES="..."` veya tam süit).
2. `npm run graph` komutunu çalıştırarak `graphify-out/` çıktılarını güncelle ve `test_graphify.js` + `test_p9_runner_inventory.js` testlerinin geçtiğini doğrula.
3. Mimari, davranış veya akış değiştiyse `README.md`, `kullanici-kilavuzu.md` ve ilgili `docs/faz-arsiv.md` kayıtlarını güncelle. Devralma gerekiyorsa `CLAUDE.md` içindeki kısa durum ve açık iş kaydını yenile.
4. Değişen dosyaları ve doğrulama/test yöntemini kullanıcıya özetle. Kullanıcı testleri durdurduysa test başlatma ve doğrulamanın kapsamını açıkça belirt.

## 5. Devralma — 5 Kasım 2026 röntgeni

**2 Ocak 2027** [Geçerli yol haritası, mimari inceleme ve yeni oturum promptu](docs/ensonyolharitam.md).
**30 Aralık 2026** [Önceki yol haritası](docs/yeni-yol-haritam-2026-12-30.md).
**12 Aralık 2026** [Bağımsız inceleme ve onay bekleyen yeni yol haritası](docs/yeni-yol-haritasi-2026-12-12.md) · [Halka 58](docs/faz-arsiv.md#halka-58).
**17 Kasım mimari incelemesi ve sıradaki işler:** [docs/yol-haritasi-2026-11-17.md](docs/yol-haritasi-2026-11-17.md). Y1–Y9 görevleri, bulgular (B-1: npm 502 gibi altyapı hataları kaynak hatası sayılıyor) ve canlı veri özeti orada.

Güncel durum, bulgular ve yol haritası [docs/rontgen-2026-11-05.md](docs/rontgen-2026-11-05.md) dosyasındadır. Oturuma başlamadan önce şu dört noktayı bil:

- **Faz 0 kapandı (5 Kasım):** 29 Ekim'den bu yana commit edilmemiş çalışma, [PR #3](https://github.com/sirrakadembasti/xfactor/pull/3) ile `main`'e alındı (merge `17bac2e`). Beş CI işinin hepsi yeşil: üç işletim sisteminde `local-worker`, `test` (backend, frontend, E2E, Docker worker) ve `production-image`. Bu, 29 Ekim'den beri ilk tamamen yeşil CI. PR sırasında düzeltilenler:
  - Üç bozuk test.
  - Takma adlı geçici dizin (macOS `/private/var`, Windows 8.3) için kanonik workspace tabanı. Bu hata yüzünden yerel worker macOS'ta hiç çalışamıyordu.
  - Kapsamsız worker izlenebilirliği artık `skipped`; backend otoriter kalıyor. Eskiden normal doğrulamalar hiç kabul edilemiyordu.
  - Ubuntu Chromium sandbox ayarı.
  - `npm audit`: backend patch yükseltmeleri, frontend vitest 4.1.12.
  - Dashboard E2E ve Docker tarayıcı testlerinin hizalanması.

  Ayrıntılar röntgen raporunun Faz 0 bölümünde. Ara commit'ler tek başına test geçmeyebilir; tam süit `17bac2e` üzerinde geçer.
- **Faz 1 kapandı (6 Kasım):** [PR #4](https://github.com/sirrakadembasti/xfactor/pull/4) `main`'e alındı (merge `70882b9`); beş CI işinin hepsi yeşildi. Yapılanlar:
  - Üretim `admin/xfactor` hesabını oluşturmuyor. Hiç yönetici yoksa ya da bir yönetici varsayılan parolayı kullanıyorsa açılmıyor (`auth.js:assertProductionAdminCredentials`). Kullanıcı kararıyla asgari parola uzunluğu 6'da kaldı.
  - İki geliştirme profili de her koşuda rastgele worker token'ı üretiyor.
  - Worker iş iptali `projectId` kapsamlı; yanıtlar JSON.
- **Faz 2 kapandı (7 Kasım):** [PR #5](https://github.com/sirrakadembasti/xfactor/pull/5) `main`'e alındı (merge `e348566`); beş CI işinin hepsi yeşildi. Migrasyon 18 eklendi ve canlı DB'ye uygulandı (önce `VACUUM INTO` yedeği alındı: `backend/data/maintenance-backups/pre-migration-18-*`). Değişiklikler:
  - Yetki yalnız `project_owners`'tan okunuyor; `owner_id` ve sahte `legacy-local-owner` kaldırıldı.
  - Durum ve rol alanlarına CHECK eklendi.
  - Attempt, koşu ve mesaj bağlantıları FK ile korunuyor.
  - Onarım kayıtları açık `origin` taşıyor (statik denetim artık `run_id`'ye attempt yazmıyor).
  - Ölü iki tablo kaldırıldı.

  Zaman biçimi birleştirme (V-4) kullanıcı kararıyla kapsam dışı. Yeni kural: `repair_issues` yazan her kod `origin` vermek zorunda; yeni bir durum değeri eklenecekse yeni bir migrasyon gerekir (`MIGRATION_18_VALUES` ile kod sabitlerinin uyumunu `test_schema_canonical_constraints.js` denetler).
- **Faz 3 kapandı (14 Kasım):** [PR #6](https://github.com/sirrakadembasti/xfactor/pull/6) `main`'e alındı (merge `ec299fe`); beş CI işinin hepsi yeşildi. Yapılanlar:
  - `releaseWorkflowLease` geçersiz terminal durumu reddediyor ve veritabanı hatalarını log'a yazıyor.
  - `executionClient` her worker isteğini 60 sn ile sınırlıyor (`WORKER_REQUEST_TIMEOUT`).
  - Gözlemlenebilirlik yanıt şekilleri `routes/observabilityShapes.js`'te tek kaynakta toplandı.
  - İstemcisiz dokuz uç, kullanıcı kararıyla kılavuzda iç ve teşhis API'si olarak belgelendi.
  - CI notu: `ubuntu-latest` artık `ubuntu-26.04` ve `bwrap` kurulu geliyor. Sandbox'ın yokluğunu sınayan testler makinedeki araçlara güvenmemeli; kullanılamaz bir adapter'ı açıkça vermeli.
- **Faz 4 kapandı (15 Kasım):** [PR #7](https://github.com/sirrakadembasti/xfactor/pull/7) `main`'e alındı (merge `c25e721`); beş CI işinin hepsi yeşildi. Onarım, inceleme ve yeniden doğrulama rotaları `projectRepairRoutes.js`'e taşındı (`projectRoutes.js` 1.177 satır). Yardımcılar `engine/workflowSupport.js`'e, kalite/Tester ve kabul aşamaları `engine/stages/qualityStage.js` ile `acceptanceStage.js`'e çıkarıldı (`workflow.js` 920 satır). `executionClient.js` backend stiline getirildi. `agents/tester.js` (1.280) ve `services/reconciliationService.js` (1.240) kullanıcı kararıyla bu fazda bölünmedi. Yerelde backend, local-worker (208/208), frontend (153/153), build ve E2E geçti.
- **Yol haritası sırası:** Faz 0 ✅ (zemin: commit ayrıştırma ve kırık testler) → Faz 1 ✅ (güvenlik: üretimde varsayılan admin, sabit dev token) → Faz 2 ✅ (şema: sahiplik tek kaynak, CHECK/FK, migrasyon 18) → Faz 3 ✅ (API sözleşmesi: worker zaman aşımı, yanıt şekilleri, lease hataları) → Faz 4 ✅ (modül disiplini: onarım rotaları, workflow aşamaları) → Faz 5 (stok-takip teslimi).
- **Faz 5, 1. bölüm kapandı (16 Kasım):** [PR #8](https://github.com/sirrakadembasti/xfactor/pull/8) `main`'e alındı (merge `6e852a0`); beş CI işinin hepsi yeşildi. Bu bölüm platform düzeltmelerini içeriyor, `stok-takip-1` teslim edilmedi. Teslim çalışması `faz-5/stok-takip-onarim` dalında sürüyor. Ayrıntılar: Kullanıcı kararıyla `stok-takip-1` sözleşme 3 ile sürüyor; sözleşme 4 taslağı 15 Kasım'da yeni uçla reddedildi (önce yedek: `backend/data/maintenance-backups/pre-contract-4-reject-*`). Bunun için uygulamaya sahip yetkili `POST /api/projects/:id/contracts/:revision/reject` ucu (`routes/projectContractRoutes.js`) ve arayüzde **Taslağı Reddet** düğmesi eklendi. Proje yanıtı her durumda `pendingContract` taşıyor.
  - **Sınırlı onarım (15 Kasım):** `test-helper.ts` servis imzaları ve `app.ts` onarıldı. En iyi koşu `cf9d06d6` (yerel worker): 67 PASS; derleme, lint, servisler, API ve tarayıcı geçti. Yolda düzeltilen platform hataları: onarım önerisi bağlamı (`0852a1c`), minimax düşünmesi (Manager `d0f13fa`, Coder `2bb5e45`, inceleme `19436d1`), `npm test`'e demo parolaları (`1a471a1`).
  - **Kilit hatası — açık, izleniyor:** Sağlıklı yürütmeler `workflow.execution_fenced` ile düşüyor ve proje `implementation_finished`'te kalıyor; `POST /pause` ile kurtarılıyor. Dört olayda kalp atışı 39, 58, 68 ve 91 sn yazılmadı.
    - Kalp atışı artık kendi SQLite bağlantısı olan bir `worker_thread`'den yazılıyor (`startLeaseHeartbeat`, `backend/workflowHeartbeatWorker.js`, `d6eeb75`). Bu, ana döngü takılmalarına karşı koruyor ama sorunu çözmedi: 19:04'teki olayda iş parçacığının yazımı ana iş parçacığı kilidi düşürdükten 0,5 sn sonra gerçekleşti. Yani yazım veritabanı kilidinde bekletiliyordu.
    - Tanılama logları eklendi (`80584ce`): `workflow.lease_check_failed` (kalp atışı yaşı, açık işlem, çağıran yığın) ve `workflow.heartbeat_write_failed` / `heartbeat_write_slow`.
    - Sonraki iki koşuda olay yaşanmadı; yalnız 3,2 sn'lik yavaş bir yazım görüldü. Olay tekrarlarsa bu loglar nedeni gösterecek.
  - **16 Kasım Docker turları:** Test süresi 5 dk'ya çıktı (`c35777c`). Docker'da test çıktısı artık korunuyor (`9bb0b5a`). Başarısız TAP testleri öneriye taşınıyor (`f9cee10`). Coder'a bir kez biçim düzeltme hakkı verildi (`8c870fe`).
    - En iyi Docker koşusu `39be2bde`: 83 PASS; 20 testin 19'u geçti. Tek hata, `system.test.js:563`'teki test: Next.js'in React 18 uyarısını içeren `stderr`'i boş bekliyordu.
    - Sonraki üç minimax onarım turu geriledi. Önce `test-helper.ts:98`'de stok hareketi tip hatası geri geldi. Ardından geniş bir öneri yeni `tests/browser-fixture.mjs`'i sözdizimi hatalı yazdı.
    - Son koşu `cd49324b`: 20 PASS. Kaynaklarda bu hatalı dosyalar duruyor.
- **Faz 5, 2. bölüm (16–17 Kasım, `faz-5/stok-takip-onarim`):** Kullanıcı kararı: orta seviye model (MiniMax) de ürün çıkarabilmeli; ret nedenleri modele verilir, kurallar gevşetilmez. Eklenenler: öneri düzeltme turları (önceki ret nedenleriyle), bağlam boyutu ayrıntısı, Coder çıktısının sözdizimi denetimi, değişmeyen hedef kaydı, worker'da `typecheck_artifact` sondası (yalnız yol gösterici, kanıt değil), fikstür hata ayrıntısı, onarım geçmişi kontrol noktası (`compactLineage`, öncesinde DB yedeği `pre-lineage-checkpoint-*`). Ayrıntı: faz arşivi Halka 42.
  - **Son koşu `76dccdd0`:** 83 PASS, 4 FAIL, 3 BLOCKED. Servisler, smoke ve tarayıcı kapıları geçti. Kalan: uygulama test süitinde iki tarayıcı testi ("Promise resolution is still pending"); gereksinim/dil/izlenebilirlik son bağımsız incelemeyi bekliyor (kalan hak 1). Test çıktısı kanıtı baştan ~16 KB'ta kesiliyordu; 17 Kasım'da `faz-6/y4-test-cikti-kuyrugu` dalında baş + kuyruk tutulacak şekilde düzeltildi (Halka 44).
  - **17 Kasım turu (plan `0ac94194`):** Beş hedef yazıldı (Prisma `minQuantity`, ürün servisi/validasyonu, `tests/repair-fixture.ts`, `tests/requirements-repair.test.js`), altıncıda (`tests/browser-journey.test.js`) bağlam aşımıyla durdu. Bu kaynaklar henüz doğrulanmadı. Neden: aynı turda oluşturulan dosya öneri ölçümüne girmiyordu; artık önceki hedefler için 16 KB pay ayrılıyor (`controlledRepairBatchGrowth`).
  - **17 Kasım koşuları:** `76dccdd0`'dan sonraki koşular kaynağı sınamadı veya kapanmadı: `7aea86b1` (typecheck/build, `test-helper.ts` TS2345), `a0e40be7` (npm 502; kaynak sınanmadı), ardından 14:59–15:45 UTC arasında üç koşu daha `failed` (`88674954`, `019ab6fd`, `21f4e53d`; nedenleri incelenmedi). 18 Kasım'da `stok-takip-1` için 99 açık onarım kaydı okundu (4 `verification_blocker`, 95 `worker_rejection`); sayı koşularla değişir.
  - **Faz 6 (17 Kasım, kod bitti, `main`'e alınmadı):** `faz-6/y1…y8` dalları `faz-5/stok-takip-onarim` üstünde tek zincirdir: altyapı hatası yeniden denemesi (Y1), kanıtta baş + kuyruk (Y4), transaction'larda `await` yok (Y2), kilit ölçümü logları (Y3a; kök neden hâlâ ölçülmedi, B-3), Worker iş deposu (Y7), belgeler (Y8). Ayrıntı: faz arşivi Halka 43–47. Çalışan backend ve worker bu değişikliklerden sonra yeniden başlatılmadan etkisi yoktur.
  - **Veritabanı konumu (18 Kasım):** Canlı DB SSD'ye taşındı: `C:\Users\ahmet\xfactor-data\projects.db`. Sunucu `DB_PATH` ortam değişkeniyle başlatılmalı (`backend/.env` işe yaramaz); `DB_PATH`'siz başlatma `backend/data/projects.db`'yi (bayat, 18 Kasım 02:28 anı) açar. Yedek: `backend/data/maintenance-backups/pre-db-move-20261117T232851Z/`. Ayrıntı: faz arşivi Halka 50–51.
  - **19–20 Kasım:** Yedi hedefli onarım (plan `2e302b63…`) uygulandı, ama sonraki doğrulama ve altı yeniden doğrulamanın hiçbiri kaynağı sınayamadı (15 dk `clean_install` zaman aşımı üç kez, `Docker operation timed out` iki kez, `E504` bir kez). Onarımın etkisi bilinmiyor; kaynak değişikliklerinin geri alma yolu yok (Y9). Ana makinede registry erişimi ~3 KB/sn ölçüldü, boş RAM ~1 GB, Docker yavaştı. Docker adaptörü başarısız komutta hata fırlattığı için geçici registry hatası yeniden denemesi bu yolda çalışmıyordu; `packageVerifier.js` artık fırlatılan hatayı (zaman aşımı hariç) sonuca çevirir. Ayrıntı: README "19–20 Kasım 2026 durumu".
  - **Açık:** Yerel Windows worker'da `spawn('npm')` ENOENT veriyor (27 Kasım'da yeniden üretildi ve nedeni bulundu: Windows'ta kabuksuz `spawn('npm')` yalnız `.exe`/`.com` bulur, worker PATH'ine ise yalnız `npm.cmd` konuyor; sorun üretilen uygulamanın testlerinde, Docker profilini etkilemez. Ayrıntı: yol haritası B-10). Proje `paused`, teslim yok. Sonraki adım: ağ/Docker düzelince `POST /reverify` (sözleşme kimliği gövdede; istekte `Origin` ve `x-xfactor-csrf: 1` başlıkları gerekir) ile yalnız doğrulamayı çalıştırmak; Docker kayıt proxy'sine kalıcı tarball önbelleği eklendi (27 Kasım, Halka 54; imaj yeniden derlenmeli, ilk koşu yine yavaş olabilir). Sunucu `DB_PATH=C:\Users\ahmet\xfactor-data\projects.db` ile başlatılmalı. **11–12 Aralık:** Docker imajı yeniden derlendi ve servisler `dev:docker` ile açıldı; `xfactor-registry-cache` volume'u yazılabilir (isabet oranı hâlâ görülmedi). Yeniden doğrulama koşuları Duraklat'la (22:51, 23:08 TR) ve sunucu yeniden başlamasıyla (23:38 TR) kesildi; hiçbiri sonuç üretmedi. Yetim koşular için Halka 55, çıkışsız proje durumu için Halka 56. Canlı DB'deki yetim koşular yedekle kapatıldı (`backend/data/maintenance-backups/pre-orphan-close-20261211T204014Z`). `stok-takip-1` şu an `paused`; **Yalnız Yeniden Doğrula** sohbet ekranında görünmeli. Koşu sürerken backend dosyalarına dokunma ve dal değiştirme (`--watch` sunucuyu yeniden başlatıp koşuyu keser). PR #13 (Halka 55/56) açık; #14 (`ws` 8.23.2) `main`'e alındı. **12 Aralık:** önbellek ısıtılınca `clean_install` ~48 sn'de geçti ve ilk kez gerçek test çıktısı alındı: üç kaynak hatası (port 3001, `repair-fixture.ts` üst düzey `await`, `requirements.test.js` 400 yanıtları). "Mevcut düzeltmeleri incele" düğmesi yalnız 19 Kasım'da yamalanmış defteri yeniden inceler, onarım yapmaz; yeni öneri düğmesi arayüzde çıkmadı (neden bulunamadı). Proje `paused`, kullanıcı kararıyla durduruldu. Ayrıntı: faz arşivi Halka 57; Manager notu `docs/revizyon-notu-stok-takip-1-2026-12-12.md`.

## 5a. Devralma — 4 Kasım 2026

XFactor, Manager sohbetinden onaylı sözleşmeye ve tek dosyalık üretim görevlerine ilerler. Backend görev, checkpoint, paket ve kabul kayıtlarını yönetir. `execution/` bağımsız Worker ile kurulumu, derlemeyi, API'yi ve Chromium akışlarını sınar. Frontend, Manager, Kalite Paneli, DAG ve log ekranlarını sunar. Kabul, güncel kaynaklara bağlı zorunlu kanıt ve kalıcı teslim makbuzu gerektirir. Başlangıç noktaları `backend/engine/workflow.js`, `backend/verification/artifactVerifier.js`, `execution/server.js` ve `frontend/src/App.jsx`.

Son geliştirmeler aynı sözleşmede yeniden doğrulama, tek dosya hedefleriyle sınırlı onarım, bağımsız kanıt incelemesi ve canlı Worker ilerlemesi üzerinde yoğunlaştı. `backend/engine/controlledRepairs.js`, `controlledRepairLineage.js`, `controlledSemanticPlan.js` ve `backend/routes/projectRepairRoutes.js` onarım zincirini kurar. `frontend/src/components/DashboardView.jsx` ve `ExecutionProgress.jsx` geçmişi ve canlı komutları gösterir. `execution/browserRunner.cjs` rol girişinde geçici test parolası kullanır. `execution/registryProxy.js` eksik paket aktarımını kaydeder. Bu belge commit'i platform kaynak değişikliklerini kapsamıyor. Devralırken çalışma ağacını kontrol et.

**Açık iş:** `stok-takip-1` duraklatıldı, sözleşme 3 onaylı ve son iki test dosyası XFactor tarafından yazıldı. `7893b21a` koşusunda API, dört rol senaryosu ve sistem testi komutu geçti. Daha yeni `3269a25b` koşusu 21 PASS, 7 FAIL, 7 BLOCKED ile kapandı. `tests/test-helper.ts` gerçek servis türlerine uymadığı için TypeScript ve derleme başarısız, dolayısıyla güncel paket için API ve tarayıcı kanıtı oluşmadı. Gereksinim bağları ve Türkçe arayüz incelemesi açık. Ayrıntı [faz arşivinde](docs/faz-arsiv.md#halka-32--4-kasım-stok-takip-devralma-kaydı).

Kullanıcı yeniden yetki verdiğinde önce güncel koşu ve aktif Worker durumunu doğrula. Sözleşme 3 ve mevcut üretim kayıtlarını koruyarak yalnız XFactor'ın sınırlı onarım akışıyla test yardımcısının servis imzalarını düzelt. Üretilen proje dizinine elle girme veya kaynaklarını değiştirme. Ardından gerçek davranışa dayalı gereksinim bağlarını ve bağımsız Türkçe arayüz kanıtını tamamla. RootLayout için gerçek prerender, lint için gerçek React bileşenlerinde etkin ESLint kuralı gerekir. Güncel bağımsız koşu ve makbuz gelmeden teslim bildirimi yapma. Bu devirde hedef kullanıcı isteğiyle duraklatıldı ve yeni test çalıştırılmadı.
