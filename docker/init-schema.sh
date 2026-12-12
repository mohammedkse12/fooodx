#!/bin/sh
# Runs once, on the first boot of the PostgreSQL container.
#
# database/schema.sql is a full bootstrap dump that creates the foodx_db
# database and switches to it. The official Postgres image has already created
# POSTGRES_DB, so strip those statements and normalize Windows line endings.
set -eu

SCHEMA_FILE=/docker-init/schema.sql

if [ ! -f "$SCHEMA_FILE" ]; then
    echo "[foodx] ERROR: $SCHEMA_FILE is missing; cannot create the schema." >&2
    exit 1
fi

echo "[foodx] Applying schema to database '$POSTGRES_DB'..."

tr -d '\r' < "$SCHEMA_FILE" \
    | sed -e '/^CREATE DATABASE /d' \
          -e '/^\\connect /d' \
          -e '/^SET ROLE /d' \
    | psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB"

echo "[foodx] Schema ready."
