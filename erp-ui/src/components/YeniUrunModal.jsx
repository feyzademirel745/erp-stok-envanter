import { useState } from 'react'
import { ScanLine } from 'lucide-react'
import { api } from '../api'
import { Alert, Modal } from './ui'
import BarkodTarayici from './BarkodTarayici'
import { F, Section, lokasyonlarDe, num, txt } from './forms'

const EMPTY = {
  stok_kodu: '',
  barkod: '',
  urun_adi: '',
  kategori_id: '',
  tedarikci_id: '',
  birim: '',
  kdv_orani: '20',
  kritik_stok_esigi: '10',
  gorsel_url: '',
  skt_takipli: false,
  depo_id: '',
  lokasyon_id: '',
  lot_numarasi: '',
  uretim_tarihi: '',
  son_kullanma_tarihi: '',
  miktar: '',
  birim_maliyet: '',
  belge: '',
  aciklama: '',
}

// Ürün kartı + depoya ilk giriş 
export default function YeniUrunModal({ lookups, onClose, onSaved }) {
  const [f, setF] = useState(EMPTY)
  const [busy, setBusy] = useState(false)
  const [tara, setTara] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }))

  const depolar = lookups.depolar || []
  const lokasyonlar = lokasyonlarDe(lookups.lokasyonlar, f.depo_id)

  // Depo kapasite sınırı
  const secDepo = depolar.find((d) => String(d.depo_id) === String(f.depo_id))
  const depoStok = (lookups.envanter || [])
    .filter((e) => String(e.depo_id) === String(f.depo_id))
    .reduce((s, e) => s + e.miktar, 0)
  const kapBos = secDepo && secDepo.kapasite ? Math.max(secDepo.kapasite - depoStok, 0) : null
  const kapAsim = kapBos !== null && Number(f.miktar) > kapBos

  // SKT takibi
  const bugun = new Date().toLocaleDateString('sv-SE')
  const sktMin = f.uretim_tarihi && f.uretim_tarihi > bugun ? f.uretim_tarihi : bugun

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    const body = {
      urun: {
        stok_kodu: f.stok_kodu.trim(),
        barkod: f.barkod.trim(),
        urun_adi: f.urun_adi.trim(),
        kategori_id: Number(f.kategori_id),
        tedarikci_id: num(f.tedarikci_id),
        birim: f.birim.trim(),
        kdv_orani: Number(f.kdv_orani),
        kritik_stok_esigi: Number(f.kritik_stok_esigi),
        gorsel_url: txt(f.gorsel_url),
        skt_takipli: f.skt_takipli,
      },
      depo_id: Number(f.depo_id),
      lokasyon_id: Number(f.lokasyon_id),
      lot_numarasi: f.lot_numarasi.trim(),
      uretim_tarihi: f.skt_takipli ? f.uretim_tarihi || null : null,
      son_kullanma_tarihi: f.skt_takipli ? f.son_kullanma_tarihi || null : null,
      miktar: Number(f.miktar),
      birim_maliyet: Number(f.birim_maliyet),
      referans_belge_no: txt(f.belge),
      aciklama: txt(f.aciklama),
    }
    try {
      await api.post('/urunler/kayit-ve-giris', body)
      onSaved('Ürün eklendi ve depoya girişi yapıldı.')
    } catch (ex) {
      setErr(ex.message)
      setBusy(false)
    }
  }

  return (
    <Modal
      title="Yeni ürün"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" form="yeni-urun-form" className="btn btn-primary" disabled={busy || kapAsim}>
            {busy ? 'Kaydediliyor…' : 'Ürünü kaydet ve depoya al'}
          </button>
        </>
      }
    >
      <form id="yeni-urun-form" onSubmit={submit}>
        <Alert>{err}</Alert>
        <div className="form-grid">
          <Section>Ürün bilgileri</Section>
          <F id="stok_kodu" label="Stok kodu" required>
            <input id="stok_kodu" required value={f.stok_kodu} onChange={set('stok_kodu')} />
          </F>
          <F id="barkod" label="Barkod" required>
            <div className="input-row">
              <input id="barkod" required value={f.barkod} onChange={set('barkod')} />
              <button type="button" className="btn btn-ghost" onClick={() => setTara(true)} aria-label="Barkod okut" title="Kamera ile barkod okut">
                <ScanLine size={16} aria-hidden="true" />
              </button>
            </div>
          </F>
          <F id="urun_adi" label="Ürün adı" required wide>
            <input id="urun_adi" required value={f.urun_adi} onChange={set('urun_adi')} />
          </F>
          <F id="kategori" label="Kategori" required>
            <select
              id="kategori"
              required
              value={f.kategori_id}
              onChange={(e) => {
                const k = (lookups.kategoriler || []).find((x) => String(x.kategori_id) === e.target.value)
                setF((s) => ({ ...s, kategori_id: e.target.value, skt_takipli: k ? Boolean(k.skt_takipli) : s.skt_takipli }))
              }}
            >
              <option value="">Seçin…</option>
              {(lookups.kategoriler || []).map((k) => (
                <option key={k.kategori_id} value={k.kategori_id}>
                  {k.kategori_adi}
                </option>
              ))}
            </select>
          </F>
          <F id="tedarikci" label="Tedarikçi">
            <select id="tedarikci" value={f.tedarikci_id} onChange={set('tedarikci_id')}>
              <option value="">Seçilmedi</option>
              {(lookups.tedarikciler || []).map((t) => (
                <option key={t.tedarikci_id} value={t.tedarikci_id}>
                  {t.firma_adi}
                </option>
              ))}
            </select>
          </F>
          <F id="birim" label="Birim" required>
            <input id="birim" required placeholder="adet, kg, koli" value={f.birim} onChange={set('birim')} />
          </F>
          <F id="kdv" label="KDV oranı (%)" required>
            <input id="kdv" type="number" min="0" step="0.01" required value={f.kdv_orani} onChange={set('kdv_orani')} />
          </F>
          <F id="esik" label="Kritik stok eşiği" required>
            <input
              id="esik"
              type="number"
              min="0"
              step="1"
              required
              value={f.kritik_stok_esigi}
              onChange={set('kritik_stok_esigi')}
            />
          </F>
                    <F id="gorsel" label="Görsel adresi" wide>
            <input id="gorsel" value={f.gorsel_url} onChange={set('gorsel_url')} />
            {/^https?:\/\//i.test(f.gorsel_url) && (
              <a href={f.gorsel_url} target="_blank" rel="noreferrer" style={{ fontSize: '0.85rem' }}>
                Adresi yeni sekmede aç ↗
              </a>
            )}
          </F>

          <div className="field wide">
            <label className="check" htmlFor="skt_takipli" style={{ margin: 0 }}>
              <input
                id="skt_takipli"
                type="checkbox"
                checked={f.skt_takipli}
                onChange={(e) => setF((s) => ({ ...s, skt_takipli: e.target.checked }))}
              />
              SKT takipli ürün (gıda, ilaç gibi)
            </label>
            <small>
              İşaretliyse depoya girişte üretim ve son kullanma tarihi zorunludur. Kategori seçince varsayılan gelir, gerekirse
              değiştirebilirsin.
            </small>
          </div>

          <Section>Depoya ilk giriş</Section>
          <F
            id="depo"
            label="Depo"
            required
            help={kapBos !== null ? `Kapasite: ${depoStok} / ${secDepo.kapasite} adet, boş: ${kapBos}` : undefined}
          >
            <select
              id="depo"
              required
              value={f.depo_id}
              onChange={(e) => setF((s) => ({ ...s, depo_id: e.target.value, lokasyon_id: '' }))}
            >
              <option value="">Seçin…</option>
              {depolar.map((d) => (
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
              f.depo_id && lokasyonlar.length === 0
                ? 'Bu depoda lokasyon yok. Önce Lokasyonlar sayfasından ekleyin.'
                : undefined
            }
          >
            <select id="lok" required disabled={!f.depo_id} value={f.lokasyon_id} onChange={set('lokasyon_id')}>
              <option value="">Seçin…</option>
              {lokasyonlar.map((l) => (
                <option key={l.lokasyon_id} value={l.lokasyon_id}>
                  {l.lokasyon_kodu}
                </option>
              ))}
            </select>
          </F>
          <F id="lotno" label="Lot numarası" required>
            <input id="lotno" required value={f.lot_numarasi} onChange={set('lot_numarasi')} />
          </F>
          <F id="miktar" label="Giriş miktarı" required>
            <input id="miktar" type="number" min="1" step="1" required value={f.miktar} onChange={set('miktar')} />
          </F>
          {kapAsim && (
            <p
              className="hint"
              role="alert"
              style={{ gridColumn: '1 / -1', margin: 0, color: '#8f1d27', background: '#fde8ea', padding: '8px 12px', borderRadius: 8 }}
            >
              Bu miktar {secDepo.depo_adi} deposunun kapasitesini aşıyor. Boş kapasite: {kapBos} adet.
            </p>
          )}
          {f.skt_takipli && (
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
          <F id="belge" label="Belge no">
            <input id="belge" value={f.belge} onChange={set('belge')} />
          </F>
          <F id="aciklama" label="Açıklama (isteğe bağlı)" wide>
            <textarea
              id="aciklama"
              rows={2}
              maxLength={200}
              placeholder="Örn. ilk sayım, tedarikçi teslimatı…"
              value={f.aciklama}
              onChange={set('aciklama')}
            />
          </F>
        </div>
      </form>
      {tara && (
        <BarkodTarayici
          title="Ürün barkodunu okut"
          onDetected={(kod) => {
            setF((s) => ({ ...s, barkod: kod }))
            setTara(false)
          }}
          onClose={() => setTara(false)}
        />
      )}
    </Modal>
  )
}
