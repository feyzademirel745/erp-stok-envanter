import os
from sqlalchemy import create_engine
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker

# Bilgisayarında çalışırken kullanılan bağlantı (Windows hesabıyla)
VARSAYILAN_URL = r"mssql+pyodbc://@DESKTOP-REHOD4I\SQLEXPRESS01/depo_yonetim_db?driver=ODBC+Driver+17+for+SQL+Server&trusted_connection=yes"

# Docker'da DATABASE_URL ayarı verilirse o kullanılır, yoksa yukarıdaki
SQL_SERVER_DATABASE_URL = os.getenv("DATABASE_URL", VARSAYILAN_URL)

engine = create_engine(SQL_SERVER_DATABASE_URL)

# Veritabanı oturumlarını yönetmek için sınıf üretiyoruz
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Tabloların türeyeceği temel sınıf
Base = declarative_base()


# FastAPI endpoint'lerinde veritabanı oturumunu açıp kapatmak için
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()