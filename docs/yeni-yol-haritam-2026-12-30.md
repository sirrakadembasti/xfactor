# XFactor | Yeni yol haritam (30 Aralık 2026)

**Durum: onay bekliyor.** Bu belge yalnız inceleme sonucudur; kaynak kod, veritabanı ve üretilen projeler değiştirilmedi. Saatler TR (UTC+3).

İncelenen kaynak: `codex/xfactor-inceleme-2026-12-12@cf95d12` ve `origin/main@6b64589`. Canlı veritabanının geçici bir kopyası okundu. Önceki planlar: [12 Aralık yol haritası](yeni-yol-haritasi-2026-12-12.md) (Y20–Y28), [17 Kasım yol haritası](yol-haritasi-2026-11-17.md).

## 1. Özet

1. **Devralma promptu güncel değil.** 12 Aralık öğleden sonrasını anlatıyor. İstediği inceleme ve yol haritası 12 Aralık'ta yapıldı, ardından Y20–Y25 kodlandı, Y26 başladı.
2. **Yerel `main` GitHub'dan 3 commit geride.** Asıl çalışma da `main`'de değil: 16 commit'lik inceleme dalı itilmiş, ama PR'ı yok ve CI'dan hiç geçmemiş.
3. **21 Ekim'den beri doğrulanmış koşu yok, 29 Ekim'den beri yeni proje açılmadı.** Faz 0–6 ve Y20–Y25 sonrasındaki platformun sıfırdan bir uygulama teslim edebildiği canlıda hiç ölçülmedi.
4. **`stok-takip-1` yalnız test hatalarından takılmıyor.** 3 Kasım'da gelen iki zorunlu kanıt kontrolü 56 koşuda bir kez bile PASS vermedi.
5. **Son onarımları model erişimi durdurdu.** 12 Aralık'tan sonraki 12 girişimin 4'ü model sağlayıcısında düştü (iki zaman aşımı, bir HTTP 429, bir bağlantı hatası).

**Önerim:** Önce dalı `main`'e almak, sonra çalışan bir model seçmek, sonra küçük bir yeni projeyle platformu uçtan uca ölçmek. Stok onarımı bundan sonra ve sınırlı deneme hakkıyla sürsün.

## 2. Prompt güncel mi?

| Promptta yazan | 30 Aralık gerçeği | Sonuç |
| --- | --- | --- |
| Yerel dal `main` | Çalışılan dal `codex/xfactor-inceleme-2026-12-12` | Eski |
| PR #13 son birleşme | `main`'e 23 Aralık'ta PR #15 de alındı | Eski |
| Servisler çalışıyor (5173, 8000, 8099) | Üçü de yanıt vermiyor | Eski |
| Halka 42–57'yi oku | Dalda Halka 64'e kadar kayıt var | Eski |
| 1. ve 2. aşama: inceleme yap, dosyayı oluştur | [Dosya var](yeni-yol-haritasi-2026-12-12.md), Y20–Y28 onaylandı | Tamamlandı |
| Onarım önerisi düğmesi çıkmıyor | Neden bulundu: düğme sayfadaydı ama üstten kırpılıyordu. Y23 ile düzeltildi | Çözüldü (dalda) |
| "İncele" düğmesi yanlış anlaşılıyor, kartlar üst üste | Y23 ile ayrı bölüm ve açıklamalar eklendi | Çözüldü (dalda) |
| Port 3001 çakışması | Y24: servisler testten önce kapatılıyor. Son koşularda görülmedi | Çözüldü (dalda) |
| `repair-fixture.ts` üst düzey `await` | 18 Aralık'tan beri kayıtlı çıktıda görülmedi | Büyük olasılıkla çözüldü |
| 400 yanıtı, hipotez `minQuantity` | Hipotez yanlıştı. Test 62–64 karakter SKU gönderiyordu, sınır 50 | Neden bulundu |
| Docker zaman aşımı, neden belirsiz | Y25 artık altyapı kesintisi sayıyor. Asıl neden hâlâ bilinmiyor | Kısmen |
| 99+ açık onarım kaydı | Stokta 118 açık satır, 60 farklı parmak izi | Sayı eski |
| `queue capacity` testi 100 ms bekliyor | Kod aynı (`execution/tests/jobBoundary.test.js:236`) | Hâlâ geçerli |
| Stok `paused`, sözleşme 3 onaylı, teslim yok | Aynı | Geçerli |
| Kısıtlar (onaysız silme, şema, commit yok) | Aynı | Geçerli |

