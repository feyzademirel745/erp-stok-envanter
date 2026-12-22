from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import date, datetime

# --- 1. KULLANICI ŞEMALARI ---
class KullaniciBase(BaseModel):
    ad_soyad: str
    eposta: str
    rol: str

class KullaniciLogin(BaseModel):
    eposta: str
    sifre: str

class Token(BaseModel):
    access_token: str
    token_type: str
    
class KullaniciCreate(KullaniciBase):
    pass  # şifreyi yönetici belirlemez; kullanıcı kendi şifresini etkinleştirme bağlantısıyla belirler

class SifreBelirleIstegi(BaseModel):
    eposta: str
    kod: str
    yeni_sifre: str

class KullaniciResponse(KullaniciBase):
    kullanici_id: int

    class Config:
        from_attributes = True


# --- 2. KATEGORİ ŞEMALARI ---
class KategoriBase(BaseModel):
    kategori_adi: str
    aciklama: Optional[str] = None
    skt_takipli: bool = False  # bu kategorideki yeni ürünler için varsayılan: son kullanma tarihi takip edilsin mi

class KategoriCreate(KategoriBase):
    pass

class KategoriResponse(KategoriBase):
    kategori_id: int

    class Config:
        from_attributes = True


# --- 3. TEDARİKÇİ ŞEMALARI ---
class TedarikciBase(BaseModel):
    firma_adi: str
    ilgili_kisi: Optional[str] = None
    telefon: Optional[str] = None
    eposta: Optional[str] = None
    adres: Optional[str] = None

class TedarikciCreate(TedarikciBase):
    pass

class TedarikciResponse(TedarikciBase):
    tedarikci_id: int

    class Config:
        from_attributes = True


# --- 4. DEPO ŞEMALARI ---
class DepoBase(BaseModel):
    depo_adi: str
    lokasyon_tipi: Optional[str] = None
    kapasite: Optional[int] = None  # depoda tutulabilecek toplam adet (doluluk oranı için)

class DepoCreate(DepoBase):
    pass

class DepoResponse(DepoBase):
    depo_id: int

    class Config:
        from_attributes = True


# --- 5. ÜRÜN ŞEMALARI ---
class UrunBase(BaseModel):
    stok_kodu: str
    barkod: str
    urun_adi: str
    kategori_id: int
    tedarikci_id: Optional[int] = None
    birim: str
    kdv_orani: float
    kritik_stok_esigi: int = 10
    gorsel_url: Optional[str] = None
    skt_takipli: bool = False  # True ise girişte üretim tarihi ve son kullanma tarihi zorunludur

class UrunCreate(UrunBase):
    pass

class UrunResponse(UrunBase):
    urun_id: int
    aktif: bool = True  # False: arşivlenmiş ürün (listelerden kalkar, geçmişi korunur)

    class Config:
        from_attributes = True


# --- 6. STOK HAREKETLERİ ŞEMALARI ---
class StokHareketiBase(BaseModel):
    urun_id: int
    lot_id: Optional[int] = None
    kaynak_depo_id: Optional[int] = None
    hedef_depo_id: Optional[int] = None
    hareket_turu: str
    miktar: int
    birim_maliyet: float
    referans_belge_no: Optional[str] = None
    kullanici_id: int

class StokHareketiCreate(StokHareketiBase):
    pass

class StokHareketiResponse(StokHareketiBase):
    hareket_id: int
    islem_tarihi: datetime

    class Config:
        from_attributes = True

        # --- 7. DEPO LOKASYONLARI ŞEMALARI ---
class DepoLokasyonuBase(BaseModel):
    depo_id: int
    koridor: str
    raf: str
    goz_kat: str
    lokasyon_kodu: str

class DepoLokasyonuCreate(DepoLokasyonuBase):
    pass

class DepoLokasyonuResponse(DepoLokasyonuBase):
    lokasyon_id: int

    class Config:
        from_attributes = True


