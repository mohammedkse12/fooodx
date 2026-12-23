"""Merchant order creation API."""
from decimal import Decimal, ROUND_CEILING

from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required
from sqlalchemy import bindparam, text
from sqlalchemy.exc import SQLAlchemyError

from config import db
from .api_common import (
    credit_wallet,
    ensure_wallet,
    error,
    insert_transaction,
    parse_positive_int,
    require_role,
    to_number,
)

bp = Blueprint("orders", __name__)

CENT = Decimal("0.01")


def _cents(amount):
    return int((amount * 100).to_integral_value())


def _allocate_proportionally(group_totals, paid):
    """Split ``paid`` across groups proportionally, exact to the cent."""
    total = sum(group_totals, Decimal("0.00"))
    if paid <= 0:
        return [Decimal("0.00") for _ in group_totals]
    total_cents = _cents(total)
    paid_cents = _cents(paid)
    if paid_cents >= total_cents:
        return list(group_totals)

    bases = []
    remainders = []
    for index, group_total in enumerate(group_totals):
        cents = _cents(group_total)
        exact = paid_cents * cents
        bases.append(exact // total_cents)
        remainders.append((exact % total_cents, index, cents))

    leftover = paid_cents - sum(bases)
    for _remainder, index, cents in sorted(
        remainders, key=lambda item: (-item[0], item[1])
    ):
        if leftover <= 0:
            break
        if bases[index] + 1 <= cents:
            bases[index] += 1
            leftover -= 1

    if leftover > 0:
        for _remainder, index, cents in sorted(remainders, key=lambda item: item[1]):
            if leftover <= 0:
                break
            take = min(cents - bases[index], leftover)
            bases[index] += take
            leftover -= take

    return [Decimal(cents) / Decimal(100) for cents in bases]


@bp.route("/api/orders", methods=["POST"])
@jwt_required()
def api_create_order():
    user, auth_error = require_role({"merchant"})
    if auth_error:
        return auth_error

    data = request.get_json(silent=True) or {}
    payment = data.get("payment")
    if payment not in ("full", "deferred"):
        return error("طريقة الدفع غير صحيحة.", 400, "INVALID_PAYMENT")

    items = data.get("items")
    if not isinstance(items, list) or not items:
        return error("السلة فارغة.", 400, "EMPTY_ORDER")

    quantities = {}
    for item in items:
        if not isinstance(item, dict):
            return error("بيانات الطلب غير صحيحة.", 400, "INVALID_ITEMS")
        product_id = parse_positive_int(item.get("product_id"))
        quantity = parse_positive_int(item.get("quantity"))
        if not product_id or not quantity or quantity > 999:
            return error("بيانات الطلب غير صحيحة.", 400, "INVALID_ITEMS")
        quantities[product_id] = quantities.get(product_id, 0) + quantity
        if quantities[product_id] > 999:
            return error("بيانات الطلب غير صحيحة.", 400, "INVALID_ITEMS")

    stmt = text(
        "SELECT p.id, p.name, p.price, p.is_available, p.status, "
        "       p.manufacturer_id, "
        "       COALESCE(m.factory_name, u.username, 'مصنع') AS factory_name "
        "FROM products p "
        "JOIN manufacturers m ON m.id = p.manufacturer_id "
        "LEFT JOIN users u ON u.id = m.id "
        "WHERE p.id IN :ids"
    ).bindparams(bindparam("ids", expanding=True))

    try:
        rows = db.session.execute(
            stmt, {"ids": list(quantities.keys())}
        ).mappings().all()

        if len(rows) != len(quantities) or any(
            not row["is_available"] or row["status"] != "active" for row in rows
        ):
            return error(
                "بعض المنتجات لم تعد متوفرة. راجع السلة.",
                400,
                "PRODUCT_UNAVAILABLE",
            )

        groups = {}
        for row in rows:
            price = Decimal(str(row["price"])).quantize(CENT)
            quantity = quantities[row["id"]]
            group = groups.setdefault(
                row["manufacturer_id"],
                {
                    "factory_name": row["factory_name"],
                    "total": Decimal("0.00"),
                    "lines": [],
                },
            )
            group["total"] += price * quantity
            group["lines"].append(
                {
                    "product_id": row["id"],
                    "quantity": quantity,
                    "price": price,
                }
            )

        group_keys = sorted(groups)
        group_totals = [groups[key]["total"] for key in group_keys]
        total = sum(group_totals, Decimal("0.00"))

        wallet = ensure_wallet(user["id"], lock=True)

        if payment == "deferred":
            has_debt = db.session.execute(
                text(
                    "SELECT 1 FROM debts "
                    "WHERE merchant_id = :mid AND paid_at IS NULL LIMIT 1"
                ),
                {"mid": user["id"]},
            ).fetchone()
            if has_debt:
                db.session.rollback()
                return error(
                    "لا يمكن الطلب بالآجل لوجود ديون سابقة. سدّد ديونك أولاً.",
                    400,
                    "HAS_DEBT",
                )
            paid = (total / Decimal("2")).quantize(CENT, rounding=ROUND_CEILING)
        else:
            paid = total

        if Decimal(str(wallet["balance"])) < paid:
            db.session.rollback()
            return error("رصيد المحفظة لا يكفي.", 400, "INSUFFICIENT_BALANCE")

        remaining = total - paid
        shares = _allocate_proportionally(group_totals, paid)
        created_orders = []

        for group_key, share in zip(group_keys, shares):
            group = groups[group_key]
            order_total = group["total"]
            debt_amount = order_total - share
            payment_status = "Paid" if debt_amount <= 0 else "Pending"

            order_id = db.session.execute(
                text(
                    "INSERT INTO orders "
                    "(merchant_id, manufacturer_id, total_amount, status, payment_status) "
                    "VALUES (:merchant_id, :manufacturer_id, :total_amount, "
                    "        'pending', :payment_status) "
                    "RETURNING id"
                ),
                {
                    "merchant_id": user["id"],
                    "manufacturer_id": group_key,
                    "total_amount": order_total,
                    "payment_status": payment_status,
                },
            ).scalar_one()

            for line in group["lines"]:
                db.session.execute(
                    text(
                        "INSERT INTO order_items "
                        "(order_id, product_id, quantity, price) "
                        "VALUES (:order_id, :product_id, :quantity, :price)"
                    ),
                    {
                        "order_id": order_id,
                        "product_id": line["product_id"],
                        "quantity": line["quantity"],
                        "price": line["price"],
                    },
                )

            if debt_amount > 0:
                db.session.execute(
                    text(
                        "INSERT INTO debts "
                        "(order_id, merchant_id, manufacturer_id, amount) "
                        "VALUES (:order_id, :merchant_id, :manufacturer_id, :amount)"
                    ),
                    {
                        "order_id": order_id,
                        "merchant_id": user["id"],
                        "manufacturer_id": group_key,
                        "amount": debt_amount,
                    },
                )

            if share > 0:
                credit_wallet(group_key, share)
                factory_wallet = ensure_wallet(group_key)
                insert_transaction(
                    factory_wallet["id"],
                    share,
                    "Deposit",
                    payment_method="order_earning",
                    order_id=order_id,
                    description=f"إيراد طلب #{order_id} · {user['username'] or 'تاجر'}",
                )
                insert_transaction(
                    wallet["id"],
                    share,
                    "Payment",
                    payment_method="order",
                    order_id=order_id,
                    description=f"دفع طلب #{order_id} · {group['factory_name']}",
                )

            created_orders.append(
                {
                    "id": order_id,
                    "factory_name": group["factory_name"],
                    "total": to_number(order_total),
                }
            )

        db.session.execute(
            text(
                "UPDATE wallets SET balance = balance - :paid, "
                "frozen_balance = frozen_balance + :paid, "
                "updated_at = CURRENT_TIMESTAMP WHERE id = :wallet_id"
            ),
            {"paid": paid, "wallet_id": wallet["id"]},
        )
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        return error("تعذر إنشاء الطلب. حاول مرة أخرى.", 500, "ORDER_FAILED")

    return jsonify({
        "orders": created_orders,
        "paid": to_number(paid),
        "remaining": to_number(remaining),
    }), 201
