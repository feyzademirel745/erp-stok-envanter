import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../api'
import { Alert, Badge, Modal } from '../components/ui'
import { tarihTR } from '../components/forms'

const nf = new Intl.NumberFormat('tr-TR')
const para = new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 2 })
const RENK = { fifo: '#2b59e0', ao: '#d98f0b' }

// Kart başlıklarındaki simgede tek cümlelik açıklama
function Bilgi({ metin, hiza = 'sol' }) {
  const [acik, setAcik] = useState(false)
  return (
    <span
      style={{ position: 'relative', display: 'inline-block', marginLeft: 6 }}
      onMouseEnter={() => setAcik(true)}
      onMouseLeave={() => setAcik(false)}
    >
      <button
        type="button"
        aria-label={metin}
        aria-expanded={acik}
        onFocus={() => setAcik(true)}
        onBlur={() => setAcik(false)}
        onClick={() => setAcik((v) => !v)}
        style={{ border: 0, background: 'transparent', padding: 0, cursor: 'help', color: 'var(--soluk)', fontSize: '0.9rem', lineHeight: 1 }}
      >
        ⓘ
      </button>
      {acik && (
        <span
          role="tooltip"
          style={{
            position: 'absolute',
            zIndex: 20,
            top: 'calc(100% + 6px)',
            [hiza === 'sag' ? 'right' : 'left']: 0,
            width: 250,
            padding: '8px 10px',
            background: '#0e1730',
            color: '#fff',
            borderRadius: 8,
            fontSize: '0.8rem',
            fontWeight: 400,
            lineHeight: 1.4,
            textAlign: 'left',
            whiteSpace: 'normal',
          }}
        >
          {metin}
        </span>
      )}
    </span>
  )
}

// o anki duruma özel kısa yorumlar
function yorumUret(t) {
  const yorum = []
  const fark = Math.round((t.fifo_deger - t.ao_deger) * 100) / 100
  if (Math.abs(fark) < 0.005) {
    yorum.push('İki yöntem aynı envanter değerini veriyor; alış maliyetleri sabit görünüyor.')
  } else if (fark > 0) {
    yorum.push(
      `FIFO envanter değeri, ağırlıklı ortalamadan ${para.format(fark)} yüksek. Rafta kalan mal en son (daha pahalı) girişlerle değerlendiği için bu durum genellikle alış fiyatları arttığında görülür.`
    )
  } else {
    yorum.push(
      `FIFO envanter değeri, ağırlıklı ortalamadan ${para.format(-fark)} düşük. Rafta kalan mal en son (daha ucuz) girişlerle değerlendiği için bu durum genellikle alış fiyatları düştüğünde görülür.`
    )
  }
  const smmFark = Math.round((t.ao_smm - t.fifo_smm) * 100) / 100
  if (Math.abs(smmFark) >= 0.005) {
    const yuksek = smmFark > 0 ? 'ağırlıklı ortalama' : 'FIFO'
    const dusuk = smmFark > 0 ? 'FIFO' : 'ağırlıklı ortalama'
    yorum.push(
      `Satılan malın maliyeti ${yuksek} yönteminde ${para.format(Math.abs(smmFark))} daha yüksek; maliyeti düşük çıkan ${dusuk} yönteminde brüt kâr o kadar fazla görünür.`
    )
  }
  return yorum
}

