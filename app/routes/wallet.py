"""Wallet, top-up, debt and factory withdrawal APIs."""
import os
from decimal import Decimal

from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from config import db
from .api_common import (
    RECEIPT_TYPES,
    credit_wallet,
    ensure_wallet,
    error,
    insert_transaction,
    iso,
    lock_clause,
    parse_positive_int,
    require_role,
    save_upload,
    to_number,
)

bp = Blueprint("wallet", __name__)

BANK_INFO = {
    "bank": os.getenv("BANK_NAME", "بنكك (Bankak)"),
    "account_name": os.getenv(
        "BANK_ACCOUNT_NAME", "شركة Food X للخدمات التجارية المحدودة"
    ),
    "account_number": os.getenv("BANK_ACCOUNT_NUMBER", "9425622"),
    "note": os.getenv("BANK_NOTE", "شحن محفظة Food X"),
}


def _serialize_topup(row):
    return {
        "id": row["id"],
        "amount": to_number(row["amount"]),
        "reference": row["reference"],
        "receipt_name": row["receipt_name"],
        "receipt_url": row["receipt_url"],
        "status": row["status"],
        "reason": row["reason"] or "",
        "created_at": iso(row["created_at"]),
        "reviewed_at": iso(row["reviewed_at"]),
    }


def _serialize_withdrawal(row):
    return {
        "id": row["id"],
        "amount": to_number(row["amount"]),
        "note": row["note"] or "",
        "status": row["status"],
        "reason": row["reason"] or "",
        "created_at": iso(row["created_at"]),
        "reviewed_at": iso(row["reviewed_at"]),
    }


def _serialize_transaction(row):
    method = row["payment_method"] or ""
    if method in ("topup", "order", "debt_payment", "refund"):
        tx_type = method
    elif row["transaction_type"] == "Deposit":
        tx_type = "topup"
    elif row["transaction_type"] == "Refund":
        tx_type = "refund"
    elif row["transaction_type"] == "Withdrawal":
        tx_type = "refund"
    else:
        tx_type = "order"
    sign = -1 if row["transaction_type"] in ("Payment", "Withdrawal") else 1
    amount = to_number(row["amount"])
    return {
        "id": row["id"],
        "type": tx_type,
        "amount": sign * amount,
        "note": row["description"] or "",
        "created_at": iso(row["created_at"]),
    }


def _serialize_debt(row):
    return {
        "id": row["id"],
        "order_id": row["order_id"],
        "factory_name": row["factory_name"],
        "amount": to_number(row["amount"]),
        "due_date": iso(row["due_date"]),
    }


def _merchant_has_debt(merchant_id):
    return db.session.execute(
        text(
            "SELECT 1 FROM debts "
            "WHERE merchant_id = :mid AND paid_at IS NULL LIMIT 1"
        ),
        {"mid": merchant_id},
    ).fetchone() is not None


@bp.route("/api/wallet", methods=["GET"])
@jwt_required()
def api_wallet():
    user, auth_error = require_role({"merchant"})
    if auth_error:
        return auth_error
    try:
        wallet = ensure_wallet(user["id"])
        has_debt = _merchant_has_debt(user["id"])
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        return error("تعذر تحميل المحفظة. حاول مرة أخرى.", 500, "WALLET_FAILED")
    return jsonify({
        "balance": to_number(wallet["balance"]),
        "held": to_number(wallet["frozen_balance"]),
        "has_debt": has_debt,
    })


@bp.route("/api/wallet/bank-info", methods=["GET"])
@jwt_required()
def api_wallet_bank_info():
    _user, auth_error = require_role({"merchant"})
    if auth_error:
        return auth_error
    return jsonify(dict(BANK_INFO))


@bp.route("/api/wallet/topups", methods=["GET"])
@jwt_required()
def api_topups():
    user, auth_error = require_role({"merchant"})
    if auth_error:
        return auth_error
    rows = db.session.execute(
        text(
            "SELECT id, amount, reference, receipt_name, receipt_url, status, "
            "       reason, created_at, reviewed_at "
            "FROM topup_requests WHERE user_id = :uid "
            "ORDER BY created_at DESC, id DESC"
        ),
        {"uid": user["id"]},
    ).mappings().all()
    return jsonify([_serialize_topup(row) for row in rows])


