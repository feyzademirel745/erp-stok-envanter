import { useEffect, useState } from 'react'
import { ScanLine } from 'lucide-react'
import { api, asList } from '../api'
import { Alert, Badge, Modal } from './ui'
import BarkodTarayici from './BarkodTarayici'
import { F, lokasyonlarDe, num, tarihTR, txt } from './forms'

const META = {
  giris: { title: 'Stok girişi', save: 'Girişi kaydet', path: '/stok-hareketleri/giris' },
  cikis: { title: 'Stok çıkışı', save: 'Çıkışı kaydet', path: '/stok-hareketleri/cikis' },
  transfer: { title: 'Sevkiyat (depolar arası)', save: 'Sevkiyatı kaydet', path: '/stok-hareketleri/transfer' },
  sayim: { title: 'Sayım düzeltme', save: 'Sayımı kaydet', path: '/stok-hareketleri/sayim' },
}

const ACIKLAMA_ORNEK = {
  giris: 'Örn. tedarikçi teslimatı, iade girişi…',
  cikis: 'Örn. müşteri siparişi, iade, fire…',
  transfer: 'Örn. şube stok tamamlama, depo düzenleme…',
}

const SAYIM_NEDENLERI = ['Sayım farkı', 'Hasar / fire', 'Kayıp', 'Kayıtsız giriş', 'Diğer']

// Tarayıcı penceresinin başlığı
const TARA_BASLIK = {
  urun: 'Ürün barkodunu okut',
  kaynak: 'Ürün barkodunu okut',
  dogrula: 'Ürünü okutarak doğrula',
  lokasyon: 'Raf / lokasyon kodunu okut',
  hedefLok: 'Hedef raf / lokasyon kodunu okut',
}

const EMPTY = {
  urun_id: '',
  depo_id: '',
  lokasyon_id: '',
  lot_id: '',
  lot_numarasi: '',
  uretim_tarihi: '',
  son_kullanma_tarihi: '',
  miktar: '',
  birim_maliyet: '',
  belge: '',
  hedef_depo_id: '',
  hedef_lokasyon_id: '',
  sayilan: '',
  neden: '',
  aciklama: '',
}

const kucuk = (s) => String(s ?? '').toLocaleLowerCase('tr-TR')
const kodEslesir = (u, kod) => kucuk(u.barkod) === kucuk(kod) || kucuk(u.stok_kodu) === kucuk(kod)

// FIFO
function oncelikSirala(satirlar) {
  return [...satirlar].sort((a, b) => a.lot_id - b.lot_id || a.envanter_id - b.envanter_id)
}

const tarih10 = (s) => (s ? String(s).slice(0, 10) : null)

// Seçilen kalem için uyarılar
function lotUyarilari(secili, kalemler) {
  if (!secili) return []
  const dolu = kalemler.filter((k) => k.miktar > 0 && k.envanter_id !== secili.envanter_id)
  const uyari = []
  const eski = dolu.find((k) => k.lot_id < secili.lot_id)
  if (eski) {
    uyari.push(
      `Daha eski bir lot var: lot ${eski.lot_numarasi} (${eski.miktar} ${eski.birim}, ${eski.depo_adi}). FIFO'ya göre önce o lottan çıkış yapılması önerilir.`
    )
  }
  const yakin = dolu
    .filter(
      (k) =>
        tarih10(k.son_kullanma_tarihi) &&
        (!tarih10(secili.son_kullanma_tarihi) || tarih10(k.son_kullanma_tarihi) < tarih10(secili.son_kullanma_tarihi))
    )
    .sort((a, b) => (tarih10(a.son_kullanma_tarihi) < tarih10(b.son_kullanma_tarihi) ? -1 : 1))[0]
  if (yakin) {
    uyari.push(
      `Lot ${yakin.lot_numarasi} (${yakin.depo_adi}) için son kullanma tarihi daha yakın: ${tarihTR(yakin.son_kullanma_tarihi)}.`
    )
  }
  return uyari
}

function Ozet({ row }) {
  return (
    <dl className="summary">
      <div>
        <dt>Ürün</dt>
        <dd>{row.urun_adi}</dd>
      </div>
      <div>
        <dt>Depo / lokasyon</dt>
        <dd>
          {row.depo_adi} / {row.lokasyon_kodu}
        </dd>
      </div>
      <div>
        <dt>Lot</dt>
        <dd>{row.lot_numarasi}</dd>
      </div>
      <div>
        <dt>Mevcut stok</dt>
        <dd>
          {row.miktar} {row.birim}
        </dd>
      </div>
    </dl>
  )
}

