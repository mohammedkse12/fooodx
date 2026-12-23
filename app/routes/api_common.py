"""Shared helpers for the JSON API routes."""
import os
import re
import uuid
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP

from flask import current_app, jsonify
from flask_jwt_extended import get_jwt_identity
from sqlalchemy import text

from config import db

MONEY_QUANT = Decimal("0.01")
MAX_MONEY = Decimal("9999999999.99")


def error(message, status=400, code=None):
    payload = {"ok": False, "message": message}
    if code:
        payload["code"] = code
    return jsonify(payload), status


def to_number(value):
    if value is None:
        return None
    if isinstance(value, Decimal):
        return float(value)
    return value


def iso(value):
    if value is None:
        return None
    if isinstance(value, datetime):
        if value.tzinfo is None:
            value = value.replace(tzinfo=timezone.utc)
        return value.isoformat()
    return value


def current_user():
    identity = get_jwt_identity()
    try:
        user_id = int(identity)
    except (TypeError, ValueError):
        return None
    row = db.session.execute(
        text("SELECT id, username, email, role, phone FROM users WHERE id = :id"),
        {"id": user_id},
    ).mappings().first()
    return dict(row) if row else None


def require_role(roles):
    user = current_user()
    if not user:
        return None, error("المستخدم غير موجود.", 401, "UNAUTHORIZED")
    if user["role"] not in roles:
        return None, error("ليس لديك صلاحية للقيام بهذا الإجراء.", 403, "FORBIDDEN")
    return user, None


def parse_positive_int(value):
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, int):
        number = value
    elif isinstance(value, float):
        if not value.is_integer():
            return None
        number = int(value)
    elif isinstance(value, str):
        value = value.strip()
        if not re.fullmatch(r"\d+", value):
            return None
        number = int(value)
    else:
        return None
    return number if number > 0 else None


def parse_money(value):
    if isinstance(value, bool) or value is None:
        return None
    try:
        amount = Decimal(str(value).strip())
    except (InvalidOperation, ValueError):
        return None
    if not amount.is_finite() or amount < MONEY_QUANT or amount > MAX_MONEY:
        return None
    return amount.quantize(MONEY_QUANT, rounding=ROUND_HALF_UP)


def parse_bool(value):
    if isinstance(value, bool):
        return value
    if isinstance(value, int) and value in (0, 1):
        return bool(value)
    if isinstance(value, str):
        lowered = value.strip().lower()
        if lowered in ("true", "1", "on", "yes"):
            return True
        if lowered in ("false", "0", "off", "no"):
            return False
    return None


def lock_clause():
    """Row-level locking is supported by PostgreSQL (not by SQLite)."""
    return " FOR UPDATE" if db.engine.dialect.name == "postgresql" else ""


def ensure_wallet(user_id, lock=False):
    """Return the user's wallet, creating an empty one on first access."""
    db.session.execute(
        text(
            "INSERT INTO wallets (user_id, balance, frozen_balance) "
            "VALUES (:user_id, 0, 0) ON CONFLICT (user_id) DO NOTHING"
        ),
        {"user_id": user_id},
    )
    row = db.session.execute(
        text(
            "SELECT id, user_id, balance, frozen_balance "
            "FROM wallets WHERE user_id = :user_id"
            + (lock_clause() if lock else "")
        ),
        {"user_id": user_id},
    ).mappings().first()
    return dict(row)


def credit_wallet(user_id, amount):
    """Add ``amount`` to a user's wallet balance (factory earnings)."""
    ensure_wallet(user_id)
    db.session.execute(
        text(
            "UPDATE wallets SET balance = balance + :amount, "
            "updated_at = CURRENT_TIMESTAMP WHERE user_id = :user_id"
        ),
        {"amount": amount, "user_id": user_id},
    )


def insert_transaction(
    wallet_id,
    amount,
    transaction_type,
    *,
    payment_method=None,
    order_id=None,
    return_id=None,
    description=None,
    status="Completed",
):
    return db.session.execute(
        text(
            "INSERT INTO transactions "
            "(wallet_id, amount, order_id, return_id, transaction_type, "
            " payment_method, status, description) "
            "VALUES (:wallet_id, :amount, :order_id, :return_id, :transaction_type, "
            "        :payment_method, :status, :description) "
            "RETURNING id"
        ),
        {
            "wallet_id": wallet_id,
            "amount": amount,
            "order_id": order_id,
            "return_id": return_id,
            "transaction_type": transaction_type,
            "payment_method": payment_method,
            "status": status,
            "description": description,
        },
    ).scalar_one()


# Extensions accepted for receipts and product images.
RECEIPT_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
}
IMAGE_TYPES = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
}
MAX_UPLOAD_BYTES = 2 * 1024 * 1024


def save_upload(file_storage, subdir, allowed_types, max_bytes=MAX_UPLOAD_BYTES):
    """Validate and save an upload. Returns ``(url, original_name)``.

    Raises ``ValueError`` with a user-facing Arabic message on failure.
    """
    if not file_storage or not file_storage.filename:
        raise ValueError("لم يتم إرفاق الملف.")
    original = os.path.basename(file_storage.filename.replace("\\", "/"))[:255]
    _, ext = os.path.splitext(original)
    ext = ext.lower()
    expected_mime = allowed_types.get(ext)
    if not expected_mime:
        raise ValueError("نوع الملف غير مدعوم.")
    supplied_mime = (file_storage.mimetype or "").lower()
    if supplied_mime and supplied_mime not in (
        expected_mime,
        "application/octet-stream",
        "image/jpg",
    ):
        raise ValueError("نوع الملف غير مدعوم.")

    data = file_storage.stream.read(max_bytes + 1)
    if not data:
        raise ValueError("الملف فارغ.")
    if len(data) > max_bytes:
        raise ValueError("حجم الملف أكبر من 2MB.")

    filename = f"{uuid.uuid4().hex}{ext}"
    directory = os.path.join(current_app.static_folder, "uploads", subdir)
    os.makedirs(directory, exist_ok=True)
    with open(os.path.join(directory, filename), "wb") as handle:
        handle.write(data)
    return f"/static/uploads/{subdir}/{filename}", original


PRODUCT_SELECT = """
SELECT p.id, p.name, p.description, p.category_id, p.price, p.units_per_box,
       p.is_available, p.status, p.manufacturer_id,
       (SELECT pi.image_url FROM product_images pi
         WHERE pi.product_id = p.id
         ORDER BY pi.is_primary DESC, pi.sort_order ASC, pi.id ASC
         LIMIT 1) AS image_url,
       COALESCE(m.factory_name, u.username, 'مصنع') AS factory_name
FROM products p
JOIN manufacturers m ON m.id = p.manufacturer_id
LEFT JOIN users u ON u.id = m.id
"""


def serialize_product(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "description": row["description"],
        "category_id": row["category_id"],
        "price": to_number(row["price"]),
        "units_per_box": int(row["units_per_box"] or 1),
        "is_available": bool(row["is_available"]),
        "image_url": row["image_url"],
        "factory_id": row["manufacturer_id"],
        "factory_name": row["factory_name"],
    }


def fetch_product(product_id):
    row = db.session.execute(
        text(PRODUCT_SELECT + " WHERE p.id = :id"),
        {"id": product_id},
    ).mappings().first()
    return serialize_product(row) if row else None
