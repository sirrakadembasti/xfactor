# XFactor en son yol haritası (2 Ocak 2027)

Geçerli yol haritası budur. [30 Aralık haritasının](yeni-yol-haritam-2026-12-30.md) açık işlerini (Y26, Y27, Y28, Y33, Y35) devralır, yeni işleri Y36'dan numaralar. Yeni sohbet için prompt 8. bölümdedir.

İncelenen kod: `main` `448e02e`. İnceleme sırasında kaynak kod değişmedi. Ölçümler kullanıcının Windows makinesinde, canlı veritabanının geçici kopyasında yapıldı. Makine yavaş olduğundan süreler mutlak değil, oran olarak okunmalı.

## 1. Özet

1. **Temel sağlam.** Katmanlar, yetki, migrasyonlar, kanıt zinciri ve CI iyi durumda. Baştan yazma veya toplu refactor gerekmiyor.
2. **Arayüz yavaşlığının iki kök nedeni bulundu (S1, S2).** İkisi de küçük düzeltmelerdir ve sunucunun tamamını bekletir.
3. **Asıl ürün riski teslim oranı.** Kayıtlı 120 doğrulama koşusunun 6'sı `verified`. Yeni özellikten önce Y33 denemesi sonuçlanmalı.
4. **Test sayısını azaltmak gerekmiyor.** CI'da 185 backend süiti 52 saniyede bitiyor. Yavaşlık tekrar koşan Worker testlerinden ve yerel makineden geliyor.

## 2. Durum

| Konu | Durum |
| --- | --- |
| Kod | `main` = `origin/main` = `448e02e`, beş CI işi yeşil (31 Aralık) |
| Tamamlanan | Y29, Y30, Y31, Y32, Y34 ve `ws` 8.23.4 |
| Çalışma dalı | `docs/y33-kucuk-proje`; push edilmedi |
| Canlı DB | `C:\Users\ahmet\xfactor-data\projects.db`. `backend/data/projects.db` bayat |
| Projeler | 4 `completed`; `stok-takip-1` ve `emlak-yonetim-1` `paused` |
| Model | Etkin profil `gemini-4-helium` (31 Aralık kaydı) |
| Ortam | 1 Ocak'ta sunucu ve Docker kapalıydı, C: diskinde 6,8 GB boş yer vardı |

## 3. Sorunlar

Etiketler: **Ölçüldü** (çalıştırıldı), **Okundu** (koddan görüldü, çalışırken sınanmadı).

### Backend ve performans

**S1 · Yüksek · Ölçüldü: Tarih biçimleme proje ekranını yavaşlatıyor.**
`formatDBDate` (`backend/db.js:153`) her çağrıda yeni biçimleyici kuruyor. `getProject` bunu her sohbet mesajı için çağırıyor. `stok-takip-1`'de (597 mesaj) `getProject` 370–660 ms sürdü ve profilde sürenin yaklaşık %88'i bu işlevdeydi. İş senkron olduğu için o sırada başka istek, WebSocket iletisi ve kalp atışı denetimi de bekler. Ayrı bir denemede 597 biçimleme 243 ms, paylaşılan tek `Intl.DateTimeFormat` ile 2 ms sürdü.

**S2 · Yüksek · Ölçüldü: Duraklatılmış projede her log isteği diski yeniden tarıyor.**
`GET /:id/logs` (`projectRoutes.js:522`), proje `paused` veya `verification_failed` ise her seferinde üretim klasörünü senkron okuyor. İlk istek 20,6 sn, dosya önbelleği ısındıktan sonra 0,9–2,6 sn sürdü. Sunucu bu sırada kilitlenir. Üstelik bir GET isteği veritabanına yazıyor.

