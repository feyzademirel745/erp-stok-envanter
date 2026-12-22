# Akıllı Stok – Web Arayüzü (Faz 3, 1. madde)

React + Vite. Backend: FastAPI (`main.py`).

## Çalıştırma

```bash
npm install
npm run dev        # http://localhost:5173
```

API adresi `.env` dosyasındaki `VITE_API_URL` ile ayarlanır (varsayılan `http://localhost:8000`).

## Backend'de zorunlu değişiklik: CORS

`main.py` içinde `app = FastAPI(...)` satırından hemen sonra:

```python
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
```

## Yapı

- `src/api.js` – fetch sarmalayıcı. `{"hata": "..."}` dönen 200 yanıtları da hata sayar.
- `src/auth.jsx`, `src/roles.js` – JWT oturumu ve rol eşleme ("Sistem Yöneticisi" ve "admin" aynı kabul edilir).
- `src/pages/crudConfigs.jsx` – Ürünler, Kategoriler, Tedarikçiler, Depolar, Kullanıcılar ekranları (yetkiler main.py ile aynı).
- `src/components/CrudPage.jsx` – listeleme, arama, ekleme, düzenleme, silme.
- `src/pages/Dashboard.jsx` – özet kartlar, kritik stok, yaklaşan SKT.
