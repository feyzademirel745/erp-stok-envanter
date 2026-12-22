
const GUN = 86400000

// SKT geçtiyse negatif. Tarih yoksa null.
export function kalanGun(tarih) {
  if (!tarih) return null
  const bugun = new Date()
  bugun.setHours(0, 0, 0, 0)
  return Math.ceil((new Date(String(tarih).slice(0, 10) + 'T00:00:00') - bugun) / GUN)
}

// Kritik stok ürün bazında değerlendirilir
export function kritikUrunler(satirlar) {
  const harita = new Map()
  for (const r of satirlar) {
    const k = harita.get(r.urun_id) || {
      urun_id: r.urun_id,
      urun_adi: r.urun_adi,
      stok_kodu: r.stok_kodu,
      birim: r.birim,
      esik: r.kritik_stok_esigi,
      toplam: 0,
      depolar: {},
    }
    k.toplam += r.miktar
    k.depolar[r.depo_adi] = (k.depolar[r.depo_adi] || 0) + r.miktar
    harita.set(r.urun_id, k)
  }
  return [...harita.values()]
    .filter((k) => k.toplam <= k.esik)
    .sort((a, b) => a.toplam / (a.esik || 1) - b.toplam / (b.esik || 1))
}

//  SKT'si en acil olan başta olur
export function yaklasanSkt(satirlar, gun = 30) {
  return satirlar
    .filter((r) => r.miktar > 0 && r.skt_takipli !== false)
    .map((r) => ({ ...r, kalan: kalanGun(r.son_kullanma_tarihi) }))
    .filter((r) => r.kalan !== null && r.kalan <= gun)
    .sort((a, b) => a.kalan - b.kalan)
}
