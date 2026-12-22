export const ROLE = {
  ADMIN: 'admin',
  DEPO: 'depo_sorumlusu',
  SATINALMA: 'satin_alma_uzmani',
}

export const ROLE_LABEL = {
  admin: 'Sistem Yöneticisi',
  depo_sorumlusu: 'Depo Sorumlusu',
  satin_alma_uzmani: 'Satın Alma Uzmanı',
}

// Veritabanındaki rol değerleri farklıysa yalnızca buradaki value'ları değiştirin.
export const ROLE_OPTIONS = [
  { value: 'Sistem Yöneticisi', label: ROLE_LABEL.admin },
  { value: 'Depo Sorumlusu', label: ROLE_LABEL.depo_sorumlusu },
  { value: 'Satın Alma Uzmanı', label: ROLE_LABEL.satin_alma_uzmani },
]

export const ALL_ROLES = [ROLE.ADMIN, ROLE.DEPO, ROLE.SATINALMA]

const clean = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .trim()
    .replace(/\s+/g, '_')

const MAP = {
  admin: ROLE.ADMIN,
  sistem_yoneticisi: ROLE.ADMIN,
  depo_sorumlusu: ROLE.DEPO,
  satin_alma_uzmani: ROLE.SATINALMA,
}

export const normalizeRole = (r) => MAP[clean(r)] || null
