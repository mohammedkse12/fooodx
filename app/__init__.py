import os

from flask import Flask, jsonify, redirect, request, url_for
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from sqlalchemy import text
from dotenv import load_dotenv

from config import db, Config

jwt = JWTManager()


def _jwt_error(message, status=401):
    """Return JSON for API calls and send browsers to the React app."""
    if request.path.startswith("/api/"):
        return jsonify({"ok": False, "message": message}), status
    return redirect(url_for("main.app_index"))


@jwt.unauthorized_loader
def _missing_token(reason):
    return _jwt_error("Authentication required")


@jwt.invalid_token_loader
def _invalid_token(reason):
    return _jwt_error("Invalid token")


@jwt.expired_token_loader
def _expired_token(jwt_header, jwt_payload):
    return _jwt_error("Token has expired")


@jwt.revoked_token_loader
def _revoked_token(jwt_header, jwt_payload):
    return _jwt_error("Token has been revoked")


def _table_exists(name):
    return db.session.execute(
        text("SELECT to_regclass(:qualified)"),
        {"qualified": f"public.{name}"},
    ).scalar() is not None


def _column_exists(table, column):
    return db.session.execute(
        text(
            "SELECT 1 FROM information_schema.columns "
            "WHERE table_schema = 'public' "
            "AND table_name = :table AND column_name = :column"
        ),
        {"table": table, "column": column},
    ).fetchone() is not None


def _constraint_exists(name):
    return db.session.execute(
        text("SELECT 1 FROM pg_constraint WHERE conname = :name"),
        {"name": name},
    ).fetchone() is not None