# --- 8. ÜRÜN LOTLARI ŞEMALARI ---
class UrunLotuBase(BaseModel):
    urun_id: int
    lot_numarasi: str
    uretim_tarihi: Optional[date] = None
    son_kullanma_tarihi: Optional[date] = None

class UrunLotuCreate(UrunLotuBase):
    pass

class UrunLotuResponse(UrunLotuBase):
    lot_id: int

    class Config:
        from_attributes = True


# --- 9. ENVANTER ŞEMALARI ---
class EnvanterBase(BaseModel):
    depo_id: int
    lokasyon_id: int
    urun_id: int
    lot_id: int
    miktar: int

class EnvanterCreate(EnvanterBase):
    pass

class EnvanterResponse(EnvanterBase):
    envanter_id: int

    class Config:
        from_attributes = True


# --- 10. SATIN ALMA SİPARİŞLERİ ŞEMALARI ---
class SatinAlmaSiparisiBase(BaseModel):
    tedarikci_id: int
    urun_id: int
    onerilen_miktar: int
    durum: str

class SatinAlmaSiparisiCreate(SatinAlmaSiparisiBase):
    pass

class SatinAlmaSiparisiResponse(SatinAlmaSiparisiBase):
    siparis_id: int
    olusturma_tarihi: datetime

    class Config:
        from_attributes = True


# --- 11. STOK İŞLEMİ İSTEK ŞEMALARI (arayüzden gelen giriş / çıkış / sevkiyat / sayım istekleri) ---
class LotBilgisi(BaseModel):
    # Ya mevcut bir lot (lot_id), ya da yeni lot (lot_numarasi + tarihler) verilir.
    lot_id: Optional[int] = None
    lot_numarasi: Optional[str] = None
    uretim_tarihi: Optional[date] = None
    son_kullanma_tarihi: Optional[date] = None

class StokGirisIstegi(LotBilgisi):
    urun_id: int
    depo_id: int
    lokasyon_id: int
    miktar: int = Field(gt=0)
    birim_maliyet: float = Field(ge=0)
    referans_belge_no: Optional[str] = None
    aciklama: Optional[str] = None

class UrunIlkGirisIstegi(LotBilgisi):
    urun: UrunCreate
    depo_id: int
    lokasyon_id: int
    miktar: int = Field(gt=0)
    birim_maliyet: float = Field(ge=0)
    referans_belge_no: Optional[str] = None
    aciklama: Optional[str] = None

class StokCikisIstegi(BaseModel):
    envanter_id: int
    miktar: int = Field(gt=0)
    referans_belge_no: Optional[str] = None
    aciklama: Optional[str] = None

class StokTransferIstegi(BaseModel):
    envanter_id: int
    hedef_depo_id: int
    hedef_lokasyon_id: int
    miktar: int = Field(gt=0)
    referans_belge_no: Optional[str] = None
    aciklama: Optional[str] = None

class StokSayimIstegi(BaseModel):
    envanter_id: int
    sayilan_miktar: int = Field(ge=0)
    neden: str
    aciklama: Optional[str] = None
    referans_belge_no: Optional[str] = None

# Satın alma siparişinin mal kabulü: teslim alınan malın depoya girişi (sipariş "TeslimAlindi" olur)
class MalKabulIstegi(LotBilgisi):
    depo_id: int
    lokasyon_id: int
    miktar: int = Field(gt=0)
    birim_maliyet: float = Field(ge=0)
    referans_belge_no: Optional[str] = None
    aciklama: Optional[str] = None

# Otomatik FIFO çıkış: ürün (ve isteğe bağlı depo) verilir, sistem en eski lottan başlayarak böler
class StokCikisFifoIstegi(BaseModel):
    urun_id: int
    depo_id: Optional[int] = None
    miktar: int = Field(gt=0)
    referans_belge_no: Optional[str] = None
    aciklama: Optional[str] = None
