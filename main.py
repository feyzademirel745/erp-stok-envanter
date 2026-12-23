import os
import re
import hmac
import hashlib
import secrets
import smtplib
from email.message import EmailMessage
from urllib.parse import quote
try:
    import belgeler
except ImportError:  # belgeler.py (PDF / Excel modülü) proje klasöründe yoksa uygulama yine açılır
    belgeler = None
from fastapi import FastAPI, Depends, Header, HTTPException
from fastapi.responses import JSONResponse, Response
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from database import get_db, engine
from datetime import date
from typing import Optional
import models
import schemas
from sqlalchemy import func
from sqlalchemy import or_, update
from fastapi.middleware.cors import CORSMiddleware

#token için
from datetime import datetime, timedelta
from jose import JWTError, jwt
from passlib.context import CryptContext

#şifre doğrulama ve token ayarları için
pwd_context = CryptContext(schemes=["bcrypt"], deprecated= "auto")
ROL_ESLEME = {
    "Sistem Yöneticisi": "admin",
    "Depo Sorumlusu": "depo_sorumlusu",
    "Satın Alma Uzmanı": "satin_alma_uzmani",
}
SECRET_KEY = os.getenv("SECRET_KEY", "erp_wms_cok_gizli_guvenlik_anahtari_2026")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60 #token geçerlilik süresii

# --- Şifre belirleme (etkinleştirme) bağlantısı ve e-posta ayarları ---
# Yönetici kullanıcının şifresini belirlemez; kullanıcı kendi şifresini tek kullanımlık, süreli bir bağlantıyla belirler.
# E-posta ayarları ortam değişkenleriyle verilir. Verilmezse bağlantı yöneticinin ekranında gösterilir ve kullanıcıya iletilir.
UYGULAMA_ADI = "HexaFlow"
UYGULAMA_ADRESI = os.getenv("UYGULAMA_ADRESI", "http://localhost:5173")  # arayüzün adresi (canlıda alan adı)
SMTP_SUNUCU = os.getenv("SMTP_SUNUCU")
SMTP_PORT = int(os.getenv("SMTP_PORT", "587"))
SMTP_KULLANICI = os.getenv("SMTP_KULLANICI")
SMTP_SIFRE = os.getenv("SMTP_SIFRE")
SMTP_GONDEREN = os.getenv("SMTP_GONDEREN") or SMTP_KULLANICI
AKTIVASYON_SAAT = 48  # bağlantının geçerlilik süresi
GECERLI_ROLLER = ["Sistem Yöneticisi", "Depo Sorumlusu", "Satın Alma Uzmanı"]

app = FastAPI(title="Depo Yönetim Sistemi API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"] + [o.strip() for o in os.getenv("IZINLI_ADRESLER", "").split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)

# Veritabanı bütünlük hatası (bağlı kaydı silme, tekrar eden barkod / kod / e-posta gibi) 500 yerine anlaşılır bir yanıt verir.
# Böylece tarayıcıda yanıltıcı bir "CORS hatası" görünmez.
@app.exception_handler(IntegrityError)
async def veri_butunlugu_hatasi(request, exc):
    return JSONResponse(
        status_code=409,
        content={"detail": "Bu işlem yapılamadı: kayıt başka kayıtlarla ilişkili ya da aynı değer (kod, barkod, e-posta gibi) zaten kullanılıyor."}
    )

@app.get("/")
def anasayfa():
    return {"mesaj": "Depo Yönetim Sistemi API'sine hoş geldiniz!"}


# yapılacak işlemler için yetki süzgeci
def rol_gerekli(gerekli_roller: list):
    def rol_kontrol(authorization: str = Header(...)):
        try:
            # "Bearer <token>" formatından sadece token kısmını alıyoruz
            token = authorization.split(" ")[1]
            
            # Token'ı çözüyoruz
            payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
            kullanici_eposta: str = payload.get("sub")
            kullanici_rol: str = payload.get("rol")
            kullanici_rol = ROL_ESLEME.get(kullanici_rol, kullanici_rol)
            
            if kullanici_eposta is None or kullanici_rol is None:
                return {"hata": "Geçersiz kimlik bilgisi!"}
            
            # Kullanıcının rolü izin verilen roller listesinde var mı?
            if kullanici_rol not in gerekli_roller:
                return {"hata": f"Bu işlem için yetkiniz yok! Gerekli roller: {gerekli_roller}"}
                
            return {"eposta": kullanici_eposta, "rol": kullanici_rol}
            
        except Exception:
            return {"hata": "Token geçersiz veya süresi dolmuş!"}
            
    return rol_kontrol

