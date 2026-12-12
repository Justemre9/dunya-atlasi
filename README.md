# 🌍 Dünya Atlası

**Canlı:** [emremozbek.com](https://emremozbek.com)

Gerçekçi bir 3D dünya üzerinde ülkeleri ve şehirleri keşfetmeni sağlayan web uygulaması. Dünyayı çevir, bir ülkeye dokun: Vikipedi özeti, temel bilgiler, görülecek yerler, yerel saat ve diğer gezginlerin tavsiyeleri açılır. Ülkeye girince il/eyalet sınırlarına bölünür, her şehrin kendi sayfası vardır.

![Dünya Atlası](docs/globe.jpg)

| Şehir sayfası | Mobil |
| --- | --- |
| ![İzmir](docs/city.jpg) | ![Mobil](docs/mobile.jpg) |

## Özellikler

- **3D dünya:** NASA Blue Marble dokusu, yıldızlı gökyüzü, akıcı kamera geçişleri
- **Ülke → şehir:** 238 ülke, ~4.500 il/eyalet; şehir sınırları ihtiyaç olunca yüklenir
- **Canlı bilgi:** Vikipedi özeti, nüfus ve görülecek yerler (Wikidata)
- **Yerel saat:** seçilen ülkenin saati ve orada gece mi gündüz mü
- **Kullanıcılar:** kayıt / giriş, e-posta ile şifre sıfırlama (aynı e-posta iki kez kayıt olamaz)
- **Listem:** "Gitmek istiyorum" listesi ve "Gittiklerim"; listedeki ülkeler dünyada işaretlenir
- **Tavsiyeler:** ülke ve şehirlere puanlı yorum; yönetici notu ve yorum silme
- **3 dil:** Türkçe, English, Deutsch
- **Güvenlik:** CSRF koruması, Origin kontrolü, hız sınırı, `password_hash`, bot tuzağı

## Teknolojiler

| Katman | Kullanılan |
| --- | --- |
| Ön yüz | React 19, TypeScript, Vite, Tailwind CSS v4, Motion |
| 3D | three.js, react-globe.gl, özel GLSL shader |
| Arka uç | PHP 8.1+ (PDO), MySQL / SQLite |
| Veri | Natural Earth, world-countries, Wikidata SPARQL, Vikipedi REST |

## Kurulum (geliştirme)

```bash
npm install
cp public/api/config.sample.php public/api/config.php   # veritabanı bilgilerini yaz
php -S 127.0.0.1:8099 -t public                          # API
npm run dev                                              # site: http://localhost:5173
```

Yerelde MySQL gerekmez: `config.php` içinde `'db_dsn' => 'sqlite:/tmp/dunya.db'` kullanılabilir.
İlk yönetici hesabı için `api/install.php` sayfasını aç (kurulum anahtarı = `config.php` içindeki `salt`).

## Yayına alma

```bash
npm run build
```

`dist/` klasörünün içeriğini sunucuda `public_html` içine yükle, `api/config.php` dosyasını oluştur, `api/install.php` ile kurulumu yap ve ardından `install.php`'yi sil.

> `public/api/config.php` gizli bilgiler içerir ve `.gitignore` ile repoya eklenmez.

## Proje yapısı

```
src/
  App.tsx              ana sayfa, üst bar, durum
  components/          GlobeView, CountryPanel, Comments, MyList, AuthModal…
  lib/                 api, i18n, wiki (Wikidata/Vikipedi), regions, sun, earthMaterial
public/
  api/                 PHP API (index.php, lib.php, install.php)
  data/                ülke ve il/eyalet verisi
  textures/            dünya ve gökyüzü dokuları
scripts/               veri ve doku üretme betikleri
```

## Kaynaklar ve lisanslar

- Sınırlar: [Natural Earth](https://www.naturalearthdata.com/) (kamu malı)
- Dünya dokusu: NASA Blue Marble / Black Marble
- İçerik: [Vikipedi](https://www.wikipedia.org/) ve [Wikidata](https://www.wikidata.org/) (CC BY-SA / CC0)

---

Emre Özbek
