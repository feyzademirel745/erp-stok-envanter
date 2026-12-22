import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, Search } from 'lucide-react'
import { api, asList } from '../api'
import { useAuth } from '../auth'
import { ROLE } from '../roles'
import { Alert, Badge } from '../components/ui'
import HareketModal from '../components/HareketModal'
import BelgeDugmesi from '../components/BelgeDugmesi'

const nf = new Intl.NumberFormat('tr-TR')
const money = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY' })

const TUR = {
  giris: ['Giriş', 'success'],
  cikis: ['Çıkış', 'warning'],
  transfer: ['Sevkiyat', 'info'],
  sayim: ['Sayım', 'neutral'],
}

// Depo adı boşsa hareketin türüne göre anlamlı bir açıklama gösterir
function yerYoksa(h, yon) {
  if (h.hareket_turu === 'giris' && yon === 'nereden') return 'Dış kaynak'
  if (h.hareket_turu === 'cikis' && yon === 'nereye') return 'Depo dışı'
  if (h.hareket_turu === 'sayim') return 'Depo içi düzeltme'
  return '—'
}

export default function StokHareketleri() {
  const { user } = useAuth()
  const canMove = [ROLE.ADMIN, ROLE.DEPO].includes(user.role)

  const [rows, setRows] = useState([])
  const [tur, setTur] = useState('')
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [giris, setGiris] = useState(false)
  const [belgeHata, setBelgeHata] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setRows(asList(await api.get('/stok-hareketleri?limit=300')))
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const flash = (msg) => {
    setNotice(msg)
    setTimeout(() => setNotice(''), 4000)
  }

  const shown = useMemo(() => {
    const t = q.trim().toLocaleLowerCase('tr-TR')
    return rows.filter((h) => {
      if (tur && h.hareket_turu !== tur) return false
      if (!t) return true
      return [h.urun_adi, h.stok_kodu, h.lot_numarasi, h.referans_belge_no, h.aciklama, h.kullanici].some((v) =>
        String(v ?? '').toLocaleLowerCase('tr-TR').includes(t)
      )
    })
  }, [rows, tur, q])

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Stok hareketleri</h1>
          <p className="sub">{loading ? 'Yükleniyor…' : `Son ${rows.length} hareket`}</p>
        </div>
        <div className="tools">
          <select aria-label="Hareket türü" value={tur} onChange={(e) => setTur(e.target.value)}>
            <option value="">Tüm türler</option>
            {Object.entries(TUR).map(([k, [label]]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <div className="search">
            <Search size={16} aria-hidden="true" />
            <input
              type="search"
              placeholder="Ürün, belge no, kullanıcı…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Hareketlerde ara"
            />
          </div>
          {canMove && (
            <button type="button" className="btn btn-primary" onClick={() => setGiris(true)}>
              <Plus size={16} aria-hidden="true" /> Stok girişi
            </button>
          )}
        </div>
      </header>

      <Alert kind="success">{notice}</Alert>
      <Alert>{error}</Alert>
      <Alert>{belgeHata}</Alert>

      <div className="panel table-wrap">
        {!loading && shown.length === 0 ? (
          <div className="empty">
            <p>{rows.length === 0 ? 'Henüz stok hareketi yok.' : 'Filtreyle eşleşen hareket yok.'}</p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Tarih</th>
                <th>Tür</th>
                <th>Ürün</th>
                <th>Lot</th>
                <th>Nereden</th>
                <th>Nereye</th>
                <th className="num">Miktar</th>
                <th className="num">Birim maliyet</th>
                <th>Belge / irsaliye no</th>
                <th>Açıklama</th>
                <th>İşlemi yapan</th>
                <th>
                  <span className="sr-only">Belge</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((h) => {
                const [label, tone] =
                  h.hareket_turu === 'sayim'
                    ? h.hedef_depo
                      ? ['Sayım fazlası', 'success']
                      : ['Sayım eksiği', 'warning']
                    : TUR[h.hareket_turu] || [h.hareket_turu, 'neutral']
                return (
                  <tr key={h.hareket_id}>
                    <td data-label="Tarih">
                      {new Date(h.islem_tarihi).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'medium' })}
                    </td>
                    <td data-label="Tür">
                      <Badge tone={tone}>{label}</Badge>
                    </td>
                    <td data-label="Ürün">{h.urun_adi}</td>
                    <td data-label="Lot">{h.lot_numarasi ?? '—'}</td>
                    <td data-label="Nereden">
                      {h.kaynak_depo ? (
                        <span>
                          {h.kaynak_depo} <b className="neg">−{nf.format(h.miktar)}</b>
                        </span>
                      ) : (
                        <span className="muted">{yerYoksa(h, 'nereden')}</span>
                      )}
                    </td>
                    <td data-label="Nereye">
                      {h.hedef_depo ? (
                        <span>
                          {h.hedef_depo} <b className="pos">+{nf.format(h.miktar)}</b>
                        </span>
                      ) : (
                        <span className="muted">{yerYoksa(h, 'nereye')}</span>
                      )}
                    </td>
                    <td data-label="Miktar" className="num">
                      {nf.format(h.miktar)}
                    </td>
                    <td data-label="Birim maliyet" className="num">
                      {money.format(h.birim_maliyet)}
                    </td>
                    <td data-label="Belge no">{h.referans_belge_no ?? '—'}</td>
                    <td data-label="Açıklama">{h.aciklama ?? '—'}</td>
                    <td data-label="İşlemi yapan">{h.kullanici}</td>
                    <td className="actions">
                      <BelgeDugmesi hareketId={h.hareket_id} hareketTuru={h.hareket_turu} onHata={setBelgeHata} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {giris && (
        <HareketModal
          tip="giris"
          onClose={() => setGiris(false)}
          onDone={(msg) => {
            setGiris(false)
            flash(msg)
            load()
          }}
        />
      )}
    </section>
  )
}
