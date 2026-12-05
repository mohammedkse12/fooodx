"""Route blueprints for the FoodX app."""
from .admin import bp as admin_bp
from .auth import bp as auth_bp
from .main import bp as main_bp
from .orders import bp as orders_bp
from .products import bp as products_bp
from .returns import bp as returns_bp
from .wallet import bp as wallet_bp

__all__ = [
    "admin_bp",
    "auth_bp",
    "main_bp",
    "orders_bp",
    "products_bp",
    "returns_bp",
    "wallet_bp",
]
