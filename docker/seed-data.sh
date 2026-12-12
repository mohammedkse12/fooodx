#!/bin/sh
# Runs once, on the first boot of the PostgreSQL container, after init-schema.sh.
#
# If backups/foodx_seed_data.sql exists it is loaded into the fresh database.
# The file is generated locally with pg_dump and is gitignored, so the setup
# still works on machines that do not have it.
set -eu

SEED_FILE=/docker-init/backups/foodx_seed_data.sql

if [ ! -f "$SEED_FILE" ]; then
    echo "[foodx] No seed file at $SEED_FILE; starting with an empty database."
    exit 0
fi

echo "[foodx] Loading seed data from $SEED_FILE..."

tr -d '\r' < "$SEED_FILE" \
    | psql -v ON_ERROR_STOP=1 --single-transaction --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" -f -

echo "[foodx] Seed data loaded."
