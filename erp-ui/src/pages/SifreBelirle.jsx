import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api'
import { Alert, Brand } from '../components/ui'
import SifreAlani from '../components/SifreAlani'

// Kullanıcının kendi şifresini belirlediği sayfa.
export default function SifreBelirle() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const urlEposta = params.get('eposta') || ''
  const urlKod = params.get('kod') || ''
  const baglantiyla = Boolean(urlEposta && urlKod)

  const [eposta, setEposta] = useState(urlEposta)
  const [kod, setKod] = useState(urlKod)
  const [sifre, setSifre] = useState('')
  const [tekrar, setTekrar] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [tamam, setTamam] = useState(false)

  const kurallar = [
    { ok: sifre.length >= 8, metin: 'En az 8 karakter' },
    { ok: /[A-Za-zÇĞİÖŞÜçğıöşü]/.test(sifre), metin: 'En az bir harf' },
    { ok: /\d/.test(sifre), metin: 'En az bir rakam' },
    { ok: sifre.length > 0 && sifre === tekrar, metin: 'Şifreler eşleşiyor' },
  ]
  const hazir = kurallar.every((k) => k.ok)

  const gonder = async (e) => {
    e.preventDefault()
    if (!hazir) return
    setBusy(true)
    setErr('')
    try {
      await api.post('/sifre-belirle', { eposta: eposta.trim(), kod: kod.trim(), yeni_sifre: sifre })
      setTamam(true)
    } catch (ex) {
      setErr(ex.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <section className="login-art">
        <Brand />
        <div>
          <h1>Hesabınız hazır, şifrenizi siz belirleyin.</h1>
          <p>Şifreniz yalnızca size aittir. Yöneticiler dahil kimse göremez ve değiştiremez.</p>
        </div>
        <p className="legend">Güvenliğiniz için bağlantı tek kullanımlıktır ve süreli geçerlidir.</p>
      </section>

      <section className="login-form">
        {tamam ? (
          <div style={{ width: 'min(380px, 100%)' }}>
            <h2>Şifreniz belirlendi</h2>
            <p className="sub" style={{ marginBottom: 22 }}>
              Artık e-posta adresiniz ve yeni şifrenizle giriş yapabilirsiniz.
            </p>
            <button type="button" className="btn btn-primary btn-block" onClick={() => navigate('/giris')}>
              Giriş ekranına git
            </button>
          </div>
        ) : (
          <form onSubmit={gonder}>
            <h2>Şifrenizi belirleyin</h2>
            <p className="sub">
                {baglantiyla
                ? `${urlEposta} hesabı için yeni bir şifre oluşturun.`
                : 'Bu sayfa size iletilen bağlantıyla açılır. Bağlantınız yoksa yöneticinizden isteyin.'}
            </p>
            <Alert>{err}</Alert>

            <div className="field">
              <label htmlFor="sb-sifre">Yeni şifre</label>
              <SifreAlani id="sb-sifre" autoComplete="new-password" value={sifre} onChange={(ev) => setSifre(ev.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="sb-tekrar">Yeni şifre (tekrar)</label>
              <SifreAlani id="sb-tekrar" autoComplete="new-password" value={tekrar} onChange={(ev) => setTekrar(ev.target.value)} />
            </div>

            <ul style={{ listStyle: 'none', margin: '0 0 16px', padding: 0, fontSize: '0.88rem' }}>
              {kurallar.map((k) => (
                <li key={k.metin} style={{ color: k.ok ? 'var(--yesil)' : 'var(--soluk)' }}>
                  {k.ok ? '✓' : '○'} {k.metin}
                </li>
              ))}
            </ul>

            <button type="submit" className="btn btn-primary btn-block" disabled={busy || !hazir || !baglantiyla}>
              {busy ? 'Kaydediliyor…' : 'Şifremi belirle'}
            </button>
            <p className="sub" style={{ marginTop: 16, textAlign: 'center' }}>
              <Link to="/giris" style={{ color: 'var(--mavi)' }}>
                Giriş ekranına dön
              </Link>
            </p>
          </form>
        )}
      </section>
    </div>
  )
}
