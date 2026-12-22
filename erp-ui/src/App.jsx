import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import { ALL_ROLES, ROLE } from './roles'
import Layout from './components/Layout'
import CrudPage from './components/CrudPage'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Envanter from './pages/Envanter'
import StokHareketleri from './pages/StokHareketleri'
import Siparisler from './pages/Siparisler'
import Kullanicilar from './pages/Kullanicilar'
import SifreBelirle from './pages/SifreBelirle'
import MaliyetRaporu from './pages/MaliyetRaporu'
import { CRUD_PAGES } from './pages/crudConfigs'

function Protected() {
  const { user } = useAuth()
  return user ? <Layout /> : <Navigate to="/giris" replace />
}

function RoleGate({ roles, children }) {
  const { user } = useAuth()
  if (roles.includes(user.role)) return children
  return (
    <div className="panel empty">
      <h1>Bu sayfaya erişim yetkiniz yok</h1>
      <p>
        {user.role
          ? 'Rolünüz bu bölümü görüntüleyemiyor.'
          : `Rol bilgisi tanınmadı (“${user.rawRole}”). Veritabanındaki rol adlarını kontrol edin.`}
      </p>
    </div>
  )
}

export default function App() {
  const { user } = useAuth()
  return (
    <Routes>
      <Route path="/giris" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/sifre-belirle" element={<SifreBelirle />} />
      <Route element={<Protected />}>
        <Route index element={<Dashboard />} />
        <Route
          path="envanter"
          element={
            <RoleGate roles={ALL_ROLES}>
              <Envanter />
            </RoleGate>
          }
        />
        <Route
          path="stok-hareketleri"
          element={
            <RoleGate roles={ALL_ROLES}>
              <StokHareketleri />
            </RoleGate>
          }
        />
        <Route
          path="siparisler"
          element={
            <RoleGate roles={ALL_ROLES}>
              <Siparisler />
            </RoleGate>
          }
        />
        <Route
          path="maliyet"
          element={
            <RoleGate roles={ALL_ROLES}>
              <MaliyetRaporu />
            </RoleGate>
          }
        />
        <Route
          path="kullanicilar"
          element={
            <RoleGate roles={[ROLE.ADMIN]}>
              <Kullanicilar />
            </RoleGate>
          }
        />
        {CRUD_PAGES.map((p) => (
          <Route
            key={p.path}
            path={p.path}
            element={
              <RoleGate key={p.path} roles={p.viewRoles}>
                <CrudPage key={p.path} config={p} />
              </RoleGate>
            }
          />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
