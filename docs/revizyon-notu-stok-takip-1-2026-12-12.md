# stok-takip-1, sözleşme 3 — Manager revizyon notu (12 Aralık 2026)

Bu not, 12 Aralık 2026 yeniden doğrulama koşusunun (`verification-6348bcba-364a-4475-abd4-47c06c832439`, `attempt-094b11cf-2b1c-4b3d-b059-47c0795f7502`) kayıtlı kanıtından hazırlandı. Manager sohbetine yapıştırılmak üzere yazıldı.

## Durum

Koşu başarısız oldu; proje `paused`. Altyapı sorunu yok: `clean_install` ~48 sn'de geçti (önbellek isabeti 479/486).

- **PASS:** `package_json`, `lockfile`, `ast_import_inventory`, `clean_install`, `prisma_validate`, `prisma_generate`, `prisma_db_push`, `prisma_seed`, `typecheck`, `framework_build`, `lint`, `readme_check`; servis, API, veritabanı ve tarayıcı yolculuğu kapıları.
- **FAIL:** `test_suite_execution` (`npm test`, exit 1), `smoke_gate`, `test_infrastructure`.
- **BLOCKED:** `requirement_assertions`, `ui_language_evidence`, `requirement_traceability`.
- **Test özeti (TAP):** 39 test, 24 geçti, 6 başarısız, 9 iptal, 0 atlandı.

## Kök hata 1 — `tests/browser-journey.test.js`: port çakışması

- İlk test ("Üretim derlemesi izole veritabanı ve servisleri hazırlar") `listen EADDRINUSE 127.0.0.1:3001` hatasıyla düşüyor (27,6 sn).
- 2–10. testler yalnız `cancelledByParent` / "Promise resolution is still pending but the event loop has already resolved" olarak görünüyor; kendi başlarına koşmadılar.
- Hipotez (doğrulanmadı): test 3001'i kendisi açıyor, ama aynı koşuda başka bir süreç portu tutuyor.
- İstenen: sabit 3001 yerine boş/rastgele port; sunucu hata yolunda da kapatılsın; ilk testin düşmesi diğer dokuz testi iptal etmesin.

## Kök hata 2 — `tests/repair-fixture.ts`: üst düzey await

- `tests/requirements-repair.test.js` yüklenirken esbuild/tsx şu hatayı veriyor: `repair-fixture.ts:17:0 — Top-level await is currently not supported with the "cjs" output format` (`ERR_REQUIRE_ASYNC_MODULE`).
- İstenen: üst düzey await kaldırılsın (içerik async fonksiyona alınsın) ya da modül biçimi tutarlı olsun. Test gevşetilmesin; gerçek davranış doğrulanmaya devam etsin.

## Kök hata 3 — `tests/requirements.test.js` ve `tests/test-helper.ts`: oluşturma isteklerinde 400

- Gerçek HTTP ile `POST /api/categories` ve `POST /api/products` 201 yerine 400 dönüyor (`requirements.test.js:165` ve `:477`; `test-helper.ts:520`, `executeCategoryProductCrudFlow`). Etkilenen testler: `MGMT-ROLE-2` (depo görevlisi 403), `MGMT-RESOURCE-1` (kategori CRUD), `MGMT-RESOURCE-2` (ürün CRUD). Kesilen kayıt bölümünde bir başarısız test daha olabilir.
- Aynı oluşturma akışı REQ-3 testlerinde (31, 32) geçiyor; sorun testin gönderdiği istek gövdesinde olabilir.
- Hipotez (doğrulanmadı): ürün validasyonu (örn. `minQuantity`) zorunlu, eski test verisi göndermiyor.
- İstenen: 400 yanıt gövdesine bakılarak gerçek neden bulunsun; test verisi gerçek sözleşmeye uydurulsun. Doğrulama gevşetilmesin.

## Kısıtlar

- Sözleşme 3 ve mevcut üretim kayıtları korunsun.
- Hedefler yalnız şu dosyalar olsun: `tests/browser-journey.test.js`, `tests/repair-fixture.ts`, `tests/requirements.test.js`, `tests/test-helper.ts`.
- Sahte PASS, atlanan test veya gevşetilmiş kontrol olmasın.

## Kanıt sınırı

- Test çıktısı kayıtta ortadan 2595 bayt kesilmiş (`stdoutTruncated`); başka başarısız test olabilir.
- Port çakışmasının nedeni ve `minQuantity` bağlantısı doğrulanmamış hipotezdir; üretilen kaynaklar okunmadı.
- Onarım sonrası değerlendirme yeni tam koşuya göre yapılsın.

## Sonraki adım

Onarımdan sonra yalnız **Yalnız Yeniden Doğrula** ile bağımsız doğrulama çalıştırılsın; koşu sürerken backend dosyalarına dokunulmasın ve dal değiştirilmesin.
