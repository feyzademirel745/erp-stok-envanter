import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, asList, download } from '../api'
import { useAuth } from '../auth'
import { ROLE } from '../roles'
import { Alert, Badge, Modal } from '../components/ui'
import { F } from '../components/forms'
import HareketModal from '../components/HareketModal'
import { MAL_KABUL_ROLLERI } from '../components/belgeYetki'

const nf = new Intl.NumberFormat('tr-TR')

// Veritabanındaki durum değeri -> [ekranda görünen ad, rozet rengi]
const DURUM = {
  Taslak: ['Taslak', 'neutral'],
  Onaylandi: ['Onaylandı', 'info'],
  SiparisVerildi: ['Sipariş verildi', 'warning'],
  TeslimAlindi: ['Teslim alındı', 'success'],
  Iptal: ['İptal', 'danger'],
}

export default function Siparisler() {
  const { user } = useAuth()
  const canWrite = [ROLE.ADMIN, ROLE.SATINALMA].includes(user.role)
  const canReceive = [ROLE.ADMIN, ROLE.DEPO].includes(user.role) // mal kabulü depo tarafı yapar

  const [siparisler, setSiparisler] = useState([])
  const [urunler, setUrunler] = useState([])
  const [tedarikciler, setTedarikciler] = useState([])
  const [envanter, setEnvanter] = useState([])
  const [durum, setDurum] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState(null)
  const [olusturuyor, setOlusturuyor] = useState(false)
  const [duzenle, setDuzenle] = useState(null)
  const [kabul, setKabul] = useState(null)
  const [miktar, setMiktar] = useState('')
  const [miktarErr, setMiktarErr] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    const adlar = ['/siparisler', '/urunler?arsivli=true', '/tedarikciler', '/envanter/detay']
    const sonuc = await Promise.allSettled(adlar.map((a) => api.get(a)))
    const hatalar = []
    sonuc.forEach((r, i) => {
      if (r.status === 'rejected') hatalar.push(`${adlar[i]}: ${r.reason.message}`)
    })
    const al = (i) => (sonuc[i].status === 'fulfilled' ? asList(sonuc[i].value) : [])
    setSiparisler(al(0))
    setUrunler(al(1))
    setTedarikciler(al(2))
    setEnvanter(al(3))
    setError(hatalar.join('  |  '))
    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const flash = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 6000)
  }

  const urunMap = useMemo(() => Object.fromEntries(urunler.map((u) => [u.urun_id, u])), [urunler])
  const tedMap = useMemo(() => Object.fromEntries(tedarikciler.map((t) => [t.tedarikci_id, t])), [tedarikciler])
  const stokMap = useMemo(() => {
    const m = {}
    envanter.forEach((e) => {
      m[e.urun_id] = (m[e.urun_id] || 0) + e.miktar
    })
    return m
  }, [envanter])

  const shown = useMemo(
    () =>
      [...siparisler]
        .filter((s) => !durum || s.durum === durum)
        .sort((a, b) => b.siparis_id - a.siparis_id),
    [siparisler, durum]
  )
  const taslakSayisi = siparisler.filter((s) => s.durum === 'Taslak').length

  const durumDegistir = async (s, yeni) => {
    setBusyId(s.siparis_id)
    setError('')
    try {
      await api.put(`/siparisler/${s.siparis_id}/durum?yeni_durum=${encodeURIComponent(yeni)}`)
      flash(`Sipariş #${s.siparis_id}: ${DURUM[yeni][0]}.`)
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusyId(null)
    }
  }

  // Teslim alınmış siparişin mal kabul fişini (PDF) yeni sekmede açar
  const fisAc = async (s) => {
    setError('')
    try {
      await download(`/belgeler/mal-kabul/siparis/${s.siparis_id}`, `MKF-SIP-${s.siparis_id}.pdf`, { ac: true })
    } catch (e) {
      setError(e.message)
    }
  }

  const taslakOlustur = async () => {
    setOlusturuyor(true)
    setError('')
    try {
      const d = await api.post('/siparisler/kritik-taslak-olustur')
      flash(d.mesaj)
      await load()
    } catch (e) {
      setError(e.message)
    } finally {
      setOlusturuyor(false)
    }
  }

  const miktarKaydet = async (e) => {
    e.preventDefault()
    setMiktarErr('')
    try {
      await api.put(`/siparisler/${duzenle.siparis_id}/miktar?yeni_miktar=${Number(miktar)}`)
      setDuzenle(null)
      flash('Sipariş miktarı güncellendi.')
      await load()
    } catch (ex) {
      setMiktarErr(ex.message)
    }
  }

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Satın alma siparişleri</h1>
          <p className="sub">
            {loading ? 'Yükleniyor…' : `${siparisler.length} sipariş`}
            {!loading && taslakSayisi > 0 && ` · ${taslakSayisi} taslak onay bekliyor`}
          </p>
        </div>
        <div className="tools">
          <select aria-label="Durum filtresi" value={durum} onChange={(e) => setDurum(e.target.value)}>
            <option value="">Tüm durumlar</option>
            {Object.entries(DURUM).map(([k, [ad]]) => (
              <option key={k} value={k}>
                {ad}
              </option>
            ))}
          </select>
          {canWrite && (
            <button type="button" className="btn btn-primary" onClick={taslakOlustur} disabled={olusturuyor}>
              {olusturuyor ? 'Taranıyor…' : 'Kritik ürünler için taslak oluştur'}
            </button>
          )}
        </div>
      </header>

      <p className="hint">
        Bir ürünün tüm depolardaki toplam stoku kritik eşiğe düştüğünde sistem otomatik olarak <b>Taslak</b> sipariş açar
        (ürünün tedarikçisi tanımlıysa). Önerilen miktar: hedef stok (eşiğin 2 katı) eksi mevcut stok. Aynı ürün için açık
        sipariş varken yenisi açılmaz. Sipariş verildikten sonra mal geldiğinde <b>Mal kabul</b> ile depoya girişini yapın: stok artar,
        sipariş “Teslim alındı” olur ve giriş Stok hareketleri sayfasında sipariş numarasıyla (SIP-no) görünür.
      </p>

      <Alert kind="success">{notice}</Alert>
      <Alert>{error}</Alert>

      <div className="panel table-wrap">
        {!loading && shown.length === 0 ? (
          <div className="empty">
            <p>{siparisler.length === 0 ? 'Henüz satın alma siparişi yok.' : 'Filtreyle eşleşen sipariş yok.'}</p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>No</th>
                <th>Tarih</th>
                <th>Ürün</th>
                <th>Tedarikçi</th>
                <th className="num">Mevcut / eşik</th>
                <th className="num">Sipariş miktarı</th>
                <th>Durum</th>
                {(canWrite || canReceive) && (
                  <th>
                    <span className="sr-only">İşlemler</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => {
                const u = urunMap[s.urun_id]
                const [ad, ton] = DURUM[s.durum] || [s.durum, 'neutral']
                const mesgul = busyId === s.siparis_id
                return (
                  <tr key={s.siparis_id}>
                    <td data-label="No">#{s.siparis_id}</td>
                    <td data-label="Tarih">
                      {new Date(s.olusturma_tarihi).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })}
                    </td>
                    <td data-label="Ürün">{u ? u.urun_adi : `Ürün #${s.urun_id}`}</td>
                    <td data-label="Tedarikçi">{tedMap[s.tedarikci_id]?.firma_adi ?? '—'}</td>
                    <td data-label="Mevcut / eşik" className="num">
                      {nf.format(stokMap[s.urun_id] || 0)} / {u ? nf.format(u.kritik_stok_esigi) : '—'}
                    </td>
                    <td data-label="Sipariş miktarı" className="num">
                      {nf.format(s.onerilen_miktar)} {u ? u.birim : ''}
                    </td>
                    <td data-label="Durum">
                      <Badge tone={ton}>{ad}</Badge>
                    </td>
                    {(canWrite || canReceive) && (
                      <td className="actions">
                        <div className="row-actions">
                          {canWrite && s.durum === 'Taslak' && (
                            <>
                              <button
                                type="button"
                                className="btn btn-ghost btn-sm"
                                onClick={() => {
                                  setMiktar(String(s.onerilen_miktar))
                                  setMiktarErr('')
                                  setDuzenle(s)
                                }}
                              >
                                Miktar
                              </button>
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                disabled={mesgul}
                                onClick={() => durumDegistir(s, 'Onaylandi')}
                              >
                                Onayla
                              </button>
                            </>
                          )}
                          {canWrite && s.durum === 'Onaylandi' && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={mesgul}
                              onClick={() => durumDegistir(s, 'SiparisVerildi')}
                            >
                              Sipariş verildi
                            </button>
                          )}
                          {canReceive && s.durum === 'SiparisVerildi' && (
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => setKabul(s)}>
                              Mal kabul
                            </button>
                          )}
                          {s.durum === 'TeslimAlindi' && MAL_KABUL_ROLLERI.includes(user.role) && (
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => fisAc(s)}>
                              Mal kabul fişi
                            </button>
                          )}
                          {canWrite && (s.durum === 'Taslak' || s.durum === 'Onaylandi') && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              disabled={mesgul}
                              onClick={() => durumDegistir(s, 'Iptal')}
                            >
                              İptal
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {duzenle && (
        <Modal
          title={`Sipariş #${duzenle.siparis_id} miktarı`}
          onClose={() => setDuzenle(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setDuzenle(null)}>
                Vazgeç
              </button>
              <button type="submit" form="miktar-form" className="btn btn-primary">
                Kaydet
              </button>
            </>
          }
        >
          <form id="miktar-form" onSubmit={miktarKaydet}>
            <Alert>{miktarErr}</Alert>
            <F id="siparis-miktar" label="Sipariş miktarı" required>
              <input
                id="siparis-miktar"
                type="number"
                min="1"
                step="1"
                required
                value={miktar}
                onChange={(e) => setMiktar(e.target.value)}
              />
            </F>
          </form>
        </Modal>
      )}
      {kabul && (
        <HareketModal
          tip="giris"
          siparis={kabul}
          onClose={() => setKabul(null)}
          onDone={(msg) => {
            setKabul(null)
            flash(msg)
            load()
          }}
        />
      )}
    </section>
  )
}