@bp.route("/api/wallet/topups", methods=["POST"])
@jwt_required()
def api_create_topup():
    user, auth_error = require_role({"merchant"})
    if auth_error:
        return auth_error

    amount = parse_positive_int(request.form.get("amount"))
    if amount is None:
        return error("أدخل مبلغاً صحيحاً أكبر من صفر.", 400, "INVALID_AMOUNT")

    reference = str(request.form.get("reference") or "").strip()
    if not reference:
        return error("أدخل رقم العملية المرجعي.", 400, "INVALID_REFERENCE")
    if len(reference) > 80:
        return error("رقم العملية المرجعي طويل جداً.", 400, "INVALID_REFERENCE")

    receipt = request.files.get("receipt")
    if not receipt or not receipt.filename:
        return error("أرفق صورة أو ملف إيصال التحويل.", 400, "INVALID_RECEIPT")

    duplicate = db.session.execute(
        text("SELECT 1 FROM topup_requests WHERE reference = :ref"),
        {"ref": reference},
    ).fetchone()
    if duplicate:
        return error(
            "رقم العملية هذا مستخدم في طلب سابق.", 409, "DUPLICATE_REFERENCE"
        )

    try:
        receipt_url, receipt_name = save_upload(receipt, "receipts", RECEIPT_TYPES)
    except ValueError as exc:
        message = str(exc)
        if "أكبر" in message:
            message = "حجم الإيصال أكبر من 2MB."
        elif "غير مدعوم" in message:
            message = "نوع الإيصال غير مدعوم (JPG أو PNG أو WEBP أو PDF)."
        elif "فارغ" in message:
            message = "أرفق صورة أو ملف إيصال التحويل."
        return error(message, 400, "INVALID_RECEIPT")

    try:
        topup_id = db.session.execute(
            text(
                "INSERT INTO topup_requests "
                "(user_id, amount, reference, receipt_name, receipt_url, status) "
                "VALUES (:uid, :amount, :reference, :receipt_name, :receipt_url, "
                "        'pending') "
                "RETURNING id"
            ),
            {
                "uid": user["id"],
                "amount": amount,
                "reference": reference,
                "receipt_name": receipt_name,
                "receipt_url": receipt_url,
            },
        ).scalar_one()
        row = db.session.execute(
            text(
                "SELECT id, amount, reference, receipt_name, receipt_url, status, "
                "       reason, created_at, reviewed_at "
                "FROM topup_requests WHERE id = :id"
            ),
            {"id": topup_id},
        ).mappings().one()
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        return error(
            "رقم العملية هذا مستخدم في طلب سابق.", 409, "DUPLICATE_REFERENCE"
        )
    except SQLAlchemyError:
        db.session.rollback()
        return error("تعذر حفظ طلب الشحن. حاول مرة أخرى.", 500, "TOPUP_FAILED")

    return jsonify(_serialize_topup(row)), 201


@bp.route("/api/wallet/transactions", methods=["GET"])
@jwt_required()
def api_transactions():
    user, auth_error = require_role({"merchant"})
    if auth_error:
        return auth_error
    rows = db.session.execute(
        text(
            "SELECT t.id, t.amount, t.transaction_type, t.payment_method, "
            "       t.description, t.created_at "
            "FROM transactions t "
            "JOIN wallets w ON w.id = t.wallet_id "
            "WHERE w.user_id = :uid "
            "ORDER BY t.created_at DESC, t.id DESC"
        ),
        {"uid": user["id"]},
    ).mappings().all()
    return jsonify([_serialize_transaction(row) for row in rows])