**S3 · Yüksek · Okundu, hata deseni ayrıca çalıştırıldı: Yakalanmayan hata sunucuyu kapatabilir.**
`rehydrateProjectLogsFromDisk` `async`, ama `projectRoutes.js:533` onu `await` olmadan çağırıyor. Hata çevredeki `catch`'e düşmez. `unhandledRejection` dinleyicisi de olmadığından Node süreci sonlandırır. Aynı desenin küçük bir örneği çıkış kodu 1 ile kapandı. Gerçek sunucuda yaşandığına dair kayıt aranmadı.

**S4 · Orta · Okundu: `BEGIN` hatası yutuluyor** (eski N6).
`reconciliationService.js:621–625` ve `1013–1017`. İşlem açılamazsa kayıtlar tek tek yazılır; yarıda kalan iş geri alınamaz. S3 ile aynı kod yolunda.

**S5 · Orta · Ölçüldü: Proje detayı fazla veri taşıyor.**
`stok-takip-1` yanıtı 310 KB. Bunun büyük bölümü sohbet geçmişinin tamamı. Her `project_state_updated` iletisinde yeniden indiriliyor. Yanıtlar sıkıştırılmıyor. `workflow_state` tek JSON alanında 484 KB; 440 KB'ı onarım kaydı. Her okuma ve yazmada bütünü işleniyor.

**S6 · Orta · Ölçüldü: Test süresi kaydedilmiyor** (eski N6).
54 `test_suite_execution` kaydının 53'ünde başlangıç ve bitiş aynı. Neden: Worker komut sonucu (`execution/runtime.js:229`) zaman taşımıyor, `testInfrastructureVerifier.js:121` de bulamayınca şimdiki zamanı yazıyor.

**S7 · Orta · Okundu: `DB_PATH` unutulursa bayat veritabanı sessizce açılıyor.**
`backend/db.js:32`. Kullanıcı bu tuzağa düşebilir; her yeni terminalde değişkeni elle vermesi gerekiyor.

**S8 · Düşük · Okundu: Modül sınırları.**
- İki içe aktarma döngüsü var: `db.js ↔ workflowAttempts.js ↔ repositories/*` ve `auth.js ↔ projectRepository.js`.
- `contracts/` ve `verification/` katmanları 7 yerde `engine/`'e bağlı.
- `createProjectRouter` (39 bağımlılık) ve `engine/workflow.js` (39 bağımlılık) en yoğun dosyalar. En uzun dosyalar: `agents/tester.js` 1.280, `reconciliationService.js` 1.263, `projectRoutes.js` 1.183 satır.

### API ve model entegrasyonu

**S9 · Orta · Hesaplandı: İstek sınırı normal kullanımda aşılabilir.**
Kalite Paneli açık bir sekme dakikada yaklaşık 35 istek atıyor (liste 15, ilerleme 12, koşular 4, detay 4). Sınır IP başına dakikada 100 (`server.js:175`). Üç sekme açıkken 429 beklenir. Giriş sınırı da başarılı girişleri sayıyor, oysa iletisi "başarısız giriş" diyor.

**S10 · Orta · Okundu: Model yeniden denemesi kör.**
`backend/llm.js:36` 429'da 1 ve 2 saniye bekliyor; sağlayıcının `Retry-After` başlığını okumuyor. Daha uzun süren bir kota sınırında üç istek de boşa gider.

**S11 · Orta · Ölçüldü: Token kaydı karar vermeye yetmiyor.**
`project_llm_usage` yalnız sağlayıcı ve token tutuyor. Model, ajan rolü, süre ve girişim yok; kredinin hangi aşamada harcandığı görülemiyor.

**S12 · Düşük · Okundu: Sözleşme iki yerde.**
Yanıt şekilleri backend'de, beklentiler frontend'de ayrı yazılı. Ortak tip veya otomatik denetim yok.

### Arayüz ve tasarım

Bu bölüm koddan çıkarıldı; ekranlar bu incelemede tarayıcıda açılmadı.

**S13 · Orta: `App.jsx` çok sorumluluk taşıyor.** 1.062 satır ve 24 `useState`. Oturum, proje, WebSocket, DAG ve rozetler aynı bileşende. Her log paketi bütün ağacı yeniden hesaplatıyor.

