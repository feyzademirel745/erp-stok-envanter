#!/bin/sh
# Backend açılışı: gerekirse ilk yönetici hesabını hazırla, sonra sunucuyu başlat.
set -e
python docker/ilk_yonetici.py
exec uvicorn main:app --host 0.0.0.0 --port 8000
