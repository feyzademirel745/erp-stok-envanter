const BASE = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const TOKEN_KEY = 'erp_token'
const USER_KEY = 'erp_user'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  },
}

let onUnauthorized = () => {}
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn
}

function errorText(data, status) {
  if (data && typeof data === 'object') {
    if (typeof data.hata === 'string') return data.hata
    if (typeof data.detail === 'string') return data.detail
    if (Array.isArray(data.detail)) {
      return data.detail.map((d) => `${(d.loc || []).slice(1).join('.')}: ${d.msg}`).join(' | ')
    }
  }
  return `Sunucu hatası (${status})`
}

async function request(method, path, body) {
  const headers = { 'Content-Type': 'application/json' }
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`

  let res
  try {
    res = await fetch(BASE + path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new Error('Sunucuya ulaşılamadı. API çalışıyor mu ve CORS izni verildi mi?')
  }

  let data = null
  try {
    data = await res.json()
  } catch {
    /* boş yanıt */
  }

  const sessionDead =
    res.status === 401 || (data && typeof data.hata === 'string' && /Token|kimlik/i.test(data.hata))
  if (sessionDead && token) {
    onUnauthorized()
    throw new Error('Oturum süresi doldu, lütfen yeniden giriş yapın.')
  }
  if (!res.ok || (data && typeof data.hata === 'string')) {
    throw new Error(errorText(data, res.status))
  }
  return data
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b) => request('POST', p, b),
  put: (p, b) => request('PUT', p, b),
  del: (p) => request('DELETE', p),
}

export const asList = (d) => (Array.isArray(d) ? d : [])

// Dosya indirme / PDF açma. 
export async function download(path, dosyaAdi, { ac = false } = {}) {
  const token = tokenStore.get()
  const headers = {}
  if (token) headers.Authorization = `Bearer ${token}`
  const pencere = ac ? window.open('', '_blank') : null
  const kapat = () => {
    if (pencere) pencere.close()
  }

  let res
  try {
    res = await fetch(BASE + path, { headers })
  } catch {
    kapat()
    throw new Error('Sunucuya ulaşılamadı. API çalışıyor mu ve CORS izni verildi mi?')
  }

  const tur = res.headers.get('content-type') || ''
  if (!res.ok || tur.includes('application/json')) {
    kapat()
    let data = null
    try {
      data = await res.json()
    } catch {
      /* boş yanıt */
    }
    const oturumBitti =
      res.status === 401 || (data && typeof data.hata === 'string' && /Token|kimlik/i.test(data.hata))
    if (oturumBitti && token) {
      onUnauthorized()
      throw new Error('Oturum süresi doldu, lütfen yeniden giriş yapın.')
    }
    throw new Error(errorText(data, res.status))
  }

  const blob = await res.blob()
  const url = URL.createObjectURL(blob)
  const cd = res.headers.get('content-disposition') || ''
  const eslesme = /filename="?([^";]+)"?/i.exec(cd)
  const ad = eslesme ? eslesme[1] : dosyaAdi
  if (pencere) {
    pencere.location.href = url
  } else {
    const a = document.createElement('a')
    a.href = url
    a.download = ad
    document.body.appendChild(a)
    a.click()
    a.remove()
  }
  setTimeout(() => URL.revokeObjectURL(url), 120000)
}