// tip: 'giris'/'cikis'/'transfer'/'sayim'.

export default function HareketModal({ tip, row, urunId, siparis, onClose, onDone }) {
  const meta = siparis
    ? {
        title: `Mal kabul (Sipariş #${siparis.siparis_id})`,
        save: 'Mal kabulü kaydet',
        path: `/siparisler/${siparis.siparis_id}/mal-kabul`,
      }
    : META[tip]
  const kaynakli = tip !== 'giris'

  const [f, setF] = useState(() => ({
    ...EMPTY,
    urun_id: siparis ? String(siparis.urun_id) : urunId ? String(urunId) : '',
    miktar: siparis ? String(siparis.onerilen_miktar) : '',
    belge: siparis ? `SIP-${siparis.siparis_id}` : '',
  }))
  const [look, setLook] = useState({ urunler: [], depolar: [], lokasyonlar: [], envanter: [] })
  const [lotlar, setLotlar] = useState([])
  const [satir, setSatir] = useState(row || null)
  const [kalemler, setKalemler] = useState([]) 
  const [cikisModu, setCikisModu] = useState('fifo') 
  const [fifoDepo, setFifoDepo] = useState('')
  const [dogru, setDogru] = useState(null) 
  const [tara, setTara] = useState(null)
  const [taraMesaj, setTaraMesaj] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))

  useEffect(() => {
    const depoGerek = tip === 'giris' || tip === 'transfer'
    Promise.all([
      api.get('/urunler'),
      depoGerek ? api.get('/depolar') : Promise.resolve([]),
      depoGerek ? api.get('/lokasyonlar') : Promise.resolve([]),
      depoGerek ? api.get('/envanter/detay') : Promise.resolve([]),
    ])
      .then(([u, d, l, e]) =>
        setLook({ urunler: asList(u), depolar: asList(d), lokasyonlar: asList(l), envanter: asList(e) })
      )
      .catch((e) => setErr(e.message))
  }, [tip])

  useEffect(() => {
    if (tip !== 'giris' || !f.urun_id) {
      setLotlar([])
      return
    }
    api
      .get(`/urunler/${f.urun_id}/lotlar`)
      .then((l) => setLotlar(asList(l)))
      .catch((e) => setErr(e.message))
  }, [tip, f.urun_id])

  useEffect(() => {
    if (!row || !kaynakli) return
    api
      .get(`/envanter/detay?urun_id=${row.urun_id}`)
      .then((l) => setKalemler(oncelikSirala(asList(l))))
      .catch(() => {})
  }, [row, kaynakli])

  // Çıkış / sevkiyat / sayım için fıfo mantığı
  const urunSec = async (id) => {
    setF((s) => ({ ...s, urun_id: id }))
    setSatir(null)
    setKalemler([])
    setFifoDepo('')
    setErr('')
    if (!id) return
    try {
      const env = oncelikSirala(asList(await api.get(`/envanter/detay?urun_id=${id}`)))
      const uygun = tip === 'sayim' ? env : env.filter((k) => k.miktar > 0)
      if (uygun.length === 0) {
        setErr(env.length === 0 ? 'Bu ürün hiçbir depoda yok.' : 'Bu ürünün stokta bulunan kalemi yok.')
        return
      }
      setKalemler(uygun)
      setSatir(uygun[0])
    } catch (e) {
      setErr(e.message)
    }
  }

  // FIFO ile çıkış
  useEffect(() => {
    if (tip === 'cikis' && !row && urunId) urunSec(String(urunId))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const bitir = () => {
    setTara(null)
    setTaraMesaj('')
  }

  // Okunan kodu, tarayıcının açılış amacına göre işler
  const taraSonuc = (kod) => {
    if (tara === 'urun' || tara === 'kaynak') {
      const u = look.urunler.find((x) => kodEslesir(x, kod))
      if (!u) {
        setTaraMesaj(`“${kod}” koduna kayıtlı ürün bulunamadı.`)
        return
      }
      bitir()
      if (tara === 'urun') setF((s) => ({ ...s, urun_id: String(u.urun_id), lot_id: '' }))
      else urunSec(String(u.urun_id))
    } else if (tara === 'dogrula') {
      const u = look.urunler.find((x) => x.urun_id === satir.urun_id)
      if (u && kodEslesir(u, kod)) {
        setDogru(true)
        bitir()
      } else {
        setDogru(false)
        setTaraMesaj(`Okutulan kod (${kod}) bu kalemin ürünüyle (${satir.urun_adi}) eşleşmiyor. Doğru ürün mü?`)
      }
    } else if (tara === 'lokasyon' || tara === 'hedefLok') {
      const hedef = tara === 'hedefLok'
      const depoId = hedef ? f.hedef_depo_id : f.depo_id
      let aday = look.lokasyonlar.filter((l) => kucuk(l.lokasyon_kodu) === kucuk(kod))
      if (depoId) aday = aday.filter((l) => String(l.depo_id) === String(depoId))
      if (aday.length === 0) {
        setTaraMesaj(`“${kod}” lokasyonu ${depoId ? 'seçili depoda ' : ''}bulunamadı.`)
        return
      }
      if (aday.length > 1) {
        setTaraMesaj('Bu lokasyon kodu birden fazla depoda var. Önce depoyu seçin, sonra okutun.')
        return
      }
      const l = aday[0]
      bitir()
      setF((s) =>
        hedef
          ? { ...s, hedef_depo_id: String(l.depo_id), hedef_lokasyon_id: String(l.lokasyon_id) }
          : { ...s, depo_id: String(l.depo_id), lokasyon_id: String(l.lokasyon_id) }
      )
    }
  }

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    let body
    if (fifoAktif) {
      body = {
        urun_id: Number(f.urun_id),
        depo_id: Number(seciliDepo),
        miktar: Number(f.miktar),
        referans_belge_no: txt(f.belge),
        aciklama: txt(f.aciklama),
      }
    } else if (tip === 'giris') {
      const yeniLot = f.lot_id === 'yeni'
      body = {
        urun_id: Number(f.urun_id),
        depo_id: Number(f.depo_id),
        lokasyon_id: Number(f.lokasyon_id),
        lot_id: yeniLot ? null : Number(f.lot_id),
        lot_numarasi: yeniLot ? txt(f.lot_numarasi) : null,
        uretim_tarihi: yeniLot && sktTakipli ? f.uretim_tarihi || null : null,
        son_kullanma_tarihi: yeniLot && sktTakipli ? f.son_kullanma_tarihi || null : null,
        miktar: Number(f.miktar),
        birim_maliyet: Number(f.birim_maliyet),
        referans_belge_no: txt(f.belge),
        aciklama: txt(f.aciklama),
      }
    } else if (tip === 'cikis') {
      body = {
        envanter_id: satir.envanter_id,
        miktar: Number(f.miktar),
        referans_belge_no: txt(f.belge),
        aciklama: txt(f.aciklama),
      }
    } else if (tip === 'transfer') {
      body = {
        envanter_id: satir.envanter_id,
        hedef_depo_id: Number(f.hedef_depo_id),
        hedef_lokasyon_id: Number(f.hedef_lokasyon_id),
        miktar: Number(f.miktar),
        referans_belge_no: txt(f.belge),
        aciklama: txt(f.aciklama),
      }
    } else {
      body = {
        envanter_id: satir.envanter_id,
        sayilan_miktar: num(f.sayilan),
        neden: f.neden,
        aciklama: txt(f.aciklama),
        referans_belge_no: txt(f.belge),
      }
    }
    try {
      const d = await api.post(fifoAktif ? '/stok-hareketleri/cikis-fifo' : meta.path, body)
      onDone((d && d.mesaj) || 'Kaydedildi.', d)
    } catch (ex) {
      setErr(ex.message)
      setBusy(false)
    }
  }

  const sayimFarki = tip === 'sayim' && satir && f.sayilan !== '' ? Number(f.sayilan) - satir.miktar : null
  const girisLokasyonlar = lokasyonlarDe(look.lokasyonlar, f.depo_id)
  const hedefLokasyonlar = lokasyonlarDe(look.lokasyonlar, f.hedef_depo_id)
  const miktarLabel = tip === 'giris' ? (siparis ? 'Teslim alınan miktar' : 'Giriş miktarı') : tip === 'cikis' ? 'Çıkış miktarı' : 'Sevk miktarı'
  const belgeLabel = tip === 'cikis' ? 'Sevkiyat / irsaliye no' : 'Belge no'
  const formHazir = tip === 'giris' || Boolean(satir)
  const uyarilar = tip === 'cikis' || tip === 'transfer' ? lotUyarilari(satir, kalemler) : []

  //  SKT takibi
  const secUrun = look.urunler.find((u) => String(u.urun_id) === String(f.urun_id))
  const sktTakipli = Boolean(secUrun && secUrun.skt_takipli)
  const bugun = new Date().toLocaleDateString('sv-SE')
  const sktMin = f.uretim_tarihi && f.uretim_tarihi > bugun ? f.uretim_tarihi : bugun

  // Depo kapasite sınırı
  const depoBilgi = (id) => {
    const d = look.depolar.find((x) => String(x.depo_id) === String(id))
    if (!d || !d.kapasite) return null
    const stok = look.envanter.filter((e) => String(e.depo_id) === String(id)).reduce((s, e) => s + e.miktar, 0)
    return { ad: d.depo_adi, kapasite: d.kapasite, stok, bos: Math.max(d.kapasite - stok, 0) }
  }
  const girisDepo = tip === 'giris' ? depoBilgi(f.depo_id) : null
  const hedefDepo =
    tip === 'transfer' && satir && String(satir.depo_id) !== String(f.hedef_depo_id) ? depoBilgi(f.hedef_depo_id) : null
  const kapDepo = girisDepo || hedefDepo
  const kapasiteAsimi = Boolean(kapDepo) && Number(f.miktar) > kapDepo.bos
  const kapasiteYazisi = (b) => (b ? `Kapasite: ${b.stok} / ${b.kapasite} adet, boş: ${b.bos}` : undefined)

  //Otomatik FIFO çıkış 
  const fifoAktif = tip === 'cikis' && !row && kalemler.length > 0 && cikisModu === 'fifo'
  const fifoDepolar = []
  kalemler.forEach((k) => {
    if (!fifoDepolar.find((d) => d.depo_id === k.depo_id)) fifoDepolar.push({ depo_id: k.depo_id, depo_adi: k.depo_adi })
  })
  const seciliDepo =
    fifoDepo && fifoDepolar.find((d) => String(d.depo_id) === String(fifoDepo))
      ? fifoDepo
      : fifoDepolar[0]
        ? String(fifoDepolar[0].depo_id)
        : ''
  const depoKalemleri = kalemler.filter((k) => String(k.depo_id) === String(seciliDepo) && k.miktar > 0)
  const depoToplam = depoKalemleri.reduce((s, k) => s + k.miktar, 0)
  const plan = []
  if (fifoAktif) {
    let kalan = Number(f.miktar) || 0
    for (const k of depoKalemleri) {
      if (kalan <= 0) break
      const al = Math.min(kalan, k.miktar)
      plan.push({ lot: k.lot_numarasi, raf: k.lokasyon_kodu, miktar: al })
      kalan -= al
    }
  }

  return (
    <Modal
      title={meta.title}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" form="hareket-form" className="btn btn-primary" disabled={busy || !formHazir || kapasiteAsimi}>
            {busy ? 'Kaydediliyor…' : meta.save}
          </button>
        </>
      }
    >
      <form id="hareket-form" onSubmit={submit}>
        <Alert>{err}</Alert>

        {kaynakli && satir && !fifoAktif && <Ozet row={satir} />}

        {fifoAktif && (
          <dl className="summary">
            <div>
              <dt>Ürün</dt>
              <dd>{kalemler[0].urun_adi}</dd>
            </div>
            <div>
              <dt>Depo</dt>
              <dd>{(fifoDepolar.find((d) => String(d.depo_id) === String(seciliDepo)) || {}).depo_adi}</dd>
            </div>
            <div>
              <dt>Depodaki stok</dt>
              <dd>
                {depoToplam} {kalemler[0].birim}
              </dd>
            </div>
            <div>
              <dt>Lot sayısı</dt>
              <dd>{depoKalemleri.length}</dd>
            </div>
          </dl>
        )}

        {uyarilar.map((u) => (
          <p
            key={u}
            className="hint"
            role="status"
            style={{ color: '#8a5a00', background: '#fdf2dc', padding: '8px 12px', borderRadius: 8 }}
          >
            {u}
          </p>
        ))}

        {row && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', margin: '-6px 0 14px' }}>
            {dogru === true ? (
              <Badge tone="success">Ürün barkodu doğrulandı</Badge>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setDogru(null)
                  setTara('dogrula')
                }}
              >
                <ScanLine size={14} aria-hidden="true" /> Ürünü okutarak doğrula
              </button>
            )}
            {dogru === false && <Badge tone="danger">Eşleşmedi</Badge>}
          </div>
        )}

        {siparis && (
          <p className="hint">
            Siparişteki miktar: {siparis.onerilen_miktar}. Fiilen teslim alınan miktarı, lot, SKT ve gerçek birim maliyeti
            girin. Kayıt, siparişi “Teslim alındı” yapar ve stok hareketlerine sipariş numarasıyla işlenir.
          </p>
        )}
        {tip === 'cikis' && (
          <p className="hint">Çıkış, malın depo dışına çıkmasıdır. Başka bir depoya göndermek için “Sevkiyat” kullanın.</p>
        )}
        {tip === 'transfer' && (
          <p className="hint">Mal kaynak depodan düşer, hedef depoda hemen stok olarak görünür.</p>
        )}
        {tip === 'sayim' && (
          <p className="hint">
            Sayım düzeltmesi, fiziksel sayımla sistem arasındaki farkı kapatır. Neden ve “sistem → sayılan” bilgisi hareket
            geçmişine kaydedilir. Mal başka bir depodan geldiyse Sevkiyat kullanın.
          </p>
        )}
        {kaynakli && !row && !satir && (
          <p className="hint">Önce ürünün barkodunu okutun ya da listeden ürünü seçin; depo, raf ve lot otomatik gelir.</p>
        )}

        <div className="form-grid">
          {/* ---------- Çıkış / sevkiyat / sayım: satır seçilmeden açıldıysa ürünü okut ---------- */}
          {kaynakli && !row && (
            <>
              <F id="kurun" label="Ürün" required wide>
                <div className="input-row">
                  <select id="kurun" required value={f.urun_id} onChange={(e) => urunSec(e.target.value)}>
                    <option value="">Seçin…</option>
                    {look.urunler.map((u) => (
                      <option key={u.urun_id} value={u.urun_id}>
                        {u.stok_kodu} - {u.urun_adi}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="btn btn-ghost" onClick={() => setTara('kaynak')}>
                    <ScanLine size={16} aria-hidden="true" /> Barkod okut
                  </button>
                </div>
              </F>
              {tip === 'cikis' && kalemler.length > 0 && (
                <F id="cmod" label="Lot seçimi" wide>
                  <select id="cmod" value={cikisModu} onChange={(e) => setCikisModu(e.target.value)}>
                    <option value="fifo">Otomatik: en eski lottan başlayarak (FIFO, önerilen)</option>
                    <option value="elle">Elle lot seç</option>
                  </select>
                </F>
              )}
              {fifoAktif && fifoDepolar.length > 1 && (
                <F id="fdepo" label="Depo" required wide>
                  <select id="fdepo" required value={seciliDepo} onChange={(e) => setFifoDepo(e.target.value)}>
                    {fifoDepolar.map((d) => (
                      <option key={d.depo_id} value={d.depo_id}>
                        {d.depo_adi}
                      </option>
                    ))}
                  </select>
                </F>
              )}
              {kalemler.length > 1 && !fifoAktif && (
                <F id="kalem" label="Depo / raf / lot" required wide help="İlk giren lot (FIFO) en üstte ve önerilen olarak gelir.">
                  <select
                    id="kalem"
                    required
                    value={satir ? String(satir.envanter_id) : ''}
                    onChange={(e) =>
                      setSatir(kalemler.find((k) => String(k.envanter_id) === e.target.value) || null)
                    }
                  >
                    {kalemler.map((k, i) => (
                      <option key={k.envanter_id} value={k.envanter_id}>
                        {k.depo_adi} / {k.lokasyon_kodu} / lot {k.lot_numarasi} ({k.miktar} {k.birim}
                        {k.son_kullanma_tarihi ? `, SKT ${tarihTR(k.son_kullanma_tarihi)}` : ''})
                        {i === 0 ? ' - önerilen' : ''}
                      </option>
                    ))}
                  </select>
                </F>
              )}
            </>
          )}

          {/* - Giriş -*/}
          {tip === 'giris' && (
            <>
              <F id="urun" label="Ürün" required wide>
                <div className="input-row">
                  <select
                    id="urun"
                    required
                    disabled={Boolean(siparis)}
                    value={f.urun_id}
                    onChange={(e) => setF((s) => ({ ...s, urun_id: e.target.value, lot_id: '' }))}
                  >
                    <option value="">Seçin…</option>
                    {look.urunler.map((u) => (
                      <option key={u.urun_id} value={u.urun_id}>
                        {u.stok_kodu} - {u.urun_adi}
                      </option>
                    ))}
                  </select>
                  {!siparis && (
                    <button type="button" className="btn btn-ghost" onClick={() => setTara('urun')}>
                      <ScanLine size={16} aria-hidden="true" /> Barkod okut
                    </button>
                  )}
                </div>
              </F>
              <F id="depo" label="Depo" required help={kapasiteYazisi(girisDepo)}>
                <select
                  id="depo"
                  required
                  value={f.depo_id}
                  onChange={(e) => setF((s) => ({ ...s, depo_id: e.target.value, lokasyon_id: '' }))}
                >
                  <option value="">Seçin…</option>
                  {look.depolar.map((d) => (
                    <option key={d.depo_id} value={d.depo_id}>
                      {d.depo_adi}
                    </option>
                  ))}
                </select>
              </F>
              <F
                id="lok"
                label="Raf lokasyonu"
                required
                help={
                  f.depo_id && girisLokasyonlar.length === 0
                    ? 'Bu depoda lokasyon yok. Önce Lokasyonlar sayfasından ekleyin.'
                    : undefined
                }
              >
                <div className="input-row">
                  <select id="lok" required disabled={!f.depo_id} value={f.lokasyon_id} onChange={set('lokasyon_id')}>
                    <option value="">Seçin…</option>
                    {girisLokasyonlar.map((l) => (
                      <option key={l.lokasyon_id} value={l.lokasyon_id}>
                        {l.lokasyon_kodu}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setTara('lokasyon')}
                    aria-label="Raf barkodunu okut"
                    title="Raf / lokasyon barkodunu okut"
                  >
                    <ScanLine size={16} aria-hidden="true" />
                  </button>
                </div>
              </F>
              <F id="lot" label="Lot" required wide>
                <select id="lot" required disabled={!f.urun_id} value={f.lot_id} onChange={set('lot_id')}>
                  <option value="">Seçin…</option>
                  {lotlar.map((l) => (
                    <option key={l.lot_id} value={l.lot_id}>
                      {l.lot_numarasi}
                      {l.son_kullanma_tarihi ? ` (SKT ${tarihTR(l.son_kullanma_tarihi)})` : ''}
                    </option>
                  ))}
                  <option value="yeni">+ Yeni lot oluştur</option>
                </select>
              </F>
              {f.lot_id === 'yeni' && (
                <>
                  <F id="lotno" label="Yeni lot numarası" required wide>
                    <input id="lotno" required value={f.lot_numarasi} onChange={set('lot_numarasi')} />
                  </F>
                  {sktTakipli && (
                    <>
                      <F id="uret" label="Üretim tarihi" required>
                        <input id="uret" type="date" required value={f.uretim_tarihi} onChange={set('uretim_tarihi')} />
                      </F>
                      <F id="skt" label="Son kullanma tarihi" required>
                        <input
                          id="skt"
                          type="date"
                          required
                          min={sktMin}
                          value={f.son_kullanma_tarihi}
                          onChange={set('son_kullanma_tarihi')}
                        />
                      </F>
                    </>
                  )}
                </>
              )}
              <F id="miktar" label={miktarLabel} required>
                <input id="miktar" type="number" min="1" step="1" required value={f.miktar} onChange={set('miktar')} />
              </F>
              <F id="maliyet" label="Birim maliyet (₺)" required>
                <input
                  id="maliyet"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={f.birim_maliyet}
                  onChange={set('birim_maliyet')}
                />
              </F>
            </>
          )}

          {/*Sevkiyat: hedef depo ve raf */}
          {tip === 'transfer' && satir && (
            <>
              <F id="hdepo" label="Hedef depo" required help={kapasiteYazisi(hedefDepo)}>
                <select
                  id="hdepo"
                  required
                  value={f.hedef_depo_id}
                  onChange={(e) => setF((s) => ({ ...s, hedef_depo_id: e.target.value, hedef_lokasyon_id: '' }))}
                >
                  <option value="">Seçin…</option>
                  {look.depolar.map((d) => (
                    <option key={d.depo_id} value={d.depo_id}>
                      {d.depo_adi}
                    </option>
                  ))}
                </select>
              </F>
              <F
                id="hlok"
                label="Hedef lokasyon"
                required
                help={
                  f.hedef_depo_id && hedefLokasyonlar.length === 0
                    ? 'Bu depoda lokasyon yok. Önce Lokasyonlar sayfasından ekleyin.'
                    : undefined
                }
              >
                <div className="input-row">
                  <select
                    id="hlok"
                    required
                    disabled={!f.hedef_depo_id}
                    value={f.hedef_lokasyon_id}
                    onChange={set('hedef_lokasyon_id')}
                  >
                    <option value="">Seçin…</option>
                    {hedefLokasyonlar.map((l) => (
                      <option key={l.lokasyon_id} value={l.lokasyon_id}>
                        {l.lokasyon_kodu}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setTara('hedefLok')}
                    aria-label="Hedef raf barkodunu okut"
                    title="Hedef raf / lokasyon barkodunu okut"
                  >
                    <ScanLine size={16} aria-hidden="true" />
                  </button>
                </div>
              </F>
            </>
          )}

          {(tip === 'cikis' || tip === 'transfer') && satir && (
            <F
              id="miktar"
              label={miktarLabel}
              required
              help={fifoAktif ? `Depoda en fazla ${depoToplam} ${satir.birim}` : `En fazla ${satir.miktar} ${satir.birim}`}
            >
              <input
                id="miktar"
                type="number"
                min="1"
                max={fifoAktif ? depoToplam : satir.miktar}
                step="1"
                required
                value={f.miktar}
                onChange={set('miktar')}
              />
            </F>
          )}

          {fifoAktif && plan.length > 0 && (
            <p className="hint" style={{ gridColumn: '1 / -1', margin: 0 }}>
              FIFO dağılımı: {plan.map((p) => `lot ${p.lot} (${p.raf}): ${p.miktar}`).join(' → ')}
            </p>
          )}

          {tip === 'sayim' && satir && (
            <>
              <F
                id="sayilan"
                label="Fiziksel olarak sayılan miktar"
                required
                help={
                  sayimFarki === null
                    ? 'Sistemdeki miktar bu değere eşitlenir.'
                    : sayimFarki === 0
                      ? 'Sistemdeki miktarla aynı, düzeltme yapılmaz.'
                      : `Sistemde ${satir.miktar}, sayılan ${f.sayilan} (fark ${sayimFarki > 0 ? '+' : ''}${sayimFarki})`
                }
              >
                <input id="sayilan" type="number" min="0" step="1" required value={f.sayilan} onChange={set('sayilan')} />
              </F>
              <F id="neden" label="Fark nedeni" required>
                <select id="neden" required value={f.neden} onChange={set('neden')}>
                  <option value="">Seçin…</option>
                  {SAYIM_NEDENLERI.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </F>
              <F id="aciklama" label="Açıklama" required={f.neden === 'Diğer'} wide>
                <input id="aciklama" required={f.neden === 'Diğer'} value={f.aciklama} onChange={set('aciklama')} />
              </F>
            </>
          )}

          {kapasiteAsimi && (
            <p
              className="hint"
              role="alert"
              style={{ gridColumn: '1 / -1', margin: 0, color: '#8f1d27', background: '#fde8ea', padding: '8px 12px', borderRadius: 8 }}
            >
              Bu miktar {kapDepo.ad} deposunun kapasitesini aşıyor. Boş kapasite: {kapDepo.bos} adet.
            </p>
          )}

          {formHazir && (
            <F id="belge" label={belgeLabel} wide={tip === 'giris'}>
              <input id="belge" value={f.belge} onChange={set('belge')} />
            </F>
          )}

          {formHazir && tip !== 'sayim' && (
            <F id="aciklama" label="Açıklama (isteğe bağlı)" wide>
              <textarea
                id="aciklama"
                rows={2}
                maxLength={200}
                placeholder={ACIKLAMA_ORNEK[tip]}
                value={f.aciklama}
                onChange={set('aciklama')}
              />
            </F>
          )}
        </div>
      </form>

      {tara && <BarkodTarayici title={TARA_BASLIK[tara]} mesaj={taraMesaj} onDetected={taraSonuc} onClose={bitir} />}
    </Modal>
  )
}