@bp.route("/api/debts", methods=["GET"])
@jwt_required()
def api_debts():
    user, auth_error = require_role({"merchant"})
    if auth_error:
        return auth_error
    rows = db.session.execute(
        text(
            "SELECT d.id, d.order_id, d.amount, d.due_date, "
            "       COALESCE(m.factory_name, u.username, 'مصنع') AS factory_name "
            "FROM debts d "
            "LEFT JOIN manufacturers m ON m.id = d.manufacturer_id "
            "LEFT JOIN users u ON u.id = d.manufacturer_id "
            "WHERE d.merchant_id = :mid AND d.paid_at IS NULL "
            "ORDER BY d.created_at ASC, d.id ASC"
        ),
        {"mid": user["id"]},
    ).mappings().all()
    return jsonify([_serialize_debt(row) for row in rows])


@bp.route("/api/debts/<int:debt_id>/pay", methods=["POST"])
@jwt_required()
def api_pay_debt(debt_id):
    user, auth_error = require_role({"merchant"})
    if auth_error:
        return auth_error

    try:
        wallet = ensure_wallet(user["id"], lock=True)
        debt = db.session.execute(
            text(
                "SELECT id, order_id, manufacturer_id, amount, paid_at "
                "FROM debts WHERE id = :id AND merchant_id = :mid"
                + lock_clause()
            ),
            {"id": debt_id, "mid": user["id"]},
        ).mappings().first()
        if not debt or debt["paid_at"] is not None:
            db.session.rollback()
            return error("هذا الدين غير موجود.", 404, "NOT_FOUND")

        amount = Decimal(str(debt["amount"]))
        if Decimal(str(wallet["balance"])) < amount:
            db.session.rollback()
            return error(
                "رصيدك لا يكفي لسداد هذا الدين. اشحن المحفظة أولاً.",
                400,
                "INSUFFICIENT_BALANCE",
            )

        factory_row = db.session.execute(
            text(
                "SELECT COALESCE(m.factory_name, u.username, 'مصنع') AS factory_name "
                "FROM manufacturers m LEFT JOIN users u ON u.id = m.id "
                "WHERE m.id = :id"
            ),
            {"id": debt["manufacturer_id"]},
        ).mappings().first()
        factory_name = factory_row["factory_name"] if factory_row else "مصنع"

        db.session.execute(
            text(
                "UPDATE wallets SET balance = balance - :amount, "
                "updated_at = CURRENT_TIMESTAMP WHERE id = :wallet_id"
            ),
            {"amount": amount, "wallet_id": wallet["id"]},
        )
        db.session.execute(
            text(
                "UPDATE debts SET paid_at = CURRENT_TIMESTAMP WHERE id = :id"
            ),
            {"id": debt_id},
        )
        db.session.execute(
            text(
                "UPDATE orders SET payment_status = 'Paid', "
                "updated_at = CURRENT_TIMESTAMP WHERE id = :id"
            ),
            {"id": debt["order_id"]},
        )
        credit_wallet(debt["manufacturer_id"], amount)
        factory_wallet = ensure_wallet(debt["manufacturer_id"])
        insert_transaction(
            factory_wallet["id"],
            amount,
            "Deposit",
            payment_method="order_earning",
            order_id=debt["order_id"],
            description=f"سداد دين طلب #{debt['order_id']} · {user['username'] or 'تاجر'}",
        )
        insert_transaction(
            wallet["id"],
            amount,
            "Payment",
            payment_method="debt_payment",
            order_id=debt["order_id"],
            description=f"سداد دين طلب #{debt['order_id']} · {factory_name}",
        )
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        return error("تعذر سداد الدين. حاول مرة أخرى.", 500, "DEBT_PAYMENT_FAILED")

    return jsonify({"ok": True})


