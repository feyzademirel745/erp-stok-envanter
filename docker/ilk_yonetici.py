"""Docker ilk açılışında ilk yönetici hesabını hazırlar.

Şifreyi dosyalara yazmayız. Yönetici hesabı şifresiz açılır ve şifre belirleme
bağlantısı bu programın çıktısında (docker compose logs api) görünür.
Sistemde şifresi olan bir kullanıcı varsa hiçbir şey yapmaz.
"""
import hashlib
import os
import secrets
from datetime import datetime, timedelta
from urllib.parse import quote

from sqlalchemy import text

from database import engine

AKTIVASYON_SAAT = 48
ad = os.getenv("ILK_YONETICI_AD", "Sistem Yöneticisi").strip() or "Sistem Yöneticisi"
eposta = os.getenv("ILK_YONETICI_EPOSTA", "").strip().lower()
adres = os.getenv("UYGULAMA_ADRESI", "http://localhost:5173").rstrip("/")

if not eposta:
    raise SystemExit("ILK_YONETICI_EPOSTA ayarlanmamis (.env dosyasina bakin).")

with engine.begin() as baglanti:
    sifreli = baglanti.execute(
        text("SELECT COUNT(*) FROM Kullanicilar WHERE sifre_hash IS NOT NULL")
    ).scalar()
    if sifreli:
        print(">> Sifresi belirlenmis kullanici var, ilk yonetici islemi atlandi.")
        raise SystemExit(0)

    kod = secrets.token_urlsafe(24)
    kod_ozeti = hashlib.sha256(kod.encode("utf-8")).hexdigest()
    son_tarih = datetime.now() + timedelta(hours=AKTIVASYON_SAAT)

    mevcut = baglanti.execute(
        text("SELECT kullanici_id FROM Kullanicilar WHERE LOWER(eposta) = :e"),
        {"e": eposta},
    ).scalar()

    if mevcut:
        baglanti.execute(
            text(
                "UPDATE Kullanicilar SET aktivasyon_kodu_hash = :h, aktivasyon_son_tarih = :t "
                "WHERE kullanici_id = :id"
            ),
            {"h": kod_ozeti, "t": son_tarih, "id": mevcut},
        )
    else:
        baglanti.execute(
            text(
                "INSERT INTO Kullanicilar (ad_soyad, eposta, sifre_hash, rol, "
                "aktivasyon_kodu_hash, aktivasyon_son_tarih) "
                "VALUES (:ad, :e, NULL, :rol, :h, :t)"
            ),
            {"ad": ad, "e": eposta, "rol": "Sistem Yöneticisi", "h": kod_ozeti, "t": son_tarih},
        )

baglanti_adresi = f"{adres}/sifre-belirle?eposta={quote(eposta)}&kod={kod}"
cizgi = "=" * 70
print(cizgi)
print("ILK YONETICI HESABI HAZIR")
print(f"E-posta : {eposta}")
print("Sifrenizi belirlemek icin bu baglantiyi tarayicida acin:")
print(baglanti_adresi)
print(f"Baglanti {AKTIVASYON_SAAT} saat gecerli ve tek kullanimliktir.")
print(cizgi, flush=True)
