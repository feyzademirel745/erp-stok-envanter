import { useEffect, useState } from 'react'

const fmtTarih = new Intl.DateTimeFormat('tr-TR', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
})
const fmtSaat = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })

export default function Clock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  return (
    <time className="clock" dateTime={now.toISOString()}>
      <span className="clock-date">{fmtTarih.format(now)}</span>
      <span className="clock-time">{fmtSaat.format(now)}</span>
    </time>
  )
}