**S14 · Orta: Tarayıcı pencereleri kullanılıyor.** Yeniden adlandırma, silme, taslak reddi ve hatalar `prompt`, `confirm`, `alert` ile gösteriliyor (6 yer). `CreateProjectDialog` ve `uiError` şeridi zaten var, aynı desen kullanılabilir.

**S15 · Düşük: Okunabilirlik.** 41 satırda 9–11 px yazı var. `Inter` yazı tipi adı verilmiş ama yüklenmiyor. Sekme başlığı hâlâ "App Builder Dashboard".

**S16 · Düşük: Tek paket.** Arayüz tek 425 KB JavaScript dosyası (sıkıştırılmamış). Akış şeması kütüphanesi, o ekran açılmasa da iniyor.

**S17 · Düşük: Saat dilimi.** Kalite ekranları tarayıcı ayarını, `formatDBDate` sunucu saatini kullanıyor. Konteynerde saatler 3 saat geri görünebilir. `claude/sleepy-edison-d30642` dalındaki hazır commit (`bad8653`) bunu çözüyor ama S1'i çözmüyor.

### Süreç ve araçlar

**S18 · Orta: Statik denetim yok.** Hiçbir `package.json`'da lint komutu yok. S3 gibi hataları "beklenmeyen promise" kuralı yakalardı; bu kural tip bilgisi ister.

**S19 · Düşük: Belgeler büyük ve kopyalı.** `CLAUDE.md` 25 KB ve her oturumda okunuyor; çoğu tarihsel kayıt. `AGENTS.md` onun ayrışmış, git'e eklenmemiş kopyası.

**S20 · Düşük: Kalıntılar.** 32 yerel dal (`main` dahil), üç stash ve iki `prunable` worktree duruyor.

**S21 · Düşük: Açık bilinmeyen.** PR 20'nin ilk CI koşusunda Windows paket testi (`browser_management_interaction`, `phase=navigate`) bir kez düştü, yeniden koşuda geçti. Neden bulunmadı.

### Şüphelenilip elenenler

- **Proje listesi sorgusu:** hafif. Veritabanı okuması 0,2 ms ve 1 KB. 4 saniyelik sorgu veritabanını yormuyor.
- **Eksik indeks:** ciddi değil. Kanıt sorgularının çoğu `contract_id` ile mevcut indeksi kullanıyor. Yalnız `run_id` ile arayan birkaç sorgu tabloyu tarıyor (31 ms).
- **LLM yönetimi rotalarında CSRF:** korunuyor.
- **Ölü modül:** `contracts/traceability.js` ve `uiLanguageCatalogue.js` kullanılıyor.

## 4. Testler: azaltmalı mı?

**Hayır, sayıya bakarak test silmeyin.** Ürünün vaadi kanıttır ve testler ucuzdur.

| Grup | Dosya | CI süresi |
| --- | ---: | --- |
| Backend | 185 süit, yaklaşık 37 bin satır | 52 sn |
| Frontend | 14 dosya | 15 sn |
| E2E | 7 vaka | 14 sn |
| Worker + Docker | 37 dosya; `test` işinde imaj derlemesi dahil | 179 sn |
| Yerel Worker | üç işletim sisteminde | 85 / 88 / 160 sn |

Düzeltilmesi gereken sayı değil, yapı:

