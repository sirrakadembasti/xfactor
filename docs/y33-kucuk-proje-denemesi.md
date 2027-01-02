# Y33 — Küçük proje denemesi

Hazırlık: 31 Aralık 2026. Durum: **başlatılmadı**.

Amaç: tek rollü, tek kaynaklı bir uygulamayı sohbetten teslime götürmek. Başarı ölçütü `completed` durumu, güncel makbuz ve özeti makbuzla eşleşen, indirilebilir ZIP'tir. Olmazsa ilk takılan aşama kanıtıyla yazılır.

## 1. Başlamadan önce

1. C: diskinde yer açın. 31 Aralık'ta yalnız 6,6 GB boştu.
2. Docker Desktop'ı başlatın. Worker imajını yeniden derlemek gerekmez; imaja giren dosyalar son derlemeden (11 Aralık) sonra değişmedi.
3. Makineyi yoran diğer işleri kapatın.
4. Sunucuyu güncel veritabanıyla açın:

   ```powershell
   $env:DB_PATH='C:\Users\ahmet\xfactor-data\projects.db'; npm run dev:docker
   ```

5. Veritabanı ve Worker denetlenmeden proje başlatmayın.

## 2. Manager'a yapıştırılacak istek

Yeni proje açın, adını **Not Panosu** koyun ve şunu gönderin:

```text
Küçük bir "Not Panosu" web uygulaması istiyorum. Kapsamı bilerek dar tut, ek özellik önerme.

Teknoloji: Next.js, TypeScript, Prisma ve SQLite. Tek uygulama, tek domain.

Kaynak: Yalnız "not". Alanları: başlık (zorunlu, en çok 80 karakter) ve oluşturulma zamanı.
İşlemler: Yalnız oluşturma ve listeleme. Güncelleme ve silme yok.

Rol: Tek rol var, ekranda "Yönetici" olarak görünür. Herkese açık kayıt yok, hesap seed ile oluşur.
Notları yalnız giriş yapan kullanıcı görebilir ve ekleyebilir.

Ekran: Giriş ekranı ve ana sayfa. Ana sayfada not başlığı alanı ile "Not ekle" düğmesi herkese görünür.
- Giriş yapmış kullanıcı not eklerse "Not kaydedildi" yazar ve not listede görünür.
- Giriş yapmamış kullanıcı "Not ekle" düğmesine basarsa "Bu işlem için giriş yapmalısınız" yazar ve kayıt oluşmaz.
- Giriş yapmış kullanıcının adı ve "Yönetici" rolü sayfada görünür.
Bütün arayüz metinleri ve hata mesajları Türkçe olsun.

Kabul kriterleri:
1. Boş, yalnız boşluktan oluşan veya 80 karakteri aşan başlık reddedilir.
2. Başlığın başındaki ve sonundaki boşluklar silinerek kaydedilir.
3. Giriş yapmadan notları okuma ve ekleme istekleri 401 döner.
4. Eklenen not sayfa yenilendikten sonra da listede kalır.
```

## 3. Planı onaylamadan önce bakılacaklar

Taslak gelince durun ve bana yazın. Şunları birlikte denetleriz:

- Bir domain, bir rol, bir kaynak; işlemler yalnız `create` ve `read`, okuma `authenticated`.
- Olumlu yolculuk "Not kaydedildi", olumsuz (anonim) yolculuk "Bu işlem için giriş yapmalısınız" metnini bekliyor.
- İstenmeyen gereksinim eklenmemiş.

## 4. Koşu sırasında

- Backend dosyaları değişmez, dal değişmez, sunucu yeniden başlatılmaz; `node --watch` koşuyu keser.
- Üretilen proje dizinine elle girilmez.
- Aynı aşama iki kez aynı nedenle düşerse deneme durdurulur ve neden yazılır.

## 5. Kaydedilecek ölçümler

| Ölçüm | Sonuç |
| --- | --- |
| Model | |
| Onaydan teslime süre | |
| Girdi / çıktı / toplam token | |
| Model çağrısı ve yeniden deneme sayısı | |
| Workflow girişimi ve doğrulama koşusu sayısı | |
| İlk takılan aşama ve kanıtı | |
| Son durum, makbuz, ZIP özeti | |
