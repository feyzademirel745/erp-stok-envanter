
#Belge üretimi: sevk irsaliyesi / mal kabul fişi (PDF) ve stok listesi (Excel, CSV).

import csv
import io
import os
from datetime import date, datetime

try:
    from reportlab.graphics.barcode import qr
    from reportlab.graphics.shapes import Drawing
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_CENTER, TA_RIGHT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.units import mm
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.platypus import KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    PDF_HAZIR = True
except ImportError:  
    PDF_HAZIR = False

try:
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter
    from openpyxl.worksheet.properties import PageSetupProperties

    EXCEL_HAZIR = True
except ImportError:
    EXCEL_HAZIR = False


#  firma bilgisi ve varlık dosyaları

FIRMA_ADI = "HexaFlow"
FIRMA_ALT = "ERP envanter platformu"
ASSET_DIZINI = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets")
LOGO_YOLU = os.path.join(ASSET_DIZINI, "logo.png")

LACIVERT = "#0b1633"
ACIK_MAVI = "#9db6ee"
CIZGI = "#dfe4ef"
ZEMIN = "#f4f6fb"
SOLUK = "#5d6a86"

_font_kayitli = False


def _fontlari_kaydet():
    global _font_kayitli
    if _font_kayitli:
        return
    pdfmetrics.registerFont(TTFont("LS", os.path.join(ASSET_DIZINI, "LiberationSans-Regular.ttf")))
    pdfmetrics.registerFont(TTFont("LS-Bold", os.path.join(ASSET_DIZINI, "LiberationSans-Bold.ttf")))
    pdfmetrics.registerFontFamily("LS", normal="LS", bold="LS-Bold", italic="LS", boldItalic="LS-Bold")
    _font_kayitli = True


def _tarih(d):
    if isinstance(d, (datetime, date)):
        return d.strftime("%d.%m.%Y")
    return "-"


def _tarih_saat(d):
    return d.strftime("%d.%m.%Y %H:%M") if isinstance(d, datetime) else _tarih(d)


def _sayi(n):
    return f"{int(n):,}".replace(",", ".")


# PDF: sevk irsaliyesi ve mal kabul fişi

def _stiller():
    return {
        "etiket": ParagraphStyle("etiket", fontName="LS", fontSize=8, leading=10, textColor=colors.HexColor(SOLUK)),
        "deger": ParagraphStyle("deger", fontName="LS-Bold", fontSize=9.5, leading=12),
        "baslik_th": ParagraphStyle("th", fontName="LS-Bold", fontSize=8.5, leading=10, textColor=colors.white),
        "baslik_th_sag": ParagraphStyle("thr", fontName="LS-Bold", fontSize=8.5, leading=10, textColor=colors.white, alignment=TA_RIGHT),
        "hucre": ParagraphStyle("hucre", fontName="LS", fontSize=9, leading=11.5),
        "hucre_sag": ParagraphStyle("hucre_sag", fontName="LS", fontSize=9, leading=11.5, alignment=TA_RIGHT),
        "hucre_orta": ParagraphStyle("hucre_orta", fontName="LS", fontSize=9, leading=11.5, alignment=TA_CENTER),
        "toplam": ParagraphStyle("toplam", fontName="LS-Bold", fontSize=9.5, leading=12, alignment=TA_RIGHT),
        "bolum": ParagraphStyle("bolum", fontName="LS-Bold", fontSize=9.5, leading=12, spaceAfter=3),
        "imza": ParagraphStyle("imza", fontName="LS-Bold", fontSize=8.5, leading=11),
    }


def _bilgi_tablosu(satirlar, st):
    veri = [[Paragraph(e, st["etiket"]), Paragraph(str(v) if v else "-", st["deger"])] for e, v in satirlar]
    t = Table(veri, colWidths=[27 * mm, 50 * mm])
    t.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 2),
                ("TOPPADDING", (0, 0), (-1, -1), 1.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5),
            ]
        )
    )
    return t


def _qr(metin, boyut=20 * mm):
    kod = qr.QrCodeWidget(metin)
    x1, y1, x2, y2 = kod.getBounds()
    cizim = Drawing(boyut, boyut, transform=[boyut / (x2 - x1), 0, 0, boyut / (y2 - y1), 0, 0])
    cizim.add(kod)
    return cizim


