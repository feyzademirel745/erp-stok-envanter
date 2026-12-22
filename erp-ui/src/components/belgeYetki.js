import { ROLE } from '../roles'

export const IRSALIYE_ROLLERI = [ROLE.ADMIN, ROLE.DEPO]
export const MAL_KABUL_ROLLERI = [ROLE.ADMIN, ROLE.DEPO, ROLE.SATINALMA]
export const STOK_LISTESI_ROLLERI = [ROLE.ADMIN, ROLE.DEPO, ROLE.SATINALMA]

// türe göre üretilecek belge
export function belgeTuru(hareketTuru) {
  if (hareketTuru === 'giris') return 'mal-kabul'
  if (hareketTuru === 'cikis' || hareketTuru === 'transfer') return 'irsaliye'
  return null
}

export function belgeYetkisi(role, hareketTuru) {
  const tur = belgeTuru(hareketTuru)
  if (tur === 'irsaliye') return IRSALIYE_ROLLERI.includes(role)
  if (tur === 'mal-kabul') return MAL_KABUL_ROLLERI.includes(role)
  return false
}
