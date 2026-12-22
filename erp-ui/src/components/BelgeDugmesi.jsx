import { useState } from 'react'
import { FileText } from 'lucide-react'
import { download } from '../api'
import { useAuth } from '../auth'
import { belgeTuru, belgeYetkisi } from './belgeYetki'

export default function BelgeDugmesi({ hareketId, hareketTuru, onHata, className = 'btn btn-ghost btn-sm' }) {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const tur = belgeTuru(hareketTuru)
  if (!tur || !belgeYetkisi(user.role, hareketTuru)) return null

  const irsaliye = tur === 'irsaliye'
  const tikla = async () => {
    setBusy(true)
    if (onHata) onHata('')
    try {
      const ad = `${irsaliye ? 'IRS' : 'MKF'}-${String(hareketId).padStart(6, '0')}.pdf`
      await download(`/belgeler/${tur}/${hareketId}`, ad, { ac: true })
    } catch (e) {
      if (onHata) onHata(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <button type="button" className={className} onClick={tikla} disabled={busy}>
      <FileText size={14} aria-hidden="true" /> {busy ? 'Hazırlanıyor…' : irsaliye ? 'İrsaliye' : 'Mal kabul fişi'}
    </button>
  )
}
