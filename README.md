# ERP Tabanlı Akıllı Stok ve Envanter Yönetim Platformu

Depo ve stok operasyonlarını tek ekrandan yönetmeye yarayan, rol tabanlı yetkilendirmeli full-stack web uygulaması. Ürün/lot takibi, çoklu depo ve raf lokasyonu, FIFO'ya göre stok çıkışı, kritik stok uyarıları, tedarikçi siparişleri, maliyet raporları ve PDF/Excel/CSV çıktıları içerir.

> **Canlı demo:** https://erp-arayuz.onrender.com
>
> **API dokümantasyonu (Swagger):** https://erp-api-4a8f.onrender.com/docs
>
> Not: Ücretsiz barındırma kullanıldığı için sistem 15 dakika boşta kalınca uyur. İlk açılışta 30-60 saniye beklemek gerekebilir.

## İçindekiler
1. [Özellikler](#özellikler)
2. [Teknolojiler](#teknolojiler)
3. [Kurulum (Docker ile)](#kurulum-docker-ile)
4. [Kurulum (Docker'sız, geliştirme)](#kurulum-dockersız-geliştirme)
5. [Ortam değişkenleri](#ortam-değişkenleri)
6. [Roller ve yetkiler](#roller-ve-yetkiler)
7. [Veritabanı şeması](#veritabanı-şeması)
8. [Stok algoritması](#stok-algoritması)
9. [API dokümantasyonu](#api-dokümantasyonu)
10. [Proje yapısı](#proje-yapısı)

## Özellikler
- **Rol tabanlı giriş:** Sistem Yöneticisi, Depo Sorumlusu, Satın Alma Uzmanı.
- **Kullanıcı yönetimi:** Yönetici kullanıcıyı ekler; kullanıcı kendi şifresini, süreli (48 saat) tek kullanımlık bağlantıyla belirler. Yönetici hiçbir şifreyi bilmez.
- **Ürün, kategori, tedarikçi, depo ve raf lokasyonu** yönetimi.
- **Lot ve son kullanma tarihi (SKT)** takibi, yaklaşan SKT uyarıları.
- **Stok hareketleri:** giriş, çıkış, depolar arası transfer, sayım; FIFO'ya göre çıkış.
- **Kritik stok uyarıları** ve otomatik **taslak sipariş** oluşturma.
- **Satın alma siparişleri:** taslak → onay → sipariş verildi → teslim alındı; mal kabulde stok girişi.
- **Barkod:** tarayıcı kamerasıyla barkod/QR okuma.
- **Dashboard:** grafikler, özet kartlar.
- **Raporlar:** maliyet değeri ve satılan malın maliyeti (SMM).
- **Belgeler:** PDF sevk irsaliyesi, PDF mal kabul fişi, Excel/CSV stok listesi.
- Mobil uyumlu (responsive) arayüz.

## Teknolojiler
| Katman | Teknoloji |
|---|---|
| Arayüz | React 18, Vite, ZXing (barkod) |
| Backend | Python 3.12, FastAPI, SQLAlchemy, pyodbc |
| Veritabanı | Microsoft SQL Server (Turkish_CI_AS) |
| Kimlik doğrulama | JWT, bcrypt ile şifre özeti |
| Belgeler | reportlab (PDF), openpyxl (Excel) |
| Dağıtım | Docker, Docker Compose, nginx |

## Kurulum (Docker ile)
Gereken tek şey [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
git clone https://github.com/feyzademirel745/erp-stok-envanter.git
cd erp-stok-envanter
```

1. `.env.example` dosyasını **`.env`** adıyla kopyala ve değerleri doldur (aşağıdaki [tabloya](#ortam-değişkenleri) bak).
2. Çalıştır:
   ```bash
   docker compose up -d --build
   ```
3. İlk yönetici hesabı için şifre belirleme bağlantısını logdan al:
   ```bash
   docker compose logs api
   ```
   Çıkan `.../sifre-belirle?eposta=...&kod=...` bağlantısını tarayıcıda açıp şifreni belirle.
4. Adresler:
   - Arayüz: http://localhost:5173
   - API ve etkileşimli dokümantasyon (Swagger): http://localhost:8000/docs

İlk açılışta veritabanı `docker/sema.sql` ile otomatik oluşturulur. Veriler `erp_sqldata` Docker volume'unda saklanır.

| Komut | Ne yapar |
|---|---|
| `docker compose up -d` | Arka planda başlatır |
| `docker compose down` | Durdurur, **veri kalır** |
| `docker compose down -v` | Durdurur ve **veriyi siler** |
| `docker compose up -d --build api` | Backend kodu değişince yeniden kurar (arayüz için `web`) |

## Kurulum (Docker'sız, geliştirme)
Gerekenler: Python 3.12, Node 20, SQL Server ve ODBC Driver 17/18.

```bash
# Backend
python -m venv venv
venv\Scripts\activate            # Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
# DATABASE_URL tanımlı değilse database.py içindeki varsayılan bağlantı kullanılır
uvicorn main:app --reload --port 8000

# Arayüz (ayrı terminal)
cd erp-ui
npm install
npm run dev                      # http://localhost:5173
```

Arayüz, API adresini `VITE_API_URL` değişkeninden alır (varsayılan `http://localhost:8000`).

## Ortam değişkenleri
| Değişken | Açıklama |
|---|---|
| `MSSQL_SA_PASSWORD` | SQL Server `sa` şifresi (büyük/küçük harf + rakam, özel karakter yok) |
| `SECRET_KEY` | JWT imza anahtarı, uzun rastgele metin |
| `ILK_YONETICI_AD` / `ILK_YONETICI_EPOSTA` | İlk Sistem Yöneticisi hesabı |
| `UYGULAMA_ADRESI` | Şifre bağlantılarının oluşturulacağı arayüz adresi |
| `SMTP_*` | İsteğe bağlı e-posta gönderimi; boşsa bağlantı ekranda gösterilir |
| `DATABASE_URL` | Docker'da otomatik verilir |

`.env` dosyası `.gitignore` ile depo dışında tutulur; gerçek şifreler asla commit edilmez.

## Roller ve yetkiler
| Rol | Yetki özeti |
|---|---|
| Sistem Yöneticisi | Her şey: kullanıcı yönetimi, silme işlemleri, raporlar |
| Depo Sorumlusu | Depo/lokasyon oluşturma ve düzenleme, stok hareketleri, sayım, belgeler (silme yok) |
| Satın Alma Uzmanı | Tedarikçi ve sipariş yönetimi, maliyet raporları |

## Veritabanı şeması
10 tablo, tüm ilişkiler yabancı anahtarlarla (FK) korunur.

```
Kategoriler ──< Urunler >── Tedarikciler
                  │
        ┌─────────┼───────────────┬──────────────┐
        ▼         ▼               ▼              ▼
   Urun_lotlari  Envanter   Stok_hareketleri  Satin_alma_siparisleri ──> Tedarikciler
        │         │  │            │  │
        └─────────┘  │            │  └─> Kullanicilar
       (lot_id)      ▼            ▼
              Depo_lokasyonlari  Depolar (kaynak / hedef)
                     │
                     └──> Depolar
```

| Tablo | Amaç | Önemli sütunlar |
|---|---|---|
| `Kategoriler` | Ürün grupları | kategori_adi, skt_takipli |
| `Tedarikciler` | Tedarikçi firmalar | firma_adi, ilgili_kisi, telefon, eposta |
| `Urunler` | Ürün kartı | stok_kodu, barkod (benzersiz), kategori_id, tedarikci_id, birim, kdv_orani, kritik_stok_esigi, aktif |
| `Urun_lotlari` | Parti/lot bilgisi | urun_id, lot_numarasi, uretim_tarihi, son_kullanma_tarihi |
| `Depolar` | Depolar | depo_adi, lokasyon_tipi, kapasite |
| `Depo_lokasyonlari` | Raf adresleri | depo_id, koridor, raf, goz_kat, lokasyon_kodu |
| `Envanter` | Anlık stok | depo_id, lokasyon_id, urun_id, lot_id, miktar |
| `Stok_hareketleri` | Tüm hareketlerin geçmişi | hareket_turu (giris/cikis/transfer/sayim), urun_id, lot_id, kaynak_depo_id, hedef_depo_id, miktar, birim_maliyet, referans_belge_no, kullanici_id, islem_tarihi |
| `Satin_alma_siparisleri` | Tedarikçi siparişleri | tedarikci_id, urun_id, onerilen_miktar, durum (Taslak/Onaylandi/SiparisVerildi/TeslimAlindi/Iptal) |
| `Kullanicilar` | Giriş hesapları | eposta (benzersiz), sifre_hash, rol, aktivasyon_kodu_hash, aktivasyon_son_tarih |

Tasarım kararları:
- Şifreler ve aktivasyon kodları yalnızca **özet (hash)** olarak saklanır.
- Stok hareketleri silinmez; her bakiye değişikliği bir hareket kaydıyla izlenebilir.
- `CHECK` kısıtları geçersiz hareket türü ve sipariş durumunu veritabanı seviyesinde engeller.
- Şema `docker/sema.sql` dosyasındadır.

## Stok algoritması
- **Giriş:** Ürün (ve gerekiyorsa lot) için hedef lokasyonda envanter satırı artırılır, hareket kaydı yazılır; depo kapasitesi aşılamaz.
- **Çıkış (FIFO):** `POST /stok-hareketleri/cikis-fifo` çıkış miktarını, **önce giren / önce son kullanma tarihi yaklaşan** lotlardan başlayarak karşılar; birden çok lota bölünebilir, her parça kendi lot ve maliyetiyle ayrı hareket olarak kaydedilir.
- **Transfer:** Kaynak depodan düşer, hedef depoya eklenir; ikisi tek işlemde yapılır.
- **Sayım:** Fiili sayım ile sistem bakiyesi arasındaki fark düzeltme hareketi olarak yazılır.
- **Kritik stok:** Ürünün **tüm depolardaki toplamı** `kritik_stok_esigi`'nin altına inince uyarı verilir ve taslak sipariş önerilebilir.
- **Maliyet:** Envanter maliyet değeri ve SMM, hareketlerdeki birim maliyetlerden hesaplanır.

## API dokümantasyonu
Etkileşimli ve her zaman güncel dokümantasyon: **`/docs`** (Swagger UI) ve `/redoc`. Korunan uçlar `Authorization: Bearer <token>` ister; token `POST /kullanicilar/login` ile alınır.

| Grup | Uçlar |
|---|---|
| Kimlik | `POST /kullanicilar/login`, `POST /sifre-belirle`, `POST /kullanicilar/{id}/sifre-baglantisi` |
| Kullanıcılar | `GET/POST /kullanicilar`, `GET/PUT/DELETE /kullanicilar/{id}` |
| Kategoriler | `GET/POST /kategoriler`, `GET/PUT/DELETE /kategoriler/{id}` |
| Ürünler | `GET/POST /urunler`, `GET/PUT/DELETE /urunler/{id}`, `GET /urunler/barkod/{barkod}`, `POST /urunler/kayit-ve-giris` |
| Tedarikçiler | `GET/POST /tedarikciler`, `PUT/DELETE /tedarikciler/{id}` |
| Depolar | `GET/POST /depolar`, `GET/PUT/DELETE /depolar/{id}`, `GET /depolar/{id}/lokasyonlar` |
| Lokasyonlar | `GET/POST /lokasyonlar`, `GET/PUT/DELETE /lokasyonlar/{id}` |
| Lotlar | `GET /urunler/{id}/lotlar`, `POST /lotlar`, `GET /lotlar/yaklasan_skt` |
| Envanter | `GET /envanter`, `/envanter/depo/{id}`, `/envanter/urun/{id}`, `/envanter/detay`, `/envanter/kritik-stok`, `/envanter/maliyet-degeri`, `/envanter/smm` |
| Stok hareketleri | `GET /stok-hareketleri`, `POST /stok-hareketleri/giris`, `/cikis`, `/cikis-fifo`, `/transfer`, `/sayim` |
| Siparişler | `GET/POST /siparisler`, `GET/DELETE /siparisler/{id}`, `PUT /siparisler/{id}/durum`, `PUT /siparisler/{id}/miktar`, `POST /siparisler/{id}/mal-kabul`, `POST /siparisler/kritik-taslak-olustur` |
| Raporlar | `GET /maliyet/rapor` |
| Belgeler | `GET /belgeler/irsaliye/{hareket_id}`, `/belgeler/mal-kabul/{hareket_id}`, `/belgeler/mal-kabul/siparis/{siparis_id}`, `/belgeler/stok-listesi` |

## Proje yapısı
```
.
├── main.py              # FastAPI uygulaması ve tüm uçlar
├── models.py            # SQLAlchemy modelleri
├── schemas.py           # Pydantic şemaları
├── database.py          # Veritabanı bağlantısı
├── belgeler.py          # PDF / Excel / CSV üretimi
├── assets/              # PDF yazı tipleri ve logo
├── requirements.txt
├── Dockerfile           # Backend imajı
├── docker-compose.yml   # db + db-hazirla + api + web
├── docker/              # sema.sql, başlatma betikleri, ilk yönetici
├── erp-ui/              # React arayüzü (Dockerfile + nginx.conf dahil)
└── .env.example         # Ortam değişkenleri örneği
```
