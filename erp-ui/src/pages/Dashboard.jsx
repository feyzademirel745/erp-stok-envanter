import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ScanLine } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api, asList } from '../api'
import { Alert, Badge } from '../components/ui'
import { tarihTR } from '../components/forms'
import { kritikUrunler, yaklasanSkt } from '../components/stokHesap'

const nf = new Intl.NumberFormat('tr-TR')
const money = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 })

const RENK = {
  giris: '#17803d',
  cikis: '#d98f0b',
  sevkiyat: '#2b59e0',
  dolu: '#2b59e0',
  uyari: '#d98f0b',
  tehlike: '#c62f3a',
}
const ARALIKLAR = [7, 14, 30]

// Son x günün günlük giriş/çıkış/sevkiyat 
function gunlukHareket(hareketler, gunSayisi) {
  const bugun = new Date()
  bugun.setHours(0, 0, 0, 0)
  const gunler = []
  for (let i = gunSayisi - 1; i >= 0; i--) {
    const t = new Date(bugun)
    t.setDate(t.getDate() - i)
    gunler.push({
      anahtar: t.toDateString(),
      gun: t.toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' }),
      Giriş: 0,
      Çıkış: 0,
      Sevkiyat: 0,
    })
  }
  const indeks = new Map(gunler.map((g, i) => [g.anahtar, i]))
  for (const h of hareketler) {
    const i = indeks.get(new Date(h.islem_tarihi).toDateString())
    if (i === undefined) continue
    if (h.hareket_turu === 'giris') gunler[i].Giriş += h.miktar
    else if (h.hareket_turu === 'cikis') gunler[i].Çıkış += h.miktar
    else if (h.hareket_turu === 'transfer') gunler[i].Sevkiyat += h.miktar
  }
  return gunler
}

// Depo doluluk oranı
function depoDoluluk(depolar, lokasyonlar, envanter) {
  return depolar.map((d) => {
    const satirlar = envanter.filter((e) => e.depo_id === d.depo_id)
    const adet = satirlar.reduce((s, e) => s + e.miktar, 0)
    const kapasite = d.kapasite > 0 ? d.kapasite : null
    return {
      depo: d.depo_adi,
      kapasite,
      adet,
      toplamLok: lokasyonlar.filter((l) => l.depo_id === d.depo_id).length,
      doluLok: new Set(satirlar.filter((e) => e.miktar > 0).map((e) => e.lokasyon_id)).size,
      oran: kapasite ? Math.round((adet / kapasite) * 100) : null,
    }
  })
}

function DolulukTip({ active, payload }) {
  if (!active || !payload || !payload.length) return null
  const v = payload[0].payload
  return (
    <div className="chart-tip">
      <strong>{v.depo}</strong>
      <div>Doluluk: %{v.oran}</div>
      <div>
        Stok / kapasite: {nf.format(v.adet)} / {nf.format(v.kapasite)} adet
      </div>
      {v.toplamLok > 0 && (
        <div>
          Dolu raf: {v.doluLok} / {v.toplamLok}
        </div>
      )}
    </div>
  )
}

