import os

from flask import Flask
from flask_cors import CORS
from sqlalchemy import text
from dotenv import load_dotenv

from config import db, Config


def _run_schema_migrations(app):
    """Apply the one-time schema migrations the original app ran at startup."""
    with app.app_context():
        db.session.execute(text("""
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version VARCHAR PRIMARY KEY,
                applied_at TIMESTAMPTZ DEFAULT now()
            );
        """))
        applied = db.session.execute(
            text("SELECT version FROM schema_migrations WHERE version = 'v1'")
        ).fetchone()

        if not applied:
            db.session.execute(text(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS username VARCHAR(30) UNIQUE"
            ))
            db.session.execute(text(
                "ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(20)"
            ))
            db.session.execute(text(
                "ALTER TABLE manufacturers ADD COLUMN IF NOT EXISTS factory_name VARCHAR(100)"
            ))
            db.session.execute(
                text("INSERT INTO schema_migrations (version) VALUES ('v1')")
            )
            db.session.commit()

        applied_v2 = db.session.execute(
            text("SELECT version FROM schema_migrations WHERE version = 'v2'")
        ).fetchone()

        if not applied_v2:
            db.session.execute(text(
                "ALTER TABLE users ALTER COLUMN password TYPE VARCHAR(255)"
            ))
            db.session.execute(
                text("INSERT INTO schema_migrations (version) VALUES ('v2')")
            )
            db.session.commit()


def create_app(config_object=Config):
    """Application factory for the FoodX API."""
    load_dotenv()

    app = Flask(__name__)
    app.config.from_object(config_object)

    db.init_app(app)
    CORS(app)

    app.config['DEBUG'] = os.getenv('DEBUG', False)
    app.config['ENV'] = os.getenv('FLASK_ENV', 'production')

    # Blueprints
    from .routes.auth import bp as auth_bp
    from .routes.main import bp as main_bp
    from .routes.products import bp as products_bp
    from .routes.orders import bp as orders_bp
    from .routes.returns import bp as returns_bp
    from .routes.wallet import bp as wallet_bp
    from .routes.admin import bp as admin_bp

    for blueprint in (
        auth_bp,
        main_bp,
        products_bp,
        orders_bp,
        returns_bp,
        wallet_bp,
        admin_bp,
    ):
        app.register_blueprint(blueprint)

    _run_schema_migrations(app)

    return app