@bp.route("/api/factory/wallet", methods=["GET"])
@jwt_required()
def api_factory_wallet():
    user, auth_error = require_role({"Manufacturer"})
    if auth_error:
        return auth_error
    try:
        wallet = ensure_wallet(user["id"])
        pending_total = db.session.execute(
            text(
                "SELECT COALESCE(SUM(amount), 0) FROM withdrawal_requests "
                "WHERE manufacturer_id = :mid AND status = 'pending'"
            ),
            {"mid": user["id"]},
        ).scalar_one()
        profile = db.session.execute(
            text(
                "SELECT factory_name, bank_account_name, bank_name, account_number "
                "FROM manufacturers WHERE id = :id"
            ),
            {"id": user["id"]},
        ).mappings().first()
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        return error("تعذر تحميل محفظة المصنع. حاول مرة أخرى.", 500, "WALLET_FAILED")

    bank = {
        "factory_name": profile["factory_name"] if profile else "",
        "account_name": (profile["bank_account_name"] or "") if profile else "",
        "bank_name": (profile["bank_name"] or "") if profile else "",
        "account_number": (profile["account_number"] or "") if profile else "",
    }
    return jsonify({
        "balance": to_number(wallet["balance"]),
        "pending_total": to_number(pending_total),
        "bank": bank,
    })


@bp.route("/api/factory/withdrawals", methods=["GET"])
@jwt_required()
def api_withdrawals():
    user, auth_error = require_role({"Manufacturer"})
    if auth_error:
        return auth_error
    rows = db.session.execute(
        text(
            "SELECT id, amount, note, status, reason, created_at, reviewed_at "
            "FROM withdrawal_requests WHERE manufacturer_id = :mid "
            "ORDER BY created_at DESC, id DESC"
        ),
        {"mid": user["id"]},
    ).mappings().all()
    return jsonify([_serialize_withdrawal(row) for row in rows])


@bp.route("/api/factory/withdrawals", methods=["POST"])
@jwt_required()
def api_create_withdrawal():
    user, auth_error = require_role({"Manufacturer"})
    if auth_error:
        return auth_error

    data = request.get_json(silent=True) or {}
    amount = parse_positive_int(data.get("amount"))
    if amount is None:
        return error("أدخل مبلغاً صحيحاً أكبر من صفر.", 400, "INVALID_AMOUNT")
    note = str(data.get("note") or "").strip()
    if len(note) > 300:
        return error("الملاحظة طويلة جداً.", 400, "INVALID_INPUT")

    try:
        profile = db.session.execute(
            text(
                "SELECT factory_name, bank_account_name, bank_name, account_number "
                "FROM manufacturers WHERE id = :id"
            ),
            {"id": user["id"]},
        ).mappings().first()
        if (
            not profile
            or not (profile["bank_account_name"] or "").strip()
            or not (profile["account_number"] or "").strip()
        ):
            return error(
                "بيانات الحساب البنكي غير مكتملة في الملف الشخصي.",
                400,
                "BANK_INCOMPLETE",
            )

        wallet = ensure_wallet(user["id"], lock=True)
        pending = db.session.execute(
            text(
                "SELECT COALESCE(SUM(amount), 0) FROM withdrawal_requests "
                "WHERE manufacturer_id = :mid AND status = 'pending'"
            ),
            {"mid": user["id"]},
        ).scalar_one()
        available = Decimal(str(wallet["balance"])) - Decimal(str(pending))
        if Decimal(amount) > available:
            db.session.rollback()
            return error(
                "المبلغ أكبر من الرصيد المتاح بعد احتساب الطلبات المعلقة.",
                400,
                "INSUFFICIENT_BALANCE",
            )

        withdrawal_id = db.session.execute(
            text(
                "INSERT INTO withdrawal_requests "
                "(manufacturer_id, amount, note, status) "
                "VALUES (:mid, :amount, :note, 'pending') "
                "RETURNING id"
            ),
            {"mid": user["id"], "amount": amount, "note": note},
        ).scalar_one()
        row = db.session.execute(
            text(
                "SELECT id, amount, note, status, reason, created_at, reviewed_at "
                "FROM withdrawal_requests WHERE id = :id"
            ),
            {"id": withdrawal_id},
        ).mappings().one()
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        return error("تعذر حفظ طلب السحب. حاول مرة أخرى.", 500, "WITHDRAWAL_FAILED")

    return jsonify(_serialize_withdrawal(row)), 201
