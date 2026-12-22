import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BrowserMultiFormatReader } from '@zxing/browser'
import { BarcodeFormat, DecodeHintType } from '@zxing/library'
import { Alert, Modal } from './ui'

// Depo ortamında yaygın barkod türleri ve QR 
const FORMATLAR = [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.ITF,
  BarcodeFormat.CODE_93,
  BarcodeFormat.CODABAR,
  BarcodeFormat.RSS_14,
  BarcodeFormat.QR_CODE,
  BarcodeFormat.DATA_MATRIX,
  BarcodeFormat.AZTEC,
  BarcodeFormat.PDF_417,
]

function kameraHatasi(e) {
  switch (e && e.name) {
    case 'NotAllowedError':
      return 'Kamera izni verilmedi. Adres çubuğundaki kamera simgesinden izin verip yeniden deneyin.'
    case 'NotFoundError':
      return 'Bu cihazda kamera bulunamadı.'
    case 'NotReadableError':
      return 'Kamera başka bir uygulama tarafından kullanılıyor.'
    case 'OverconstrainedError':
      return 'Seçilen kamera kullanılamıyor, başka bir kamera deneyin.'
    default:
      return `Kamera başlatılamadı${e && e.message ? `: ${e.message}` : '.'}`
  }
}

// okunan her yeni kod için çağrılır
export default function BarkodTarayici({ onDetected, onClose, title = 'Barkod / QR okut', mesaj = '' }) {
  const videoRef = useRef(null)
  const sonRef = useRef({ kod: '', zaman: 0 })
  const bildirRef = useRef(onDetected)
  const sira = useRef(Promise.resolve())
  bildirRef.current = onDetected

  const [aygitlar, setAygitlar] = useState([])
  const [aygitId, setAygitId] = useState('')
  const [hata, setHata] = useState('')
  const [hazir, setHazir] = useState(false)
  const [manuel, setManuel] = useState('')
  const [fenerVar, setFenerVar] = useState(false)
  const [fener, setFener] = useState(false)
  const [ipucu, setIpucu] = useState(false)
  const kontrolRef = useRef(null)

  // Aynı kodu art arda okumayı (2,5 sn içinde) engeller
  const kodVer = (ham) => {
    const kod = String(ham || '').trim()
    if (!kod) return
    const simdi = Date.now()
    if (kod === sonRef.current.kod && simdi - sonRef.current.zaman < 2500) return
    sonRef.current = { kod, zaman: simdi }
    if (navigator.vibrate) navigator.vibrate(60)
    bildirRef.current(kod)
  }
  useEffect(() => {
    const kapat = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', kapat, true)
    return () => window.removeEventListener('keydown', kapat, true)
  }, [onClose])

  // Kamera başlatma/durdurma işlemleri sıraya olur
  useEffect(() => {
    let iptal = false
    let kontrol = null
    setHazir(false)
    setHata('')

    sira.current = sira.current.then(async () => {
      if (iptal) return
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setHata('Bu tarayıcıda kamera kullanılamıyor ya da sayfa güvenli bağlantıda (HTTPS) değil. Kodu elle girebilirsiniz.')
        return
      }
      try {
        const ipuclari = new Map()
        ipuclari.set(DecodeHintType.POSSIBLE_FORMATS, FORMATLAR)
        ipuclari.set(DecodeHintType.TRY_HARDER, true)
       
        const okuyucu = new BrowserMultiFormatReader(ipuclari, {
          delayBetweenScanAttempts: 80,
          delayBetweenScanSuccess: 300,
        })
        // Düşük çözünürlük en sık okuyamama sebebi
        const video = { width: { ideal: 1280 }, height: { ideal: 720 }, advanced: [{ focusMode: 'continuous' }] }
        if (aygitId) video.deviceId = { exact: aygitId }
        else video.facingMode = { ideal: 'environment' }
        const c = await okuyucu.decodeFromConstraints({ video, audio: false }, videoRef.current, (sonuc) => {
          if (sonuc) kodVer(sonuc.getText())
        })
        if (iptal) {
          c.stop()
          return
        }
        kontrol = c
        kontrolRef.current = c
        setFenerVar(typeof c.switchTorch === 'function')
        setFener(false)
        setHazir(true)
        try {
          const liste = await BrowserMultiFormatReader.listVideoInputDevices()
          if (!iptal) setAygitlar(liste)
        } catch {
         }
      } catch (e) {
        if (!iptal) setHata(kameraHatasi(e))
      }
    })

    return () => {
      iptal = true
      sira.current = sira.current.then(() => {
        if (kontrol) {
          kontrol.stop()
          kontrol = null
          kontrolRef.current = null
        }
      })
    }
  }, [aygitId])

  //okunamıyorsa kullanıcıya ipuçlarını gösterir
  useEffect(() => {
    if (!hazir) return undefined
    setIpucu(false)
    const t = setTimeout(() => setIpucu(true), 8000)
    return () => clearTimeout(t)
  }, [hazir, aygitId])

  const fenerDegistir = async () => {
    try {
      await kontrolRef.current.switchTorch(!fener)
      setFener(!fener)
    } catch {
      setFener(false)
    }
  }

  const manuelGonder = () => {
    kodVer(manuel)
    setManuel('')
  }

  return createPortal(
    <Modal title={title} onClose={onClose}>
      <Alert>{mesaj}</Alert>
      <Alert>{hata}</Alert>

      {!hata && (
        <div className="scan-wrap">
          <video ref={videoRef} className="scan-video" playsInline muted />
          <div className="scan-frame" aria-hidden="true">
            <i className="scan-line" />
          </div>
          {!hazir && <div className="scan-wait">Kamera açılıyor…</div>}
        </div>
      )}

      {!hata && hazir && fenerVar && (
        <p style={{ margin: '10px 0 0' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={fenerDegistir}>
            {fener ? 'Feneri kapat' : 'Feneri aç'}
          </button>
        </p>
      )}

      {!hata && ipucu && (
        <p className="hint" style={{ margin: '10px 0 0' }}>
          Okunmuyorsa: barkodu çerçevenin ortasına, kameradan yaklaşık 15–25 cm uzakta ve sabit tutun. Işık yansıması ve
          bulanıklık okumayı engeller; telefon ekranındaki barkodlarda parlaklığı artırıp ekranı kameraya dik tutun.
          Bilgisayar kameralarında netlik için barkodu biraz ileri geri oynatın.
        </p>
      )}

      {aygitlar.length > 1 && (
        <div className="field" style={{ marginTop: 12, marginBottom: 0 }}>
          <label htmlFor="kamera-sec">Kamera</label>
          <select id="kamera-sec" value={aygitId} onChange={(e) => setAygitId(e.target.value)}>
            <option value="">Arka kamera (otomatik)</option>
            {aygitlar.map((a, i) => (
              <option key={a.deviceId} value={a.deviceId}>
                {a.label || `Kamera ${i + 1}`}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="field" style={{ marginTop: 14, marginBottom: 0 }}>
        <label htmlFor="manuel-kod">Kodu elle gir ya da USB / Bluetooth okuyucu ile okut</label>
        <div className="input-row">
          <input
            id="manuel-kod"
            autoFocus={Boolean(hata)}
            autoComplete="off"
            placeholder="Barkod veya stok kodu"
            value={manuel}
            onChange={(e) => setManuel(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                manuelGonder()
              }
            }}
          />
          <button type="button" className="btn btn-primary" onClick={manuelGonder}>
            Ara
          </button>
        </div>
      </div>
    </Modal>,
    document.body
  )
}
