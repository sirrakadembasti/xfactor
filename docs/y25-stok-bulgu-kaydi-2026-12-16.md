# Stok takip onarım kayıtları

16 Aralık 2026 tarihli salt okunur inceleme. Canlı stok-takip-1 kaydındaki 110 açık bulgunun envanteri. Kimlikler ve SHA-256 değerleri kısa gösterilir. Tekrar sütunu aynı sözleşme, parmak izi ve doğrulanabilen kaynak veya paket özetine sahip grubun ilk kaydını gösterir. Bu eşleme veritabanındaki durumları değiştirmez.

- **A** Sözleşme yürürlükten kalktı. Bulgu bu sözleşmenin geçmişinde korunuyor.
- **B** Ürün hatası, başarısız kontrol ve dosya özetiyle bağlı. Kapanışı kanıtlayan doğrulanmış stok koşusu yok.
- **C** Denetleyici engeli. Bağımsız ürün hatası ve kapanış kanıtı yok.
- **D** Altyapı engeli. Sonraki başarılı doğrulama kaydı bekleniyor.
- **E** Kanıt hedefe uygulanabilir tek bir ürün hatasını veya kapanışı doğrulamıyor. Koşu geçmişi inceleme için saklanıyor.

| Bulgu kimliği sonu | Sözleşme revizyonu | Köken | Koşu kimliği başı | Kaynak kanıtı | Tekrar | Açık kalma gerekçesi |
| --- | ---: | --- | --- | --- | --- | --- |
| 11b4f046560ea968 | 1 | Belirsiz | c66d51f7-150 | Paket aee4ca51484d | — | A |
| c9424a266929fedd | 3 | Belirsiz | 5419bfbb-f54 | Paket 25e64c9c02fb | — | E |
| f28c13f357be26a8 | 3 | Belirsiz | ba482939-7e0 | Paket 25e64c9c02fb | — | E |
| 0ad69a5b7ab75877 | 3 | Belirsiz | 0aa6c74e-01b | Paket 3273811f7955 | — | E |
| 4c31fe4c7da44d6f | 3 | Belirsiz | d64b7b19-974 | Paket 3273811f7955 | 0ad69a5b7ab75877 | E |
| 3bf103e29480a17a | 3 | Belirsiz | 62218ebd-f89 | Paket 3273811f7955 | — | E |
| d01e4dce738b3b81 | 3 | Denetleyici | — | — | — | C |
| 6de70550930fb1b3 | 3 | Belirsiz | 76426383-9ae | Paket 3273811f7955 | — | E |
| de2508ce96115fd6 | 3 | Belirsiz | 84a843af-11a | Paket 3273811f7955 | — | E |
| a2a8442a42477b76 | 3 | Belirsiz | dd4960b9-4aa | Paket c2464d5a5b22 | — | E |
| 65a4fd81c76b18b9 | 3 | Denetleyici | f82223d1-ade | — | — | C |
| f981a0e6a2ca2708 | 3 | Belirsiz | e56eeb2d-038 | Paket c2464d5a5b22 | — | E |
| 0a7eca8931b7970e | 3 | Belirsiz | 772b24b3-f21 | Paket c2464d5a5b22 | — | E |
| 5999401729feb0af | 3 | Belirsiz | 642c21a7-7ac | Paket 4d9842b5d2c6 | — | E |
| bb8cde9d862dc87a | 3 | Belirsiz | 14446720-4be | Paket 4d9842b5d2c6 | 5999401729feb0af | E |
| e3c7e7455d64a1b9 | 3 | Belirsiz | caf85b5d-7e2 | Paket 4d9842b5d2c6 | — | E |
| 67a373e115b5b756 | 3 | Belirsiz | 5ac08de6-2c0 | Paket 035412be1fed | — | E |
| 7697c7b1e1f25b7f | 3 | Belirsiz | 078da2ef-055 | Paket 035412be1fed | — | E |
| e50b510bceb6fe7e | 3 | Belirsiz | 8568228d-d1c | Paket 87679c0bc87a | — | E |
| d48dc82ace802e4b | 3 | Ürün | 8568228d-d1c | Dosya ae636638cd8f, kontrol 8f7f066b-505 | — | B |
| ababbb8726a945f1 | 3 | Ürün | 8568228d-d1c | Dosya ae636638cd8f, kontrol 8f7f066b-505 | — | B |
| fa7cd16b77dfe883 | 3 | Ürün | 8568228d-d1c | Dosya ae636638cd8f, kontrol 8f7f066b-505 | — | B |
| 7092b5353877f581 | 3 | Ürün | 8568228d-d1c | Dosya ae636638cd8f, kontrol 8f7f066b-505 | — | B |
| 31ab3ec9c6630f58 | 3 | Belirsiz | 804bd4a5-d86 | Paket ea303b2b9ecf | — | E |
| dd319f5f04b81bf6 | 3 | Belirsiz | 60f5e6eb-ea7 | Paket 0d05ffbae406 | — | E |
| 7e17db12fa6a1db3 | 3 | Belirsiz | ecbd6062-d4a | Paket 0d05ffbae406 | — | E |
| b594af5162465efe | 3 | Belirsiz | cf2eac20-192 | Paket d91ddf5ae066 | — | E |
| 5fc4990cc7ab5f11 | 3 | Belirsiz | 15b1126c-4a8 | Paket f0a5e14ce911 | — | E |
| a40ce0e634a56b59 | 3 | Belirsiz | aff786b7-0e2 | Paket d93c767b4f68 | — | E |
| 69c79a1979958d97 | 3 | Belirsiz | 7893b21a-94a | Paket d93c767b4f68 | — | E |
| fe7cc6ca962ead05 | 3 | Belirsiz | 71a98917-131 | Paket c9d6b9cd05ab | — | E |
| f28249b85b0783bb | 3 | Ürün | 7fad92dc-55a | Dosya 03b0d785ebd0, kontrol 81d8eb2a-b46 | — | B |
| 6f62f608184dd92c | 3 | Ürün | 7fad92dc-55a | Dosya 03b0d785ebd0, kontrol 81d8eb2a-b46 | — | B |
| 924d5386a2393a57 | 3 | Ürün | 7fad92dc-55a | Dosya 03b0d785ebd0, kontrol 81d8eb2a-b46 | — | B |
| 267ab3f4b5ddc4ae | 3 | Belirsiz | 7fad92dc-55a | Paket c9d6b9cd05ab | — | E |
| d40b170b3ad35fdb | 3 | Ürün | 7fad92dc-55a | Dosya 03b0d785ebd0, kontrol 81d8eb2a-b46 | — | B |
| a008ecc628cb6839 | 3 | Ürün | 7fad92dc-55a | Dosya 03b0d785ebd0, kontrol 81d8eb2a-b46 | — | B |
| 666a90cd988b4dce | 3 | Ürün | 3269a25b-180 | Dosya 03b0d785ebd0, kontrol 6e741908-cb6 | a008ecc628cb6839 | B |
| 63d2f530229578d3 | 3 | Ürün | 3269a25b-180 | Dosya 03b0d785ebd0, kontrol 6e741908-cb6 | 924d5386a2393a57 | B |
| 4ef7c3474492cc03 | 3 | Ürün | 3269a25b-180 | Dosya 03b0d785ebd0, kontrol 6e741908-cb6 | 6f62f608184dd92c | B |
| 752135e8c3aab49f | 3 | Ürün | 3269a25b-180 | Dosya 03b0d785ebd0, kontrol 6e741908-cb6 | d40b170b3ad35fdb | B |
| 79c4c8761dda989b | 3 | Belirsiz | 3269a25b-180 | Paket c9d6b9cd05ab | 267ab3f4b5ddc4ae | E |
| a9affe4368661bfe | 3 | Ürün | 3269a25b-180 | Dosya 03b0d785ebd0, kontrol 6e741908-cb6 | f28249b85b0783bb | B |
| d20335038b7cb4b7 | 3 | Belirsiz | 926cfac6-34b | Paket 579d2525f821 | — | E |
| 85a6a8dea864a865 | 3 | Ürün | 926cfac6-34b | Dosya ee135ad57775, kontrol 6e607366-765 | — | B |
| 8a3ae5a343eb5bb5 | 3 | Belirsiz | cf9d06d6-f07 | Paket 320c6065adec | — | E |
| dfc6399286cefafa | 3 | Belirsiz | 958ce7f2-fb3 | Paket 320c6065adec | — | E |
| 4588d56e541d0cad | 3 | Belirsiz | 6ddaf05f-534 | Paket 320c6065adec | — | E |
| ea5cac617983a759 | 3 | Belirsiz | 14f22eb8-69e | Paket 320c6065adec | — | E |
| cbade3d4755439d3 | 3 | Belirsiz | 6776b590-84f | Paket 320c6065adec | 4588d56e541d0cad | E |
| 1654026fbd47d6cf | 3 | Belirsiz | 5c33fed7-0c4 | Paket 320c6065adec | 4588d56e541d0cad | E |
| cc835b162fcf54a2 | 3 | Belirsiz | e959b33a-acf | Paket 320c6065adec | dfc6399286cefafa | E |
| 5184c39d3fd72730 | 3 | Belirsiz | 8860f7b8-209 | Paket 320c6065adec | dfc6399286cefafa | E |
| 2b3ce1cdff9dc34a | 3 | Belirsiz | 39be2bde-381 | Paket 320c6065adec | dfc6399286cefafa | E |
| 8dc76cabc240095f | 3 | Belirsiz | 5c73df39-a25 | Paket 78c0b93387ab | — | E |
| 45b0bd47c9603c0c | 3 | Ürün | 5c73df39-a25 | Dosya 1b6ebbd5b728, kontrol 50c7b22e-3ad | — | B |
| 56d4e7b687defa25 | 3 | Ürün | 5c73df39-a25 | Dosya 1b6ebbd5b728, kontrol 50c7b22e-3ad | — | B |
| ab532d09389c0273 | 3 | Ürün | 5c73df39-a25 | Dosya 1b6ebbd5b728, kontrol 50c7b22e-3ad | — | B |
| bf682354ba84cb2c | 3 | Ürün | 5c73df39-a25 | Dosya 1b6ebbd5b728, kontrol 50c7b22e-3ad | 45b0bd47c9603c0c | B |
| 3f8ce7f918ff771c | 3 | Ürün | 5c73df39-a25 | Dosya 1b6ebbd5b728, kontrol 50c7b22e-3ad | ab532d09389c0273 | B |
| 58ed8841df83c8b7 | 3 | Ürün | 5c73df39-a25 | Dosya 1b6ebbd5b728, kontrol 50c7b22e-3ad | 56d4e7b687defa25 | B |
| 22c381031dc582c1 | 3 | Ürün | 5c73df39-a25 | Dosya 1b6ebbd5b728, kontrol 50c7b22e-3ad | — | B |
| 83c9514967d29d9d | 3 | Ürün | 5c73df39-a25 | Dosya 1b6ebbd5b728, kontrol 50c7b22e-3ad | 22c381031dc582c1 | B |
| f41b55f086c91d26 | 3 | Belirsiz | cd49324b-132 | Paket f3ee47b881f8 | — | E |
| 838fdcf59c7380bf | 3 | Ürün | e21e8c74-f21 | Dosya 7c45208863e4, kontrol 2b9e18c2-70f | — | B |
| e20e0b3876dcb4e3 | 3 | Ürün | e21e8c74-f21 | Dosya 7c45208863e4, kontrol 2b9e18c2-70f | — | B |
| 0460253240a0a0ae | 3 | Ürün | e21e8c74-f21 | Dosya 7c45208863e4, kontrol 2b9e18c2-70f | 838fdcf59c7380bf | B |
| c788405b48adc82d | 3 | Ürün | e21e8c74-f21 | Dosya 7c45208863e4, kontrol 2b9e18c2-70f | 838fdcf59c7380bf | B |
| 89e5ba3522240ea9 | 3 | Ürün | e21e8c74-f21 | Dosya 7c45208863e4, kontrol 2b9e18c2-70f | — | B |
| 9ac840820cddaf0c | 3 | Ürün | e21e8c74-f21 | Dosya 7c45208863e4, kontrol 2b9e18c2-70f | 89e5ba3522240ea9 | B |
| d3ee95668a3d74ca | 3 | Belirsiz | e21e8c74-f21 | Paket bb744faadfde | — | E |
| 0b5f685b416e67a9 | 3 | Belirsiz | 04a168ce-234 | Paket 7700e24a5300 | — | E |
| 51eb5155997d387f | 3 | Belirsiz | 2ac2d556-176 | Paket 8985c15fd8cb | — | E |
| 46be9dcb36d9eb1f | 3 | Ürün | 2ac2d556-176 | Dosya e547e80b2a86, kontrol 5eb7af8a-39a | — | B |
| e71cb6fe1bac55b4 | 3 | Belirsiz | ef20ce50-c84 | Paket 216af446da83 | — | E |
| 67f8fe19ca089999 | 3 | Belirsiz | 62bb82b3-8f9 | Paket 11a86e2def22 | — | E |
| 237a8ed0d45ff372 | 3 | Belirsiz | 7bc490ec-7d8 | Paket 11a86e2def22 | 67f8fe19ca089999 | E |
| afb23830b7bc7bb4 | 3 | Denetleyici | 6a5f748f-d42 | — | — | C |
| d3c6966d5662e968 | 3 | Belirsiz | 6886e420-065 | Paket 11a86e2def22 | — | E |
| 7fca5c8411b24e46 | 3 | Belirsiz | 05c97f45-043 | Paket 11a86e2def22 | — | E |
| a841ae8b91b4a0e4 | 3 | Belirsiz | 4b2e903e-100 | Paket 1004262b1896 | — | E |
| fda0eb23c8e2b879 | 3 | Ürün | cbeb2642-e46 | Dosya 8027e36fe409, kontrol b737a05d-b0a | — | B |
| 75372db03177bf50 | 3 | Ürün | cbeb2642-e46 | Dosya 8027e36fe409, kontrol b737a05d-b0a | — | B |
| 7ee23f1d243d4006 | 3 | Ürün | cbeb2642-e46 | Dosya 8027e36fe409, kontrol b737a05d-b0a | fda0eb23c8e2b879 | B |
| 88187a212e2d74a2 | 3 | Belirsiz | cbeb2642-e46 | Paket 7d02a9480078 | — | E |
| 764c7e33c6c683ea | 3 | Ürün | cbeb2642-e46 | Dosya 8027e36fe409, kontrol b737a05d-b0a | 75372db03177bf50 | B |
| 109133332e69f159 | 3 | Belirsiz | aeb4cc71-7f0 | Paket 88dc856838a4 | — | E |
| e7c322d68718b3e9 | 3 | Ürün | e84b81f8-c7b | Dosya df4e07cedf97, kontrol be562518-38a | — | B |
| 5686ae80d492a736 | 3 | Belirsiz | e84b81f8-c7b | Paket f082a38af19a | — | E |
| 78969f265800852e | 3 | Belirsiz | 65209ddb-35e | Paket f94a63176e03 | — | E |
| f7be50b69ae5f8d1 | 3 | Belirsiz | 76dccdd0-320 | Paket 00c81665eaa0 | — | E |
| 2355a783425785e3 | 3 | Ürün | 7aea86b1-657 | Dosya 432918522fde, kontrol de328fd4-e9a | — | B |
| 0e414244f2ca7087 | 3 | Belirsiz | 7aea86b1-657 | Paket c77424a97744 | — | E |
| 75798412b1f9c8d8 | 3 | Ürün | 7aea86b1-657 | Dosya 432918522fde, kontrol de328fd4-e9a | 2355a783425785e3 | B |
| 2480742e5c44b826 | 3 | Ürün | 7aea86b1-657 | Dosya 432918522fde, kontrol de328fd4-e9a | — | B |
| 345b76adc586a11c | 3 | Belirsiz | a0e40be7-e95 | Paket 6dacda46fd3a | — | E |
| ba2fad9e48d0a4b0 | 3 | Denetleyici | 88674954-daf | — | — | C |
| 6bf0960e20a2a914 | 3 | Belirsiz | 019ab6fd-75f | Paket 6dacda46fd3a | — | E |
| ecf1bebe81a930dd | 3 | Belirsiz | 21f4e53d-cb8 | Paket 6dacda46fd3a | 6bf0960e20a2a914 | E |
| f1abbab476c531a1 | 3 | Ürün | c3657cb6-788 | Dosya 105174c83607, kontrol 6e467568-6cf | — | B |
| e28c605c8c5fa59c | 3 | Ürün | c3657cb6-788 | Dosya 105174c83607, kontrol 6e467568-6cf | — | B |
| 8f51fea6a89354ff | 3 | Belirsiz | c3657cb6-788 | Paket 6dacda46fd3a | — | E |
| 82d78e6a8227b92a | 3 | Belirsiz | e27dca79-82a | Paket 69765140ab0b | — | E |
| 63a5568c8d4eb0cd | 3 | Belirsiz | abb434d4-409 | Paket 69765140ab0b | 82d78e6a8227b92a | E |
| c00a8b1c9de03134 | 3 | Belirsiz | ccb9aab0-6bf | Paket 69765140ab0b | 82d78e6a8227b92a | E |
| ed93c30788a34747 | 3 | Belirsiz | 5db5530c-ba1 | Paket 69765140ab0b | 82d78e6a8227b92a | E |
| 68fbe865c6344bdb | 3 | Belirsiz | 752f9bbb-3b8 | Paket 69765140ab0b | 82d78e6a8227b92a | E |
| d51ac14bf621c4a8 | 3 | Belirsiz | fc6249ab-e24 | Paket 69765140ab0b | 82d78e6a8227b92a | E |
| 7e87a29f2262d3a4 | 3 | Belirsiz | 6348bcba-364 | Paket 69765140ab0b | — | E |
| fb38a4bef695d142 | 3 | Altyapı | 942a3ae4-4fa | Paket 69765140ab0b | — | D |