def _run_schema_migrations(app):
    """Create the SQLite dev schema or apply the PostgreSQL migrations."""
    with app.app_context():
        # Register every model on db.metadata so create_all() can build the
        # complete SQLite schema.
        from . import models  # noqa: F401

        if db.engine.dialect.name == "sqlite":
            db.create_all()
            return

        db.session.execute(text("""
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version VARCHAR PRIMARY KEY,
                applied_at TIMESTAMPTZ DEFAULT now()
            );
        """))
        db.session.commit()

        def applied(version):
            return db.session.execute(
                text("SELECT 1 FROM schema_migrations WHERE version = :version"),
                {"version": version},
            ).fetchone() is not None

        def mark_applied(version):
            db.session.execute(
                text("INSERT INTO schema_migrations (version) VALUES (:version)"),
                {"version": version},
            )
            db.session.commit()

        if not applied("v1"):
            db.session.execute(text(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(30) UNIQUE"
            ))
            db.session.execute(text(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(20)"
            ))
            db.session.execute(text(
                "ALTER TABLE manufacturers ADD COLUMN IF NOT EXISTS factory_name VARCHAR(100)"
            ))
            mark_applied("v1")

        if not applied("v2"):
            db.session.execute(text(
                "ALTER TABLE users ALTER COLUMN password TYPE VARCHAR(255)"
            ))
            mark_applied("v2")

        if not applied("v3"):
            db.session.execute(text("""
                CREATE TABLE IF NOT EXISTS product_images (
                    id SERIAL PRIMARY KEY,
                    product_id INTEGER NOT NULL
                        REFERENCES products(id) ON DELETE CASCADE,
                    image_url VARCHAR(500) NOT NULL,
                    alt_text VARCHAR(255),
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    is_primary BOOLEAN NOT NULL DEFAULT false,
                    created_at TIMESTAMPTZ DEFAULT now(),
                    CONSTRAINT product_images_sort_order_check
                        CHECK (sort_order >= 0)
                );
            """))
            db.session.execute(text(
                "CREATE INDEX IF NOT EXISTS product_images_product_id_idx "
                "ON product_images (product_id)"
            ))
            mark_applied("v3")

        if not applied("v4"):
            for table in (
                "logistics_details",
                "shipments",
                "warehouse_products",
                "delivery_methods",
                "manufacturer_warehouses",
            ):
                db.session.execute(text(f"DROP TABLE IF EXISTS {table} CASCADE"))
            mark_applied("v4")

        if not applied("v5"):
            if _table_exists("retailers"):
                db.session.execute(text("ALTER TABLE retailers RENAME TO merchants"))

            if _column_exists("orders", "retail_id"):
                db.session.execute(text(
                    "ALTER TABLE orders RENAME COLUMN retail_id TO merchant_id"
                ))

            if _column_exists("product_reviews", "retail_id"):
                db.session.execute(text(
                    "ALTER TABLE product_reviews RENAME COLUMN retail_id TO merchant_id"
                ))

            db.session.execute(text(
                "ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check"
            ))
            db.session.execute(text(
                "UPDATE users SET role = 'merchant' WHERE role = 'retailer'"
            ))
            db.session.execute(text(
                "ALTER TABLE users ADD CONSTRAINT users_role_check "
                "CHECK (role IN ('Admin', 'merchant', 'Manufacturer'))"
            ))

            constraint_renames = (
                ("merchants", "retailers_pkey", "merchants_pkey"),
                ("merchants", "retailers_user_id_key", "merchants_user_id_key"),
                ("merchants", "retailers_nationa_num_key", "merchants_nationa_num_key"),
                ("merchants", "retailers_user_id_fkey", "merchants_user_id_fkey"),
                ("orders", "orders_retail_id_fkey", "orders_merchant_id_fkey"),
                (
                    "product_reviews",
                    "product_reviews_product_id_retail_id_key",
                    "product_reviews_product_id_merchant_id_key",
                ),
                (
                    "product_reviews",
                    "product_reviews_retail_id_fkey",
                    "product_reviews_merchant_id_fkey",
                ),
            )
            for table, old_name, new_name in constraint_renames:
                if _constraint_exists(old_name) and not _constraint_exists(new_name):
                    db.session.execute(text(
                        f"ALTER TABLE {table} RENAME CONSTRAINT {old_name} TO {new_name}"
                    ))

            sequence_exists = db.session.execute(text(
                "SELECT 1 FROM pg_class "
                "WHERE relkind = 'S' AND relname = 'retailers_id_seq'"
            )).fetchone()
            if sequence_exists:
                db.session.execute(text(
                    "ALTER SEQUENCE retailers_id_seq RENAME TO merchants_id_seq"
                ))
                db.session.execute(text(
                    "ALTER SEQUENCE merchants_id_seq OWNED BY merchants.id"
                ))
                db.session.execute(text(
                    "ALTER TABLE merchants ALTER COLUMN id "
                    "SET DEFAULT nextval('merchants_id_seq'::regclass)"
                ))

            mark_applied("v5")

        if not applied("v6"):
            # Role tables inherit the users.id primary key.

            if _column_exists("admins", "user_id"):
                db.session.execute(text("ALTER TABLE admins DROP CONSTRAINT IF EXISTS admins_pkey"))
                db.session.execute(text("ALTER TABLE admins DROP CONSTRAINT IF EXISTS admins_user_id_key"))
                db.session.execute(text("ALTER TABLE admins DROP CONSTRAINT IF EXISTS admins_user_id_fkey"))
                db.session.execute(text("ALTER TABLE admins DROP COLUMN id"))
                db.session.execute(text("ALTER TABLE admins RENAME COLUMN user_id TO id"))
                db.session.execute(text("ALTER TABLE admins ADD CONSTRAINT admins_pkey PRIMARY KEY (id)"))
                db.session.execute(text(
                    "ALTER TABLE admins ADD CONSTRAINT admins_id_fkey "
                    "FOREIGN KEY (id) REFERENCES users(id) ON DELETE CASCADE"
                ))
                db.session.execute(text("DROP SEQUENCE IF EXISTS admins_id_seq"))

            if _column_exists("manufacturers", "user_id"):
                db.session.execute(text(
                    "ALTER TABLE products DROP CONSTRAINT IF EXISTS products_manufacturer_id_fkey"
                ))
                db.session.execute(text(
                    "ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_manufacturer_id_fkey"
                ))
                db.session.execute(text(
                    "UPDATE products AS p SET manufacturer_id = m.user_id "
                    "FROM manufacturers AS m WHERE p.manufacturer_id = m.id"
                ))
                db.session.execute(text(
                    "UPDATE orders AS o SET manufacturer_id = m.user_id "
                    "FROM manufacturers AS m WHERE o.manufacturer_id = m.id"
                ))
                db.session.execute(text(
                    "ALTER TABLE manufacturers DROP CONSTRAINT IF EXISTS manufacturers_pkey"
                ))
                db.session.execute(text(
                    "ALTER TABLE manufacturers DROP CONSTRAINT IF EXISTS manufacturers_user_id_key"
                ))
                db.session.execute(text(
                    "ALTER TABLE manufacturers DROP CONSTRAINT IF EXISTS manufacturers_user_id_fkey"
                ))
                db.session.execute(text("ALTER TABLE manufacturers DROP COLUMN id"))
                db.session.execute(text("ALTER TABLE manufacturers RENAME COLUMN user_id TO id"))
                db.session.execute(text(
                    "ALTER TABLE manufacturers ADD CONSTRAINT manufacturers_pkey PRIMARY KEY (id)"
                ))
                db.session.execute(text(
                    "ALTER TABLE manufacturers ADD CONSTRAINT manufacturers_id_fkey "
                    "FOREIGN KEY (id) REFERENCES users(id) ON DELETE CASCADE"
                ))
                db.session.execute(text(
                    "ALTER TABLE products ADD CONSTRAINT products_manufacturer_id_fkey "
                    "FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE CASCADE"
                ))
                db.session.execute(text(
                    "ALTER TABLE orders ADD CONSTRAINT orders_manufacturer_id_fkey "
                    "FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id)"
                ))
                db.session.execute(text("DROP SEQUENCE IF EXISTS manufacturers_id_seq"))

            if _column_exists("merchants", "user_id"):
                db.session.execute(text(
                    "ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_merchant_id_fkey"
                ))
                db.session.execute(text(
                    "ALTER TABLE product_reviews "
                    "DROP CONSTRAINT IF EXISTS product_reviews_merchant_id_fkey"
                ))
                db.session.execute(text(
                    "UPDATE orders AS o SET merchant_id = m.user_id "
                    "FROM merchants AS m WHERE o.merchant_id = m.id"
                ))
                db.session.execute(text(
                    "UPDATE product_reviews AS r SET merchant_id = m.user_id "
                    "FROM merchants AS m WHERE r.merchant_id = m.id"
                ))
                db.session.execute(text(
                    "ALTER TABLE merchants DROP CONSTRAINT IF EXISTS merchants_pkey"
                ))
                db.session.execute(text(
                    "ALTER TABLE merchants DROP CONSTRAINT IF EXISTS merchants_user_id_key"
                ))
                db.session.execute(text(
                    "ALTER TABLE merchants DROP CONSTRAINT IF EXISTS merchants_user_id_fkey"
                ))
                db.session.execute(text("ALTER TABLE merchants DROP COLUMN id"))
                db.session.execute(text("ALTER TABLE merchants RENAME COLUMN user_id TO id"))
                db.session.execute(text(
                    "ALTER TABLE merchants ADD CONSTRAINT merchants_pkey PRIMARY KEY (id)"
                ))
                db.session.execute(text(
                    "ALTER TABLE merchants ADD CONSTRAINT merchants_id_fkey "
                    "FOREIGN KEY (id) REFERENCES users(id) ON DELETE CASCADE"
                ))
                db.session.execute(text(
                    "ALTER TABLE orders ADD CONSTRAINT orders_merchant_id_fkey "
                    "FOREIGN KEY (merchant_id) REFERENCES merchants(id)"
                ))
                db.session.execute(text(
                    "ALTER TABLE product_reviews ADD CONSTRAINT product_reviews_merchant_id_fkey "
                    "FOREIGN KEY (merchant_id) REFERENCES merchants(id) ON DELETE CASCADE"
                ))
                db.session.execute(text("DROP SEQUENCE IF EXISTS merchants_id_seq"))

            mark_applied("v6")

        if not applied("v7"):
            # Business columns and tables required by the React API.
            db.session.execute(text(
                "ALTER TABLE products ADD COLUMN IF NOT EXISTS "
                "units_per_box INTEGER NOT NULL DEFAULT 1"
            ))
            db.session.execute(text(
                "ALTER TABLE products ADD COLUMN IF NOT EXISTS "
                "is_available BOOLEAN NOT NULL DEFAULT true"
            ))
            db.session.execute(text("""
                DO $$
                BEGIN
                    IF NOT EXISTS (
                        SELECT 1 FROM pg_constraint
                        WHERE conname = 'products_units_per_box_check'
                    ) THEN
                        ALTER TABLE products
                        ADD CONSTRAINT products_units_per_box_check
                        CHECK (units_per_box > 0);
                    END IF;
                END $$;
            """))

            db.session.execute(text(
                "ALTER TABLE manufacturers ADD COLUMN IF NOT EXISTS "
                "bank_account_name VARCHAR(100)"
            ))
            db.session.execute(text(
                "ALTER TABLE manufacturers ADD COLUMN IF NOT EXISTS "
                "bank_name VARCHAR(100)"
            ))
            db.session.execute(text(
                "ALTER TABLE manufacturers ADD COLUMN IF NOT EXISTS "
                "account_number VARCHAR(50)"
            ))

            db.session.execute(text("""
                CREATE TABLE IF NOT EXISTS topup_requests (
                    id SERIAL PRIMARY KEY,
                    user_id INTEGER NOT NULL
                        REFERENCES users(id) ON DELETE CASCADE,
                    amount NUMERIC(12, 2) NOT NULL
                        CONSTRAINT topup_requests_amount_check CHECK (amount > 0),
                    reference VARCHAR(80) NOT NULL UNIQUE,
                    receipt_name VARCHAR(255),
                    receipt_url VARCHAR(500),
                    status VARCHAR(20) NOT NULL DEFAULT 'pending'
                        CONSTRAINT topup_requests_status_check
                        CHECK (status IN ('pending', 'approved', 'rejected')),
                    reason TEXT,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    reviewed_at TIMESTAMPTZ
                );
            """))
            db.session.execute(text(
                "CREATE INDEX IF NOT EXISTS topup_requests_user_id_idx "
                "ON topup_requests (user_id)"
            ))

            db.session.execute(text("""
                CREATE TABLE IF NOT EXISTS withdrawal_requests (
                    id SERIAL PRIMARY KEY,
                    manufacturer_id INTEGER NOT NULL
                        REFERENCES manufacturers(id) ON DELETE CASCADE,
                    amount NUMERIC(12, 2) NOT NULL
                        CONSTRAINT withdrawal_requests_amount_check CHECK (amount > 0),
                    note VARCHAR(300),
                    status VARCHAR(20) NOT NULL DEFAULT 'pending'
                        CONSTRAINT withdrawal_requests_status_check
                        CHECK (status IN ('pending', 'approved', 'rejected')),
                    reason TEXT,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    reviewed_at TIMESTAMPTZ
                );
            """))
            db.session.execute(text(
                "CREATE INDEX IF NOT EXISTS withdrawal_requests_manufacturer_idx "
                "ON withdrawal_requests (manufacturer_id)"
            ))

            db.session.execute(text("""
                CREATE TABLE IF NOT EXISTS debts (
                    id SERIAL PRIMARY KEY,
                    order_id INTEGER NOT NULL
                        REFERENCES orders(id) ON DELETE CASCADE,
                    merchant_id INTEGER NOT NULL
                        REFERENCES merchants(id) ON DELETE CASCADE,
                    manufacturer_id INTEGER NOT NULL
                        REFERENCES manufacturers(id),
                    amount NUMERIC(12, 2) NOT NULL
                        CONSTRAINT debts_amount_check CHECK (amount > 0),
                    due_date TIMESTAMPTZ,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                    paid_at TIMESTAMPTZ
                );
            """))
            db.session.execute(text(
                "CREATE INDEX IF NOT EXISTS debts_merchant_unpaid_idx "
                "ON debts (merchant_id) WHERE paid_at IS NULL"
            ))

            mark_applied("v7")


def create_app(config_object=Config):
    """Application factory for the FoodX API."""
    load_dotenv()

    app = Flask(__name__)
    app.config.from_object(config_object)

    db.init_app(app)
    jwt.init_app(app)
    CORS(app)

    app.config['DEBUG'] = os.getenv('DEBUG', False)
    app.config['ENV'] = os.getenv('FLASK_ENV', 'production')

    # Blueprints
    from .routes.auth import bp as auth_bp
    from .routes.catalog import bp as catalog_bp
    from .routes.main import bp as main_bp
    from .routes.orders import bp as orders_bp
    from .routes.returns import bp as returns_bp
    from .routes.wallet import bp as wallet_bp
    from .routes.admin import bp as admin_bp

    for blueprint in (
        auth_bp,
        catalog_bp,
        main_bp,
        orders_bp,
        returns_bp,
        wallet_bp,
        admin_bp,
    ):
        app.register_blueprint(blueprint)

    @app.errorhandler(413)
    def _payload_too_large(error):
        if request.path.startswith("/api/"):
            return jsonify({
                "ok": False,
                "message": "حجم الملف المرفوع أكبر من المسموح.",
                "code": "FILE_TOO_LARGE",
            }), 413
        return error

    _run_schema_migrations(app)

    return app