Promptu bu hâliyle yeni bir oturuma vermeyin: ajan bitmiş incelemeyi baştan yapar ve 16 commit'i gözden kaçırabilir. Güncel metin 7. bölümde.

## 3. Kaynakların güncelliği

| Kaynak | Durum | Yapılacak |
| --- | --- | --- |
| Yerel `main` | `7ef80e9`, `origin/main`'den 3 geride, kendine ait commit yok | İleri sar |
| İnceleme dalı | `origin/main`'e göre 16 ileri, 3 geri. PR yok, CI koşmadı | Y29 |
| Birleştirme | Çakışma `docs/faz-arsiv.md` ve üç graph dosyasında. Kod dosyaları metin olarak çakışmıyor | Y29 |
| Faz arşivi | İki dalda iki farklı **Halka 58** var | Birleştirmede `main`'deki 65 yapıldı |
| `CLAUDE.md` §5 | Hâlâ "PR #13 açık" ve "yeni öneri düğmesi çıkmadı" diyor | Y35 |
| `AGENTS.md` | Git'e eklenmemiş, `CLAUDE.md`'nin daha eski kopyası | Karar gerek (6. bölüm) |
| README | Özellikler güncel. Son durum başlığı 19–20 Kasım | Y35 |
| Kılavuz | Özellikler güncel. 516. satırdaki "CSRF token yönetimi" kodla uyuşmuyor | Y35 |
| Graphify haritası | Dalın son kod commit'inden sonra üretilmiş, dal için güncel. PR #15'i içermiyor | Birleşme sonrası yenile |
| `graphify-bilgi-notu.md` | Son değişiklik 16 Kasım; Faz 6 ve Y20–Y26 yok | Y35 |
| Hafıza | Tek kayıt: saatleri TR yaz. Geçerli | Yok |

## 4. Vaat ve gerçek (canlı kayıtlar)

| Ölçüm | 12 Aralık | 30 Aralık |
| --- | ---: | ---: |
| Proje / makbuzlu proje | 6 / 4 | 6 / 4 |
| ZIP'i yerinde duran makbuz | 1 (otel) | 1 (otel) |
| Doğrulama koşusu (doğrulandı / başarısız) | 6 / 106 | 6 / 114 |
| Stok koşusu (doğrulandı / başarısız) | 0 / 77 | 0 / 85 |
| Üretim girişimi, tüm projeler | 187 | 199 |
| Açık onarım kaydı, tüm projeler / stok | 143 / 110 | 151 / 118 |
| Stok token toplamı (kayıtlı) | 15,5 milyon | 18,8 milyon |

- Son doğrulanmış koşu `993412dc` (otel, 21 Ekim). En yeni proje `stok-takip-1` (29 Ekim).
- Son stok koşusu `93dda310` (19 Aralık 06.01): 83 PASS, 4 FAIL, 3 BLOCKED. Bunlar kontrol satırlarıdır, uygulama testi sayısı değildir.
- Veritabanında bütünlük ve yabancı anahtar hatası yok, şema 18, açık koşu yok.

## 5. Yeni bulgular

