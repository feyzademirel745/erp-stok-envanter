import { Badge } from '../components/ui'
import YeniUrunModal from '../components/YeniUrunModal'
import { ROLE } from '../roles'

const ALL = [ROLE.ADMIN, ROLE.DEPO, ROLE.SATINALMA]
const pick = (list, key, id) => (list || []).find((x) => x[key] === id)
const opts = (list, value, label) => (list || []).map((x) => ({ value: x[value], label: x[label] }))

// Yetkiler backend (main.py) ile birebir aynı tutuldu.
export const CRUD_PAGES = [
  {
    path: 'urunler',
    title: 'Ürünler',
    itemName: 'ürün',
    endpoint: '/urunler',
    idKey: 'urun_id',
    viewRoles: ALL,
    writeRoles: [ROLE.ADMIN, ROLE.DEPO],
    deleteRoles: [ROLE.ADMIN],
    lookups: {
      kategoriler: '/kategoriler',
      tedarikciler: '/tedarikciler',
      depolar: '/depolar',
      lokasyonlar: '/lokasyonlar',
      envanter: '/envanter/detay',
    },
    NewModal: YeniUrunModal,
    searchKeys: ['urun_adi', 'stok_kodu', 'barkod'],
    rowLabel: (r) => r.urun_adi,
    silUyarisi:
      'kaydı silinecek. Stok geçmişi (lot, hareket, sipariş) varsa ürün silinmez, arşivlenir: listelerden kalkar, geçmiş kayıtları ve raporları korunur. Stokta ürün varsa önce stoğu sıfırlamanız gerekir.',
    columns: [
            {
        key: 'gorsel_url',
        label: 'Görsel',
        render: (r) =>
          r.gorsel_url ? (
            <a href={r.gorsel_url} target="_blank" rel="noreferrer" title="Büyük aç">
              <img
                src={r.gorsel_url}
                alt={r.urun_adi}
                referrerPolicy="no-referrer"
                style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 6, display: 'block' }}
                onError={(e) => {
                  e.currentTarget.replaceWith(document.createTextNode('Açılamadı'))
                }}
              />
            </a>
          ) : (
            '—'
          ),
      },
      { key: 'stok_kodu', label: 'Stok kodu' },
      { key: 'urun_adi', label: 'Ürün adı' },
      { key: 'barkod', label: 'Barkod' },
      {
        key: 'depo_stok',
        label: 'Depo ve stok',
        render: (r, lk) => {
          const satirlar = (lk.envanter || []).filter((e) => e.urun_id === r.urun_id)
          if (!satirlar.length) return <Badge tone="warning">Depoda yok</Badge>
          const depoya = {}
          satirlar.forEach((e) => {
            depoya[e.depo_adi] = (depoya[e.depo_adi] || 0) + e.miktar
          })
          return (
            <span>
              {Object.entries(depoya).map(([depo, miktar]) => (
                <span key={depo} style={{ display: 'block' }}>
                  {depo}: {miktar} {r.birim}
                </span>
              ))}
            </span>
          )
        },
      },
      {
        key: 'kategori_id',
        label: 'Kategori',
        render: (r, lk) => pick(lk.kategoriler, 'kategori_id', r.kategori_id)?.kategori_adi ?? '—',
      },
      {
        key: 'tedarikci_id',
        label: 'Tedarikçi',
        render: (r, lk) => pick(lk.tedarikciler, 'tedarikci_id', r.tedarikci_id)?.firma_adi ?? '—',
      },
      { key: 'birim', label: 'Birim' },
      {
        key: 'skt_takipli',
        label: 'SKT',
        render: (r) => (r.skt_takipli ? <Badge tone="info">Takipli</Badge> : '—'),
      },
      { key: 'kritik_stok_esigi', label: 'Kritik eşik', align: 'right' },
    ],
    fields: [
      { name: 'stok_kodu', label: 'Stok kodu', required: true },
      { name: 'barkod', label: 'Barkod', required: true },
      { name: 'urun_adi', label: 'Ürün adı', required: true, wide: true },
      {
        name: 'kategori_id',
        label: 'Kategori',
        type: 'select',
        numeric: true,
        required: true,
        options: (lk) => opts(lk.kategoriler, 'kategori_id', 'kategori_adi'),
      },
      {
        name: 'tedarikci_id',
        label: 'Tedarikçi',
        type: 'select',
        numeric: true,
        options: (lk) => opts(lk.tedarikciler, 'tedarikci_id', 'firma_adi'),
      },
      { name: 'birim', label: 'Birim', required: true, placeholder: 'adet, kg, koli' },
      { name: 'kdv_orani', label: 'KDV oranı (%)', type: 'number', step: '0.01', min: 0, required: true, default: 20 },
      { name: 'kritik_stok_esigi', label: 'Kritik stok eşiği', type: 'number', min: 0, required: true, default: 10 },
      { name: 'gorsel_url', label: 'Görsel adresi', wide: true },
      {
        name: 'skt_takipli',
        label: 'SKT takipli ürün',
        type: 'checkbox',
        default: false,
        wide: true,
        help: 'İşaretliyse depoya girişte üretim tarihi ve son kullanma tarihi zorunludur. İşaretli değilse bu alanlar hiç sorulmaz.',
      },
    ],
  },
  {
    path: 'kategoriler',
    title: 'Kategoriler',
    itemName: 'kategori',
    endpoint: '/kategoriler',
    idKey: 'kategori_id',
    viewRoles: ALL,
    writeRoles: [ROLE.ADMIN, ROLE.DEPO],
    deleteRoles: [ROLE.ADMIN],
    searchKeys: ['kategori_adi', 'aciklama'],
    rowLabel: (r) => r.kategori_adi,
    columns: [
      { key: 'kategori_adi', label: 'Kategori adı' },
      { key: 'aciklama', label: 'Açıklama' },
      {
        key: 'skt_takipli',
        label: 'SKT takibi',
        render: (r) => (r.skt_takipli ? <Badge tone="info">Takipli</Badge> : '—'),
      },
    ],
    fields: [
      { name: 'kategori_adi', label: 'Kategori adı', required: true, wide: true },
      { name: 'aciklama', label: 'Açıklama', type: 'textarea', wide: true },
      {
        name: 'skt_takipli',
        label: 'SKT takipli kategori (varsayılan)',
        type: 'checkbox',
        default: false,
        wide: true,
        help: 'İşaretliyse bu kategoriye eklenen yeni ürünlerde son kullanma tarihi takibi varsayılan olarak açık gelir (gıda, ilaç gibi). Ürün bazında değiştirilebilir.',
      },
    ],
  },
  {
    path: 'tedarikciler',
    title: 'Tedarikçiler',
    itemName: 'tedarikçi',
    endpoint: '/tedarikciler',
    idKey: 'tedarikci_id',
    viewRoles: ALL,
    writeRoles: [ROLE.ADMIN, ROLE.SATINALMA],
    deleteRoles: [ROLE.ADMIN],
    searchKeys: ['firma_adi', 'ilgili_kisi', 'eposta', 'telefon'],
    rowLabel: (r) => r.firma_adi,
    columns: [
      { key: 'firma_adi', label: 'Firma' },
      { key: 'ilgili_kisi', label: 'İlgili kişi' },
      { key: 'telefon', label: 'Telefon' },
      { key: 'eposta', label: 'E-posta' },
    ],
    fields: [
      { name: 'firma_adi', label: 'Firma adı', required: true, wide: true },
      { name: 'ilgili_kisi', label: 'İlgili kişi' },
      { name: 'telefon', label: 'Telefon', type: 'tel' },
      { name: 'eposta', label: 'E-posta', type: 'email', wide: true },
      { name: 'adres', label: 'Adres', type: 'textarea', wide: true },
    ],
  },
  {
    path: 'depolar',
    title: 'Depolar',
    itemName: 'depo',
    endpoint: '/depolar',
    idKey: 'depo_id',
    viewRoles: ALL,
    writeRoles: [ROLE.ADMIN, ROLE.DEPO],
    deleteRoles: [ROLE.ADMIN],
    lookups: { envanter: '/envanter/detay' },
    searchKeys: ['depo_adi', 'lokasyon_tipi'],
    rowLabel: (r) => r.depo_adi,
    columns: [
      { key: 'depo_adi', label: 'Depo adı' },
      { key: 'lokasyon_tipi', label: 'Lokasyon tipi' },
      {
        key: 'kapasite',
        label: 'Kapasite (adet)',
        align: 'right',
        render: (r) => (r.kapasite ? Number(r.kapasite).toLocaleString('tr-TR') : '—'),
      },
      {
        key: 'doluluk',
        label: 'Doluluk',
        render: (r, lk) => {
          if (!r.kapasite) return 'Sınırsız'
          const stok = (lk.envanter || []).filter((e) => e.depo_id === r.depo_id).reduce((s, e) => s + e.miktar, 0)
          const oran = Math.round((stok / r.kapasite) * 100)
          return (
            <Badge tone={oran >= 90 ? 'danger' : oran >= 75 ? 'warning' : 'success'}>
              {stok.toLocaleString('tr-TR')} / {Number(r.kapasite).toLocaleString('tr-TR')} (%{oran})
            </Badge>
          )
        },
      },
    ],
    fields: [
      { name: 'depo_adi', label: 'Depo adı', required: true },
      { name: 'lokasyon_tipi', label: 'Lokasyon tipi', placeholder: 'Ana depo, soğuk hava…' },
      {
        name: 'kapasite',
        label: 'Kapasite (adet)',
        type: 'number',
        min: 1,
        wide: true,
        help: 'Depoda tutulabilecek toplam adet. Boş bırakırsan sınırsız olur. Kapasiteyi aşacak giriş ve sevkiyatlar kabul edilmez; kapasite mevcut stoktan düşük girilemez.',
      },
    ],
  },
  {
    path: 'lokasyonlar',
    title: 'Lokasyonlar',
    itemName: 'lokasyon',
    endpoint: '/lokasyonlar',
    idKey: 'lokasyon_id',
    viewRoles: ALL,
    writeRoles: [ROLE.ADMIN, ROLE.DEPO],
    deleteRoles: [ROLE.ADMIN],
    lookups: { depolar: '/depolar' },
    searchKeys: ['lokasyon_kodu', 'koridor', 'raf', 'goz_kat'],
    rowLabel: (r) => r.lokasyon_kodu,
    columns: [
      {
        key: 'depo_id',
        label: 'Depo',
        render: (r, lk) => pick(lk.depolar, 'depo_id', r.depo_id)?.depo_adi ?? '—',
      },
      { key: 'koridor', label: 'Koridor' },
      { key: 'raf', label: 'Raf' },
      { key: 'goz_kat', label: 'Göz / kat' },
      { key: 'lokasyon_kodu', label: 'Lokasyon kodu' },
    ],
    fields: [
      {
        name: 'depo_id',
        label: 'Depo',
        type: 'select',
        numeric: true,
        required: true,
        wide: true,
        options: (lk) => opts(lk.depolar, 'depo_id', 'depo_adi'),
      },
      { name: 'koridor', label: 'Koridor', required: true, placeholder: 'A' },
      { name: 'raf', label: 'Raf', required: true, placeholder: '03' },
      { name: 'goz_kat', label: 'Göz / kat', required: true, placeholder: '2' },
      { name: 'lokasyon_kodu', label: 'Lokasyon kodu', required: true, placeholder: 'A-03-2' },
    ],
  },
]