- **Tekrar koşma:** `execution/` birim testleri CI'da dört kez koşuyor: üç işletim sistemi ve Docker işi. `scripts/test-worker.mjs` iki entegrasyon kipinde de bütün birim testlerini ekliyor. Docker işinde yalnız Docker testlerini koşmak güvenli kazançtır; Ubuntu'da birim testleri zaten koşuyor.
- **Adsız testler:** Yaklaşık 150 backend süitinde adlandırılmış vaka yok (kaba sayım). `test_backend.js` 209 doğrulamayı tek akışta yapıyor; ilk hata kalanları gizler. Dosyaya dokunulduğunda vakalara ayrılmalı, toplu çevrilmemeli.
- **Kaynak metni sınayan testler:** 5 dosya. En belirgini `test_p2_frontend.js` (36 doğrulama): davranış değil, kod metni arıyor ve masum düzenlemede kırılır. Davranışı Vitest veya E2E'de karşılanan satırlar tek tek kaldırılabilir.
- **Adlandırma:** `p0`–`p9` ön ekleri konuyu anlatmıyor. Yeni dosyalar konuya göre adlandırılmalı.

Silme kuralı: bir test ancak aynı davranışı sınayan başka test gösterilirse ve kod bilerek bozulduğunda o test düşüyorsa silinir. Kapsam örtüşmesi bu incelemede ölçülmedi.

## 5. Yapılacak işler

| Sıra | İş | Kaynak | Bitti ölçütü |
| ---: | --- | --- | --- |
| 1 | **Y36 Sunucuyu kilitleyen iki yol.** `formatDBDate` paylaşılan biçimleyici kullansın, saat dilimi `Europe/Istanbul` olsun. Log kurtarma her GET'te değil, yalnız log yokken veya açılışta çalışsın. Çağrı `await` edilsin. | S1, S2, S3, S17 | Aynı DB kopyasında `getProject` en az 5 kat hızlı. Duraklatılmış projede ikinci log isteği diske bakmaz. Kurtarma hatası sunucuyu kapatmaz; testle gösterilir |
| 2 | **Y33 Küçük proje denemesi.** [Hazır istek ve adımlar](y33-kucuk-proje-denemesi.md). | Özet 3 | `completed`, güncel makbuz, özeti eşleşen ZIP. Olmazsa ilk takılan aşama kanıtıyla yazılır. Süre, token, girişim sayısı kaydedilir |
| 3 | **Y27 Ölçüm.** Worker sonucu başlangıç ve bitiş taşısın. Kalan: eksik loglar yeniden bağlantıda bir kez gelsin. | S6 | Yeni koşuda süre sıfırdan büyük |
| 4 | **Y28 İşlem hataları.** `BEGIN` hatası görünür olsun; dış işlem ayrı ele alınsın. | S4 | Kilitli DB testi hata verir, yarım kayıt kalmaz |
| 5 | **Y37 Yanlış veritabanı koruması.** Başlangıçta açılan DB yolu loglansın; geliştirmede `DB_PATH` yoksa açık uyarı çıksın. | S7 | `DB_PATH`'siz açılışta uyarı görünür |
| 6 | **Y26 Stok teslimi.** Hazır tek dosyalık öneri: `tests/browser-journey.test.js`. | Eski harita | Makbuz ve ZIP. **En çok 2 onarım turu**; olmazsa park edilir, temiz üretim kullanıcıya sunulur |
| 7 | **Y38 Model katmanı.** `Retry-After` okunup toplam süreyle sınırlansın. Kullanım kaydına model, rol, süre eklensin. | S10, S11 | 429 testi başlığa uyar. Aşama başına token raporlanır. **Şema değişir, onay ister** |
| 8 | **Y39 Veri trafiği.** Sohbet sayfalansın, detay ile sohbet ayrılsın. İstek sınırı kullanıcı başına ve okuma/yazma için ayrılsın. | S5, S9 | Detay yanıtı 50 KB altında. Üç sekmede 429 yok |
| 9 | **Y40 Arayüz.** Tarayıcı pencereleri yerine uygulama içi pencere. `App.jsx`'ten oturum, WebSocket ve proje verisi hook'lara ayrılsın. Akış ekranı gerektiğinde yüklensin. En küçük yazı 12 px. | S13–S16 | Mevcut testler geçer. Klavye ile silme ve yeniden adlandırma çalışır. Ekranlar tarayıcıda görülür |
| 10 | **Y41 Test ve CI düzeni.** Docker işinden tekrar eden birim testleri çıkarılsın. | Bölüm 4 | Her birim testi CI'da her işletim sisteminde bir kez koşar; toplam kapsam aynı |
| 11 | **Y42 Statik denetim.** Yalnız hata bulan dar kurallar. | S18 | S3 benzeri bir örneği yakalar. **Yeni paket, onay ister** |
| 12 | **Y35 Belgeler ve kalıntılar.** `CLAUDE.md` §5 kısaltılır, tarihçe arşivde kalır. Dal, stash ve worktree listesi onaya sunulur. | S19, S20 | `CLAUDE.md` §5 tek ekrana sığar |