**N1 · Kritik · Doğrulandı: Tamamlanan işin hiçbiri ana dalda değil.** Y20–Y26 kodu tek bir dalda ve yalnız yerelde sınanmış. CI yalnız `main` itmelerinde ve `main`'e açılan PR'larda koşuyor. Dalın frontend'i de PR #15'in kapattığı kritik `vite` duyurusunu taşıyan 6.4.5 sürümünde. Y29 hazırlığındaki tam backend koşusu, Y25'ten beri kırık olan `test_controlled_repair_context.js` süitini de ortaya çıkardı (test şemasında `repair_issues` tablosu eksikti) ve düzeltildi.

**N2 · Yüksek · Doğrulandı: İki kanıt kontrolü hiç geçmedi.** `requirement_assertions` ve `ui_language_evidence`, 3 Kasım–19 Aralık arasında 56'şar kez kaydedildi ve hepsi BLOCKED.
- 35 kayıtta neden bağımsız inceleme kaydının bulunmaması (`requirementAssertionVerifier.js:70`), 15'inde kurulumun düşmesi.
- Dil kanıtı eksikken `browserVerifier.js` ayrıca sorun bildiriyor ve `smoke_gate` FAIL oluyor. Bu yüzden bütün uygulama testleri geçse bile son koşudaki 4 FAIL'in tamamı kapanmaz.
- Bu kontroller yalnız sınırlı onarım planı taşıyan koşularda ekleniyor (`runChecks.js`). Yeni projeleri etkilemesi beklenmez.
- **Hipotez:** İnceleme hakkı ancak onarım yayımlandıktan ve bir tanı koşusu alındıktan sonra açılıyor. Zincir her seferinde bundan önce veya bu sırada kopuyor.
- **Y34 sonucu (30 Aralık):** Backend bu iki kontrolü yalnız Worker işinin tamamı yeşilse PASS sayıyor (`artifactVerifier.js`). Bu yüzden başka bir kapının düştüğü koşuda, testler geçse bile kayıt BLOCKED olur. İlk tanı koşusunda iki kontrolün BLOCKED görünmesi beklenen durumdur.

**N3 · Yüksek · Doğrulandı: Test süresi kendi içinde çelişiyor.** Uygulama testleri toplam 5 dakika alıyor (`testInfrastructureVerifier.js`, 300.000 ms). Stok testi bu sürede ikinci bir üretim derlemesi yapıyor. Son koşuda yalnız derlemenin paketleme adımı 2,1 dakika sürdü ve hazırlık vakası 295,9 saniyede düştü. Coder talimatı ikinci derlemeyi yasaklamıyor, üstelik 11. maddedeki örnek komut `run build` (`x-agents/coder.md`). Yeni projeler de aynı tuzağa düşebilir.

**N4 · Yüksek · Doğrulandı: Model kesintisi "Manager revizyonu gerekir" diye kaydediliyor.** Stok kaydının son hatası: `Worker repair requires Manager revision: The operation was aborted due to timeout`. Önek `engine/workflow.js:905`'te, eski engel varken her hataya ekleniyor. Y25 bu ayrımı Worker altyapısı için yaptı, model sağlayıcısı için yapmadı. Kullanıcı bu mesajla gereksiz plan revizyonuna yönelebilir.

**N5 · Yüksek · Doğrulandı: Model erişimi darboğaz.** 18 Aralık kayıtlarında Gemini 429, MiniMax 402, MiMo 401 döndürdü. Ücretsiz OpenRouter modelleri 240 saniyelik sınırı aştı veya hız sınırına takıldı. Bu sınır sabit (`controlledRepairs.js:91`). Sağlayıcıların bugünkü durumu sınanmadı.

**N6 · Orta · Doğrulandı: 12 Aralık listesinden açık kalanlar.**
- `reconciliationService.js:621–625` ve `1013–1017`: `BEGIN` hatası sessizce yutuluyor.
- 54 test komutu kaydının 53'ünde başlangıç ve bitiş zamanı aynı; süre ölçülmüyor.
- Üç makbuzun ZIP'i hâlâ eksik.

