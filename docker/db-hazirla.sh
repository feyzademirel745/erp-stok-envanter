#!/bin/bash
# Veritabanı yoksa şemayı kurar; varsa hiçbir şeye dokunmaz (veri güvende kalır).
set -e

SQLCMD="/opt/mssql-tools18/bin/sqlcmd -C -S db -U sa -P ${MSSQL_SA_PASSWORD}"

VAR=$($SQLCMD -h -1 -W -Q "SET NOCOUNT ON; SELECT COUNT(*) FROM sys.databases WHERE name = 'depo_yonetim_db'" | tr -d '[:space:]')

if [ "$VAR" = "0" ]; then
  echo ">> depo_yonetim_db bulunamadi, sema kuruluyor..."
  $SQLCMD -b -f 65001 -i /docker/sema.sql
  echo ">> Sema kuruldu."
else
  echo ">> depo_yonetim_db zaten var, kurulum atlandi."
fi
