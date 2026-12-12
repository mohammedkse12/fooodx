# FoodX

Flask API and web application for the FoodX platform.

## Run with Docker (recommended)

Requirements: Docker Engine / Docker Desktop with Compose v2.

```bash
docker compose up --build -d
```

Open <http://localhost:5000>. The health endpoint is at
<http://localhost:5000/health>.

Useful commands:

```bash
docker compose ps                 # service status and health
docker compose logs -f app        # application logs (OTP codes appear here)
docker compose down               # stop containers, keep the database
docker compose down -v            # stop and delete the database volume
```

### First startup

On the very first start the PostgreSQL container:

1. creates the `foodx_db` database,
2. applies `database/schema.sql`,
3. loads `backups/foodx_seed_data.sql` if that file exists.

The file is only read once, when the `pgdata` volume is created. To start over
and re-run initialization:

```bash
docker compose down -v
docker compose up --build -d
```

### Configuration

The stack reads `.env` when it exists. The most useful values:

| Variable | Default in Compose | Purpose |
| --- | --- | --- |
| `DB_PASSWORD` | `foodx_pass` | Password used by both PostgreSQL and the app. It is applied only when the volume is first created. |
| `APP_PORT` | `5000` | Host port for the application. |
| `SECRET_KEY` | app default | Flask session signing key. Set a strong value in production. |
| `JWT_SECRET_KEY` | `SECRET_KEY` | JWT signing key. |
| `MAIL_*` | empty | SMTP settings for OTP email. If empty, OTP codes are printed in `docker compose logs app`. |
| `JWT_COOKIE_SECURE` | `0` | Set to `1` when serving the app over HTTPS. |

`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `USE_POSTGRES` are set by
Compose for the application and do not need to be changed in `.env`.

Example for a different host port:

```bash
APP_PORT=8080 docker compose up -d
```

PowerShell:

```powershell
$env:APP_PORT=8080; docker compose up -d
```

### Importing / refreshing database data

The automatic seed is generated from a running PostgreSQL server:

```bash
pg_dump -h localhost -U mohammed -d foodx_db \
  --data-only --no-owner --no-privileges \
  --file backups/foodx_seed_data.sql
```

The file is gitignored because it contains real user data. To load a new dump:

```bash
docker compose down -v
docker compose up --build -d
```

Or, into an already initialized database (this does not clear existing rows):

```bash
docker compose exec -T db psql -U mohammed -d foodx_db < backups/foodx_seed_data.sql
```

### Single-container SQLite mode

The same image can run without PostgreSQL:

```bash
docker build -t foodx-app .
docker run --rm -p 5001:5000 -v foodx_instance:/app/instance foodx-app
```

This starts an empty SQLite database at `/app/instance/foodx.db`. The named
volume keeps data between runs. Remove it with `docker volume rm foodx_instance`.

To use an existing SQLite file from the host instead:

```bash
docker run --rm -p 5001:5000 -v "${PWD}/instance:/app/instance" foodx-app
```

## Run locally without Docker

```bash
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
python run.py
```

The app reads `.env`. With `USE_POSTGRES=0` it uses SQLite in `instance/foodx.db`.

## Troubleshooting

- **Port already in use** — start with another host port: `APP_PORT=8080 docker compose up -d`.
- **Database password changed** — the password is baked into the existing
  volume. Reset with `docker compose down -v` or update it inside PostgreSQL.
- **Schema or seed changed but the database is unchanged** — initialization
  runs only on an empty volume. Run `docker compose down -v` and start again.
- **Login/signup OTP not received** — check `docker compose logs -f app`; with
  SMTP unset the OTP is printed there.
- **View the tables** — `docker compose exec db psql -U mohammed -d foodx_db -c '\dt'`.
