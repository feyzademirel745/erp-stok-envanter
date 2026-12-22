import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import {
  ArrowLeftRight,
  Boxes,
  Calculator,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  Tags,
  Truck,
  Users,
  Warehouse,
} from 'lucide-react'
import { useAuth } from '../auth'
import { ALL_ROLES, ROLE, ROLE_LABEL } from '../roles'
import { CRUD_PAGES } from '../pages/crudConfigs'
import { Brand } from './ui'
import Clock from './Clock'
import Bildirimler from './Bildirimler'

const EXTRA = {
  envanter: { path: 'envanter', title: 'Envanter', viewRoles: ALL_ROLES },
  'stok-hareketleri': { path: 'stok-hareketleri', title: 'Stok hareketleri', viewRoles: ALL_ROLES },
  siparisler: { path: 'siparisler', title: 'Satın alma siparişleri', viewRoles: ALL_ROLES },
  maliyet: { path: 'maliyet', title: 'Maliyet raporu', viewRoles: ALL_ROLES },
  kullanicilar: { path: 'kullanicilar', title: 'Kullanıcılar', viewRoles: [ROLE.ADMIN] },
}

const ICONS = {
  envanter: Boxes,
  'stok-hareketleri': ArrowLeftRight,
  urunler: Package,
  kategoriler: Tags,
  tedarikciler: Truck,
  siparisler: ClipboardList,
  maliyet: Calculator,
  depolar: Warehouse,
  lokasyonlar: MapPin,
  kullanicilar: Users,
}

const GROUPS = [
  { label: 'Stok', paths: ['envanter', 'stok-hareketleri', 'maliyet', 'urunler', 'kategoriler'] },
  { label: 'Depo', paths: ['depolar', 'lokasyonlar'] },
  { label: 'Tedarik', paths: ['tedarikciler', 'siparisler'] },
  { label: 'Yönetim', paths: ['kullanicilar'] },
]

const PAGES = { ...Object.fromEntries(CRUD_PAGES.map((p) => [p.path, p])), ...EXTRA }
const linkClass = ({ isActive }) => 'nav-link' + (isActive ? ' active' : '')

export default function Layout() {
  const { user, logout } = useAuth()
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const initials = (user.ad || '?')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toLocaleUpperCase('tr-TR')

  return (
    <div className="shell">
      <header className="topbar">
        <button type="button" className="icon-btn" onClick={() => setOpen(true)} aria-label="Menüyü aç">
          <Menu size={22} />
        </button>
        <Brand />
        <Clock />
        <Bildirimler />
      </header>

      {open && <div className="scrim" onClick={close} />}

      <aside className={`sidebar${open ? ' open' : ''}`}>
        <Brand />

        <nav className="nav" aria-label="Ana menü">
          <NavLink to="/" end className={linkClass} onClick={close}>
            <LayoutDashboard size={18} aria-hidden="true" /> Genel durum
          </NavLink>

          {GROUPS.map((g) => {
            const visible = g.paths.map((p) => PAGES[p]).filter((p) => p && p.viewRoles.includes(user.role))
            if (!visible.length) return null
            return (
              <div key={g.label}>
                <div className="nav-group">{g.label}</div>
                {visible.map((p) => {
                  const Icon = ICONS[p.path]
                  return (
                    <NavLink key={p.path} to={`/${p.path}`} className={linkClass} onClick={close}>
                      <Icon size={18} aria-hidden="true" /> {p.title}
                    </NavLink>
                  )
                })}
              </div>
            )
          })}
        </nav>

        <div className="me">
          <span className="avatar" aria-hidden="true">
            {initials}
          </span>
          <span className="me-info">
            <strong>{user.ad}</strong>
            <small>{ROLE_LABEL[user.role] ?? user.rawRole}</small>
          </span>
          <button type="button" className="icon-btn" onClick={logout} aria-label="Çıkış yap" title="Çıkış yap">
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <main className="content">
        <div className="statusbar">
          <Clock />
          <Bildirimler />
        </div>
        <Outlet />
      </main>
    </div>
  )
}