export default function MaliyetRaporu() {
  const [veri, setVeri] = useState(null)
  const [hata, setHata] = useState('')
  const [secili, setSecili] = useState(null)

  useEffect(() => {
    let canli = true
    api
      .get('/maliyet/rapor')
      .then((d) => canli && setVeri(d))
      .catch((e) => canli && setHata(e.message))
    return () => {
      canli = false
    }
  }, [])

  const urunler = useMemo(() => (veri ? veri.urunler : []), [veri])
  const grafik = useMemo(
    () =>
      [...urunler]
        .sort((a, b) => Math.max(b.fifo_deger, b.ao_deger) - Math.max(a.fifo_deger, a.ao_deger))
        .slice(0, 8)
        .map((u) => ({ ad: u.urun_adi, FIFO: u.fifo_deger, 'Ağırlıklı ortalama': u.ao_deger })),
    [urunler]
  )

  if (hata) {
    return (
      <section>
        <header className="page-head">
          <h1>Maliyet raporu</h1>
        </header>
        <Alert>{hata}</Alert>
      </section>
    )
  }
  if (!veri) return <p className="sub">Yükleniyor…</p>

  const t = veri.toplam
  const fark = t.fifo_deger - t.ao_deger
  const tutarsiz = urunler.filter((u) => !u.tutarli)

  const kpis = [
    {
      l: 'Envanter değeri (FIFO)',
      v: para.format(t.fifo_deger),
      bilgi: 'Rafta kalan malın değeri; en eski girişler önce çıktığı için kalan mal en son girişlerin maliyetiyle hesaplanır.',
    },
    {
      l: 'Envanter değeri (ağırlıklı ort.)',
      v: para.format(t.ao_deger),
      bilgi: 'Rafta kalan malın değeri; her girişte güncellenen ortalama birim maliyetle hesaplanır.',
    },
    {
      l: 'Fark (FIFO − ağırlıklı ort.)',
      v: `${fark > 0 ? '+' : ''}${para.format(fark)}`,
      bilgi: 'İki yöntemin envanter değeri arasındaki fark; alış fiyatları değiştikçe açılır.',
    },
    {
      l: 'Satılan malın maliyeti (FIFO)',
      v: para.format(t.fifo_smm),
      bilgi: 'Çıkış yapılan malın maliyeti; çıkışlar en eski girişin maliyetinden başlayarak hesaplanır.',
      hiza: 'sag',
    },
    {
      l: 'Satılan malın maliyeti (ağırlıklı ort.)',
      v: para.format(t.ao_smm),
      bilgi: 'Çıkış yapılan malın maliyeti; çıkışlar o anki ortalama birim maliyetle hesaplanır.',
      hiza: 'sag',
    },
  ]

  const basliklar = {
    fifo_birim: 'Kalan stokun FIFO ortalama birim maliyeti',
    fifo_deger: 'Kalan stokun FIFO yöntemiyle değeri',
    ao_birim: 'Hareketli ağırlıklı ortalama birim maliyet',
    ao_deger: 'Stok adedi x ağırlıklı ortalama birim maliyet',
    smm_fifo: 'Satılan malın maliyeti, FIFO yöntemiyle',
    smm_ao: 'Satılan malın maliyeti, ağırlıklı ortalama yöntemiyle',
  }
  const yorum = yorumUret(t)

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Maliyet raporu</h1>
          <p className="sub">Envanter değeri ve satılan malın maliyeti, FIFO ve ağırlıklı ortalama yöntemleriyle</p>
          <details style={{ marginTop: 8 }}>
            <summary style={{ cursor: 'pointer', color: 'var(--mavi)', fontWeight: 500, fontSize: '0.92rem' }}>
              Yöntemler nasıl hesaplanır?
            </summary>
            <div style={{ marginTop: 8, maxWidth: 640, fontSize: '0.92rem', lineHeight: 1.6 }}>
              <p style={{ margin: '0 0 8px' }}>
                <b style={{ color: RENK.fifo }}>FIFO (ilk giren ilk çıkar):</b> çıkış, en eski girişin maliyetinden başlayarak
                düşülür. Rafta kalan mal en son girişlerin maliyetiyle değerlenir.
              </p>
              <p style={{ margin: '0 0 8px' }}>
                <b style={{ color: RENK.ao }}>Ağırlıklı ortalama:</b> her girişte ortalama maliyet yeniden hesaplanır: (eldeki
                değer + yeni giriş değeri) / (eldeki adet + yeni adet). Çıkışlar o anki ortalamayla maliyetlenir.
              </p>
              <p className="chart-note" style={{ margin: 0 }}>
                Rapor, hareket geçmişinden tarih sırasıyla yeniden hesaplanır. Transfer toplamı değiştirmez, sayım eksikleri
                satılan mal maliyetine değil “sayım kaybı”na yazılır.
              </p>
            </div>
          </details>
        </div>
      </header>

      <div className="kpis">
        {kpis.map((k) => (
          <div key={k.l} className="panel kpi">
            <div className="v" style={{ fontSize: '1.35rem' }}>
              {k.v}
            </div>
            <div className="l">
              {k.l}
              <Bilgi metin={k.bilgi} hiza={k.hiza} />
            </div>
          </div>
        ))}
      </div>

      <div className="panel" style={{ marginTop: 16 }}>
        <div className="panel-head">
          <h2>Yöntem karşılaştırması (envanter değeri)</h2>
        </div>
        <div className="panel-body">
          {grafik.length === 0 ? (
            <div className="empty" style={{ padding: '30px 0' }}>
              <p>Henüz değerlenecek stok yok.</p>
            </div>
          ) : (
            <>
              <div className="chart-box" role="img" aria-label="Ürün bazında FIFO ve ağırlıklı ortalama envanter değeri">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={grafik} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke="#e6ebf6" />
                    <XAxis dataKey="ad" tick={{ fontSize: 12 }} interval={0} />
                    <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => nf.format(v)} />
                    <Tooltip formatter={(v) => para.format(v)} cursor={{ fill: '#f1f4fb' }} />
                    <Legend />
                    <Bar dataKey="FIFO" fill={RENK.fifo} radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Ağırlıklı ortalama" fill={RENK.ao} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--cizgi)', fontSize: '0.92rem' }}>
                {yorum.map((y) => (
                  <p key={y} style={{ margin: '0 0 6px' }}>
                    {y}
                  </p>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {tutarsiz.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <Alert>
            {`Şu ürünlerde envanterdeki miktar hareket geçmişiyle uyuşmuyor, değerler eksik olabilir: ${tutarsiz
              .map((u) => u.urun_adi)
              .join(', ')}.`}
          </Alert>
        </div>
      )}

      <div className="panel table-wrap" style={{ marginTop: 16 }}>
        {urunler.length === 0 ? (
          <div className="empty">
            <p>Henüz stok hareketi yok.</p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Ürün</th>
                <th className="num">Stok</th>
                <th className="num" title={basliklar.fifo_birim}>
                  FIFO birim
                </th>
                <th className="num" title={basliklar.fifo_deger}>
                  FIFO değer
                </th>
                <th className="num" title={basliklar.ao_birim}>
                  Ağırlıklı birim
                </th>
                <th className="num" title={basliklar.ao_deger}>
                  Ağırlıklı değer
                </th>
                <th className="num" title={basliklar.smm_fifo}>
                  SMM (FIFO)
                </th>
                <th className="num" title={basliklar.smm_ao}>
                  SMM (ağırlıklı)
                </th>
                <th>
                  <span className="sr-only">Detay</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {urunler.map((u) => (
                <tr key={u.urun_id}>
                  <td data-label="Ürün">
                    <span>
                      {u.urun_adi} {!u.tutarli && <Badge tone="warning">Uyuşmuyor</Badge>}
                    </span>
                  </td>
                  <td data-label="Stok" className="num">
                    {nf.format(u.stok)} {u.birim}
                  </td>
                  <td data-label="FIFO birim" className="num">
                    {para.format(u.fifo_birim)}
                  </td>
                  <td data-label="FIFO değer" className="num">
                    {para.format(u.fifo_deger)}
                  </td>
                  <td data-label="Ağırlıklı birim" className="num">
                    {para.format(u.ao_birim)}
                  </td>
                  <td data-label="Ağırlıklı değer" className="num">
                    {para.format(u.ao_deger)}
                  </td>
                  <td data-label="SMM (FIFO)" className="num">
                    {para.format(u.fifo_smm)}
                  </td>
                  <td data-label="SMM (ağırlıklı)" className="num">
                    {para.format(u.ao_smm)}
                  </td>
                  <td className="actions">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setSecili(u)}>
                      Katmanlar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {secili && (
        <Modal
          title={`${secili.urun_adi}: FIFO katmanları`}
          onClose={() => setSecili(null)}
          footer={
            <button type="button" className="btn btn-ghost" onClick={() => setSecili(null)}>
              Kapat
            </button>
          }
        >
          <dl className="summary">
            <div>
              <dt>Stok</dt>
              <dd>
                {nf.format(secili.stok)} {secili.birim}
              </dd>
            </div>
            <div>
              <dt>Toplam çıkış</dt>
              <dd>
                {nf.format(secili.cikis_adet)} {secili.birim}
              </dd>
            </div>
            <div>
              <dt>FIFO envanter değeri</dt>
              <dd>{para.format(secili.fifo_deger)}</dd>
            </div>
            <div>
              <dt>Ağırlıklı ort. envanter değeri</dt>
              <dd>{para.format(secili.ao_deger)}</dd>
            </div>
          </dl>

          {secili.katmanlar.length === 0 ? (
            <div className="empty" style={{ padding: '16px 0' }}>
              <p>Stokta kalan maliyet katmanı yok.</p>
            </div>
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Giriş tarihi</th>
                    <th>Lot</th>
                    <th className="num">Kalan adet</th>
                    <th className="num">Birim maliyet</th>
                    <th className="num">Tutar</th>
                  </tr>
                </thead>
                <tbody>
                  {secili.katmanlar.map((k, i) => (
                    <tr key={i}>
                      <td data-label="Giriş tarihi">{tarihTR(k.tarih)}</td>
                      <td data-label="Lot">{k.lot_numarasi}</td>
                      <td data-label="Kalan adet" className="num">
                        {nf.format(k.miktar)}
                      </td>
                      <td data-label="Birim maliyet" className="num">
                        {para.format(k.birim_maliyet)}
                      </td>
                      <td data-label="Tutar" className="num">
                        {para.format(k.miktar * k.birim_maliyet)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="hint" style={{ margin: '12px 0 0' }}>
            Çıkışlar listenin en üstündeki (en eski) katmandan düşülür. Sayım kaybı: FIFO {para.format(secili.sayim_kaybi_fifo)},
            ağırlıklı ort. {para.format(secili.sayim_kaybi_ao)}.
          </p>
        </Modal>
      )}
    </section>
  )
}