S8 için ayrı iş açılmadı. Döngüler ve büyük dosyalar, o dosyada zaten iş yapılırken küçük adımlarla çözülmeli. S12 ve S21 izlenir.

## 6. Yöntem önerileri

**Backend**
- İstek yolunda senkron disk işi yapma. Kurtarma ve bakım açılışta veya zamanlayıcıda çalışsın.
- GET yazmasın.
- Büyük, büyüyen JSON'u tek alanda tutma. Onarım geçmişi ileride ayrı tabloya alınabilir (şema onayı ister).
- Performans değişikliğinden önce profil çıkar. Bu incelemede iki sezgisel şüphe (liste ve indeks) yanlış, profilin gösterdiği yer doğruydu.

**Frontend**
- Önce WebSocket, sonra sorgulama. Soket bağlıyken 4 saniyelik liste sorgusu seyreltilebilir, koptuğunda sıklaşır.
- Gizli sekmede sorgulamayı durdur.
- Sunucu verisini bileşen durumundan ayır. Yeni kütüphane şart değil; mevcut istek kimliği mantığı bir hook'a taşınabilir.

**API ve modeller**
- Her hata `code`, `retryable` ve `requestId` taşısın; arayüz metne değil koda baksın.
- Modeli genel puana göre değil, gerçek Coder isteğiyle ölçerek seç (Y30 yöntemi).
- Model çıktısını ucuzdan pahalıya denetle: şema, sözdizimi, tip, derleme, tarayıcı.
- Kaynak değişmeden aynı paketi yeniden doğrulama; yalnız altyapı hatasında anlamlıdır.

**Süreç**
- Önce hatayı gösteren test, sonra düzeltme. Küçük dal, küçük PR, CI sonuna kadar izleme.
- Bu makinede backend ve frontend süitlerini aynı anda koşma; zaman aşımı yanıltır. Tam doğrulamayı CI'da yap.

## 7. Sizden gereken kararlar

1. Bu belge ile Y33 belgesinin commit ve PR onayı.
2. Y33 için C: diskinde yer, Docker ve doğru `DB_PATH` ile sunucu. Sohbete yazılan Gemini anahtarı yenilenmediyse yenilenmeli.
3. Y38 için şema, Y42 için yeni paket onayı. Sırası gelince ayrıca sorulacak.
4. `AGENTS.md`: öneri, `CLAUDE.md`'ye yönlendiren birkaç satırlık dosya.

## 8. Yeni sohbet için prompt

