import { useState } from 'react'
import { useAuth } from '../auth'
import { Alert, Brand } from '../components/ui'
import SifreAlani from '../components/SifreAlani'

// Raf gözlerini temsil eden dizin
const FULL = new Set([0, 1, 3, 6, 8, 9, 11, 14, 16, 17, 20, 22, 25, 26, 29, 31, 33, 35, 36, 38])
const LOW = new Set([6, 25])

export default function Login() {
  const { login } = useAuth()
  const [eposta, setEposta] = useState('')
  const [sifre, setSifre] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await login(eposta.trim(), sifre)
    } catch (ex) {
      setErr(ex.message)
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <section className="login-art">
        <Brand />
        <div>
          <h1>Depodaki her kalem, tek panelde.</h1>
          <p>Stok hareketleri, raf lokasyonları ve satın alma önerileri aynı yerde.</p>
        </div>
        <div>
          <div className="rack" aria-hidden="true">
            {Array.from({ length: 40 }, (_, i) => (
              <span key={i} className={'bay' + (LOW.has(i) ? ' low' : FULL.has(i) ? ' full' : '')} />
            ))}
          </div>
          <p className="legend">
            <span className="legend-item">
              <i className="bay full" /> Dolu göz
            </span>
            <span className="legend-item">
              <i className="bay low" /> Kritik seviye
            </span>
          </p>
        </div>
      </section>

      <section className="login-form">
        <form onSubmit={submit}>
          <h2>Oturum aç</h2>
          <p className="sub">Hesabınızla devam edin.</p>
          <Alert>{err}</Alert>
          <div className="field">
            <label htmlFor="eposta">E-posta</label>
            <input
              id="eposta"
              type="email"
              required
              autoComplete="username"
              value={eposta}
              onChange={(e) => setEposta(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="sifre">Şifre</label>
            <SifreAlani id="sifre" value={sifre} onChange={(e) => setSifre(e.target.value)} />
          </div>
          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy ? 'Giriş yapılıyor…' : 'Giriş yap'}
          </button>
          <p className="sub" style={{ marginTop: 18, textAlign: 'center' }}>
            Hesabınız yeni mi açıldı? Size iletilen bağlantıyı açarak şifrenizi belirleyin.
          </p>
        </form>
      </section>
    </div>
  )
}
