from sqlalchemy import Column, Integer, String, Text, Numeric, DateTime, Date, ForeignKey, Boolean
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base

class Kullanici(Base):
    __tablename__ = "Kullanicilar"

    kullanici_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    ad_soyad = Column(String(100), nullable=False)
    eposta = Column(String(100), nullable=False, unique=True)
    sifre_hash = Column(String(255), nullable=True)
    aktivasyon_kodu_hash = Column(String(255), nullable=True)
    aktivasyon_son_tarih = Column(DateTime, nullable=True)
    rol = Column(String(50), nullable=False)

    stok_hareketleri = relationship("StokHareketi", back_populates="kullanici")


class Kategori(Base):
    __tablename__ = "Kategoriler"

    kategori_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    kategori_adi = Column(String(50), nullable=False, unique=True)
    aciklama = Column(Text, nullable=True)
    skt_takipli = Column(Boolean, nullable=False, default=False)

    urunler = relationship("Urun", back_populates="kategori")


class Tedarikci(Base):
    __tablename__ = "Tedarikciler"

    tedarikci_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    firma_adi = Column(String(100), nullable=False)
    ilgili_kisi = Column(String(50), nullable=True)
    telefon = Column(String(20), nullable=True)
    eposta = Column(String(100), nullable=True)
    adres = Column(Text, nullable=True)

    urunler = relationship("Urun", back_populates="tedarikci")
    satin_alma_siparisleri = relationship("SatinAlmaSiparisi", back_populates="tedarikci")


class Depo(Base):
    __tablename__ = "Depolar"

    depo_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    depo_adi = Column(String(50), nullable=False, unique=True)
    lokasyon_tipi = Column(String(50), nullable=True)
    kapasite = Column(Integer, nullable=True)

    lokasyonlar = relationship("DepoLokasyonu", back_populates="depo")
    envanterler = relationship("Envanter", back_populates="depo")
    kaynak_hareketler = relationship("StokHareketi", foreign_keys="[StokHareketi.kaynak_depo_id]", back_populates="kaynak_depo")
    hedef_hareketler = relationship("StokHareketi", foreign_keys="[StokHareketi.hedef_depo_id]", back_populates="hedef_depo")


class DepoLokasyonu(Base):
    __tablename__ = "Depo_lokasyonlari"

    lokasyon_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    depo_id = Column(Integer, ForeignKey("Depolar.depo_id"), nullable=False)
    koridor = Column(String(20), nullable=False)
    raf = Column(String(20), nullable=False)
    goz_kat = Column(String(20), nullable=False)
    lokasyon_kodu = Column(String(50), nullable=False)

    depo = relationship("Depo", back_populates="lokasyonlar")
    envanterler = relationship("Envanter", back_populates="lokasyon")


class Urun(Base):
    __tablename__ = "Urunler"

    urun_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    stok_kodu = Column(String(50), nullable=False, unique=True)
    barkod = Column(String(50), nullable=False, unique=True)
    urun_adi = Column(String(100), nullable=False)
    kategori_id = Column(Integer, ForeignKey("Kategoriler.kategori_id"), nullable=False)
    tedarikci_id = Column(Integer, ForeignKey("Tedarikciler.tedarikci_id"), nullable=True)
    birim = Column(String(20), nullable=False)
    kdv_orani = Column(Numeric(4, 2), nullable=False)
    kritik_stok_esigi = Column(Integer, nullable=False, default=10)
    gorsel_url = Column(String(255), nullable=True)
    skt_takipli = Column(Boolean, nullable=False, default=False)
    aktif = Column(Boolean, nullable=False, default=True)

    kategori = relationship("Kategori", back_populates="urunler")
    tedarikci = relationship("Tedarikci", back_populates="urunler")
    lotlar = relationship("UrunLotu", back_populates="urun")
    envanterler = relationship("Envanter", back_populates="urun")
    satin_alma_siparisleri = relationship("SatinAlmaSiparisi", back_populates="urun")
    stok_hareketleri = relationship("StokHareketi", back_populates="urun")


class UrunLotu(Base):
    __tablename__ = "Urun_lotlari"

    lot_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    urun_id = Column(Integer, ForeignKey("Urunler.urun_id"), nullable=False)
    lot_numarasi = Column(String(50), nullable=False)
    uretim_tarihi = Column(Date, nullable=True)
    son_kullanma_tarihi = Column(Date, nullable=True)

    urun = relationship("Urun", back_populates="lotlar")
    envanterler = relationship("Envanter", back_populates="lot")
    stok_hareketleri = relationship("StokHareketi", back_populates="lot")


class Envanter(Base):
    __tablename__ = "Envanter"

    envanter_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    depo_id = Column(Integer, ForeignKey("Depolar.depo_id"), nullable=False)
    lokasyon_id = Column(Integer, ForeignKey("Depo_lokasyonlari.lokasyon_id"), nullable=False)
    urun_id = Column(Integer, ForeignKey("Urunler.urun_id"), nullable=False)
    lot_id = Column(Integer, ForeignKey("Urun_lotlari.lot_id"), nullable=False)
    miktar = Column(Integer, nullable=False)

    depo = relationship("Depo", back_populates="envanterler")
    lokasyon = relationship("DepoLokasyonu", back_populates="envanterler")
    urun = relationship("Urun", back_populates="envanterler")
    lot = relationship("UrunLotu", back_populates="envanterler")


class SatinAlmaSiparisi(Base):
    __tablename__ = "Satin_alma_siparisleri"

    siparis_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    tedarikci_id = Column(Integer, ForeignKey("Tedarikciler.tedarikci_id"), nullable=False)
    urun_id = Column(Integer, ForeignKey("Urunler.urun_id"), nullable=False)
    onerilen_miktar = Column(Integer, nullable=False)
    durum = Column(String(50), nullable=False)
    olusturma_tarihi = Column(DateTime, nullable=False, server_default=func.getdate())

    tedarikci = relationship("Tedarikci", back_populates="satin_alma_siparisleri")
    urun = relationship("Urun", back_populates="satin_alma_siparisleri")


class StokHareketi(Base):
    __tablename__ = "Stok_hareketleri"

    hareket_id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    urun_id = Column(Integer, ForeignKey("Urunler.urun_id"), nullable=False)
    lot_id = Column(Integer, ForeignKey("Urun_lotlari.lot_id"), nullable=True)
    kaynak_depo_id = Column(Integer, ForeignKey("Depolar.depo_id"), nullable=True)
    hedef_depo_id = Column(Integer, ForeignKey("Depolar.depo_id"), nullable=True)
    hareket_turu = Column(String(50), nullable=False)
    miktar = Column(Integer, nullable=False)
    birim_maliyet = Column(Numeric(10, 2), nullable=False)
    referans_belge_no = Column(String(50), nullable=True)
    aciklama = Column(String(255), nullable=True)
    kullanici_id = Column(Integer, ForeignKey("Kullanicilar.kullanici_id"), nullable=False)
    islem_tarihi = Column(DateTime, nullable=False, server_default=func.getdate())

    urun = relationship("Urun", back_populates="stok_hareketleri")
    lot = relationship("UrunLotu", back_populates="stok_hareketleri")
    kaynak_depo = relationship("Depo", foreign_keys=[kaynak_depo_id], back_populates="kaynak_hareketler")
    hedef_depo = relationship("Depo", foreign_keys=[hedef_depo_id], back_populates="hedef_hareketler")
    kullanici = relationship("Kullanici", back_populates="stok_hareketleri")