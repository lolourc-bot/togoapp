#!/bin/zsh
# Corre las migraciones y las pruebas de permisos en un PostgreSQL local (no toca Supabase).
#   brew install postgresql@16
#   supabase/tests/run.sh            # usa/crea un cluster en /tmp/togo-pg, puerto 54329
set -e
B=/opt/homebrew/opt/postgresql@16/bin
HERE="${0:A:h}"
ROOT="${HERE:h:h}"
DATA=/tmp/togo-pg
PORT=54330
if [[ ! -d $DATA ]]; then $B/initdb -D $DATA -U postgres --auth=trust -E UTF8 >/dev/null; fi
$B/pg_ctl -D $DATA status >/dev/null 2>&1 || $B/pg_ctl -D $DATA -o "-p $PORT -k /tmp" -l $DATA/log start >/dev/null
sleep 1
P() { $B/psql -h /tmp -p $PORT -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
$B/dropdb -h /tmp -p $PORT -U postgres --if-exists togo_test
$B/createdb -h /tmp -p $PORT -U postgres togo_test
P -d togo_test -f "$HERE/00_supabase_stub.sql" >/dev/null
for f in "$ROOT"/supabase/migrations/*.sql; do P -d togo_test -f "$f" >/dev/null || { echo "Falló la migración $f"; exit 1; }; done
P -d togo_test -f "$HERE/permisos_instituciones.sql"