def _belge_pdf(veri, baslik, sol_bilgi, sag_bilgi, imzalar):
    _fontlari_kaydet()
    st = _stiller()
    tampon = io.BytesIO()
    sayfa_w, sayfa_h = A4
    doc = SimpleDocTemplate(
        tampon,
        pagesize=A4,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        topMargin=34 * mm,
        bottomMargin=20 * mm,
        title=f"{baslik} {veri['belge_no']}",
        author=FIRMA_ADI,
    )

    def sayfa(canvas, d):
        canvas.saveState()
        # üst bant
        canvas.setFillColor(colors.HexColor(LACIVERT))
        canvas.rect(0, sayfa_h - 27 * mm, sayfa_w, 27 * mm, stroke=0, fill=1)
        x_yazi = 15 * mm
        if os.path.exists(LOGO_YOLU):
            canvas.drawImage(LOGO_YOLU, 14 * mm, sayfa_h - 24 * mm, 20 * mm, 20 * mm, mask="auto", preserveAspectRatio=True)
            x_yazi = 36 * mm
        canvas.setFillColor(colors.white)
        canvas.setFont("LS-Bold", 17)
        canvas.drawString(x_yazi, sayfa_h - 14 * mm, FIRMA_ADI)
        canvas.setFont("LS", 9)
        canvas.setFillColor(colors.HexColor(ACIK_MAVI))
        canvas.drawString(x_yazi, sayfa_h - 20 * mm, FIRMA_ALT)
        canvas.setFillColor(colors.white)
        canvas.setFont("LS-Bold", 15)
        canvas.drawRightString(sayfa_w - 15 * mm, sayfa_h - 13 * mm, baslik)
        canvas.setFont("LS", 10)
        canvas.setFillColor(colors.HexColor(ACIK_MAVI))
        canvas.drawRightString(sayfa_w - 15 * mm, sayfa_h - 20 * mm, veri["belge_no"])
        # alt bilgi
        canvas.setStrokeColor(colors.HexColor(CIZGI))
        canvas.setLineWidth(0.6)
        canvas.line(15 * mm, 15 * mm, sayfa_w - 15 * mm, 15 * mm)
        canvas.setFillColor(colors.HexColor(SOLUK))
        canvas.setFont("LS", 7.5)
        canvas.drawString(
            15 * mm,
            10.5 * mm,
            f"Bu belge {FIRMA_ADI} tarafından elektronik ortamda üretilmiştir. Üretim: {_tarih_saat(datetime.now())} - {veri['uretim_kullanici']}",
        )
        canvas.drawRightString(sayfa_w - 15 * mm, 10.5 * mm, f"Sayfa {d.page}")
        canvas.restoreState()

    icerik = []

    # belge ve taraf bilgileri + QR
    dis = Table(
        [[_bilgi_tablosu(sol_bilgi, st), _bilgi_tablosu(sag_bilgi, st), _qr(veri["belge_no"])]],
        colWidths=[80 * mm, 78 * mm, 22 * mm],
    )
    dis.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor(ZEMIN)),
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor(CIZGI)),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    icerik += [dis, Spacer(1, 7 * mm)]

    # -kalemler-
    icerik.append(Paragraph("Kalemler", st["bolum"]))
    satirlar = [
        [
            Paragraph("Sıra", st["baslik_th"]),
            Paragraph("Stok kodu", st["baslik_th"]),
            Paragraph("Ürün adı", st["baslik_th"]),
            Paragraph("Lot", st["baslik_th"]),
            Paragraph("SKT", st["baslik_th"]),
            Paragraph("Miktar", st["baslik_th_sag"]),
            Paragraph("Birim", st["baslik_th"]),
        ]
    ]
    toplam_miktar = 0
    for i, s in enumerate(veri["satirlar"], start=1):
        toplam_miktar += s["miktar"]
        satirlar.append(
            [
                Paragraph(str(i), st["hucre_orta"]),
                Paragraph(s["stok_kodu"], st["hucre"]),
                Paragraph(s["urun_adi"], st["hucre"]),
                Paragraph(s["lot"] or "-", st["hucre"]),
                Paragraph(_tarih(s["skt"]) if s["skt"] else "-", st["hucre"]),
                Paragraph(_sayi(s["miktar"]), st["hucre_sag"]),
                Paragraph(s["birim"], st["hucre"]),
            ]
        )
    tablo = Table(satirlar, colWidths=[11 * mm, 27 * mm, 62 * mm, 25 * mm, 22 * mm, 20 * mm, 13 * mm], repeatRows=1)
    tablo.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(LACIVERT)),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor(ZEMIN)]),
                ("LINEBELOW", (0, 0), (-1, -1), 0.4, colors.HexColor(CIZGI)),
                ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor(CIZGI)),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    icerik.append(tablo)
    icerik.append(Spacer(1, 3 * mm))
    icerik.append(
        Paragraph(f"Toplam kalem: {len(veri['satirlar'])}&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Toplam miktar: {_sayi(toplam_miktar)}", st["toplam"])
    )

    # -açıklama-
    if veri.get("aciklama"):
        icerik.append(Spacer(1, 6 * mm))
        kutu = Table([[Paragraph("Açıklama", st["etiket"])], [Paragraph(veri["aciklama"], st["hucre"])]], colWidths=[180 * mm])
        kutu.setStyle(
            TableStyle(
                [
                    ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor(CIZGI)),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        icerik.append(kutu)

    # - imza kısmı-
    hucreler = [
        [Paragraph(b, st["imza"]), Spacer(1, 15 * mm), Paragraph("Ad soyad / imza / tarih", st["etiket"])] for b in imzalar
    ]
    imza = Table([hucreler], colWidths=[60 * mm] * len(imzalar))
    imza.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.6, colors.HexColor(CIZGI)),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    icerik += [Spacer(1, 10 * mm), KeepTogether([imza])]

    doc.build(icerik, onFirstPage=sayfa, onLaterPages=sayfa)
    return tampon.getvalue()


def irsaliye_pdf(veri):
    """Sevk irsaliyesi: çıkış (depo dışı) ya da depolar arası sevkiyat hareketlerinden."""
    sevk = bool(veri.get("hedef_depo"))
    sol = [
        ("Belge no", veri["belge_no"]),
        ("Tarih / saat", _tarih_saat(veri["tarih"])),
        ("Referans belge", veri.get("referans_no")),
        ("Hazırlayan", veri["hazirlayan"]),
    ]
    sag = [
        ("Hareket türü", "Depolar arası sevkiyat" if sevk else "Depo dışı çıkış"),
        ("Gönderen depo", veri.get("kaynak_depo")),
        ("Alıcı depo" if sevk else "Alıcı", veri.get("hedef_depo") if sevk else "………………………………"),
    ]
    return _belge_pdf(veri, "SEVK İRSALİYESİ", sol, sag, ["Gönderen (depo sorumlusu)", "Taşıyıcı / teslim eden", "Teslim alan"])


def mal_kabul_pdf(veri):
    """Mal kabul fişi: depoya giriş hareketinden (satın alma mal kabulü dahil)."""
    sol = [
        ("Belge no", veri["belge_no"]),
        ("Tarih / saat", _tarih_saat(veri["tarih"])),
        ("Referans belge", veri.get("referans_no")),
        ("Hazırlayan", veri["hazirlayan"]),
    ]
    sag = [
        ("Teslim alan depo", veri.get("hedef_depo")),
        ("Tedarikçi", veri.get("tedarikci")),
        ("Sipariş no", f"#{veri['siparis_no']}" if veri.get("siparis_no") else None),
    ]
    return _belge_pdf(
        veri, "MAL KABUL FİŞİ", sol, sag, ["Teslim eden (tedarikçi / taşıyıcı)", "Teslim alan (depo sorumlusu)", "Kontrol / onay"]
    )


# Stok listesi: Excel ve CSV
def _basliklar(maliyetli):
    b = ["Stok kodu", "Barkod", "Ürün", "Kategori", "Depo", "Lokasyon", "Lot", "SKT", "Miktar", "Birim", "Kritik eşik", "Durum"]
    if maliyetli:
        b += ["Birim maliyet (₺)", "Toplam maliyet (₺)"]
    return b


def stok_listesi_xlsx(satirlar, bilgi):
    maliyetli = bilgi["maliyetli"]
    basliklar = _basliklar(maliyetli)
    son_kolon = get_column_letter(len(basliklar))

    wb = Workbook()
    ws = wb.active
    ws.title = "Stok listesi"

    ws["A1"] = f"{FIRMA_ADI} - Stok listesi"
    ws["A1"].font = Font(name="Arial", size=14, bold=True, color="0B1633")
    ws["A2"] = (
        f"Oluşturma: {_tarih_saat(datetime.now())}   |   Hazırlayan: {bilgi['hazirlayan']}   |   "
        f"Depo: {bilgi['depo']}   |   Kapsam: {bilgi['kapsam']}"
    )
    ws["A2"].font = Font(name="Arial", size=9, color="5D6A86")

    baslik_satiri = 4
    ince = Side(style="thin", color="DFE4EF")
    kenar = Border(left=ince, right=ince, top=ince, bottom=ince)
    for i, ad in enumerate(basliklar, start=1):
        h = ws.cell(row=baslik_satiri, column=i, value=ad)
        h.font = Font(name="Arial", size=10, bold=True, color="FFFFFF")
        h.fill = PatternFill("solid", fgColor="0B1633")
        h.alignment = Alignment(horizontal="center" if i > 7 else "left", vertical="center", wrap_text=True)
        h.border = kenar
    ws.row_dimensions[baslik_satiri].height = 24

    satir_no = baslik_satiri
    for s in satirlar:
        satir_no += 1
        degerler = [
            s["stok_kodu"], s["barkod"], s["urun_adi"], s["kategori"], s["depo"], s["lokasyon"], s["lot"],
            s["skt"], s["miktar"], s["birim"], s["kritik_esik"], s["durum"],
        ]
        if maliyetli:
            degerler += [s["birim_maliyet"], s["tutar"]]
        for i, v in enumerate(degerler, start=1):
            c = ws.cell(row=satir_no, column=i, value=v)
            if isinstance(v, str):
                c.data_type = "s"  # "=" ile başlayan metin formül sayılmasın
            c.font = Font(name="Arial", size=10)
            c.border = kenar
            c.alignment = Alignment(
                vertical="center",
                horizontal="right" if i in (9, 11) or (maliyetli and i >= 13) else "center" if i == 10 else "left",
            )
        ws.cell(row=satir_no, column=8).number_format = "DD.MM.YYYY"
        ws.cell(row=satir_no, column=9).number_format = "#,##0"
        ws.cell(row=satir_no, column=11).number_format = "#,##0"
        if maliyetli:
            ws.cell(row=satir_no, column=13).number_format = '#,##0.00 "₺"'
            ws.cell(row=satir_no, column=14).number_format = '#,##0.00 "₺"'
        durum = ws.cell(row=satir_no, column=12)
        durum.alignment = Alignment(horizontal="center", vertical="center")
        if s["durum"] == "Kritik":
            durum.fill = PatternFill("solid", fgColor="FDF2DC")
            durum.font = Font(name="Arial", size=10, bold=True, color="8A5A00")
        elif s["durum"] == "Tükendi":
            durum.fill = PatternFill("solid", fgColor="FDE8EA")
            durum.font = Font(name="Arial", size=10, bold=True, color="C62F3A")

    if not satirlar:
        ws.cell(row=baslik_satiri + 1, column=1, value="Seçilen kapsamda kayıt bulunamadı.").font = Font(name="Arial", italic=True, color="5D6A86")
    else:
        toplam = satir_no + 1
        ws.cell(row=toplam, column=1, value="Toplam (görünen satırlar)").font = Font(name="Arial", bold=True)
        ilk = baslik_satiri + 1
        for kolon, bicim in ((9, "#,##0"),) + (((14, '#,##0.00 "₺"'),) if maliyetli else ()):
            harf = get_column_letter(kolon)
            c = ws.cell(row=toplam, column=kolon, value=f"=SUBTOTAL(109,{harf}{ilk}:{harf}{satir_no})")
            c.number_format = bicim
            c.font = Font(name="Arial", bold=True)
            c.alignment = Alignment(horizontal="right")
        for i in range(1, len(basliklar) + 1):
            ws.cell(row=toplam, column=i).fill = PatternFill("solid", fgColor="F4F6FB")
            ws.cell(row=toplam, column=i).border = Border(top=Side(style="medium", color="0B1633"))
        ws.auto_filter.ref = f"A{baslik_satiri}:{son_kolon}{satir_no}"

    genislikler = [14, 17, 32, 16, 16, 12, 14, 12, 10, 8, 11, 12, 16, 18]
    for i, g in enumerate(genislikler[: len(basliklar)], start=1):
        ws.column_dimensions[get_column_letter(i)].width = g
    ws.freeze_panes = ws.cell(row=baslik_satiri + 1, column=1)

    ws.page_setup.orientation = "landscape"
    ws.page_setup.paperSize = ws.PAPERSIZE_A4
    ws.page_setup.fitToWidth = 1
    ws.page_setup.fitToHeight = 0
    ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
    ws.print_title_rows = f"{baslik_satiri}:{baslik_satiri}"

    tampon = io.BytesIO()
    wb.save(tampon)
    return tampon.getvalue()


def _csv_guvenli(v):
    # Excel'de formül gibi çalışabilecek başlangıçları metne çevirir
    if isinstance(v, str) and v[:1] in ("=", "+", "-", "@"):
        return "'" + v
    return v


def stok_listesi_csv(satirlar, bilgi):
    """Noktalı virgül ayraçlı, UTF-8 (BOM'lu) CSV: Türkçe Excel'de çift tıklayınca doğru açılır."""
    maliyetli = bilgi["maliyetli"]
    tampon = io.StringIO()
    yazar = csv.writer(tampon, delimiter=";", lineterminator="\r\n")
    yazar.writerow(_basliklar(maliyetli))
    for s in satirlar:
        satir = [
            s["stok_kodu"], s["barkod"], s["urun_adi"], s["kategori"], s["depo"], s["lokasyon"], s["lot"],
            _tarih(s["skt"]) if s["skt"] else "", s["miktar"], s["birim"], s["kritik_esik"], s["durum"],
        ]
        if maliyetli:
            satir += [f"{s['birim_maliyet']:.2f}".replace(".", ","), f"{s['tutar']:.2f}".replace(".", ",")]
        yazar.writerow([_csv_guvenli(v) for v in satir])
    return ("\ufeff" + tampon.getvalue()).encode("utf-8")
