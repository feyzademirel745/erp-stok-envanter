-- ERP Akıllı Stok ve Envanter Yönetim Platformu - veritabanı şeması (yalnızca yapı, veri yok)
-- Docker ilk kurulumda bir kez çalıştırır (docker/db-hazirla.sh). Dosya UTF-8'dir.
CREATE DATABASE [depo_yonetim_db] COLLATE Turkish_CI_AS;
GO
USE [depo_yonetim_db];
GO
/****** Object:  Table [dbo].[Depo_lokasyonlari]    Script Date: 21.12.2026 11:48:10 ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[Depo_lokasyonlari](
	[lokasyon_id] [int] IDENTITY(1,1) NOT NULL,
	[depo_id] [int] NOT NULL,
	[koridor] [varchar](20) NOT NULL,
	[raf] [varchar](20) NOT NULL,
	[goz_kat] [varchar](20) NOT NULL,
	[lokasyon_kodu] [varchar](50) NOT NULL,
PRIMARY KEY CLUSTERED 
(
	[lokasyon_id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
) ON [PRIMARY]
GO
/****** Object:  Table [dbo].[Depolar]    Script Date: 21.12.2026 11:48:10 ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[Depolar](
	[depo_id] [int] IDENTITY(1,1) NOT NULL,
	[depo_adi] [varchar](50) NOT NULL,
	[lokasyon_tipi] [varchar](50) NULL,
	[kapasite] [int] NULL,
PRIMARY KEY CLUSTERED 
(
	[depo_id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY],
UNIQUE NONCLUSTERED 
(
	[depo_adi] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
) ON [PRIMARY]
GO
/****** Object:  Table [dbo].[Envanter]    Script Date: 21.12.2026 11:48:10 ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[Envanter](
	[envanter_id] [int] IDENTITY(1,1) NOT NULL,
	[depo_id] [int] NOT NULL,
	[lokasyon_id] [int] NOT NULL,
	[urun_id] [int] NOT NULL,
	[lot_id] [int] NOT NULL,
	[miktar] [int] NOT NULL,
PRIMARY KEY CLUSTERED 
(
	[envanter_id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
) ON [PRIMARY]
GO
/****** Object:  Table [dbo].[Kategoriler]    Script Date: 21.12.2026 11:48:10 ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[Kategoriler](
	[kategori_id] [int] IDENTITY(1,1) NOT NULL,
	[kategori_adi] [varchar](50) NOT NULL,
	[aciklama] [text] NULL,
	[skt_takipli] [bit] NOT NULL,
PRIMARY KEY CLUSTERED 
(
	[kategori_id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY],
UNIQUE NONCLUSTERED 
(
	[kategori_adi] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
) ON [PRIMARY] TEXTIMAGE_ON [PRIMARY]
GO
/****** Object:  Table [dbo].[Kullanicilar]    Script Date: 21.12.2026 11:48:10 ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[Kullanicilar](
	[kullanici_id] [int] IDENTITY(1,1) NOT NULL,
	[ad_soyad] [varchar](100) NOT NULL,
	[eposta] [varchar](100) NOT NULL,
	[sifre_hash] [varchar](255) NULL,
	[rol] [varchar](50) NOT NULL,
	[aktivasyon_kodu_hash] [varchar](255) NULL,
	[aktivasyon_son_tarih] [datetime] NULL,
PRIMARY KEY CLUSTERED 
(
	[kullanici_id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY],
UNIQUE NONCLUSTERED 
(
	[eposta] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
) ON [PRIMARY]
GO
/****** Object:  Table [dbo].[Satin_alma_siparisleri]    Script Date: 21.12.2026 11:48:10 ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[Satin_alma_siparisleri](
	[siparis_id] [int] IDENTITY(1,1) NOT NULL,
	[tedarikci_id] [int] NOT NULL,
	[urun_id] [int] NOT NULL,
	[onerilen_miktar] [int] NOT NULL,
	[durum] [varchar](50) NOT NULL,
	[olusturma_tarihi] [datetime] NOT NULL,
PRIMARY KEY CLUSTERED 
(
	[siparis_id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
) ON [PRIMARY]
GO
/****** Object:  Table [dbo].[Stok_hareketleri]    Script Date: 21.12.2026 11:48:10 ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[Stok_hareketleri](
	[hareket_id] [int] IDENTITY(1,1) NOT NULL,
	[urun_id] [int] NOT NULL,
	[lot_id] [int] NULL,
	[kaynak_depo_id] [int] NULL,
	[hedef_depo_id] [int] NULL,
	[hareket_turu] [varchar](50) NOT NULL,
	[miktar] [int] NOT NULL,
	[birim_maliyet] [decimal](10, 2) NOT NULL,
	[referans_belge_no] [varchar](50) NULL,
	[kullanici_id] [int] NOT NULL,
	[islem_tarihi] [datetime] NOT NULL,
	[aciklama] [nvarchar](255) NULL,
PRIMARY KEY CLUSTERED 
(
	[hareket_id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
) ON [PRIMARY]
GO
/****** Object:  Table [dbo].[Tedarikciler]    Script Date: 21.12.2026 11:48:10 ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[Tedarikciler](
	[tedarikci_id] [int] IDENTITY(1,1) NOT NULL,
	[firma_adi] [varchar](100) NOT NULL,
	[ilgili_kisi] [varchar](50) NULL,
	[telefon] [varchar](20) NULL,
	[eposta] [varchar](100) NULL,
	[adres] [text] NULL,
PRIMARY KEY CLUSTERED 
(
	[tedarikci_id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
) ON [PRIMARY] TEXTIMAGE_ON [PRIMARY]
GO
/****** Object:  Table [dbo].[Urun_lotlari]    Script Date: 21.12.2026 11:48:10 ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[Urun_lotlari](
	[lot_id] [int] IDENTITY(1,1) NOT NULL,
	[urun_id] [int] NOT NULL,
	[lot_numarasi] [varchar](50) NOT NULL,
	[uretim_tarihi] [date] NULL,
	[son_kullanma_tarihi] [date] NULL,
PRIMARY KEY CLUSTERED 
(
	[lot_id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
) ON [PRIMARY]
GO
/****** Object:  Table [dbo].[Urunler]    Script Date: 21.12.2026 11:48:10 ******/
SET ANSI_NULLS ON
GO
SET QUOTED_IDENTIFIER ON
GO
CREATE TABLE [dbo].[Urunler](
	[urun_id] [int] IDENTITY(1,1) NOT NULL,
	[stok_kodu] [varchar](50) NOT NULL,
	[barkod] [varchar](50) NOT NULL,
	[urun_adi] [varchar](100) NOT NULL,
	[kategori_id] [int] NOT NULL,
	[tedarikci_id] [int] NULL,
	[birim] [varchar](20) NOT NULL,
	[kdv_orani] [decimal](4, 2) NOT NULL,
	[kritik_stok_esigi] [int] NOT NULL,
	[gorsel_url] [varchar](255) NULL,
	[skt_takipli] [bit] NOT NULL,
	[aktif] [bit] NOT NULL,
PRIMARY KEY CLUSTERED 
(
	[urun_id] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY],
UNIQUE NONCLUSTERED 
(
	[stok_kodu] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY],
UNIQUE NONCLUSTERED 
(
	[barkod] ASC
)WITH (PAD_INDEX = OFF, STATISTICS_NORECOMPUTE = OFF, IGNORE_DUP_KEY = OFF, ALLOW_ROW_LOCKS = ON, ALLOW_PAGE_LOCKS = ON, OPTIMIZE_FOR_SEQUENTIAL_KEY = OFF) ON [PRIMARY]
) ON [PRIMARY]
GO
ALTER TABLE [dbo].[Kategoriler] ADD  CONSTRAINT [DF_Kategoriler_skt]  DEFAULT ((0)) FOR [skt_takipli]
GO
ALTER TABLE [dbo].[Satin_alma_siparisleri] ADD  DEFAULT (getdate()) FOR [olusturma_tarihi]
GO
ALTER TABLE [dbo].[Stok_hareketleri] ADD  DEFAULT (getdate()) FOR [islem_tarihi]
GO
ALTER TABLE [dbo].[Urunler] ADD  DEFAULT ((10)) FOR [kritik_stok_esigi]
GO
ALTER TABLE [dbo].[Urunler] ADD  CONSTRAINT [DF_Urunler_skt]  DEFAULT ((0)) FOR [skt_takipli]
GO
ALTER TABLE [dbo].[Urunler] ADD  CONSTRAINT [DF_Urunler_aktif]  DEFAULT ((1)) FOR [aktif]
GO
ALTER TABLE [dbo].[Depo_lokasyonlari]  WITH CHECK ADD  CONSTRAINT [FK_DepoLokasyonlari_Depolar] FOREIGN KEY([depo_id])
REFERENCES [dbo].[Depolar] ([depo_id])
GO
ALTER TABLE [dbo].[Depo_lokasyonlari] CHECK CONSTRAINT [FK_DepoLokasyonlari_Depolar]
GO
ALTER TABLE [dbo].[Envanter]  WITH CHECK ADD  CONSTRAINT [FK_Envanter_Depolar] FOREIGN KEY([depo_id])
REFERENCES [dbo].[Depolar] ([depo_id])
GO
ALTER TABLE [dbo].[Envanter] CHECK CONSTRAINT [FK_Envanter_Depolar]
GO
ALTER TABLE [dbo].[Envanter]  WITH CHECK ADD  CONSTRAINT [FK_Envanter_DepoLokasyonlari] FOREIGN KEY([lokasyon_id])
REFERENCES [dbo].[Depo_lokasyonlari] ([lokasyon_id])
GO
ALTER TABLE [dbo].[Envanter] CHECK CONSTRAINT [FK_Envanter_DepoLokasyonlari]
GO
ALTER TABLE [dbo].[Envanter]  WITH CHECK ADD  CONSTRAINT [FK_Envanter_Urunler] FOREIGN KEY([urun_id])
REFERENCES [dbo].[Urunler] ([urun_id])
GO
ALTER TABLE [dbo].[Envanter] CHECK CONSTRAINT [FK_Envanter_Urunler]
GO
ALTER TABLE [dbo].[Envanter]  WITH CHECK ADD  CONSTRAINT [FK_Envanter_UrunLotlari] FOREIGN KEY([lot_id])
REFERENCES [dbo].[Urun_lotlari] ([lot_id])
GO
ALTER TABLE [dbo].[Envanter] CHECK CONSTRAINT [FK_Envanter_UrunLotlari]
GO
ALTER TABLE [dbo].[Satin_alma_siparisleri]  WITH CHECK ADD  CONSTRAINT [FK_SatinAlmaSiparisleri_Tedarikciler] FOREIGN KEY([tedarikci_id])
REFERENCES [dbo].[Tedarikciler] ([tedarikci_id])
GO
ALTER TABLE [dbo].[Satin_alma_siparisleri] CHECK CONSTRAINT [FK_SatinAlmaSiparisleri_Tedarikciler]
GO
ALTER TABLE [dbo].[Satin_alma_siparisleri]  WITH CHECK ADD  CONSTRAINT [FK_SatinAlmaSiparisleri_Urunler] FOREIGN KEY([urun_id])
REFERENCES [dbo].[Urunler] ([urun_id])
GO
ALTER TABLE [dbo].[Satin_alma_siparisleri] CHECK CONSTRAINT [FK_SatinAlmaSiparisleri_Urunler]
GO
ALTER TABLE [dbo].[Stok_hareketleri]  WITH CHECK ADD  CONSTRAINT [FK_StokHareketleri_HedefDepo] FOREIGN KEY([hedef_depo_id])
REFERENCES [dbo].[Depolar] ([depo_id])
GO
ALTER TABLE [dbo].[Stok_hareketleri] CHECK CONSTRAINT [FK_StokHareketleri_HedefDepo]
GO
ALTER TABLE [dbo].[Stok_hareketleri]  WITH CHECK ADD  CONSTRAINT [FK_StokHareketleri_KaynakDepo] FOREIGN KEY([kaynak_depo_id])
REFERENCES [dbo].[Depolar] ([depo_id])
GO
ALTER TABLE [dbo].[Stok_hareketleri] CHECK CONSTRAINT [FK_StokHareketleri_KaynakDepo]
GO
ALTER TABLE [dbo].[Stok_hareketleri]  WITH CHECK ADD  CONSTRAINT [FK_StokHareketleri_Kullanicilar] FOREIGN KEY([kullanici_id])
REFERENCES [dbo].[Kullanicilar] ([kullanici_id])
GO
ALTER TABLE [dbo].[Stok_hareketleri] CHECK CONSTRAINT [FK_StokHareketleri_Kullanicilar]
GO
ALTER TABLE [dbo].[Stok_hareketleri]  WITH CHECK ADD  CONSTRAINT [FK_StokHareketleri_Urunler] FOREIGN KEY([urun_id])
REFERENCES [dbo].[Urunler] ([urun_id])
GO
ALTER TABLE [dbo].[Stok_hareketleri] CHECK CONSTRAINT [FK_StokHareketleri_Urunler]
GO
ALTER TABLE [dbo].[Stok_hareketleri]  WITH CHECK ADD  CONSTRAINT [FK_StokHareketleri_UrunLotlari] FOREIGN KEY([lot_id])
REFERENCES [dbo].[Urun_lotlari] ([lot_id])
GO
ALTER TABLE [dbo].[Stok_hareketleri] CHECK CONSTRAINT [FK_StokHareketleri_UrunLotlari]
GO
ALTER TABLE [dbo].[Urun_lotlari]  WITH CHECK ADD  CONSTRAINT [FK_UrunLotlari_Urunler] FOREIGN KEY([urun_id])
REFERENCES [dbo].[Urunler] ([urun_id])
GO
ALTER TABLE [dbo].[Urun_lotlari] CHECK CONSTRAINT [FK_UrunLotlari_Urunler]
GO
ALTER TABLE [dbo].[Urunler]  WITH CHECK ADD  CONSTRAINT [FK_Urunler_Kategoriler] FOREIGN KEY([kategori_id])
REFERENCES [dbo].[Kategoriler] ([kategori_id])
GO
ALTER TABLE [dbo].[Urunler] CHECK CONSTRAINT [FK_Urunler_Kategoriler]
GO
ALTER TABLE [dbo].[Urunler]  WITH CHECK ADD  CONSTRAINT [FK_Urunler_Tedarikciler] FOREIGN KEY([tedarikci_id])
REFERENCES [dbo].[Tedarikciler] ([tedarikci_id])
GO
ALTER TABLE [dbo].[Urunler] CHECK CONSTRAINT [FK_Urunler_Tedarikciler]
GO
ALTER TABLE [dbo].[Envanter]  WITH CHECK ADD CHECK  (([miktar]>=(0)))
GO
ALTER TABLE [dbo].[Kullanicilar]  WITH CHECK ADD CHECK  ([rol] IN (N'Satın Alma Uzmanı', N'Depo Sorumlusu', N'Sistem Yöneticisi'))
GO
ALTER TABLE [dbo].[Satin_alma_siparisleri]  WITH CHECK ADD  CONSTRAINT [CK_SatinAlma_Durum] CHECK  (([durum]='Iptal' OR [durum]='TeslimAlindi' OR [durum]='SiparisVerildi' OR [durum]='Onaylandi' OR [durum]='Taslak'))
GO
ALTER TABLE [dbo].[Satin_alma_siparisleri] CHECK CONSTRAINT [CK_SatinAlma_Durum]
GO
ALTER TABLE [dbo].[Stok_hareketleri]  WITH CHECK ADD CHECK  (([miktar]>(0)))
GO
ALTER TABLE [dbo].[Stok_hareketleri]  WITH CHECK ADD  CONSTRAINT [CK_StokHareketleri_Tur] CHECK  (([hareket_turu]='sayim' OR [hareket_turu]='transfer' OR [hareket_turu]='cikis' OR [hareket_turu]='giris'))
GO
ALTER TABLE [dbo].[Stok_hareketleri] CHECK CONSTRAINT [CK_StokHareketleri_Tur]
GO
ALTER TABLE [dbo].[Urunler]  WITH CHECK ADD CHECK  (([kritik_stok_esigi]>=(0)))
GO