```text
Proje: XFactor (F:\projeler\xfactor-main). Türkçe yanıt ver, saatleri TR (UTC+3) yaz.

NEDİR: Kullanıcının sohbetle anlattığı uygulamayı üreten platform. Manager onaylı bir
sözleşme çıkarır; Director, Teamleader, Coder, Reviewer ve Tester ajanları dosyaları
üretir; bağımsız Worker (execution/) kurulum, derleme, API ve tarayıcı kontrollerini
yapar. Teslim için zorunlu kanıt ve makbuz gerekir.
Yapı: backend/ (Node 22 ESM, Express, SQLite), frontend/ (React, Vite), execution/
(yerel veya Docker Worker), llm-yonetimi/ (model profilleri), x-agents/ (ajan kuralları).
Giriş noktaları: backend/server.js, backend/engine/workflow.js,
backend/verification/artifactVerifier.js, execution/server.js, frontend/src/App.jsx.

ÖNCE OKU: CLAUDE.md, sonra docs/ensonyolharitam.md (geçerli yol haritası; bulgular S1-S21,
işler 5. bölümde). Gerekirse docs/y33-kucuk-proje-denemesi.md ve docs/faz-arsiv.md
Halka 65-68. İncelemeyi baştan yapma. Belge ile kod çelişirse kod doğrudur.

DURUM (2 Ocak 2027): main = 448e02e, CI yeşil. Y29-Y32 ve Y34 bitti. Çalışma dalı
docs/y33-kucuk-proje; commit edilmemiş belgeler var, silme. Önce git status ile doğrula.
Canlı DB: C:\Users\ahmet\xfactor-data\projects.db (backend/data/projects.db bayat).
stok-takip-1 paused, sözleşme 3 onaylı, teslim yok; sözleşmeyi ve kayıtları koru.

KALAN İŞLER (sırayla):
1. Y36 Sunucuyu kilitleyen yollar: db.js formatDBDate, GET /:id/logs disk taraması,
   await edilmeyen rehydrateProjectLogsFromDisk.
2. Y33 Küçük proje denemesi: projeyi ben başlatırım. Planı onaylamadan önce birlikte incele.
3. Y27 test süresi ölçümü, Y28 yutulan BEGIN hatası, Y37 yanlış DB uyarısı.
4. Y26 stok teslimi: en çok 2 onarım turu, onayım gerekir.
5. Y38 model katmanı, Y39 veri trafiği, Y40 arayüz, Y41 CI düzeni, Y42 lint, Y35 belgeler.

KURALLAR
- Silme, DB şeması, yeni paket, commit, push, ücretli model denemesi ve canlı onarım için
  açık onay al. main'e her birleştirme ayrı onay ister. Yeni iş için main'den dal aç.
- Üretilen projelerin dizinine (projects/) elle girme. Kontrolleri ve testleri gevşetme.
- Koşu sürerken backend dosyalarına dokunma ve dal değiştirme; node --watch koşuyu keser.
- Parola veya API anahtarı girme, hiçbir yere yazma.
- Backend testini çıplak node --test ile koşma. Seçili test (PowerShell):
  $env:XFACTOR_TEST_RUNNER_FILES="test_x.js"; npm --prefix backend test; Remove-Item Env:\XFACTOR_TEST_RUNNER_FILES
  Yeni backend testini backend/tests/testInventory.js listesine ekle.
- Makine yavaş: süitleri aynı anda koşma, uzun işi arka planda çalıştır, tam doğrulamayı
  CI'da yap. PR açınca CI'yı sonuna kadar izle ve bildir.
- Canlı DB'yi yalnız salt okunur aç; ölçüm için kopya kullan.
- Kod değişince npm run graph çalıştır, test_graphify.js ve test_p9_runner_inventory.js geçsin.
- Bitişte değişen dosyaları, koşan testleri ve doğrulanamayanları yaz.

İLK ADIM: git durumunu doğrula, Y36 için kısa planını yaz ve onayımı iste. Ben Y33 için
sunucuyu açtığımı yazarsam önce DB, Docker ve Worker'ı denetle.
```

## 9. Doğrulama sınırı

- **Yapıldı:** kod okuma, içe aktarma grafiği, DB kopyasında sorgu ve CPU profili, gerçek proje rotalarına test kimliğiyle HTTP ölçümü, CI günlüğü ve süreleri.
- **Yapılmadı:** tarayıcıda ekran incelemesi, yük testi, test kapsamı ölçümü, tam güvenlik denetimi, model çağrısı. Süreler tek makinede birkaç tekrarla alındı.
- S3'ün sunucuyu gerçekten düşürdüğü ve S9'daki 429 canlıda yeniden üretilmedi.
