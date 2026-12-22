import { useState } from 'react'
import { Plus } from 'lucide-react'
import { api, asList } from '../api'
import { Badge, Modal } from './ui'
import BarkodTarayici from './BarkodTarayici'
import { tarihTR } from './forms'
import { kalanGun } from './stokHesap'

const nf = new Intl.NumberFormat('tr-TR')

function oncelikSirala(satirlar) {
  return [...satirlar].sort((a, b) => a.lot_id - b.lot_id || a.envanter_id - b.envanter_id)
}

const kucuk = (s) => String(s ?? '').toLocaleLowerCase('tr-TR')

// Barkod okut 
export default function BarkodIslem({ canMove, onClose, onAction }) {
  const [urun, setUrun] = useState(null)
  const [satirlar, setSatirlar] = useState([])
  const [mesaj, setMesaj] = useState('')
  const [busy, setBusy] = useState(false)

  const bul = async (kod) => {
    if (busy) return
    setBusy(true)
    setMesaj('')
    try {
      const urunler = asList(await api.get('/urunler'))
      const k = kucuk(kod)
      const u = urunler.find((x) => kucuk(x.barkod) === k || kucuk(x.stok_kodu) === k)
      if (!u) {
        setMesaj(`“${kod}” koduna kayıtlı ürün bulunamadı.`)
        return
      }
      const env = asList(await api.get(`/envanter/detay?urun_id=${u.urun_id}`))
      setUrun(u)
      setSatirlar(oncelikSirala(env))
    } catch (e) {
      setMesaj(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (!urun) {
    return <BarkodTarayici title="Barkod ile işlem" onDetected={bul} onClose={onClose} mesaj={mesaj} />
  }

  const toplam = satirlar.reduce((s, r) => s + r.miktar, 0)
  const oneri = satirlar.find((r) => r.miktar > 0)
  // SKT'si en yakın (FEFO) lot: FIFO önerisinden farklıysa ayrıca uyarılır
  const sktYakin = satirlar
    .filter((r) => r.miktar > 0 && r.son_kullanma_tarihi)
    .sort((a, b) => (String(a.son_kullanma_tarihi).slice(0, 10) < String(b.son_kullanma_tarihi).slice(0, 10) ? -1 : 1))[0]

  return (
    <Modal
      title="Barkod ile işlem"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => {
              setUrun(null)
              setSatirlar([])
              setMesaj('')
            }}
          >
            Yeni barkod okut
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Kapat
          </button>
        </>
      }
    >
      <dl className="summary">
        <div>
          <dt>Ürün</dt>
          <dd>{urun.urun_adi}</dd>
        </div>
        <div>
          <dt>Stok kodu / barkod</dt>
          <dd>
            {urun.stok_kodu} / {urun.barkod}
          </dd>
        </div>
        <div>
          <dt>Toplam stok</dt>
          <dd>
            {nf.format(toplam)} {urun.birim}
          </dd>
        </div>
        <div>
          <dt>Kritik eşik</dt>
          <dd>
            {nf.format(urun.kritik_stok_esigi)} {urun.birim}
          </dd>
        </div>
      </dl>

      {canMove && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '0 0 14px' }}>
          <button type="button" className="btn btn-primary" onClick={() => onAction({ tip: 'giris', urunId: urun.urun_id })}>
            <Plus size={16} aria-hidden="true" /> Bu ürüne stok girişi
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={toplam === 0}
            onClick={() => onAction({ tip: 'cikis', urunId: urun.urun_id })}
          >
            FIFO ile çıkış
          </button>
        </div>
      )}

      {satirlar.length === 0 ? (
        <div className="empty" style={{ padding: '20px 0' }}>
          <p>Bu ürün şu an hiçbir depoda yok.</p>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Depo</th>
                <th>Lokasyon</th>
                <th>Lot</th>
                <th>SKT</th>
                <th className="num">Miktar</th>
                {canMove && (
                  <th>
                    <span className="sr-only">İşlemler</span>
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {satirlar.map((r) => {
                const kalan = kalanGun(r.son_kullanma_tarihi)
                return (
                  <tr key={r.envanter_id}>
                    <td data-label="Depo">{r.depo_adi}</td>
                    <td data-label="Lokasyon">{r.lokasyon_kodu}</td>
                    <td data-label="Lot">
                      <span>
                        {r.lot_numarasi}{' '}
                        {oneri && oneri.envanter_id === r.envanter_id && <Badge tone="info">Önce bu</Badge>}
                      </span>
                    </td>
                    <td data-label="SKT">
                      <span>
                        {tarihTR(r.son_kullanma_tarihi)}{' '}
                        {kalan !== null && kalan < 0 && r.miktar > 0 && <Badge tone="danger">SKT geçti</Badge>}
                        {kalan !== null && kalan >= 0 && kalan <= 30 && r.miktar > 0 && (
                          <Badge tone="warning">{kalan} gün</Badge>
                        )}
                        {sktYakin &&
                          oneri &&
                          sktYakin.envanter_id === r.envanter_id &&
                          oneri.envanter_id !== r.envanter_id && <Badge tone="warning">SKT en yakın</Badge>}
                      </span>
                    </td>
                    <td data-label="Miktar" className="num">
                      {nf.format(r.miktar)} {r.birim}
                    </td>
                    {canMove && (
                      <td className="actions">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={r.miktar === 0}
                            onClick={() => onAction({ tip: 'cikis', row: r })}
                          >
                            Çıkış
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={r.miktar === 0}
                            onClick={() => onAction({ tip: 'transfer', row: r })}
                          >
                            Sevk et
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={() => onAction({ tip: 'sayim', row: r })}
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
        </div>
      )}
      {satirlar.length > 1 && (
        <p className="hint" style={{ margin: '12px 0 0' }}>
          Satırlar ilk giren lottan başlayarak sıralanır. Çıkışta “Önce bu” lotunu kullanmanız önerilir (FIFO). SKT'si daha yakın bir lot varsa “SKT en yakın” rozeti uyarır.
        </p>
      )}
    </Modal>
  )
}