**N7 · Düşük · Doğrulandı: Kalıntılar.**
- `DB_PATH` verilmezse sunucu 18 Kasım'dan kalma `backend/data/projects.db`'yi açar.
- `claude/sleepy-edison-d30642` dalında arayüz saatlerini TR'ye sabitleyen, birleşmemiş 1 commit var.
- `verification-hardening` dalında Eylül'den 2 commit, ayrıca üç eski stash duruyor. Silinmeden önce incelenmeli.

## 6. Yapılacak işler

Sıra etki ve bağımlılığa göredir. Numaralar Y28'den devam eder.

| Sıra | İş | Bağımlılık | Bitti ölçütü |
| ---: | --- | --- | --- |
| 1 | ✅ **Y29 Dalı `main`'e al** (N1; 30 Aralık, PR 16). `origin/main`'i dala birleştir, Halka 58 çakışmasını çöz, graph'ı yenile, PR aç. | Onayınız | Beş CI işi yeşil, `git rev-list --count origin/main..dal` = 0, yerel `main` = `origin/main` |
| 2 | ✅ **Y30 Çalışan modeli seç** (N5; [Halka 68](faz-arsiv.md#halka-68)). Aynı kısa Coder görevini aday modellerde aynı bütçeyle ölç. Y24'ün açık kalan ölçümü de budur. | Kredi veya anahtar (siz) | En az bir model, gerçek boyutta bir Coder isteğini art arda 3 kez, 240 sn içinde, geçerli JSON ile yanıtlar |
| 3 | ✅ **Y31 Model kesintisini ayır** (N4; [Halka 66](faz-arsiv.md#halka-66)). Zaman aşımı, 429, 402 ve 401 ayrı nedenle kaydedilsin. | Y29 | Test: eski engel varken model zaman aşımı "Manager revizyonu" öneki almaz, ekranda "modeli kontrol et, yeniden dene" görünür. Gerçek ürün hatasında önek korunur |
| 4 | ✅ **Y32 Test derlemesini tekilleştir** (N3; [Halka 67](faz-arsiv.md#halka-67)). Coder talimatına "Worker derlemesini kullan, testte yeniden derleme" kuralı ekle, 11. madde örneğini değiştir. Süre sınırını yükseltme. | Y29 | Fikstür projesinin testi ikinci derleme olmadan geçer; derleme çıktısı yoksa açık hata verir |
| 5 | **Y33 Yeni küçük proje denemesi** (özet 3). Tek rollü, tek kaynaklı bir uygulamayı sohbetten teslime götür. | Y29, Y30, Y32, onayınız | `completed`, güncel makbuz ve özeti eşleşen, indirilebilir ZIP. Olmazsa ilk takılan aşama kanıtıyla yazılır. Süre, token ve girişim sayısı kaydedilir |
| 6 | ✅ **Y34 Kanıt kontrollerinin geçilebildiğini göster** (N2; [Halka 68](faz-arsiv.md#halka-68); teslim makbuzu kapsam dışı kaldı). Fikstürde onarım → tanı koşusu → inceleme → kabul zincirini gerçek Worker ile yürüt. | Y29 | İki kontrol de doğru fikstürde PASS, bozuk fikstürde BLOCKED veya FAIL verir. Kontroller gevşetilmez |
| 7 | **Y26 Stok teslimi (devam).** Hazır tek dosyalık öneriyi uygula: `tests/browser-journey.test.js`. | Y30, Y32, Y34, onayınız | Güncel makbuz ve ZIP. **En çok 2 onarım turu.** Olmazsa sözleşme 3 korunarak park edilir ve temiz üretim seçeneği size sunulur |
| 8 | **Y27 Ölçüm ve test kararlılığı** (N6) | Y29 | Test süresi gerçek değerle kaydedilir. Kuyruk testi 100 ms yerine koşul bekler. Eksik loglar yeniden bağlantıda bir kez gelir |
| 9 | **Y28 İşlem hataları ve sorumluluklar** (N6) | Y29 | `BEGIN` kilit hatası görünür olur, dış işlem durumu ayrı ele alınır. Yalnız dosya uzunluğu için bölme yapılmaz |
| 10 | **Y35 Belgeler ve kalıntılar** (3. bölüm, N7) | Y29 | §5 kısa ve güncel. README, kılavuz ve bilgi notu kodla uyumlu. TR saat commit'i alınır veya reddedilir. Eski dal ve stash'ler onayınızla ele alınır |

Y31, Y32 ve Y34 Y30'u beklemeden, model kullanmadan yapılabilir.

### Sizden gereken kararlar

1. **Y29:** İnceleme dalını `main`'e almak için commit, push ve PR onayı.
2. **Y30:** Hangi sağlayıcıya kredi veya geçerli anahtar eklenecek? Anahtarı LLM Yönetimi ekranından siz girersiniz.
3. **`AGENTS.md`:** Silinsin mi, yoksa `CLAUDE.md`'ye yönlendiren kısa bir dosya mı olsun? Önerim ikincisi; iki kopya zaten ayrışmış.

### Yapılmayacaklar

- Kontrol gevşetme, test atlama, eski makbuzu yeniden etiketleme veya açık kayıtları topluca kapatma yok.
- Üretilen proje dizinine elle müdahale yok.
- Yeni paket, şema değişikliği veya toplu refactor yok.
- Aynı stok paketini kaynak değişmeden yeniden doğrulama yok; yeni bilgi vermez.

## 7. Yeni oturum için güncel prompt

```text
Proje: XFactor (F:\projeler\xfactor-main). Türkçe yanıt ver, saatleri TR (UTC+3) yaz.
Önce CLAUDE.md'yi, sonra docs/yeni-yol-haritam-2026-12-30.md'yi oku. Ayrıntı gerekirse
docs/yeni-yol-haritasi-2026-12-12.md ve docs/faz-arsiv.md Halka 58–64'e bak.
İncelemeyi baştan yapma. Önce git durumunu ve canlı DB'yi salt okunur doğrula;
belge ile kod çelişirse kod doğrudur.

Çalışma dalı codex/xfactor-inceleme-2026-12-12. main'e alınmadıysa ilk iş Y29.
Sonra yol haritasındaki sırayı izle, her işi bitti ölçütüyle kapat.

Canlı DB: C:\Users\ahmet\xfactor-data\projects.db. Servisleri başlatmak için:
$env:DB_PATH='C:\Users\ahmet\xfactor-data\projects.db'; npm run dev:docker
stok-takip-1 paused, sözleşme 3 onaylı, teslim yok. Sözleşmeyi ve kayıtları koru.

Kısıtlar: Silme, şema değişikliği, commit, push, ücretli model denemesi ve canlı onarım
için açık onay al. Üretilen proje dizinine elle girme. Koşu sürerken backend dosyalarına
dokunma ve dal değiştirme. Parola veya API anahtarı girme. Kontrolleri gevşetme.
Bitişte değişen dosyaları, çalışan testleri ve doğrulanamayanları yaz.
```

## 8. Doğrulama sınırı

- **Yapıldı:** `git fetch` ve dal karşılaştırması, deneme birleştirmesi (çalışma ağacına dokunmadan), CI ve PR kayıtları, geçici DB kopyasında sorgular, dört makbuzun ZIP varlığı ve otel ZIP'inin SHA-256 özeti, ilgili kodun okunması.
- **Testler:** Dalda 12 seçili backend süiti izole koşucuda geçti (onarım, kesinti, altyapı ayrımı, model ayarları, Worker sorgusu, graph ve envanter).
- **Yapılmadı:** Tam backend, frontend, E2E ve Docker testleri. Birleştirilmiş sonucun testi. Servis başlatma, tarayıcıda bakma, model çağrısı ve canlı koşu.
- 12 Aralık incelemesindeki bulguların tamamı yeniden denetlenmedi. "Çözüldü (dalda)" işaretleri koda, faz arşivine ve kayıtlı koşulara dayanır; arayüz düzeltmeleri bu oturumda ekranda görülmedi.
