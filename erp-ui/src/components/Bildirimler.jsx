import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { api, asList } from '../api'
import { kritikUrunler, yaklasanSkt } from './stokHesap'

const nf = new Intl.NumberFormat('tr-TR')
const YENILE_MS = 60000

// Zil simgesi
export default function Bildirimler() {
  const [satirlar, setSatirlar] = useState([])
  const [taslak, setTaslak] = useState(0)
  const [depolar, setDepolar] = useState([])
  const [acik, setAcik] = useState(false)
  const kapRef = useRef(null)

  useEffect(() => {
    let canli = true
    const yukle = async () => {
      const [env, sip, dep] = await Promise.allSettled([
        api.get('/envanter/detay'),
        api.get('/siparisler?durum=Taslak'),
        api.get('/depolar'),
      ])
      if (!canli) return
      if (env.status === 'fulfilled') setSatirlar(asList(env.value))
      if (sip.status === 'fulfilled') setTaslak(asList(sip.value).length)
      if (dep.status === 'fulfilled') setDepolar(asList(dep.value))
    }
    yukle()
    const t = setInterval(yukle, YENILE_MS)
    return () => {
      canli = false
      clearInterval(t)
    }
  }, [])

  useEffect(() => {
    if (!acik) return
    const disTik = (e) => {
      if (kapRef.current && !kapRef.current.contains(e.target)) setAcik(false)
    }
    const tus = (e) => {
      if (e.key === 'Escape') setAcik(false)
    }
    document.addEventListener('mousedown', disTik)
    window.addEventListener('keydown', tus)
    return () => {
      document.removeEventListener('mousedown', disTik)
      window.removeEventListener('keydown', tus)
    }
  }, [acik])

  const kritik = useMemo(() => kritikUrunler(satirlar), [satirlar])
  const skt = useMemo(() => yaklasanSkt(satirlar, 30), [satirlar])
  // Kapasite sınırı %90 a ulaşan depolar
  const doluDepolar = useMemo(
    () =>
      depolar
        .filter((d) => d.kapasite > 0)
        .map((d) => {
          const stok = satirlar.filter((e) => e.depo_id === d.depo_id).reduce((s, e) => s + e.miktar, 0)
          return { ...d, stok, oran: Math.round((stok / d.kapasite) * 100) }
        })
        .filter((d) => d.oran >= 90),
    [depolar, satirlar]
  )
  const sayi = kritik.length + skt.length + doluDepolar.length + (taslak > 0 ? 1 : 0)

  return (
    <div className="bell-wrap" ref={kapRef}>
      <button
        type="button"
        className="bell-btn"
        aria-label={`Bildirimler, ${sayi} uyarı`}
        aria-expanded={acik}
        onClick={() => setAcik((v) => !v)}
      >
        <Bell size={18} aria-hidden="true" />
        {sayi > 0 && <span className="bell-badge">{sayi > 99 ? '99+' : sayi}</span>}
      </button>

      {acik && (
        <div className="bell-pop" role="dialog" aria-label="Bildirimler">
          {sayi === 0 && (
            <div className="empty" style={{ padding: '24px 16px' }}>
              <p style={{ margin: 0 }}>Bekleyen uyarı yok.</p>
            </div>
          )}

          {kritik.length > 0 && (
            <>
              <div className="bell-sec">Kritik stok ({kritik.length})</div>
              <ul className="bell-list">
                {kritik.slice(0, 6).map((k) => (
                  <li key={k.urun_id}>
                    <strong>{k.urun_adi}</strong>
                    <span className="muted">
                      {' '}
                      {k.toplam === 0 ? 'tükendi' : `${nf.format(k.toplam)} ${k.birim}`} (eşik {nf.format(k.esik)})
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {skt.length > 0 && (
            <>
              <div className="bell-sec">Son kullanma tarihi ({skt.length})</div>
              <ul className="bell-list">
                {skt.slice(0, 6).map((r) => (
                  <li key={r.envanter_id}>
                    <strong>{r.urun_adi}</strong>
                    <span className="muted">
                      {' '}
                      lot {r.lot_numarasi}, {r.kalan < 0 ? 'SKT geçti' : `${r.kalan} gün kaldı`}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {doluDepolar.length > 0 && (
            <>
              <div className="bell-sec">Depo doluluğu ({doluDepolar.length})</div>
              <ul className="bell-list">
                {doluDepolar.map((d) => (
                  <li key={d.depo_id}>
                    <strong>{d.depo_adi}</strong>
                    <span className="muted">
                      {' '}
                      %{d.oran} dolu ({nf.format(d.stok)} / {nf.format(d.kapasite)} adet)
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}

          {taslak > 0 && (
            <>
              <div className="bell-sec">Satın alma</div>
              <ul className="bell-list">
                <li>
                  <strong>{taslak} sipariş taslağı</strong>
                  <span className="muted"> onay bekliyor. </span>
                  <Link to="/siparisler" onClick={() => setAcik(false)}>
                    Siparişlere git
                  </Link>
                </li>
              </ul>
            </>
          )}

          <div className="bell-foot">
            <Link to="/envanter" onClick={() => setAcik(false)}>
              Envanteri aç
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