@app.get("/kategoriler")
def kategorileri_listele(db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
   if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
   kategoriler = db.query(models.Kategori).all()
   return kategoriler

@app.get("/kategoriler/{kategori_id}")
def kategori_detay(kategori_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    kategori = db.query(models.Kategori).filter(models.Kategori.kategori_id == kategori_id).first()
    if kategori is None:
        return {"hata": "Aradığınız ID'ye sahip kategori bulunamadı."}
    return kategori
   
@app.post("/kategoriler")
def kategori_ekle(kategori: schemas.KategoriCreate, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
            return yetki
    yeni_kategori = models.Kategori(
        kategori_adi=kategori.kategori_adi, aciklama=kategori.aciklama, skt_takipli=kategori.skt_takipli
        )
    db.add(yeni_kategori)
    db.commit()
    db.refresh(yeni_kategori)
    return yeni_kategori

@app.put("/kategoriler/{kategori_id}")
def kategori_guncelle(kategori_id: int, kategori: schemas.KategoriCreate, db:Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki

   # 1- veritabanında bu ıd ye sahip kategori var mı diye arayalım
    kategori_sorgu = db.query(models.Kategori).filter(models.Kategori.kategori_id == kategori_id)
    bulunan_kategori = kategori_sorgu.first()

    # 2- eğer böyle bi kategori yoksa hata döndürebiliriz
    if bulunan_kategori is None:
        return {"hata": "Bu ID'ye sahip kategori bulunamadı"}

    # 3- varsa gelen yeni bilgileri güncelleyelim
    kategori_sorgu.update({
        models.Kategori.kategori_adi: kategori.kategori_adi,
        models.Kategori.aciklama: kategori.aciklama,
        models.Kategori.skt_takipli: kategori.skt_takipli
    },
    synchronize_session=False )
    db.commit()
    return{"mesaj": "Kategori başarıyla güncellendi", "guncellenen": kategori_sorgu.first()}

@app.delete("/kategoriler/{kategori_id}")
def kategori_sil(kategori_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
   
    # 1- silinecek veritabanını bulalaım
    kategori_sorgu = db.query(models.Kategori).filter(models.Kategori.kategori_id == kategori_id)
    bulunan_kategori = kategori_sorgu.first()

    # 2- kategori bulunamadıysa kullanıcıya mesaj dön
    if bulunan_kategori is None:
            return {"hata": "Bu ID'ye sahip kategori bulunamadı"}

    # 3- silme işlemi
    urun_sayisi = db.query(func.count(models.Urun.urun_id)).filter(models.Urun.kategori_id == kategori_id).scalar()
    if urun_sayisi:
        return {"hata": f"Bu kategoride {urun_sayisi} ürün var (arşivlenenler dahil), silinemez. Önce ürünleri başka bir kategoriye taşıyın."}
    kategori_sorgu.delete(synchronize_session=False)
    db.commit()
    return{"mesaj": "Kategori başarıyla silindi", "silinen": bulunan_kategori}
    
@app.get("/urunler", response_model=list[schemas.UrunResponse])
def urunleri_listele(arsivli: bool = False, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    sorgu = db.query(models.Urun)
    if not arsivli:
        sorgu = sorgu.filter(models.Urun.aktif == True)
    urunler = sorgu.all()
    return urunler

@app.get("/urunler/{urun_id}")
def urun_detay(urun_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki ,dict) and "hata" in yetki:
        return yetki
    urun = db.query(models.Urun).filter(models.Urun.urun_id == urun_id).first()
    if urun is None:
        return {"hata": "Aradığınız ID'ye sahip ürün bulunamadı."}
    return urun

@app.get("/urunler/barkod/{barkod}")
def urun_barkod_ile_getir(barkod: str, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    urun = db.query(models.Urun).filter(models.Urun.barkod == barkod).first()
    if urun is None:
        return {"hata": "Bu barkoda sahip ürün bulunamadı."}
    return urun

@app.post("/urunler")
def urun_ekle (urun : schemas.UrunCreate, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    yeni_urun = models.Urun(
        stok_kodu = urun.stok_kodu, barkod = urun.barkod, urun_adi = urun.urun_adi, birim = urun.birim, kdv_orani = urun.kdv_orani,
        kritik_stok_esigi = urun.kritik_stok_esigi, gorsel_url = urun.gorsel_url, kategori_id = urun.kategori_id, tedarikci_id = urun.tedarikci_id, skt_takipli = urun.skt_takipli
    )
    db.add(yeni_urun)
    db.commit()
    db.refresh(yeni_urun)       
    return yeni_urun

@app.put("/urunler/{urun_id}")
def urun_guncelle(urun_id: int, urun: schemas.UrunCreate, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
        if isinstance(yetki, dict) and "hata" in yetki:
            return yetki
     
     # 1- veritabanında bu ıd ye sahip ürün var mı diye arayalım
        urun_sorgu = db.query(models.Urun).filter(models.Urun.urun_id == urun_id)
        bulunan_urun = urun_sorgu.first()

     # 2- eğer böyle bi ürün yoksa hata döndürebiliriz
        if bulunan_urun is None:
         return {"hata": "Bu ID'ye sahip ürün bulunamadı"}

    # 3- varsa gelen yeni bilgileri güncelleyelim
        urun_sorgu.update({
            models.Urun.stok_kodu: urun.stok_kodu,
            models.Urun.barkod: urun.barkod,
            models.Urun.urun_adi: urun.urun_adi,
            models.Urun.birim: urun.birim,
            models.Urun.kdv_orani: urun.kdv_orani,
            models.Urun.kritik_stok_esigi: urun.kritik_stok_esigi,
            models.Urun.gorsel_url: urun.gorsel_url,
            models.Urun.kategori_id: urun.kategori_id,
            models.Urun.tedarikci_id: urun.tedarikci_id,
            models.Urun.skt_takipli: urun.skt_takipli
        },
        synchronize_session=False )
        db.commit()
        return{"mesaj": "Ürün başarıyla güncellendi", "guncellenen": urun_sorgu.first()}

@app.delete("/urunler/{urun_id}")
def urun_sil(urun_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki

    # 1- silinecek ürünü bulalım
    urun_sorgu = db.query(models.Urun).filter(models.Urun.urun_id == urun_id)
    bulunan_urun = urun_sorgu.first()

    # 2- ürün bulunamadıysa kullanıcıya mesaj dön
    if bulunan_urun is None:
        return{"hata": "Aradığınız ID'ye sahip ürün bulunamadı"}

    # 3- silme işlemi: geçmişi olmayan ürün kalıcı silinir; geçmişi (lot, stok hareketi, sipariş) olan ürün arşivlenir.
    # Arşivlenen ürün listelerden kalkar ama stok hareketleri ve maliyet raporlarındaki kayıtları korunur.
    lot_sayisi = db.query(func.count(models.UrunLotu.lot_id)).filter(models.UrunLotu.urun_id == urun_id).scalar()
    hareket_sayisi = db.query(func.count(models.StokHareketi.hareket_id)).filter(models.StokHareketi.urun_id == urun_id).scalar()
    siparis_sayisi = db.query(func.count(models.SatinAlmaSiparisi.siparis_id)).filter(models.SatinAlmaSiparisi.urun_id == urun_id).scalar()

    if not (lot_sayisi or hareket_sayisi or siparis_sayisi):
        urun_sorgu.delete(synchronize_session=False)
        db.commit()
        return{"mesaj": "Ürün kalıcı olarak silindi."}

    stok = int(db.query(func.coalesce(func.sum(models.Envanter.miktar), 0)).filter(models.Envanter.urun_id == urun_id).scalar())
    if stok > 0:
        return {"hata": f"Bu üründe {stok} adet stok var. Önce stoğu sıfırlayın (çıkış ya da sayım), sonra silin."}
    acik_siparis = db.query(func.count(models.SatinAlmaSiparisi.siparis_id)).filter(
        models.SatinAlmaSiparisi.urun_id == urun_id,
        models.SatinAlmaSiparisi.durum.in_(["Taslak", "Onaylandi", "SiparisVerildi"])
    ).scalar()
    if acik_siparis:
        return {"hata": f"Bu ürün için {acik_siparis} açık satın alma siparişi var. Önce siparişi iptal edin ya da tamamlayın."}

    bulunan_urun.aktif = False
    db.commit()
    return{"mesaj": f"Ürünün geçmiş kayıtları var ({lot_sayisi} lot, {hareket_sayisi} stok hareketi), bu yüzden silinmedi, arşivlendi: listelerden kalktı, geçmişi ve rapor kayıtları korunuyor."}

@app.get("/tedarikciler")
def tedarikcileri_listele (db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    tedarikciler = db.query(models.Tedarikci).all()
    return tedarikciler

@app.post("/tedarikciler")
def tedarikci_ekle(tedarikci: schemas.TedarikciCreate, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    yeni_tedarikci = models.Tedarikci(
        firma_adi = tedarikci.firma_adi, ilgili_kisi = tedarikci.ilgili_kisi, telefon = tedarikci.telefon,
        eposta = tedarikci.eposta, adres = tedarikci.adres
    )
    db.add(yeni_tedarikci)
    db.commit()
    db.refresh(yeni_tedarikci)
    return yeni_tedarikci

@app.put("/tedarikciler/{tedarikci_id}")
def tedarikci_guncelle(tedarikci_id: int, tedarikci: schemas.TedarikciCreate, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "satin_alma_uzmani"]))):
     if isinstance(yetki, dict) and "hata" in yetki:
             return yetki
    
     # 1- veritabanında bu ıd ye sahip tedarikçi var mı diye arayalım
     tedarikci_sorgu = db.query(models.Tedarikci).filter(models.Tedarikci.tedarikci_id == tedarikci_id)
     bulunan_tedarikci = tedarikci_sorgu.first()

     # 2- eğer böyle bi tedarikçi yoksa hata döndürebiliriz
     if bulunan_tedarikci is None:
         return{"hata": "Bu ID'ye sahip tedarikçi bulunamadı"}
     
     # 3- varsa gelen yeni bilgileri güncelleyelim
     tedarikci_sorgu.update({
          models.Tedarikci.firma_adi: tedarikci.firma_adi,
          models.Tedarikci.ilgili_kisi: tedarikci.ilgili_kisi,
          models.Tedarikci.telefon: tedarikci.telefon,
          models.Tedarikci.eposta: tedarikci.eposta,
          models.Tedarikci.adres: tedarikci.adres
      },
      synchronize_session=False)
     db.commit()
     return{"mesaj": "Tedarikçi Başarıyla güncellendi", "güncellenen": tedarikci_sorgu.first()}

@app.delete("/tedarikciler/{tedarikci_id}")
def tedarikci_sil(tedarikci_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki

    # 1- silinecek ürünü bulalım
    tedarikci_sorgu = db.query(models.Tedarikci).filter(models.Tedarikci.tedarikci_id == tedarikci_id)
    bulunan_tedarikci = tedarikci_sorgu.first()

    # 2- ürün bulunamadıysa kullanıcıya mesaj dön
    if bulunan_tedarikci is None:
        return{"hata": "Aradığınız ID'ye sahip tedarikçi bulunamadı"}
    
    # 3- silme işlemi
    urun_sayisi = db.query(func.count(models.Urun.urun_id)).filter(models.Urun.tedarikci_id == tedarikci_id).scalar()
    siparis_sayisi = db.query(func.count(models.SatinAlmaSiparisi.siparis_id)).filter(models.SatinAlmaSiparisi.tedarikci_id == tedarikci_id).scalar()
    if urun_sayisi or siparis_sayisi:
        return {"hata": f"Bu tedarikçiye bağlı {urun_sayisi} ürün ve {siparis_sayisi} satın alma siparişi var, silinemez."}
    tedarikci_sorgu.delete(synchronize_session=False)
    db.commit()
    return{"mesaj": "Tedarikçi başarıyla silindi", "silinen": bulunan_tedarikci}

@app.get("/depolar")
def depoları_listele(db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    depolar = db.query(models.Depo).all()
    return depolar

@app.get("/depolar/{depo_id}")
def depo_detay(depo_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    depo = db.query(models.Depo).filter(models.Depo.depo_id == depo_id).first()
    if depo is None:
        return {"hata": "Aradığınız ID'ye sahip depo bulunamadı."}
    return depo

@app.post("/depolar")
def depo_ekle(depo: schemas.DepoCreate, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
            return yetki
    if depo.kapasite is not None and depo.kapasite <= 0:
        return {"hata": "Kapasite sıfırdan büyük olmalıdır (sınırsız için boş bırakın)."}
    yeni_depo = models.Depo(
        depo_adi = depo.depo_adi, lokasyon_tipi = depo.lokasyon_tipi, kapasite = depo.kapasite
    )
    db.add(yeni_depo)
    db.commit()
    db.refresh(yeni_depo)
    return yeni_depo

@app.put("/depolar/{depo_id}")
def depo_guncelle(depo_id: int, depo: schemas.DepoCreate, db: Session = Depends(get_db),yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
            return yetki

    # 1- veritabanında bu ıd ye sahip depo var mı diye arayalım
    depo_sorgu = db.query(models.Depo).filter(models.Depo.depo_id == depo_id)
    bulunan_depo = depo_sorgu.first()

    # 2- eğer böyle bi depo yoksa hata döndürebiliriz
    if bulunan_depo is None:
        return{"hata": "Aradığınız ID'ye sahip depo bulunamadı"}
    
    # 3- varsa gelen yeni bilgileri güncelleyelim
    if depo.kapasite is not None:
        if depo.kapasite <= 0:
            return {"hata": "Kapasite sıfırdan büyük olmalıdır (sınırsız için boş bırakın)."}
        mevcut_stok = _depo_stogu(db, depo_id)
        if depo.kapasite < mevcut_stok:
            return {"hata": f"Kapasite mevcut stoktan ({mevcut_stok} adet) düşük olamaz."}
    depo_sorgu.update({
        models.Depo.depo_adi: depo.depo_adi,
        models.Depo.lokasyon_tipi: depo.lokasyon_tipi,
        models.Depo.kapasite: depo.kapasite
    },
    synchronize_session=False)
    db.commit()
    return{"mesaj": "Depo başarıyla güncellendi", "güncellenen": depo_sorgu.first()}

@app.delete("/depolar/{depo_id}")
def depo_sil(depo_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin"]))):
      if isinstance(yetki, dict) and "hata" in yetki:
          return yetki

     # 1- silinecek depoyu bulalım
      depo_sorgu = db.query(models.Depo).filter(models.Depo.depo_id == depo_id)
      bulunan_depo = depo_sorgu.first()

     # 2- eğer böyle bi depo yoksa hata döndürebiliriz
      if bulunan_depo is None:
         return{"hata": "Aradığınız ID'ye sahip depo bulunamadı"}
      
     # 3- silme işlemi
      lokasyon_sayisi = db.query(func.count(models.DepoLokasyonu.lokasyon_id)).filter(models.DepoLokasyonu.depo_id == depo_id).scalar()
      kalem_sayisi = db.query(func.count(models.Envanter.envanter_id)).filter(models.Envanter.depo_id == depo_id).scalar()
      hareket_sayisi = db.query(func.count(models.StokHareketi.hareket_id)).filter(
          or_(models.StokHareketi.kaynak_depo_id == depo_id, models.StokHareketi.hedef_depo_id == depo_id)
      ).scalar()
      if lokasyon_sayisi or kalem_sayisi or hareket_sayisi:
          return {"hata": f"Bu depoda {lokasyon_sayisi} lokasyon, {kalem_sayisi} stok kaydı ve {hareket_sayisi} stok hareketi var, silinemez."}
      depo_sorgu.delete(synchronize_session=False)
      db.commit()
      return{"mesaj": "Depo başarıyla silindi", "silinen": bulunan_depo}

         #depoya ait lokasyonlar
@app.get("/depolar/{depo_id}/lokasyonlar")
def depo_lokasyonlarını_listele(depo_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    lokasyonlar = db.query(models.DepoLokasyonu).filter(models.DepoLokasyonu.depo_id == depo_id).all()
    return lokasyonlar

        #tüm depoların lokasyonları (arayüzdeki Lokasyonlar sayfası ve depo/raf seçimleri için)
@app.get("/lokasyonlar")
def tum_lokasyonlari_listele(db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    lokasyonlar = db.query(models.DepoLokasyonu).order_by(models.DepoLokasyonu.depo_id, models.DepoLokasyonu.lokasyon_kodu).all()
    return lokasyonlar

        #tekil lokasyon detayı
@app.get("/lokasyonlar/{lokasyon_id}")
def lokasyon_detayi_listele(lokasyon_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    lokasyon = db.query(models.DepoLokasyonu).filter(models.DepoLokasyonu.lokasyon_id == lokasyon_id).first()
    if lokasyon is None:
        return {"hata": "Lokasyon bulunamadı"}
    return lokasyon

@app.post("/lokasyonlar")
def lokasyon_ekle(lokasyon: schemas.DepoLokasyonuCreate, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    yeni_lokasyon = models.DepoLokasyonu(
        depo_id = lokasyon.depo_id, koridor = lokasyon.koridor, raf = lokasyon.raf, goz_kat = lokasyon.goz_kat, lokasyon_kodu = lokasyon.lokasyon_kodu
    )
    db.add(yeni_lokasyon)
    db.commit()
    db.refresh(yeni_lokasyon)
    return yeni_lokasyon

@app.put("/lokasyonlar/{lokasyon_id}")
def lokasyon_guncelle(lokasyon_id: int, lokasyon: schemas.DepoLokasyonuCreate, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
     if isinstance(yetki, dict) and "hata" in yetki:
        return yetki

     # 1- veritabanında bu ıd ye sahip lokasyon var mı diye arayalım
     lokasyon_sorgu = db.query(models.DepoLokasyonu).filter(models.DepoLokasyonu.lokasyon_id == lokasyon_id)
     bulunan_lokasyon = lokasyon_sorgu.first()

     # 2- eğer böyle bi lokasyon yoksa hata döndürebiliriz
     if bulunan_lokasyon is None:
         return{"hata": "Aradığınız ID'ye sahip lokasyon bulunamadı"}
     
     # 3- varsa gelen yeni bilgileri güncelleyelim
     lokasyon_sorgu.update({
         models.DepoLokasyonu.depo_id: lokasyon.depo_id,
         models.DepoLokasyonu.koridor: lokasyon.koridor,
         models.DepoLokasyonu.raf: lokasyon.raf,
         models.DepoLokasyonu.goz_kat: lokasyon.goz_kat,
         models.DepoLokasyonu.lokasyon_kodu: lokasyon.lokasyon_kodu
     }, 
     synchronize_session=False)
     db.commit()
     return{"mesaj": "Lokasyon başarıyla güncellendi", "güncellenen": lokasyon_sorgu.first()}

@app.delete("/lokasyonlar/{lokasyon_id}")
def lokasyon_sil(lokasyon_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin"]))):
     if isinstance(yetki, dict) and "hata" in yetki:
        return yetki

     # 1- silinecek depoyu bulalım
     lokasyon_sorgu = db.query(models.DepoLokasyonu).filter(models.DepoLokasyonu.lokasyon_id == lokasyon_id)
     bulunan_lokasyon = lokasyon_sorgu.first()

     # 2- eğer böyle bi depo yoksa hata döndürebiliriz
     if bulunan_lokasyon is None:
         return{"hata": "Aradığınız ID'ye sahip lokasyon bulunamadı"}
     
     # 3- silme işlemi
     kalem_sayisi = db.query(func.count(models.Envanter.envanter_id)).filter(models.Envanter.lokasyon_id == lokasyon_id).scalar()
     if kalem_sayisi:
         return {"hata": f"Bu lokasyonda {kalem_sayisi} stok kaydı var, silinemez."}
     lokasyon_sorgu.delete(synchronize_session=False)
     db.commit()
     return{"mesaj": "Lokasyon başarıyla silindi", "silinen": bulunan_lokasyon}

@app.get("/urunler/{urun_id}/lotlar")
def urun_lotlarini_listele(urun_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    lotlar = db.query(models.UrunLotu).filter(models.UrunLotu.urun_id == urun_id).all()
    return lotlar

@app.post("/lotlar")
def lot_ekleme(lot: schemas.UrunLotuCreate, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
            return yetki
    urun = db.query(models.Urun).filter(models.Urun.urun_id == lot.urun_id).first()
    uretim, skt = _skt_kurali(urun, lot.uretim_tarihi, lot.son_kullanma_tarihi)
    yeni_lot = models.UrunLotu(
         urun_id = lot.urun_id, lot_numarasi = lot.lot_numarasi, uretim_tarihi = uretim, son_kullanma_tarihi = skt
    )
    db.add(yeni_lot)
    db.commit()
    db.refresh(yeni_lot)
    return yeni_lot

@app.get("/lotlar/yaklasan_skt")
def yaklasan_skt_lotlari(db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
                return yetki
    bugun = date.today()
      #skt bugünden büyük ve eşit olanları skt ye göre artan şekilde sıralama
    lotlar = db.query(models.UrunLotu)\
        .filter(models.UrunLotu.son_kullanma_tarihi >= bugun).order_by(models.UrunLotu.son_kullanma_tarihi.asc()).all()
    return lotlar

@app.get("/envanter")
def envanter_listele(db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
              return yetki
    envanter = db.query(models.Envanter).all()
    return envanter

@app.get("/envanter/depo/{depo_id}")
def depo_envanter_listele(depo_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
                  return yetki
    envanter = db.query(models.Envanter).filter(models.Envanter.depo_id == depo_id).all()
    return envanter

# 1. Miktarı kritik stok eşiğinin altına düşen ürünleri raporlama
@app.get("/envanter/kritik-stok")
def kritik_stok_raporu(db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
                 return yetki
    # Envanterdeki miktarı, ilişkili olduğu ürünün kritik stok eşiğinden küçük veya eşit olanları buluyoruz
    kritik_envanterler = db.query(models.Envanter).join(models.Urun).filter(
        models.Envanter.miktar <= models.Urun.kritik_stok_esigi
    ).all()
    
    if not kritik_envanterler:
        return {"mesaj": "Kritik stok seviyesinin altında ürün bulunmuyor."}
    return kritik_envanterler

# 2. Bir ürünün hangi depolarda ve lokasyonlarda kaç adet olduğunu gösterir
@app.get("/envanter/urun/{urun_id}")
def urun_envanter_dagilimi(urun_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    envanter_durumu = db.query(models.Envanter).filter(models.Envanter.urun_id == urun_id).all()
    if not envanter_durumu:
        return {"hata": "Bu ürüne ait envanter kaydı bulunamadı."}
    return envanter_durumu

# 3. Arayüz için: envanter kalemlerini ürün, depo, lokasyon ve lot bilgileriyle birlikte (birleştirilmiş) listeler
@app.get("/envanter/detay")
def envanter_detay(depo_id: Optional[int] = None, urun_id: Optional[int] = None, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    sorgu = db.query(models.Envanter).join(models.Urun).filter(models.Urun.aktif == True)  # arşivlenmiş ürünler listelenmez
    if depo_id:
        sorgu = sorgu.filter(models.Envanter.depo_id == depo_id)
    if urun_id:
        sorgu = sorgu.filter(models.Envanter.urun_id == urun_id)

    detaylar = []
    for env in sorgu.all():
        detaylar.append({
            "envanter_id": env.envanter_id,
            "urun_id": env.urun_id,
            "stok_kodu": env.urun.stok_kodu,
            "urun_adi": env.urun.urun_adi,
            "birim": env.urun.birim,
            "kritik_stok_esigi": env.urun.kritik_stok_esigi,
            "skt_takipli": env.urun.skt_takipli,
            "depo_id": env.depo_id,
            "depo_adi": env.depo.depo_adi,
            "lokasyon_id": env.lokasyon_id,
            "lokasyon_kodu": env.lokasyon.lokasyon_kodu,
            "lot_id": env.lot_id,
            "lot_numarasi": env.lot.lot_numarasi,
            "son_kullanma_tarihi": env.lot.son_kullanma_tarihi,
            "miktar": env.miktar
        })
    return detaylar

@app.get("/envanter/maliyet-degeri")
def anlik_envanter_maliyet_degeri(db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki

    envanter_listesi = db.query(models.Envanter).all()

    toplam_envanter_degeri = 0.0
    detaylar = []

    for env in envanter_listesi:
        # İlgili ürün/lot için son/ortalama giriş maliyetini bulalım veya lot üzerinden çekelim
        lot = db.query(models.UrunLotu).filter(models.UrunLotu.lot_id == env.lot_id).first()
        urun = db.query(models.Urun).filter(models.Urun.urun_id == env.urun_id).first()

        #bu lot un giriş maliyetini bulmak için "giris" hareketine bakabiliriz
        giris_hareketi = db.query(models.StokHareketi).filter(
            models.StokHareketi.urun_id == env.urun_id,
            models.StokHareketi.lot_id == env.lot_id,
            models.StokHareketi.hareket_turu == "giris"
        ).order_by(models.StokHareketi.islem_tarihi.asc()).first()

        birim_maliyet = float(giris_hareketi.birim_maliyet) if giris_hareketi and giris_hareketi.birim_maliyet else 0.0
        kalem_degeri = env.miktar * birim_maliyet
        toplam_envanter_degeri += kalem_degeri

        detaylar.append({
                "depo_id": env.depo_id,
                "urun_adi": urun.urun_adi if urun else "Bilinmeyen Ürün",
                "lot_numarasi": lot.lot_numarasi if lot else "Lotsuz",
                "miktar": env.miktar,
                "birim_maliyet": birim_maliyet,
                "toplam_deger": kalem_degeri
            })

    return {
            "toplam_envanter_maliyet_degeri": toplam_envanter_degeri,
            "detaylar": detaylar
        }

#FIFO mantığı ile satılan malın maliyeti hesaplama
@app.get("/envanter/smm")
def satilan_malin_maliyeti(db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki

    # "cikis" türündeki stok hareketlerini tarayarak fıfo maliyetine göre satılan malın maliyetini hesaplama
    cikis_hareketleri = db.query(models.StokHareketi).filter(
        models.StokHareketi.hareket_turu == "cikis"
    ).all()

    toplam_smm = 0.0
    smm_detaylari = []

    for cikis in cikis_hareketleri:
            # Çıkış yapılan miktar ile o çıkışın birim maliyetini çarparak SMM'ye ekliyoruz
            maliyet = float(cikis.birim_maliyet) if cikis.birim_maliyet else 0.0
            kalem_smm = cikis.miktar * maliyet
            toplam_smm += kalem_smm

            urun = db.query(models.Urun).filter(models.Urun.urun_id == cikis.urun_id).first()

            smm_detaylari.append({
                "hareket_id": cikis.hareket_id,
            "urun_adi": urun.urun_adi if urun else "Bilinmeyen Ürün",
            "cikan_miktar": cikis.miktar,
            "birim_maliyet": maliyet,
            "toplam_maliyet": kalem_smm,
            "referans_belge": cikis.referans_belge_no
        })

    return {
        "toplam_smm": toplam_smm,
        "cikis_hareketleri_detayi": smm_detaylari
    }
            
        
@app.get("/stok_hareketleri")
def stok_hareketleri_listele(db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    stok_hareketleri = db.query(models.StokHareketi).all()
    return stok_hareketleri

# Arayüz için: stok hareket geçmişi (ürün, lot, depo ve kullanıcı adlarıyla, en yeni en üstte)
@app.get("/stok-hareketleri")
def stok_hareket_gecmisi(tur: Optional[str] = None, urun_id: Optional[int] = None, depo_id: Optional[int] = None, limit: int = 200, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    sorgu = db.query(models.StokHareketi)
    if tur:
        sorgu = sorgu.filter(models.StokHareketi.hareket_turu == tur)
    if urun_id:
        sorgu = sorgu.filter(models.StokHareketi.urun_id == urun_id)
    if depo_id:
        sorgu = sorgu.filter(or_(models.StokHareketi.kaynak_depo_id == depo_id, models.StokHareketi.hedef_depo_id == depo_id))
    hareketler = sorgu.order_by(models.StokHareketi.islem_tarihi.desc()).limit(min(limit, 1000)).all()

    gecmis = []
    for h in hareketler:
        gecmis.append({
            "hareket_id": h.hareket_id,
            "islem_tarihi": h.islem_tarihi,
            "hareket_turu": h.hareket_turu,
            "urun_adi": h.urun.urun_adi,
            "stok_kodu": h.urun.stok_kodu,
            "lot_numarasi": h.lot.lot_numarasi if h.lot else None,
            "kaynak_depo": h.kaynak_depo.depo_adi if h.kaynak_depo else None,
            "hedef_depo": h.hedef_depo.depo_adi if h.hedef_depo else None,
            "miktar": h.miktar,
            "birim_maliyet": float(h.birim_maliyet),
            "referans_belge_no": h.referans_belge_no,
            "aciklama": h.aciklama,
            "kullanici": h.kullanici.ad_soyad
        })
    return gecmis


# ---- stok hareketleri için yardımcı fonksiyonlar ----
# (hareket türleri veritabanında küçük harf ve Türkçe karaktersiz tutulur: giris, cikis, transfer, sayim)

# giriş yapan kullanıcıyı token'daki e-posta ile bulur (kullanıcı id'si artık istekten değil token'dan gelir)
def _kullanici_bul(db: Session, yetki: dict):
    kullanici = db.query(models.Kullanici).filter(models.Kullanici.eposta == yetki["eposta"]).first()
    if kullanici is None:
        raise HTTPException(status_code=401, detail="Kullanıcı bulunamadı.")
    return kullanici

# seçilen lokasyonun gerçekten seçilen depoya ait olduğunu doğrular
def _lokasyon_dogrula(db: Session, depo_id: int, lokasyon_id: int):
    lokasyon = db.query(models.DepoLokasyonu).filter(models.DepoLokasyonu.lokasyon_id == lokasyon_id).first()
    if lokasyon is None or lokasyon.depo_id != depo_id:
        raise HTTPException(status_code=400, detail="Seçilen lokasyon bu depoya ait değil.")
    return lokasyon

# SKT takibi: SKT takipli üründe yeni lot için üretim ve son kullanma tarihi zorunludur;
# son kullanma tarihi üretim tarihinden önce olamaz ve geçmiş olamaz. Takipsiz üründe tarihler kaydedilmez.
def _skt_kurali(urun, uretim_tarihi, son_kullanma_tarihi):
    if urun is None or not urun.skt_takipli:
        return None, None
    if uretim_tarihi is None or son_kullanma_tarihi is None:
        raise HTTPException(
            status_code=400,
            detail=f"{urun.urun_adi} SKT takipli bir üründür: üretim tarihi ve son kullanma tarihi zorunludur."
        )
    if son_kullanma_tarihi < uretim_tarihi:
        raise HTTPException(status_code=400, detail="Son kullanma tarihi üretim tarihinden önce olamaz.")
    if son_kullanma_tarihi < date.today():
        raise HTTPException(
            status_code=400,
            detail=f"Son kullanma tarihi geçmiş bir ürün depoya alınamaz (SKT: {son_kullanma_tarihi.strftime('%d.%m.%Y')})."
        )
    return uretim_tarihi, son_kullanma_tarihi

# mevcut lotu doğrular ya da yeni lot oluşturur (commit etmez)
def _lot_hazirla(db: Session, urun_id: int, istek):
    if istek.lot_id is not None:
        lot = db.query(models.UrunLotu).filter(models.UrunLotu.lot_id == istek.lot_id).first()
        if lot is None or lot.urun_id != urun_id:
            raise HTTPException(status_code=400, detail="Seçilen lot bu ürüne ait değil.")
        return lot
    if not istek.lot_numarasi:
        raise HTTPException(status_code=400, detail="Lot seçin ya da yeni lot numarası girin.")
    lot = db.query(models.UrunLotu).filter(
        models.UrunLotu.urun_id == urun_id,
        models.UrunLotu.lot_numarasi == istek.lot_numarasi
    ).first()
    if lot is None:
        urun = db.query(models.Urun).filter(models.Urun.urun_id == urun_id).first()
        uretim, skt = _skt_kurali(urun, istek.uretim_tarihi, istek.son_kullanma_tarihi)
        lot = models.UrunLotu(
            urun_id=urun_id, lot_numarasi=istek.lot_numarasi,
            uretim_tarihi=uretim, son_kullanma_tarihi=skt
        )
        db.add(lot)
        db.flush()
    return lot

# lotun ilk giriş hareketindeki birim maliyetini bulur (çıkış, transfer ve sayım hareketlerinin maliyeti için)
def _lot_maliyeti(db: Session, urun_id: int, lot_id: int):
    giris = db.query(models.StokHareketi).filter(
        models.StokHareketi.urun_id == urun_id,
        models.StokHareketi.lot_id == lot_id,
        models.StokHareketi.hareket_turu == "giris"
    ).order_by(models.StokHareketi.islem_tarihi.asc()).first()
    return giris.birim_maliyet if giris else 0

# aynı depo + lokasyon + ürün + lot için kayıt varsa miktarı artırır, yoksa yeni envanter kaydı açar
def _envantere_ekle(db: Session, depo_id: int, lokasyon_id: int, urun_id: int, lot_id: int, miktar: int):
    envanter = db.query(models.Envanter).filter(
        models.Envanter.depo_id == depo_id,
        models.Envanter.lokasyon_id == lokasyon_id,
        models.Envanter.urun_id == urun_id,
        models.Envanter.lot_id == lot_id
    ).first()
    if envanter:
        db.execute(
            update(models.Envanter)
            .where(models.Envanter.envanter_id == envanter.envanter_id)
            .values(miktar=models.Envanter.miktar + miktar)
            .execution_options(synchronize_session=False)
        )
    else:
        db.add(models.Envanter(depo_id=depo_id, lokasyon_id=lokasyon_id, urun_id=urun_id, lot_id=lot_id, miktar=miktar))

# envanterden düşer. Tek UPDATE ile "miktar >= istenen" şartı veritabanında kontrol edilir (stok eksiye düşemez, yarış durumu olmaz)
def _envanterden_dus(db: Session, envanter_id: int, miktar: int):
    sonuc = db.execute(
        update(models.Envanter)
        .where(models.Envanter.envanter_id == envanter_id, models.Envanter.miktar >= miktar)
        .values(miktar=models.Envanter.miktar - miktar)
        .execution_options(synchronize_session=False)
    )
    if sonuc.rowcount != 1:
        raise HTTPException(status_code=400, detail="Yetersiz stok: bu kalemde istenen miktar yok.")

def _envanter_kalemi(db: Session, envanter_id: int):
    envanter = db.query(models.Envanter).filter(models.Envanter.envanter_id == envanter_id).first()
    if envanter is None:
        raise HTTPException(status_code=404, detail="Envanter kalemi bulunamadı.")
    return envanter

# boş metni None yapar, doluysa kırpıp 255 karakterle sınırlar (aciklama alanı için)
def _temiz(metin):
    if not metin or not metin.strip():
        return None
    return metin.strip()[:255]

# Kritik stok kontrolü: ürünün TÜM depolardaki toplamı kritik eşiğe eşit ya da altındaysa ve açık (taslak/onaylı/verilmiş)
# bir siparişi yoksa otomatik "Taslak" satın alma siparişi açar (commit etmez).
# Önerilen miktar = hedef stok (eşiğin 2 katı) - mevcut toplam
def _kritik_kontrol(db: Session, urun_id: int):
    urun = db.query(models.Urun).filter(models.Urun.urun_id == urun_id).first()
    if urun is None or not urun.aktif:
        return None
    toplam = db.query(func.coalesce(func.sum(models.Envanter.miktar), 0)).filter(
        models.Envanter.urun_id == urun_id
    ).scalar()
    if toplam > urun.kritik_stok_esigi:
        return None
    acik_siparis = db.query(models.SatinAlmaSiparisi).filter(
        models.SatinAlmaSiparisi.urun_id == urun_id,
        models.SatinAlmaSiparisi.durum.in_(["Taslak", "Onaylandi", "SiparisVerildi"])
    ).first()
    if acik_siparis:
        return None
    if urun.tedarikci_id is None:
        return {"durum": "tedarikci_yok", "urun_adi": urun.urun_adi}
    hedef_stok = max(urun.kritik_stok_esigi * 2, urun.kritik_stok_esigi + 1)
    yeni_siparis = models.SatinAlmaSiparisi(
        tedarikci_id=urun.tedarikci_id, urun_id=urun_id,
        onerilen_miktar=hedef_stok - toplam, durum="Taslak"
    )
    db.add(yeni_siparis)
    db.flush()
    return {"durum": "olustu", "siparis_id": yeni_siparis.siparis_id, "urun_adi": urun.urun_adi, "miktar": yeni_siparis.onerilen_miktar}

# kritik kontrol sonucunu kullanıcıya gösterilecek kısa nota çevirir
def _kritik_notu(sonuc):
    if not sonuc:
        return ""
    if sonuc["durum"] == "olustu":
        return f" Stok kritik seviyeye düştü: {sonuc['urun_adi']} için {sonuc['miktar']} adetlik satın alma taslağı (#{sonuc['siparis_id']}) oluşturuldu."
    return f" Stok kritik seviyede ancak {sonuc['urun_adi']} ürününe tedarikçi atanmadığı için sipariş taslağı oluşturulamadı."

# Depo kapasite sınırı: kapasitesi tanımlı bir depoya, toplam stok kapasiteyi aşacak şekilde mal alınamaz.
# Kapasite boşsa (tanımsızsa) depo sınırsız kabul edilir.
def _depo_stogu(db: Session, depo_id: int):
    return int(db.query(func.coalesce(func.sum(models.Envanter.miktar), 0)).filter(models.Envanter.depo_id == depo_id).scalar())

def _kapasite_kontrol(db: Session, depo_id: int, eklenecek: int):
    depo = db.query(models.Depo).filter(models.Depo.depo_id == depo_id).first()
    if depo is None or not depo.kapasite:
        return
    mevcut = _depo_stogu(db, depo_id)
    if mevcut + eklenecek > depo.kapasite:
        bos = max(depo.kapasite - mevcut, 0)
        raise HTTPException(
            status_code=400,
            detail=f"{depo.depo_adi} deposunun kapasitesi aşılıyor: kapasite {depo.kapasite}, mevcut stok {mevcut}, eklenmek istenen {eklenecek}. Boş kapasite: {bos} adet."
        )

# Sayım fazlası depoyu kapasitenin üstüne çıkarırsa işlemi engellemez (fiziksel stok gerçektir) ama kullanıcıyı uyarır
def _kapasite_notu(db: Session, depo_id: int):
    depo = db.query(models.Depo).filter(models.Depo.depo_id == depo_id).first()
    if depo is None or not depo.kapasite:
        return ""
    stok = _depo_stogu(db, depo_id)
    if stok > depo.kapasite:
        return f" Dikkat: {depo.depo_adi} deposu kapasitesini aşıyor ({stok} / {depo.kapasite} adet)."
    return ""

# giriş hareketini yazar ve envanteri günceller (commit etmez, çağıran fonksiyon commit eder)
def _giris_kaydet(db: Session, istek, urun_id: int, kullanici_id: int):
    _lokasyon_dogrula(db, istek.depo_id, istek.lokasyon_id)
    _kapasite_kontrol(db, istek.depo_id, istek.miktar)
    lot = _lot_hazirla(db, urun_id, istek)
    _envantere_ekle(db, istek.depo_id, istek.lokasyon_id, urun_id, lot.lot_id, istek.miktar)
    yeni_hareket = models.StokHareketi(
        urun_id=urun_id, lot_id=lot.lot_id, kaynak_depo_id=None,
        hedef_depo_id=istek.depo_id, hareket_turu="giris",
        miktar=istek.miktar, birim_maliyet=istek.birim_maliyet,
        referans_belge_no=istek.referans_belge_no, aciklama=_temiz(istek.aciklama), kullanici_id=kullanici_id
    )
    db.add(yeni_hareket)
    return yeni_hareket


# 1. Depoya Ürün/Lot Girişi
@app.post("/stok-hareketleri/giris")
def stok_girisi(hareket: schemas.StokGirisIstegi, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    kullanici = _kullanici_bul(db, yetki)

    urun = db.query(models.Urun).filter(models.Urun.urun_id == hareket.urun_id).first()
    if urun is None:
        return {"hata": "Ürün bulunamadı."}
    if not urun.aktif:
        return {"hata": "Bu ürün arşivlenmiş, yeni giriş yapılamaz."}

    yeni_hareket = _giris_kaydet(db, hareket, urun.urun_id, kullanici.kullanici_id)
    db.commit()
    db.refresh(yeni_hareket)
    return {"mesaj": "Stok girişi başarıyla yapıldı ve envanter güncellendi.", "hareket_id": yeni_hareket.hareket_id}


# 2. Depodan Ürün/Lot Çıkışı 
@app.post("/stok-hareketleri/cikis")
def stok_cikisi(hareket: schemas.StokCikisIstegi, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    kullanici = _kullanici_bul(db, yetki)

    #çıkış yapılacak envanter kalemi (hangi depo, raf ve lot olduğu bu kayıttan bilinir)
    envanter = _envanter_kalemi(db, hareket.envanter_id)
    urun_id, lot_id, depo_id = envanter.urun_id, envanter.lot_id, envanter.depo_id

    #yeterli envanter var mı kontrolü ve düşme işlemi (tek adımda)
    _envanterden_dus(db, envanter.envanter_id, hareket.miktar)

    yeni_hareket = models.StokHareketi(
        urun_id=urun_id, lot_id=lot_id, kaynak_depo_id=depo_id, 
        hedef_depo_id=None, hareket_turu="cikis", 
        miktar=hareket.miktar, birim_maliyet=_lot_maliyeti(db, urun_id, lot_id), 
        referans_belge_no=hareket.referans_belge_no, aciklama=_temiz(hareket.aciklama), kullanici_id=kullanici.kullanici_id
    )
    db.add(yeni_hareket)
    kritik = _kritik_kontrol(db, urun_id)
    db.commit()
    db.refresh(yeni_hareket)
    return {"mesaj": "Stok çıkışı başarıyla yapıldı ve envanter güncellendi." + _kritik_notu(kritik), "hareket_id": yeni_hareket.hareket_id}


# 3. İki Depo Arası Stok Transferi (sevkiyat)
@app.post("/stok-hareketleri/transfer")
def stok_transferi(hareket: schemas.StokTransferIstegi, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    kullanici = _kullanici_bul(db, yetki)

    kaynak_envanter = _envanter_kalemi(db, hareket.envanter_id)
    urun_id, lot_id = kaynak_envanter.urun_id, kaynak_envanter.lot_id
    kaynak_depo_id, kaynak_lokasyon_id = kaynak_envanter.depo_id, kaynak_envanter.lokasyon_id

    _lokasyon_dogrula(db, hareket.hedef_depo_id, hareket.hedef_lokasyon_id)
    if kaynak_depo_id == hareket.hedef_depo_id and kaynak_lokasyon_id == hareket.hedef_lokasyon_id:
        return {"hata": "Kaynak ve hedef lokasyon aynı olamaz."}

    # Başka bir depoya sevk ediliyorsa hedef depoda yer olmalı (aynı depo içinde raf değişimi toplamı etkilemez)
    if kaynak_depo_id != hareket.hedef_depo_id:
        _kapasite_kontrol(db, hareket.hedef_depo_id, hareket.miktar)

    # Kaynaktan düş (yetersiz stokta işlem burada durur)
    _envanterden_dus(db, kaynak_envanter.envanter_id, hareket.miktar)

    # Hedefe ekle (hedefte kayıt varsa artırır, yoksa yeni envanter kaydı açar)
    _envantere_ekle(db, hareket.hedef_depo_id, hareket.hedef_lokasyon_id, urun_id, lot_id, hareket.miktar)

    yeni_hareket = models.StokHareketi(
        urun_id=urun_id, lot_id=lot_id, kaynak_depo_id=kaynak_depo_id, 
        hedef_depo_id=hareket.hedef_depo_id, hareket_turu="transfer", 
        miktar=hareket.miktar, birim_maliyet=_lot_maliyeti(db, urun_id, lot_id), 
        referans_belge_no=hareket.referans_belge_no, aciklama=_temiz(hareket.aciklama), kullanici_id=kullanici.kullanici_id
    )
    db.add(yeni_hareket)

    # Kullanıcıya hedef depodaki güncel stoğu da gösterelim (sorgu bekleyen değişiklikleri otomatik işler)
    kaynak_depo_adi = db.query(models.Depo).filter(models.Depo.depo_id == kaynak_depo_id).first().depo_adi
    hedef_depo_adi = db.query(models.Depo).filter(models.Depo.depo_id == hareket.hedef_depo_id).first().depo_adi
    hedefteki_toplam = db.query(func.coalesce(func.sum(models.Envanter.miktar), 0)).filter(
        models.Envanter.depo_id == hareket.hedef_depo_id,
        models.Envanter.urun_id == urun_id
    ).scalar()

    db.commit()
    db.refresh(yeni_hareket)
    return {
        "mesaj": f"{hareket.miktar} adet {kaynak_depo_adi} deposundan {hedef_depo_adi} deposuna sevk edildi. {hedef_depo_adi} deposundaki güncel stok: {hedefteki_toplam}.",
        "hareket_id": yeni_hareket.hareket_id
    }


# 4. Depo Sayım Sonucu Düzeltme Hareketi
# Hareketin miktarı sayım farkının mutlak değeridir: fazla çıktıysa hedef_depo, eksik çıktıysa kaynak_depo dolu olur.
# Her sayım düzeltmesi bir neden ve "sistem -> sayılan" bilgisiyle aciklama alanına kaydedilir (denetim izi).
@app.post("/stok-hareketleri/sayim")
def stok_sayim_duzeltme(hareket: schemas.StokSayimIstegi, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    kullanici = _kullanici_bul(db, yetki)

    neden = hareket.neden.strip()
    if not neden:
        return {"hata": "Sayım düzeltmesi için bir neden seçilmelidir."}
    ek_aciklama = hareket.aciklama.strip() if hareket.aciklama else ""
    if neden == "Diğer" and not ek_aciklama:
        return {"hata": "Neden 'Diğer' ise açıklama yazılmalıdır."}

    envanter = _envanter_kalemi(db, hareket.envanter_id)
    urun_id, lot_id, depo_id = envanter.urun_id, envanter.lot_id, envanter.depo_id
    eski_miktar = envanter.miktar

    fark = hareket.sayilan_miktar - eski_miktar
    if fark == 0:
        return {"mesaj": "Sayım sistemdeki miktarla aynı, düzeltme gerekmedi."}

    aciklama = f"Sistem: {eski_miktar} -> Sayılan: {hareket.sayilan_miktar}. Neden: {neden}"
    if ek_aciklama:
        aciklama += f". {ek_aciklama}"

    # Sayım sonucunda sistemdeki miktar doğrudan fiziksel sayım miktarına eşitlenir
    db.execute(
        update(models.Envanter)
        .where(models.Envanter.envanter_id == envanter.envanter_id)
        .values(miktar=hareket.sayilan_miktar)
        .execution_options(synchronize_session=False)
    )

    yeni_hareket = models.StokHareketi(
        urun_id=urun_id, lot_id=lot_id,
        kaynak_depo_id=depo_id if fark < 0 else None,
        hedef_depo_id=depo_id if fark > 0 else None,
        hareket_turu="sayim", miktar=abs(fark), birim_maliyet=_lot_maliyeti(db, urun_id, lot_id), 
        referans_belge_no=hareket.referans_belge_no, aciklama=aciklama[:255], kullanici_id=kullanici.kullanici_id
    )
    db.add(yeni_hareket)
    kritik = _kritik_kontrol(db, urun_id) if fark < 0 else None
    kapasite_notu = _kapasite_notu(db, depo_id) if fark > 0 else ""
    db.commit()
    db.refresh(yeni_hareket)
    return {"mesaj": f"Sayım düzeltmesi işlendi ve envanter güncellendi. Fark: {fark:+d}" + _kritik_notu(kritik) + kapasite_notu, "hareket_id": yeni_hareket.hareket_id, "fark": fark}


# 5. Yeni ürün kaydı ile birlikte depoya ilk giriş (ürün + lot + giriş hareketi + envanter tek işlemde)
@app.post("/urunler/kayit-ve-giris")
def urun_kayit_ve_giris(istek: schemas.UrunIlkGirisIstegi, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    kullanici = _kullanici_bul(db, yetki)

    urun = istek.urun
    mevcut = db.query(models.Urun).filter(
        or_(models.Urun.stok_kodu == urun.stok_kodu, models.Urun.barkod == urun.barkod)
    ).first()
    if mevcut:
        return {"hata": "Bu stok kodu veya barkod başka bir üründe kayıtlı."}

    _lokasyon_dogrula(db, istek.depo_id, istek.lokasyon_id)

    urun_verisi = urun.model_dump() if hasattr(urun, "model_dump") else urun.dict()
    yeni_urun = models.Urun(**urun_verisi)
    db.add(yeni_urun)
    db.flush()  # urun_id oluşsun

    yeni_hareket = _giris_kaydet(db, istek, yeni_urun.urun_id, kullanici.kullanici_id)
    db.commit()
    db.refresh(yeni_urun)
    db.refresh(yeni_hareket)
    return {"mesaj": "Ürün eklendi ve depoya girişi yapıldı.", "urun_id": yeni_urun.urun_id, "hareket_id": yeni_hareket.hareket_id}

# --- kullanıcı yönetimi yardımcıları ---
# şifre özetini ve etkinleştirme kodunu asla arayüze göndermeyiz
def _kullanici_ozeti(k):
    return {
        "kullanici_id": k.kullanici_id, "ad_soyad": k.ad_soyad, "eposta": k.eposta, "rol": k.rol,
        "etkin": k.sifre_hash is not None,  # False: kullanıcı henüz şifresini belirlemedi
        "aktivasyon_son_tarih": k.aktivasyon_son_tarih if k.sifre_hash is None else None
    }

def _kod_ozeti(kod: str):
    return hashlib.sha256(kod.encode("utf-8")).hexdigest()

# Tek kullanımlık, süreli etkinleştirme kodu üretir; veritabanına yalnızca özeti yazılır (kodun kendisi saklanmaz)
def _aktivasyon_hazirla(kullanici):
    kod = secrets.token_urlsafe(24)
    kullanici.aktivasyon_kodu_hash = _kod_ozeti(kod)
    kullanici.aktivasyon_son_tarih = datetime.now() + timedelta(hours=AKTIVASYON_SAAT)
    return kod

# E-posta ayarlı değilse ya da gönderim başarısızsa uygulama çalışmaya devam eder; bağlantı yöneticiye gösterilir
def _aktivasyon_epostasi(kullanici, baglanti):
    if not SMTP_SUNUCU or not SMTP_GONDEREN:
        return False, None
    try:
        mesaj = EmailMessage()
        mesaj["Subject"] = f"{UYGULAMA_ADI} hesabınız hazır: şifrenizi belirleyin"
        mesaj["From"] = SMTP_GONDEREN
        mesaj["To"] = kullanici.eposta
        mesaj.set_content(
            f"Merhaba {kullanici.ad_soyad},\n\n"
            f"{UYGULAMA_ADI} hesabınız oluşturuldu. Aşağıdaki bağlantıdan kendi şifrenizi belirleyerek giriş yapabilirsiniz:\n\n"
            f"{baglanti}\n\n"
            f"Bağlantı {AKTIVASYON_SAAT} saat geçerlidir ve yalnızca bir kez kullanılabilir. "
            f"Bu hesabı siz istemediyseniz bu iletiyi dikkate almayın.\n"
        )
        with smtplib.SMTP(SMTP_SUNUCU, SMTP_PORT, timeout=15) as sunucu:
            sunucu.starttls()
            if SMTP_KULLANICI and SMTP_SIFRE:
                sunucu.login(SMTP_KULLANICI, SMTP_SIFRE)
            sunucu.send_message(mesaj)
        return True, None
    except Exception as hata:
        return False, str(hata)[:200]

def _aktivasyon_yaniti(kullanici, kod):
    baglanti = f"{UYGULAMA_ADRESI}/sifre-belirle?eposta={quote(kullanici.eposta)}&kod={kod}"
    gonderildi, eposta_hatasi = _aktivasyon_epostasi(kullanici, baglanti)
    yanit = _kullanici_ozeti(kullanici)
    yanit["etkinlestirme"] = {
        "baglanti": baglanti, "kod": kod, "son_tarih": kullanici.aktivasyon_son_tarih,
        "eposta_ayarli": bool(SMTP_SUNUCU), "eposta_gonderildi": gonderildi, "eposta_hatasi": eposta_hatasi
    }
    return yanit

def _eposta_gecerli(eposta: str):
    return bool(re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", eposta))

@app.get("/kullanicilar")
def kullanicilari_listele(db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    kullanicilar = db.query(models.Kullanici).order_by(models.Kullanici.ad_soyad).all()
    return [_kullanici_ozeti(k) for k in kullanicilar]

@app.get("/kullanicilar/{kullanici_id}")
def kullanici_listele(kullanici_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    kullanici = db.query(models.Kullanici).filter(models.Kullanici.kullanici_id == kullanici_id).first()
    if kullanici is None:
       return{"hata": "Aradığınız ID'ye sahip kullanıcı bulunamadı"}
    return _kullanici_ozeti(kullanici)

# Yeni kullanıcı: yönetici yalnızca ad soyad, e-posta ve rol girer. Şifre belirlenmez;
# kullanıcıya tek kullanımlık bir etkinleştirme bağlantısı üretilir ve kullanıcı şifresini kendisi belirler.
@app.post("/kullanicilar")
def kullanici_ekle(kullanici: schemas.KullaniciCreate, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
            return yetki
    eposta = kullanici.eposta.strip().lower()
    if not _eposta_gecerli(eposta):
        return {"hata": "Geçerli bir e-posta adresi girin."}
    if kullanici.rol not in GECERLI_ROLLER:
        return {"hata": "Geçersiz rol."}
    if not kullanici.ad_soyad.strip():
        return {"hata": "Ad soyad boş olamaz."}
    if db.query(models.Kullanici).filter(func.lower(models.Kullanici.eposta) == eposta).first():
        return {"hata": "Bu e-posta adresiyle kayıtlı bir kullanıcı zaten var."}

    yeni_kullanici = models.Kullanici(ad_soyad = kullanici.ad_soyad.strip(), eposta = eposta, sifre_hash = None, rol = kullanici.rol)
    kod = _aktivasyon_hazirla(yeni_kullanici)
    db.add(yeni_kullanici)
    db.commit()
    db.refresh(yeni_kullanici)
    return _aktivasyon_yaniti(yeni_kullanici, kod)

# Yeni etkinleştirme / şifre belirleme bağlantısı (ilk bağlantı kaybolduysa ya da kullanıcı şifresini unuttuysa).
# Mevcut şifre, kullanıcı yenisini belirleyene kadar geçerli kalır.
@app.post("/kullanicilar/{kullanici_id}/sifre-baglantisi")
def sifre_baglantisi_olustur(kullanici_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    kullanici = db.query(models.Kullanici).filter(models.Kullanici.kullanici_id == kullanici_id).first()
    if kullanici is None:
        return {"hata": "Aradığınız ID'ye sahip kullanıcı bulunamadı"}
    kod = _aktivasyon_hazirla(kullanici)
    db.commit()
    db.refresh(kullanici)
    return _aktivasyon_yaniti(kullanici, kod)

# Kullanıcının kendi şifresini belirlemesi (giriş gerektirmez; bağlantıdaki e-posta ve kod ile doğrulanır)
@app.post("/sifre-belirle")
def sifre_belirle(istek: schemas.SifreBelirleIstegi, db: Session = Depends(get_db)):
    gecersiz = {"hata": "Bağlantı ya da kod geçersiz veya süresi dolmuş. Yöneticinizden yeni bir bağlantı isteyin."}
    sifre = istek.yeni_sifre
    if len(sifre) < 8 or len(sifre) > 64 or not re.search(r"[A-Za-zÇĞİÖŞÜçğıöşü]", sifre) or not re.search(r"\d", sifre):
        return {"hata": "Şifre en az 8, en çok 64 karakter olmalı ve en az bir harf ile bir rakam içermelidir."}

    kullanici = db.query(models.Kullanici).filter(func.lower(models.Kullanici.eposta) == istek.eposta.strip().lower()).first()
    if kullanici is None or not kullanici.aktivasyon_kodu_hash or not kullanici.aktivasyon_son_tarih:
        return gecersiz
    if datetime.now() > kullanici.aktivasyon_son_tarih:
        return gecersiz
    if not hmac.compare_digest(kullanici.aktivasyon_kodu_hash, _kod_ozeti(istek.kod.strip())):
        return gecersiz

    kullanici.sifre_hash = pwd_context.hash(sifre)
    kullanici.aktivasyon_kodu_hash = None  # kod tek kullanımlıktır
    kullanici.aktivasyon_son_tarih = None
    db.commit()
    return {"mesaj": "Şifreniz belirlendi. Şimdi giriş yapabilirsiniz."}

@app.post("/kullanicilar/login")
def kullanici_giris(kullanici_bilgi: schemas.KullaniciLogin, db: Session = Depends(get_db)):
    kullanici = db.query(models.Kullanici).filter(models.Kullanici.eposta == kullanici_bilgi.eposta).first()
    
    if kullanici is None:
        return {"hata": "Bu e-posta adresine sahip kullanıcı bulunamadı."}
    
    if kullanici.sifre_hash is None:
        return {"hata": "Hesabınız henüz etkinleştirilmedi. Size iletilen bağlantıyla önce şifrenizi belirleyin."}

    # Şifre kontrolünü güvenli hash doğrulamasıyla yapıyoruz
    try:
        sifre_dogru = pwd_context.verify(kullanici_bilgi.sifre, kullanici.sifre_hash)
    except Exception:  # veritabanında geçerli bir hash olmayan eski kayıt: yönetici şifre bağlantısı üretmeli
        sifre_dogru = False
    if not sifre_dogru:
        return {"hata": "Hatalı şifre girdiniz."}
    
    # Şifre doğru ise Token içine e-posta ve rolü gömüp JWT üretiyoruz
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode = {"sub": kullanici.eposta, "rol": kullanici.rol}
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    
    return {
        "access_token": encoded_jwt,
        "token_type": "bearer",
        "mesaj": "Giriş başarılı!",
        "kullanici_id": kullanici.kullanici_id,
        "rol": kullanici.rol,
        "ad_soyad": kullanici.ad_soyad
    }

# Kullanıcı güncelleme: ad soyad, e-posta ve rol. Şifre buradan değiştirilemez (şifre kullanıcıya aittir).
@app.put("/kullanicilar/{kullanici_id}")
def kullanici_güncelle(kullanici_id: int, kullanici: schemas.KullaniciCreate, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki

    bulunan_kullanici = db.query(models.Kullanici).filter(models.Kullanici.kullanici_id == kullanici_id).first()
    if bulunan_kullanici is None:
      return{"hata": "Aradığınız ID'ye sahip kullanıcı bulunamadı"}

    eposta = kullanici.eposta.strip().lower()
    if not _eposta_gecerli(eposta):
        return {"hata": "Geçerli bir e-posta adresi girin."}
    if kullanici.rol not in GECERLI_ROLLER:
        return {"hata": "Geçersiz rol."}
    if not kullanici.ad_soyad.strip():
        return {"hata": "Ad soyad boş olamaz."}
    baska = db.query(models.Kullanici).filter(
        func.lower(models.Kullanici.eposta) == eposta, models.Kullanici.kullanici_id != kullanici_id
    ).first()
    if baska:
        return {"hata": "Bu e-posta adresiyle kayıtlı başka bir kullanıcı var."}

    # yönetici kendi rolünü düşürüp sistemin dışında kalmasın
    kendisi = bulunan_kullanici.eposta.lower() == yetki["eposta"].lower()
    if kendisi and ROL_ESLEME.get(kullanici.rol) != "admin":
        return {"hata": "Kendi rolünüzü değiştiremezsiniz."}

    eposta_degisti = bulunan_kullanici.eposta.lower() != eposta
    bulunan_kullanici.ad_soyad = kullanici.ad_soyad.strip()
    bulunan_kullanici.eposta = eposta
    bulunan_kullanici.rol = kullanici.rol
    # şifresini henüz belirlememiş kullanıcının e-postası değiştiyse eski bağlantı geçersiz olur (yeni bağlantı üretilmeli)
    if eposta_degisti and bulunan_kullanici.sifre_hash is None:
        bulunan_kullanici.aktivasyon_kodu_hash = None
        bulunan_kullanici.aktivasyon_son_tarih = None
    db.commit()
    db.refresh(bulunan_kullanici)
    return{"mesaj": "Kullanıcı başarıyla güncellendi", "güncellenen": _kullanici_ozeti(bulunan_kullanici)}

@app.delete("/kullanicilar/{kullanici_id}")
def kullanici_sil(kullanici_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki

    # 1-silinecek kullanıcıyı bulalım
    kullanici_sorgu = db.query(models.Kullanici).filter(models.Kullanici.kullanici_id == kullanici_id)
    bulunan_kullanici = kullanici_sorgu.first()

    # 2- eğer böyle bi kullanıcı yoksa hata döndürebiliriz
    if bulunan_kullanici is None:
        return{"hata": "Aradığınız ID'ye sahip kullanıcı bulunamaadı"}

    # kendi hesabını silemez; stok hareketi olan kullanıcı silinemez (işlem geçmişi korunur)
    if bulunan_kullanici.eposta.lower() == yetki["eposta"].lower():
        return {"hata": "Kendi hesabınızı silemezsiniz."}
    if db.query(models.StokHareketi).filter(models.StokHareketi.kullanici_id == kullanici_id).first():
        return {"hata": "Bu kullanıcının stok hareketleri var, silinemez (işlem geçmişi korunur)."}

    # 3-silme işlemi
    kullanici_sorgu.delete(synchronize_session=False)
    db.commit()
    return{"mesaj": "Kullanıcı başarıyla silindi"}

@app.get("/siparisler")
def siparisleri_listele(durum: Optional[str] = None, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "satin_alma_uzmani", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    sorgu = db.query(models.SatinAlmaSiparisi)
    if durum:
        sorgu = sorgu.filter(models.SatinAlmaSiparisi.durum == durum)
    return sorgu.all()

@app.get("/siparisler/{siparis_id}")
def siparis_detay(siparis_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "satin_alma_uzmani", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    siparis = db.query(models.SatinAlmaSiparisi).filter(models.SatinAlmaSiparisi.siparis_id == siparis_id).first()
    if siparis is None:
        return {"hata": "Aradığınız ID'ye sahip sipariş bulunamadı."}
    return siparis

@app.post("/siparisler")
def siparis_olustur(siparis: schemas.SatinAlmaSiparisiCreate, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    yeni_siparis = models.SatinAlmaSiparisi(
        tedarikci_id=siparis.tedarikci_id,
        urun_id=siparis.urun_id,
        onerilen_miktar=siparis.onerilen_miktar,
        durum=siparis.durum
    )
    db.add(yeni_siparis)
    db.commit()
    db.refresh(yeni_siparis)
    return yeni_siparis

@app.put("/siparisler/{siparis_id}/durum")
def siparis_durum_guncelle(siparis_id: int, yeni_durum: str, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki

    # 1-sipariş arayalım
    siparis_sorgu = db.query(models.SatinAlmaSiparisi).filter(models.SatinAlmaSiparisi.siparis_id == siparis_id)
    bulunan_siparis = siparis_sorgu.first()

    # 2-bulunamazsa hata dönderelim
    if bulunan_siparis is None:
        return {"hata": "Aradığınız ID'ye sahip sipariş bulunamadı."}
    
    if yeni_durum not in ["Taslak", "Onaylandi", "SiparisVerildi", "Iptal"]:
        return {"hata": "Geçersiz sipariş durumu."}

    # 3-güncelleme işlemi
    siparis_sorgu.update({
        models.SatinAlmaSiparisi.durum: yeni_durum}, 
        synchronize_session=False)
    db.commit()
    return {"mesaj": "Sipariş durumu başarıyla güncellendi", "guncellenen": siparis_sorgu.first()}

@app.delete("/siparisler/{siparis_id}")
def siparis_sil(siparis_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki

    # 1-sipariş arayalım
    siparis_sorgu = db.query(models.SatinAlmaSiparisi).filter(models.SatinAlmaSiparisi.siparis_id == siparis_id)
    bulunan_siparis = siparis_sorgu.first()

    # 2-bulunamazsa hata dönderelim
    if bulunan_siparis is None:
        return {"hata": "Aradığınız ID'ye sahip sipariş bulunamadı."}

    # 3-silme işlemi
    siparis_sorgu.delete(synchronize_session=False)
    db.commit()
    return {"mesaj": "Sipariş başarıyla silindi/iptal edildi", "silinen": bulunan_siparis}

# Kritik stoktaki tüm ürünler için eksik satın alma taslaklarını oluşturur
# (otomatik tetiklemenin kaçırdığı ya da eşiği sonradan yükseltilen ürünler için)
@app.post("/siparisler/kritik-taslak-olustur")
def kritik_taslaklari_olustur(db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    olusanlar = []
    tedarikcisizler = []
    for urun in db.query(models.Urun).all():
        sonuc = _kritik_kontrol(db, urun.urun_id)
        if sonuc is None:
            continue
        if sonuc["durum"] == "olustu":
            olusanlar.append(sonuc)
        else:
            tedarikcisizler.append(sonuc["urun_adi"])
    db.commit()
    mesaj = f"{len(olusanlar)} yeni satın alma taslağı oluşturuldu."
    if tedarikcisizler:
        mesaj += " Tedarikçisi tanımlı olmadığı için atlanan ürünler: " + ", ".join(tedarikcisizler) + "."
    return {"mesaj": mesaj, "olusan": len(olusanlar), "atlanan": tedarikcisizler}

# Taslak siparişin miktarını değiştirir
@app.put("/siparisler/{siparis_id}/miktar")
def siparis_miktar_guncelle(siparis_id: int, yeni_miktar: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    if yeni_miktar <= 0:
        return {"hata": "Miktar sıfırdan büyük olmalıdır."}

    siparis_sorgu = db.query(models.SatinAlmaSiparisi).filter(models.SatinAlmaSiparisi.siparis_id == siparis_id)
    bulunan_siparis = siparis_sorgu.first()
    if bulunan_siparis is None:
        return {"hata": "Aradığınız ID'ye sahip sipariş bulunamadı."}
    if bulunan_siparis.durum != "Taslak":
        return {"hata": "Yalnızca taslak siparişlerin miktarı değiştirilebilir."}

    siparis_sorgu.update({models.SatinAlmaSiparisi.onerilen_miktar: yeni_miktar}, synchronize_session=False)
    db.commit()
    return {"mesaj": "Sipariş miktarı güncellendi."}

# Satın alma siparişi mal kabulü: "Sipariş verildi" durumundaki siparişin malı teslim alınır, depoya giriş yapılır
# ve sipariş "TeslimAlindi" olur. Giriş hareketi sipariş numarasıyla (SIP-<no>) stok hareketlerinde görünür.
@app.post("/siparisler/{siparis_id}/mal-kabul")
def siparis_mal_kabul(siparis_id: int, hareket: schemas.MalKabulIstegi, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    kullanici = _kullanici_bul(db, yetki)

    siparis = db.query(models.SatinAlmaSiparisi).filter(models.SatinAlmaSiparisi.siparis_id == siparis_id).first()
    if siparis is None:
        return {"hata": "Aradığınız ID'ye sahip sipariş bulunamadı."}
    if siparis.durum != "SiparisVerildi":
        return {"hata": "Mal kabul yalnızca 'Sipariş verildi' durumundaki siparişler için yapılabilir."}

    if not hareket.referans_belge_no or not hareket.referans_belge_no.strip():
        hareket.referans_belge_no = f"SIP-{siparis_id}"
    ek_aciklama = hareket.aciklama.strip() if hareket.aciklama else ""
    hareket.aciklama = f"Satın alma siparişi #{siparis_id} mal kabul" + (f". {ek_aciklama}" if ek_aciklama else "")

    yeni_hareket = _giris_kaydet(db, hareket, siparis.urun_id, kullanici.kullanici_id)
    siparis.durum = "TeslimAlindi"
    db.commit()
    db.refresh(yeni_hareket)
    return {
        "mesaj": f"Mal kabul yapıldı: sipariş #{siparis_id} teslim alındı, {hareket.miktar} adet depoya eklendi.",
        "hareket_id": yeni_hareket.hareket_id
    }


# Otomatik FIFO çıkış: istenen miktar, ürünün (seçilen depodaki) lotlarından en eskisinden başlayarak düşülür.
# Gerekirse birden fazla lottan bölünür; her parça kendi lotunun maliyetiyle ayrı bir çıkış hareketi olarak kaydedilir.
@app.post("/stok-hareketleri/cikis-fifo")
def stok_cikisi_fifo(hareket: schemas.StokCikisFifoIstegi, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    kullanici = _kullanici_bul(db, yetki)

    sorgu = db.query(models.Envanter).filter(models.Envanter.urun_id == hareket.urun_id, models.Envanter.miktar > 0)
    if hareket.depo_id:
        sorgu = sorgu.filter(models.Envanter.depo_id == hareket.depo_id)
    # ilk giren lot (lot_id küçük olan) önce
    kalemler = sorgu.order_by(models.Envanter.lot_id.asc(), models.Envanter.envanter_id.asc()).all()

    mevcut = sum(k.miktar for k in kalemler)
    if mevcut < hareket.miktar:
        return {"hata": f"Yetersiz stok: istenen {hareket.miktar}, mevcut {mevcut}."}

    kalan = hareket.miktar
    parcalar = []
    olusan_hareketler = []
    for k in kalemler:
        if kalan <= 0:
            break
        al = min(kalan, k.miktar)
        lot_adi, depo_adi = k.lot.lot_numarasi, k.depo.depo_adi
        urun_id, lot_id, depo_id = k.urun_id, k.lot_id, k.depo_id
        _envanterden_dus(db, k.envanter_id, al)
        yeni_hareket = models.StokHareketi(
            urun_id=urun_id, lot_id=lot_id, kaynak_depo_id=depo_id, hedef_depo_id=None,
            hareket_turu="cikis", miktar=al, birim_maliyet=_lot_maliyeti(db, urun_id, lot_id),
            referans_belge_no=hareket.referans_belge_no, aciklama=_temiz(hareket.aciklama),
            kullanici_id=kullanici.kullanici_id
        )
        db.add(yeni_hareket)
        olusan_hareketler.append(yeni_hareket)
        parcalar.append({"lot_numarasi": lot_adi, "depo": depo_adi, "miktar": al})
        kalan -= al

    kritik = _kritik_kontrol(db, hareket.urun_id)
    db.commit()
    ozet = ", ".join(f"lot {p_['lot_numarasi']} ({p_['depo']}): {p_['miktar']}" for p_ in parcalar)
    return {
        "mesaj": f"{hareket.miktar} adet FIFO sırasıyla çıkış yapıldı. {ozet}." + _kritik_notu(kritik),
        "parcalar": parcalar,
        "hareket_id": olusan_hareketler[0].hareket_id
    }


# ---------------------------------------------------------------------------------------------
# Stok değerleme: FIFO ve ağırlıklı ortalama maliyet
# Hareket geçmişi ürün bazında tarih sırasıyla yeniden oynatılır:
#   giriş ve sayım fazlası stok ekler, çıkış ve sayım eksiği stok düşer, transfer toplamı değiştirmez.
#   FIFO: çıkış, en eski giriş katmanından başlayarak düşer; kalan katmanların toplamı envanter değeridir.
#   Ağırlıklı ortalama (hareketli): her girişte ortalama = (eldeki değer + yeni değer) / (eldeki adet + yeni adet);
#   çıkışlar o anki ortalama maliyetle düşer.
# SMM (satılan malın maliyeti) yalnızca "çıkış" hareketlerinden hesaplanır; sayım eksikleri ayrıca "sayım kaybı" olarak tutulur.
# ---------------------------------------------------------------------------------------------
def _maliyet_defteri(db: Session):
    hareketler = db.query(models.StokHareketi).order_by(
        models.StokHareketi.islem_tarihi.asc(), models.StokHareketi.hareket_id.asc()
    ).all()
    defter = {}
    for h in hareketler:
        if h.hareket_turu == "transfer":
            continue
        k = defter.setdefault(h.urun_id, {
            "katmanlar": [], "ao_adet": 0, "ao_deger": 0.0, "cikis_adet": 0,
            "fifo_smm": 0.0, "ao_smm": 0.0, "sayim_kaybi_fifo": 0.0, "sayim_kaybi_ao": 0.0
        })
        maliyet = float(h.birim_maliyet or 0)
        giris_mi = h.hareket_turu == "giris" or (h.hareket_turu == "sayim" and h.hedef_depo_id is not None)

        if giris_mi:
            k["katmanlar"].append({"lot_id": h.lot_id, "tarih": h.islem_tarihi, "miktar": h.miktar, "birim_maliyet": maliyet})
            k["ao_adet"] += h.miktar
            k["ao_deger"] += h.miktar * maliyet
            continue

        # buradan sonrası: çıkış ya da sayım eksiği
        ortalama = (k["ao_deger"] / k["ao_adet"]) if k["ao_adet"] > 0 else maliyet
        ao_tutar = h.miktar * ortalama
        dusen = min(h.miktar, k["ao_adet"])
        k["ao_adet"] -= dusen
        k["ao_deger"] -= dusen * ortalama
        if k["ao_adet"] == 0:
            k["ao_deger"] = 0.0

        kalan = h.miktar
        fifo_tutar = 0.0
        while kalan > 0 and k["katmanlar"]:
            katman = k["katmanlar"][0]
            al = min(kalan, katman["miktar"])
            fifo_tutar += al * katman["birim_maliyet"]
            katman["miktar"] -= al
            kalan -= al
            if katman["miktar"] == 0:
                k["katmanlar"].pop(0)
        fifo_tutar += kalan * maliyet  # katman yetmediyse (tutarsız geçmiş) kalan hareket maliyetiyle sayılır

        if h.hareket_turu == "cikis":
            k["cikis_adet"] += h.miktar
            k["fifo_smm"] += fifo_tutar
            k["ao_smm"] += ao_tutar
        else:
            k["sayim_kaybi_fifo"] += fifo_tutar
            k["sayim_kaybi_ao"] += ao_tutar
    return defter


# Ürün bazında FIFO / ağırlıklı ortalama envanter değeri ve SMM karşılaştırma raporu
@app.get("/maliyet/rapor")
def maliyet_raporu(db: Session = Depends(get_db), yetki = Depends(rol_gerekli(["admin", "depo_sorumlusu", "satin_alma_uzmani"]))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki

    defter = _maliyet_defteri(db)
    envanter_stok = {
        urun_id: int(toplam) for urun_id, toplam in
        db.query(models.Envanter.urun_id, func.coalesce(func.sum(models.Envanter.miktar), 0)).group_by(models.Envanter.urun_id).all()
    }
    lot_adlari = {l.lot_id: l.lot_numarasi for l in db.query(models.UrunLotu).all()}

    satirlar = []
    toplam = {"fifo_deger": 0.0, "ao_deger": 0.0, "fifo_smm": 0.0, "ao_smm": 0.0, "sayim_kaybi_fifo": 0.0, "sayim_kaybi_ao": 0.0}
    for urun in db.query(models.Urun).order_by(models.Urun.urun_adi).all():
        k = defter.get(urun.urun_id)
        stok = envanter_stok.get(urun.urun_id, 0)
        if k is None and stok == 0:
            continue  # hiç hareketi ve stoğu olmayan ürün rapora girmez
        if k is None:
            k = {"katmanlar": [], "ao_adet": 0, "ao_deger": 0.0, "cikis_adet": 0,
                 "fifo_smm": 0.0, "ao_smm": 0.0, "sayim_kaybi_fifo": 0.0, "sayim_kaybi_ao": 0.0}

        fifo_adet = sum(x["miktar"] for x in k["katmanlar"])
        fifo_deger = sum(x["miktar"] * x["birim_maliyet"] for x in k["katmanlar"])
        satirlar.append({
            "urun_id": urun.urun_id, "urun_adi": urun.urun_adi, "stok_kodu": urun.stok_kodu, "birim": urun.birim,
            "stok": stok,
            "tutarli": stok == k["ao_adet"],   # envanterdeki miktar hareket geçmişiyle uyuşuyor mu
            "fifo_deger": round(fifo_deger, 2),
            "fifo_birim": round(fifo_deger / fifo_adet, 2) if fifo_adet else 0,
            "ao_deger": round(k["ao_deger"], 2),
            "ao_birim": round(k["ao_deger"] / k["ao_adet"], 2) if k["ao_adet"] else 0,
            "cikis_adet": k["cikis_adet"],
            "fifo_smm": round(k["fifo_smm"], 2),
            "ao_smm": round(k["ao_smm"], 2),
            "sayim_kaybi_fifo": round(k["sayim_kaybi_fifo"], 2),
            "sayim_kaybi_ao": round(k["sayim_kaybi_ao"], 2),
            "katmanlar": [
                {"lot_numarasi": lot_adlari.get(x["lot_id"], "-"), "tarih": x["tarih"], "miktar": x["miktar"], "birim_maliyet": round(x["birim_maliyet"], 2)}
                for x in k["katmanlar"]
            ],
        })
        toplam["fifo_deger"] += fifo_deger
        toplam["ao_deger"] += k["ao_deger"]
        toplam["fifo_smm"] += k["fifo_smm"]
        toplam["ao_smm"] += k["ao_smm"]
        toplam["sayim_kaybi_fifo"] += k["sayim_kaybi_fifo"]
        toplam["sayim_kaybi_ao"] += k["sayim_kaybi_ao"]

    return {"urunler": satirlar, "toplam": {a: round(b, 2) for a, b in toplam.items()}}


# ---------------------------------------------------------------------------------------------
# Belge modülü: sevk irsaliyesi / mal kabul fişi (PDF) ve stok listesi (Excel, CSV)
# Yetkiler (değiştirmek için yalnızca aşağıdaki listeleri düzenlemek yeterli):
#   Sevk irsaliyesi (çıkış ve sevkiyat) : Sistem Yöneticisi, Depo Sorumlusu
#   Mal kabul fişi (depoya giriş)       : Sistem Yöneticisi, Depo Sorumlusu, Satın Alma Uzmanı
#   Stok listesi (Excel / CSV)          : üç rol de; maliyet sütunlarını yalnızca Sistem Yöneticisi ve Satın Alma Uzmanı görür
# ---------------------------------------------------------------------------------------------
BELGE_ROLLERI_IRSALIYE = ["admin", "depo_sorumlusu"]
BELGE_ROLLERI_MAL_KABUL = ["admin", "depo_sorumlusu", "satin_alma_uzmani"]
STOK_LISTESI_ROLLERI = ["admin", "depo_sorumlusu", "satin_alma_uzmani"]
MALIYET_GOREN_ROLLER = ["admin", "satin_alma_uzmani"]


def _belge_motoru_hazir(pdf: bool = False, excel: bool = False):
    if belgeler is None:
        raise HTTPException(status_code=500, detail="belgeler.py bulunamadı. Dosyayı ve assets klasörünü main.py'nin yanına koyun.")
    if pdf and not belgeler.PDF_HAZIR:
        raise HTTPException(status_code=500, detail="PDF üretimi için reportlab kurulu değil. Terminalde: pip install reportlab openpyxl")
    if excel and not belgeler.EXCEL_HAZIR:
        raise HTTPException(status_code=500, detail="Excel üretimi için openpyxl kurulu değil. Terminalde: pip install reportlab openpyxl")


# Aynı belgeye ait hareketleri toplar: aynı tür, kullanıcı, depo ve referans belge no'su, kısa süre içinde kaydedilmiş satırlar
# (FIFO ile birden fazla lottan bölünen çıkış tek irsaliyede birleşir)
def _belge_hareketleri(db: Session, h):
    sorgu = db.query(models.StokHareketi).filter(
        models.StokHareketi.hareket_turu == h.hareket_turu,
        models.StokHareketi.kullanici_id == h.kullanici_id,
        models.StokHareketi.kaynak_depo_id == h.kaynak_depo_id,
        models.StokHareketi.hedef_depo_id == h.hedef_depo_id,
        models.StokHareketi.referans_belge_no == h.referans_belge_no,
    ).order_by(models.StokHareketi.hareket_id.asc())
    pencere = 300 if h.referans_belge_no else 5
    grup = [x for x in sorgu.all() if abs((x.islem_tarihi - h.islem_tarihi).total_seconds()) <= pencere]
    return grup or [h]


def _belge_verisi(db: Session, hareketler, tur: str, uretim_kullanici: str):
    ilk = hareketler[0]
    onek = "IRS" if tur == "irsaliye" else "MKF"
    veri = {
        "belge_no": f"{onek}-{ilk.hareket_id:06d}",
        "tarih": ilk.islem_tarihi,
        "referans_no": ilk.referans_belge_no,
        "hazirlayan": ilk.kullanici.ad_soyad,
        "uretim_kullanici": uretim_kullanici,
        "kaynak_depo": ilk.kaynak_depo.depo_adi if ilk.kaynak_depo else None,
        "hedef_depo": ilk.hedef_depo.depo_adi if ilk.hedef_depo else None,
        "tedarikci": None,
        "siparis_no": None,
        "aciklama": ilk.aciklama,
        "satirlar": [
            {
                "stok_kodu": x.urun.stok_kodu,
                "urun_adi": x.urun.urun_adi,
                "lot": x.lot.lot_numarasi if x.lot else None,
                "skt": x.lot.son_kullanma_tarihi if x.lot else None,
                "miktar": x.miktar,
                "birim": x.urun.birim,
            }
            for x in hareketler
        ],
    }
    if tur == "mal_kabul":
        eslesme = re.search(r"Satın alma siparişi #(\d+) mal kabul", ilk.aciklama or "")
        if eslesme:
            siparis = db.query(models.SatinAlmaSiparisi).filter(models.SatinAlmaSiparisi.siparis_id == int(eslesme.group(1))).first()
            if siparis:
                veri["siparis_no"] = siparis.siparis_id
                veri["tedarikci"] = siparis.tedarikci.firma_adi
        if not veri["tedarikci"] and ilk.urun.tedarikci:
            veri["tedarikci"] = ilk.urun.tedarikci.firma_adi
    return veri


def _pdf_yaniti(veri: dict, icerik: bytes):
    return Response(
        content=icerik,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="{veri["belge_no"]}.pdf"'},
    )


@app.get("/belgeler/irsaliye/{hareket_id}")
def belge_irsaliye(hareket_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(BELGE_ROLLERI_IRSALIYE))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    _belge_motoru_hazir(pdf=True)
    kullanici = _kullanici_bul(db, yetki)
    h = db.query(models.StokHareketi).filter(models.StokHareketi.hareket_id == hareket_id).first()
    if h is None:
        return {"hata": "Hareket bulunamadı."}
    if h.hareket_turu not in ("cikis", "transfer"):
        return {"hata": "Sevk irsaliyesi yalnızca çıkış ve sevkiyat hareketleri için üretilir."}
    veri = _belge_verisi(db, _belge_hareketleri(db, h), "irsaliye", kullanici.ad_soyad)
    return _pdf_yaniti(veri, belgeler.irsaliye_pdf(veri))


@app.get("/belgeler/mal-kabul/{hareket_id}")
def belge_mal_kabul(hareket_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(BELGE_ROLLERI_MAL_KABUL))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    _belge_motoru_hazir(pdf=True)
    kullanici = _kullanici_bul(db, yetki)
    h = db.query(models.StokHareketi).filter(models.StokHareketi.hareket_id == hareket_id).first()
    if h is None:
        return {"hata": "Hareket bulunamadı."}
    if h.hareket_turu != "giris":
        return {"hata": "Mal kabul fişi yalnızca depoya giriş hareketleri için üretilir."}
    veri = _belge_verisi(db, _belge_hareketleri(db, h), "mal_kabul", kullanici.ad_soyad)
    return _pdf_yaniti(veri, belgeler.mal_kabul_pdf(veri))


# Satın alma siparişinin mal kabul fişi (siparişin mal kabul hareketini açıklama metninden bulur)
@app.get("/belgeler/mal-kabul/siparis/{siparis_id}")
def belge_mal_kabul_siparis(siparis_id: int, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(BELGE_ROLLERI_MAL_KABUL))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    _belge_motoru_hazir(pdf=True)
    kullanici = _kullanici_bul(db, yetki)
    h = db.query(models.StokHareketi).filter(
        models.StokHareketi.hareket_turu == "giris",
        models.StokHareketi.aciklama.like(f"Satın alma siparişi #{siparis_id} mal kabul%")
    ).order_by(models.StokHareketi.hareket_id.asc()).first()
    if h is None:
        return {"hata": "Bu sipariş için mal kabul hareketi bulunamadı (sipariş henüz teslim alınmamış olabilir)."}
    veri = _belge_verisi(db, _belge_hareketleri(db, h), "mal_kabul", kullanici.ad_soyad)
    return _pdf_yaniti(veri, belgeler.mal_kabul_pdf(veri))


@app.get("/belgeler/stok-listesi")
def belge_stok_listesi(bicim: str = "xlsx", depo_id: Optional[int] = None, sadece_kritik: bool = False, db: Session = Depends(get_db), yetki = Depends(rol_gerekli(STOK_LISTESI_ROLLERI))):
    if isinstance(yetki, dict) and "hata" in yetki:
        return yetki
    if bicim not in ("xlsx", "csv"):
        return {"hata": "Biçim 'xlsx' ya da 'csv' olmalıdır."}
    _belge_motoru_hazir(excel=(bicim == "xlsx"))
    kullanici = _kullanici_bul(db, yetki)
    maliyetli = yetki["rol"] in MALIYET_GOREN_ROLLER

    sorgu = db.query(models.Envanter).join(models.Urun).filter(models.Urun.aktif == True)
    depo_adi = None
    if depo_id:
        sorgu = sorgu.filter(models.Envanter.depo_id == depo_id)
        depo = db.query(models.Depo).filter(models.Depo.depo_id == depo_id).first()
        depo_adi = depo.depo_adi if depo else None

    satirlar = []
    for e in sorgu.order_by(models.Envanter.depo_id, models.Envanter.urun_id, models.Envanter.lot_id).all():
        esik = e.urun.kritik_stok_esigi
        if sadece_kritik:
            if e.miktar > esik:
                continue
        elif e.miktar == 0:
            continue  # boş raf kalemleri listede yer almaz
        durum = "Tükendi" if e.miktar == 0 else "Kritik" if e.miktar <= esik else "Yeterli"
        maliyet = float(_lot_maliyeti(db, e.urun_id, e.lot_id) or 0) if maliyetli else None
        satirlar.append({
            "stok_kodu": e.urun.stok_kodu, "barkod": e.urun.barkod, "urun_adi": e.urun.urun_adi,
            "kategori": e.urun.kategori.kategori_adi, "depo": e.depo.depo_adi, "lokasyon": e.lokasyon.lokasyon_kodu,
            "lot": e.lot.lot_numarasi, "skt": e.lot.son_kullanma_tarihi, "miktar": e.miktar, "birim": e.urun.birim,
            "kritik_esik": esik, "durum": durum,
            "birim_maliyet": maliyet, "tutar": (maliyet * e.miktar) if maliyet is not None else None,
        })

    bilgi = {
        "hazirlayan": kullanici.ad_soyad,
        "depo": depo_adi or "Tüm depolar",
        "kapsam": "Yalnızca kritik ve tükenen kalemler" if sadece_kritik else "Stoktaki tüm kalemler",
        "maliyetli": maliyetli,
    }
    zaman = datetime.now().strftime("%Y-%m-%d_%H%M")
    if bicim == "csv":
        icerik, tur = belgeler.stok_listesi_csv(satirlar, bilgi), "text/csv; charset=utf-8"
    else:
        icerik, tur = belgeler.stok_listesi_xlsx(satirlar, bilgi), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    return Response(content=icerik, media_type=tur, headers={"Content-Disposition": f'attachment; filename="stok-listesi_{zaman}.{bicim}"'})
