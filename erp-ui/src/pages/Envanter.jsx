import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Plus, ScanLine, Search } from 'lucide-react'
import { api, asList, download } from '../api'
import { useAuth } from '../auth'
import { ROLE } from '../roles'
import { Alert, Badge } from '../components/ui'
import HareketModal from '../components/HareketModal'
import BarkodIslem from '../components/BarkodIslem'
import BelgeDugmesi from '../components/BelgeDugmesi'
import { STOK_LISTESI_ROLLERI, belgeYetkisi } from '../components/belgeYetki'
import { tarihTR } from '../components/forms'

const nf = new Intl.NumberFormat('tr-TR')

function durum(r, urunToplami) {
  if (r.miktar === 0) return { tone: 'danger', text: 'Tükendi' }
  const toplam = urunToplami ?? r.miktar
  if (toplam <= r.kritik_stok_esigi) return { tone: 'warning', text: 'Kritik' }
  return { tone: 'success', text: 'Yeterli' }
}

export default function Envanter() {
  const { user } = useAuth()
  const canMove = [ROLE.ADMIN, ROLE.DEPO].includes(user.role)

  const [rows, setRows] = useState([])
  const [depolar, setDepolar] = useState([])
  const [depoId, setDepoId] = useState('')
  const [q, setQ] = useState('')
  const [sadeceKritik, setSadeceKritik] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [modal, setModal] = useState(null)
  const [sonBelge, setSonBelge] = useState(null)
  const [belgeHata, setBelgeHata] = useState('')
  const [barkod, setBarkod] = useState(false)
  const [params, setParams] = useSearchParams()

  // "Barkod okut" düğmesii
  useEffect(() => {
    if (params.get('tara')) {
      setBarkod(true)
      setParams({}, { replace: true })
    }
  }, [params, setParams])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [e, d] = await Promise.all([api.get('/envanter/detay'), api.get('/depolar')])
      setRows(asList(e))
      setDepolar(asList(d))
    } catch (ex) {
      setError(ex.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Stok listesini Excel ya da CSV olarak indirme
  const listeIndir = async (bicim) => {
    setBelgeHata('')
    const q = new URLSearchParams({ bicim })
    if (depoId) q.set('depo_id', depoId)
    if (sadeceKritik) q.set('sadece_kritik', 'true')
    try {
      await download(`/belgeler/stok-listesi?${q.toString()}`, `stok-listesi.${bicim}`)
    } catch (e) {
      setBelgeHata(e.message)
    }
  }

  const flash = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 4000)
  }

    // Kritik durum, ürünün tüm depolardaki toplam stoğuna göre hesaplanır
  const urunToplam = useMemo(() => {
    const m = {}
    rows.forEach((r) => {
      m[r.urun_id] = (m[r.urun_id] || 0) + r.miktar
    })
    return m
  }, [rows])

  const shown = useMemo(() => {
    const t = q.trim().toLocaleLowerCase('tr-TR')
    return rows.filter((r) => {
      if (depoId && String(r.depo_id) !== depoId) return false
      if (sadeceKritik && (urunToplam[r.urun_id] ?? r.miktar) > r.kritik_stok_esigi) return false
      if (!t) return true
      return [r.urun_adi, r.stok_kodu, r.lot_numarasi, r.lokasyon_kodu].some((v) =>
        String(v ?? '').toLocaleLowerCase('tr-TR').includes(t)
      )
    })
  }, [rows, depoId, q, sadeceKritik, urunToplam])

  const toplam = shown.reduce((s, r) => s + r.miktar, 0)

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Envanter</h1>
          <p className="sub">{loading ? 'Yükleniyor…' : `${shown.length} kalem, toplam ${nf.format(toplam)} adet`}</p>
        </div>
        <div className="tools">
          <select aria-label="Depo filtresi" value={depoId} onChange={(e) => setDepoId(e.target.value)}>
            <option value="">Tüm depolar</option>
            {depolar.map((d) => (
              <option key={d.depo_id} value={d.depo_id}>
                {d.depo_adi}
              </option>
            ))}
          </select>
          <div className="search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              placeholder="Ürün, lot veya raf ara…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Envanterde ara"
            />
          </div>
          <button type="button" className="btn btn-ghost" onClick={() => setBarkod(true)}>
            <ScanLine size={16} aria-hidden="true" /> Barkod ile işlem
          </button>
          {canMove && (
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setModal({ tip: 'cikis' })}>
                Stok çıkışı
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setModal({ tip: 'transfer' })}>
                Sevkiyat
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setModal({ tip: 'giris' })}>
                <Plus size={16} aria-hidden="true" /> Stok girişi
              </button>
            </>
          )}
        </div>
      </header>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', margin: '0 0 14px' }}>
        <label className="check" style={{ margin: 0 }}>
          <input type="checkbox" checked={sadeceKritik} onChange={(e) => setSadeceKritik(e.target.checked)} />
          Yalnızca kritik ve tükenen kalemleri göster
        </label>
        {STOK_LISTESI_ROLLERI.includes(user.role) && (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="muted" style={{ fontSize: '0.88rem' }}>
              Stok listesi:
            </span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => listeIndir('xlsx')}>
              <Download size={14} aria-hidden="true" /> Excel
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => listeIndir('csv')}>
              <Download size={14} aria-hidden="true" /> CSV
            </button>
          </div>
        )}
      </div>

      <Alert kind="success">{notice}</Alert>
      <Alert>{error}</Alert>
      <Alert>{belgeHata}</Alert>
      {sonBelge && belgeYetkisi(user.role, sonBelge.tur) && (
        <div className="alert alert-success" style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>Belge hazır:</span>
          <BelgeDugmesi hareketId={sonBelge.id} hareketTuru={sonBelge.tur} onHata={setBelgeHata} />
        </div>
      )}

      <div className="panel table-wrap">
        {!loading && shown.length === 0 ? (
          <div className="empty">
            <p>{rows.length === 0 ? 'Envanterde henüz kayıt yok. İlk stok girişini yapın.' : 'Filtreyle eşleşen kalem yok.'}</p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Stok kodu</th>
                <th>Ürün</th>
                <th>Depo</th>
                <th>Lokasyon</th>
                <th>Lot</th>
                <th>SKT</th>
                <th className="num">Miktar</th>
                <th>Durum</th>
                {canMove && (
                  <th>
                    <span className="sr-only">İşlemler</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => {
                const d = durum(r, urunToplam[r.urun_id])
                return (
                  <tr key={r.envanter_id}>
                    <td data-label="Stok kodu">{r.stok_kodu}</td>
                    <td data-label="Ürün">{r.urun_adi}</td>
                    <td data-label="Depo">{r.depo_adi}</td>
                    <td data-label="Lokasyon">{r.lokasyon_kodu}</td>
                    <td data-label="Lot">{r.lot_numarasi}</td>
                    <td data-label="SKT">{r.skt_takipli === false ? '—' : tarihTR(r.son_kullanma_tarihi)}</td>
                    <td data-label="Miktar" className="num">
                      {nf.format(r.miktar)} {r.birim}
                    </td>
                    <td data-label="Durum">
                      <Badge tone={d.tone}>{d.text}</Badge>
                    </td>
                    {canMove && (
                      <td className="actions">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setModal({ tip: 'cikis', row: r })}
                          >
                            Çıkış
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setModal({ tip: 'transfer', row: r })}
                          >
                            Sevk et
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => setModal({ tip: 'sayim', row: r })}
                          >
                            Sayım
                          </button>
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

      {barkod && (
        <BarkodIslem
          canMove={canMove}
          onClose={() => setBarkod(false)}
          onAction={(a) => {
            setBarkod(false)
            setModal(a)
          }}
        />
      )}

      {modal && (
        <HareketModal
          tip={modal.tip}
          row={modal.row}
          urunId={modal.urunId}
          onClose={() => setModal(null)}
          onDone={(msg, d) => {
            const tip = modal.tip
            setModal(null)
            flash(msg)
            load()
            if (d && d.hareket_id) {
              setSonBelge({ id: d.hareket_id, tur: tip })
              setTimeout(() => setSonBelge(null), 30000)
            }
          }}
        />
      )}
    </section>
  )
}