export default function Dashboard() {
  const [d, setD] = useState(null)
  const [err, setErr] = useState('')
  const [aralik, setAralik] = useState(14)

  useEffect(() => {
    let alive = true
    ;(async () => {
      const calls = {
        urunler: api.get('/urunler'),
        depolar: api.get('/depolar'),
        lokasyonlar: api.get('/lokasyonlar'),
        envanter: api.get('/envanter/detay'),
        hareketler: api.get('/stok-hareketleri?limit=1000'),
        maliyet: api.get('/maliyet/rapor'),
      }
      const keys = Object.keys(calls)
      const res = await Promise.allSettled(Object.values(calls))
      if (!alive) return
      const out = {}
      const fails = []
      res.forEach((r, i) => {
        if (r.status === 'fulfilled') out[keys[i]] = r.value
        else fails.push(`${keys[i]}: ${r.reason.message}`)
      })
      setD(out)
      setErr(fails.join('  |  '))
    })()
    return () => {
      alive = false
    }
  }, [])

  const envanter = useMemo(() => asList(d && d.envanter), [d])
  const hareketler = useMemo(() => asList(d && d.hareketler), [d])
  const depolar = useMemo(() => asList(d && d.depolar), [d])
  const doluluk = useMemo(() => depoDoluluk(depolar, asList(d && d.lokasyonlar), envanter), [d, depolar, envanter])
  const gunluk = useMemo(() => gunlukHareket(hareketler, aralik), [hareketler, aralik])
  const kritik = useMemo(() => kritikUrunler(envanter), [envanter])
  const skt = useMemo(() => yaklasanSkt(envanter, 30), [envanter])

  if (!d) return <p className="sub">Yükleniyor…</p>

  const toplamAdet = envanter.reduce((s, e) => s + e.miktar, 0)
  const deger = d.maliyet && d.maliyet.toplam ? d.maliyet.toplam.fifo_deger : null

  const dolulukVeri = doluluk.filter((x) => x.oran !== null)
  const kapasitesiz = doluluk.filter((x) => x.oran === null).map((x) => x.depo)
  const toplamlar = gunluk.reduce(
    (t, g) => ({ giris: t.giris + g.Giriş, cikis: t.cikis + g.Çıkış, sevk: t.sevk + g.Sevkiyat }),
    { giris: 0, cikis: 0, sevk: 0 }
  )

  const kpis = [
    { l: 'Ürün çeşidi', v: nf.format(asList(d.urunler).length) },
    { l: 'Depo', v: nf.format(depolar.length) },
    { l: 'Toplam stok adedi', v: nf.format(toplamAdet) },
    { l: 'Kritik stoktaki ürün', v: nf.format(kritik.length), warn: kritik.length > 0 },
    { l: 'Envanter değeri (FIFO)', v: deger === null ? '—' : money.format(deger) },
  ]

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Genel durum</h1>
          <p className="sub">Stok, depo doluluğu ve hareketlerin özeti</p>
        </div>
        <div className="tools">
          <Link to="/envanter?tara=1" className="btn btn-primary">
            <ScanLine size={16} aria-hidden="true" /> Barkod okut
          </Link>
        </div>
      </header>

      <Alert>{err && `Bazı veriler yüklenemedi: ${err}`}</Alert>

      <div className="kpis">
        {kpis.map((k) => (
          <div key={k.l} className={`panel kpi${k.warn ? ' warn' : ''}`}>
            <div className="v">{k.v}</div>
            <div className="l">{k.l}</div>
          </div>
        ))}
      </div>

      <div className="chart-grid">
        <div className="panel">
          <div className="panel-head">
            <h2>Stok hareketleri</h2>
            <div className="seg" role="group" aria-label="Zaman aralığı">
              {ARALIKLAR.map((n) => (
                <button key={n} type="button" aria-pressed={aralik === n} onClick={() => setAralik(n)}>
                  {n} gün
                </button>
              ))}
            </div>
          </div>
          <div className="panel-body">
            <div
              className="chart-box"
              role="img"
              aria-label={`Son ${aralik} günde ${nf.format(toplamlar.giris)} adet giriş, ${nf.format(toplamlar.cikis)} adet çıkış, ${nf.format(toplamlar.sevk)} adet sevkiyat`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={gunluk} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="#e6ebf6" />
                  <XAxis dataKey="gun" tick={{ fontSize: 12 }} minTickGap={10} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip formatter={(v) => `${nf.format(v)} adet`} cursor={{ fill: '#f1f4fb' }} />
                  <Legend />
                  <Bar dataKey="Giriş" fill={RENK.giris} radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Çıkış" fill={RENK.cikis} radius={[3, 3, 0, 0]} />
                  <Bar dataKey="Sevkiyat" fill={RENK.sevkiyat} radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="chart-note">
              Son {aralik} gün: <b className="pos">{nf.format(toplamlar.giris)}</b> giriş,{' '}
              <b style={{ color: RENK.cikis }}>{nf.format(toplamlar.cikis)}</b> çıkış,{' '}
              <b style={{ color: RENK.sevkiyat }}>{nf.format(toplamlar.sevk)}</b> sevkiyat (adet). Sayım düzeltmeleri dahil
              değildir.
            </p>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h2>Depo doluluk oranı</h2>
          </div>
          <div className="panel-body">
            {dolulukVeri.length === 0 ? (
              <div className="empty" style={{ padding: '30px 0' }}>
                <p>Doluluk hesaplanamıyor. Depolar sayfasında depolara kapasite (adet) girin.</p>
              </div>
            ) : (
              <div
                className="chart-box"
                style={{ height: Math.max(180, dolulukVeri.length * 58 + 50) }}
                role="img"
                aria-label={dolulukVeri.map((x) => `${x.depo} yüzde ${x.oran}`).join(', ')}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dolulukVeri} layout="vertical" margin={{ top: 4, right: 44, left: 4, bottom: 4 }}>
                    <CartesianGrid horizontal={false} stroke="#e6ebf6" />
                    <XAxis
                      type="number"
                      domain={[0, (max) => Math.max(100, Math.ceil(max / 10) * 10)]}
                      unit="%"
                      tick={{ fontSize: 12 }}
                    />
                    <YAxis type="category" dataKey="depo" width={104} tick={{ fontSize: 13 }} />
                    <Tooltip content={<DolulukTip />} cursor={{ fill: '#f1f4fb' }} />
                    <Bar dataKey="oran" radius={[0, 4, 4, 0]} background={{ fill: '#e6ebf6' }}>
                      {dolulukVeri.map((v) => (
                        <Cell
                          key={v.depo}
                          fill={v.oran >= 90 ? RENK.tehlike : v.oran >= 75 ? RENK.uyari : RENK.dolu}
                        />
                      ))}
                      <LabelList dataKey="oran" position="right" formatter={(x) => `%${x}`} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
            <p className="chart-note">
              Doluluk = depodaki toplam stok adedi / depo kapasitesi. %75 üzeri turuncu, %90 üzeri kırmızı gösterilir.
              {kapasitesiz.length > 0 && ` Kapasitesi girilmemiş depolar: ${kapasitesiz.join(', ')}.`}
            </p>
          </div>
        </div>
      </div>

      <div className="dash-grid">
        <div className="panel table-wrap">
          <div className="panel-head">
            <h2>Kritik stoktaki ürünler</h2>
            <Badge tone={kritik.length ? 'warning' : 'success'}>
              {kritik.length ? `${kritik.length} ürün` : 'Sorun yok'}
            </Badge>
          </div>
          {kritik.length === 0 ? (
            <div className="empty">
              <p>Kritik eşiğin altında ürün bulunmuyor.</p>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ürün</th>
                  <th>Depolarda</th>
                  <th className="num">Toplam / eşik</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {kritik.slice(0, 8).map((k) => (
                  <tr key={k.urun_id}>
                    <td data-label="Ürün">{k.urun_adi}</td>
                    <td data-label="Depolarda">
                      {Object.entries(k.depolar)
                        .map(([ad, m]) => `${ad}: ${nf.format(m)}`)
                        .join(', ')}
                    </td>
                    <td data-label="Toplam / eşik" className="num">
                      {nf.format(k.toplam)} / {nf.format(k.esik)} {k.birim}
                    </td>
                    <td data-label="Durum">
                      <Badge tone={k.toplam === 0 ? 'danger' : 'warning'}>{k.toplam === 0 ? 'Tükendi' : 'Kritik'}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="panel table-wrap">
          <div className="panel-head">
            <h2>30 gün içinde son kullanma</h2>
            <Badge tone={skt.length ? 'danger' : 'success'}>{skt.length ? `${skt.length} lot` : 'Sorun yok'}</Badge>
          </div>
          {skt.length === 0 ? (
            <div className="empty">
              <p>Yaklaşan son kullanma tarihi yok.</p>
            </div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Ürün</th>
                  <th>Depo</th>
                  <th>Lot</th>
                  <th>SKT</th>
                  <th>Kalan</th>
                </tr>
              </thead>
              <tbody>
                {skt.slice(0, 8).map((l) => (
                  <tr key={l.envanter_id}>
                    <td data-label="Ürün">{l.urun_adi}</td>
                    <td data-label="Depo">{l.depo_adi}</td>
                    <td data-label="Lot">{l.lot_numarasi}</td>
                    <td data-label="SKT">{tarihTR(l.son_kullanma_tarihi)}</td>
                    <td data-label="Kalan">
                      <Badge tone={l.kalan <= 7 ? 'danger' : 'warning'}>
                        {l.kalan < 0 ? 'SKT geçti' : `${l.kalan} gün`}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  )
}
