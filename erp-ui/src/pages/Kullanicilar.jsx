import { useCallback, useEffect, useRef, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { api, asList } from '../api'
import { useAuth } from '../auth'
import { ROLE_LABEL, ROLE_OPTIONS, normalizeRole } from '../roles'
import { Alert, Badge, Modal } from '../components/ui'
import { F } from '../components/forms'

const tarihSaat = (s) =>
  s ? new Date(s).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }) : '—'


function KopyaKutusu({ deger, aria }) {
  const giris = useRef(null)
  const [durum, setDurum] = useState('')
  const kopyala = async () => {
    try {
      await navigator.clipboard.writeText(deger)
      setDurum('Kopyalandı')
    } catch {
      if (giris.current) giris.current.select() 
      setDurum('Ctrl + C')
    }
    setTimeout(() => setDurum(''), 2500)
  }
  return (
    <div className="input-row">
      <input ref={giris} readOnly aria-label={aria} value={deger} onFocus={(e) => e.target.select()} />
      <button type="button" className="btn btn-primary" onClick={kopyala} style={{ minWidth: 112 }}>
        {durum === 'Kopyalandı' ? '✓ Kopyalandı' : durum || 'Kopyala'}
      </button>
    </div>
  )
}

export default function Kullanicilar() {
  const { user } = useAuth()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [form, setForm] = useState(null)
  const [formErr, setFormErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [etk, setEtk] = useState(null)
  const [silinecek, setSilinecek] = useState(null)
  const [silErr, setSilErr] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      setRows(asList(await api.get('/kullanicilar')))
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
    setTimeout(() => setNotice(''), 5000)
  }

  const kaydet = async (e) => {
    e.preventDefault()
    setBusy(true)
    setFormErr('')
    const govde = { ad_soyad: form.ad_soyad.trim(), eposta: form.eposta.trim(), rol: form.rol }
    try {
      if (form.id) {
        await api.put(`/kullanicilar/${form.id}`, govde)
        flash('Kullanıcı güncellendi.')
      } else {
        const d = await api.post('/kullanicilar', govde)
        setEtk(d)
      }
      setForm(null)
      load()
    } catch (ex) {
      setFormErr(ex.message)
    } finally {
      setBusy(false)
    }
  }

  const baglantiUret = async (k) => {
    setError('')
    try {
      setEtk({ ...(await api.post(`/kullanicilar/${k.kullanici_id}/sifre-baglantisi`)), mevcut: true })
      load()
    } catch (e) {
      setError(e.message)
    }
  }

  const sil = async () => {
    setBusy(true)
    setSilErr('')
    try {
      await api.del(`/kullanicilar/${silinecek.kullanici_id}`)
      setSilinecek(null)
      flash('Kullanıcı silindi.')
      load()
    } catch (e) {
      setSilErr(e.message)
    } finally {
      setBusy(false)
    }
  }

  const e = etk && etk.etkinlestirme

  return (
    <section>
      <header className="page-head">
        <div>
          <h1>Kullanıcılar</h1>
          <p className="sub">{loading ? 'Yükleniyor…' : `${rows.length} kullanıcı`}</p>
        </div>
        <div className="tools">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setFormErr('')
              setForm({ ad_soyad: '', eposta: '', rol: '' })
            }}
          >
            <Plus size={16} aria-hidden="true" /> Yeni kullanıcı
          </button>
        </div>
      </header>

      <p className="hint">
        Yeni kullanıcı için yalnızca ad soyad, e-posta ve rol tanımlanır. Şifreyi yönetici belirlemez: kullanıcı, kendisine
        iletilen tek kullanımlık bağlantıyla şifresini kendisi oluşturur.
      </p>

      <Alert kind="success">{notice}</Alert>
      <Alert>{error}</Alert>

      <div className="panel table-wrap">
        {!loading && rows.length === 0 ? (
          <div className="empty">
            <p>Henüz kullanıcı yok.</p>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Ad soyad</th>
                <th>E-posta</th>
                <th>Rol</th>
                <th>Durum</th>
                <th>
                  <span className="sr-only">İşlemler</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((k) => {
                const ben = k.kullanici_id === user.id
                return (
                  <tr key={k.kullanici_id}>
                    <td data-label="Ad soyad">
                      {k.ad_soyad} {ben && <Badge>Siz</Badge>}
                    </td>
                    <td data-label="E-posta">{k.eposta}</td>
                    <td data-label="Rol">
                      <Badge tone="info">{ROLE_LABEL[normalizeRole(k.rol)] ?? k.rol}</Badge>
                    </td>
                    <td data-label="Durum">
                      {k.etkin ? (
                        <Badge tone="success">Aktif</Badge>
                      ) : (
                        <span>
                          <Badge tone="warning">Şifre bekliyor</Badge>
                          {k.aktivasyon_son_tarih && (
                            <small className="muted" style={{ display: 'block' }}>
                              Bağlantı: {tarihSaat(k.aktivasyon_son_tarih)} tarihine kadar
                            </small>
                          )}
                        </span>
                      )}
                    </td>
                    <td className="actions">
                      <div className="row-actions">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => baglantiUret(k)}>
                          {k.etkin ? 'Şifre bağlantısı' : 'Yeni bağlantı'}
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label="Düzenle"
                          title="Düzenle"
                          onClick={() => {
                            setFormErr('')
                            setForm({ id: k.kullanici_id, ad_soyad: k.ad_soyad, eposta: k.eposta, rol: k.rol })
                          }}
                        >
                          <Pencil size={16} />
                        </button>
                        {!ben && (
                          <button
                            type="button"
                            className="icon-btn danger"
                            aria-label="Sil"
                            title="Sil"
                            onClick={() => {
                              setSilErr('')
                              setSilinecek(k)
                            }}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {form && (
        <Modal
          title={form.id ? 'Kullanıcıyı düzenle' : 'Yeni kullanıcı'}
          onClose={() => setForm(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>
                Vazgeç
              </button>
              <button type="submit" form="kullanici-form" className="btn btn-primary" disabled={busy}>
                {busy ? 'Kaydediliyor…' : form.id ? 'Kaydet' : 'Kullanıcıyı oluştur'}
              </button>
            </>
          }
        >
          <form id="kullanici-form" onSubmit={kaydet}>
            <Alert>{formErr}</Alert>
            <div className="form-grid">
              <F id="k-ad" label="Ad soyad" required wide>
                <input
                  id="k-ad"
                  required
                  value={form.ad_soyad}
                  onChange={(ev) => setForm((s) => ({ ...s, ad_soyad: ev.target.value }))}
                />
              </F>
              <F id="k-eposta" label="E-posta" required>
                <input
                  id="k-eposta"
                  type="email"
                  required
                  value={form.eposta}
                  onChange={(ev) => setForm((s) => ({ ...s, eposta: ev.target.value }))}
                />
              </F>
              <F id="k-rol" label="Rol" required>
                <select
                  id="k-rol"
                  required
                  value={form.rol}
                  onChange={(ev) => setForm((s) => ({ ...s, rol: ev.target.value }))}
                >
                  <option value="">Seçin…</option>
                  {ROLE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </F>
            </div>
            {!form.id && (
              <p className="hint" style={{ margin: '14px 0 0' }}>
                Şifre girilmez. Kullanıcı oluşturulunca bir etkinleştirme bağlantısı üretilir; kullanıcı şifresini bu bağlantıyla
                kendisi belirler.
              </p>
            )}
          </form>
        </Modal>
      )}

      {etk && e && (
        <Modal
          title={etk.mevcut ? `${etk.ad_soyad}: yeni şifre bağlantısı` : `${etk.ad_soyad} hesabı oluşturuldu`}
          onClose={() => setEtk(null)}
          footer={
            <button type="button" className="btn btn-primary" onClick={() => setEtk(null)}>
              Tamam
            </button>
          }
        >
          {e.eposta_gonderildi ? (
            <p style={{ margin: 0 }}>
              Bağlantı <b>{etk.eposta}</b> adresine e-postayla gönderildi. Şifresini kendisi belirleyecek.
            </p>
          ) : (
            <>
              <p style={{ margin: '0 0 14px' }}>
                Bu bağlantıyı <b>{etk.ad_soyad}</b> adlı kullanıcıya iletin. Şifresini kendisi belirleyecek.
              </p>
              {e.eposta_hatasi && <Alert>E-posta gönderilemedi, bağlantıyı elle iletin.</Alert>}
              <KopyaKutusu deger={e.baglanti} aria="Şifre belirleme bağlantısı" />
              <p className="muted" style={{ margin: '10px 0 0', fontSize: '0.88rem' }}>
                Pencereyi kapatmadan kopyalayın. {tarihSaat(e.son_tarih)} tarihine kadar geçerli, tek kullanımlık.
              </p>
            </>
          )}
        </Modal>
      )}

      {silinecek && (
        <Modal
          title="Kullanıcı silinsin mi?"
          onClose={() => setSilinecek(null)}
          footer={
            <>
              <button type="button" className="btn btn-ghost" onClick={() => setSilinecek(null)}>
                Vazgeç
              </button>
              <button type="button" className="btn btn-danger" onClick={sil} disabled={busy}>
                {busy ? 'Siliniyor…' : 'Sil'}
              </button>
            </>
          }
        >
          <Alert>{silErr}</Alert>
          <p>“{silinecek.ad_soyad}” hesabı kalıcı olarak silinecek. Bu işlem geri alınamaz.</p>
        </Modal>
      )}
    </section>
  )
}
