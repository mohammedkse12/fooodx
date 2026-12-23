"""Authentication, registration and OTP routes (JSON API)."""
import re
import secrets
import time

from flask import Blueprint, current_app, jsonify, request, session
from flask_jwt_extended import (
    create_access_token,
    create_refresh_token,
    get_jwt_identity,
    jwt_required,
    set_access_cookies,
    unset_jwt_cookies,
)
from sqlalchemy import text
from werkzeug.security import check_password_hash, generate_password_hash

from config import db
from ..mailer import send_otp_email

bp = Blueprint("auth", __name__)

# Failed login attempt tracker: {ip: {"count": int, "locked_until": float}}
FAILED_LOGIN_ATTEMPTS = {}
MAX_FAILED_ATTEMPTS = 5
LOCKOUT_SECONDS = 2 * 60 * 60  # 2 hours
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
FACTORY_PASSWORD_RE = re.compile(r"^[A-Za-z\d@$!%*?&]+$")


def _get_client_ip():
    return request.headers.get("X-Forwarded-For", request.remote_addr)


def _is_locked_out(ip):
    entry = FAILED_LOGIN_ATTEMPTS.get(ip)
    if not entry:
        return False
    if entry["count"] >= MAX_FAILED_ATTEMPTS:
        if time.time() < entry["locked_until"]:
            return True
        del FAILED_LOGIN_ATTEMPTS[ip]
        return False
    return False


def _record_failed_attempt(ip):
    now = time.time()
    entry = FAILED_LOGIN_ATTEMPTS.get(ip)
    if entry and now < entry.get("locked_until", 0):
        entry["count"] += 1
        entry["locked_until"] = now + LOCKOUT_SECONDS
    elif entry:
        entry["count"] += 1
        if entry["count"] >= MAX_FAILED_ATTEMPTS:
            entry["locked_until"] = now + LOCKOUT_SECONDS
    else:
        FAILED_LOGIN_ATTEMPTS[ip] = {
            "count": 1,
            "locked_until": now + LOCKOUT_SECONDS,
        }


def _reset_failed_attempts(ip):
    FAILED_LOGIN_ATTEMPTS.pop(ip, None)


def _error(message, status=400, code=None):
    payload = {"ok": False, "message": message}
    if code:
        payload["code"] = code
    return jsonify(payload), status


def _json_body():
    if request.is_json:
        data = request.get_json(silent=True)
    else:
        data = dict(request.form)
    return data if isinstance(data, dict) else {}


def _mask_email(email):
    if not email or "@" not in email:
        return email
    local, domain = email.split("@", 1)
    return local[:1] + "***@" + domain


def _new_otp():
    return str(secrets.randbelow(900000) + 100000)


def _send_otp_response(mode, email, otp_code):
    sent = send_otp_email(email, otp_code)
    if sent:
        message = "تم إرسال رمز التحقق (OTP) إلى بريدك الإلكتروني."
    else:
        message = "لم يتم تجهيز إعدادات إرسال البريد بعد. رمز التحقق متوفر في سجل الخادم للتجربة."
    return jsonify({
        "ok": True,
        "step": "otp",
        "mode": mode,
        "masked_email": _mask_email(email),
        "message": message,
    })


def _get_pending_flow():
    """Pick the active OTP flow (signup|login). If both exist, the most recent wins."""
    pending_signup = session.get("pending_signup")
    pending_login = session.get("pending_login")
    if pending_signup and pending_login:
        if pending_signup.get("expires_at", 0) >= pending_login.get("expires_at", 0):
            return pending_signup, "signup"
        return pending_login, "login"
    if pending_signup:
        return pending_signup, "signup"
    if pending_login:
        return pending_login, "login"
    return None, None


def _save_pending(mode, pending):
    if mode == "signup":
        session["pending_signup"] = pending
    else:
        session["pending_login"] = pending


# ---------------------------------------------------------------------------
# Authentication API (JSON, session-based OTP before issuing JWT cookies)
# ---------------------------------------------------------------------------

@bp.route("/api/auth/login", methods=["POST"])
def api_auth_login():
    ip = _get_client_ip()
    data = _json_body()
    identifier = str(data.get("user_id") or data.get("username") or "").strip()
    password = data.get("password") or ""

    if not identifier or not password:
        return _error("يرجى إدخال اسم المستخدم وكلمة المرور", 400, "INVALID_INPUT")

    if _is_locked_out(ip):
        return _error(
            "لقد تجاوزت عدد محاولات تسجيل الدخول المسموحة (5 محاولات). يمكنك المحاولة مرة أخرى بعد ساعتين.",
            429,
            "LOCKED_OUT",
        )

    result = db.session.execute(
        text("SELECT id, username, email, password, role FROM users WHERE username = :uid OR email = :uid;"),
        {"uid": identifier},
    ).fetchone()

    if result and check_password_hash(result[3], password):
        _reset_failed_attempts(ip)
        db_user_id, username, email, _password_hash, role = result
        otp_code = _new_otp()
        session["pending_login"] = {
            "user_id": db_user_id,
            "username": username,
            "email": email,
            "role": role,
            "otp_code": otp_code,
            "attempts": 0,
            "expires_at": time.time() + 600,
        }
        session.pop("pending_signup", None)
        return _send_otp_response("login", email, otp_code)

    _record_failed_attempt(ip)
    remaining = MAX_FAILED_ATTEMPTS - FAILED_LOGIN_ATTEMPTS.get(ip, {}).get("count", 0)
    if remaining <= 0:
        message = "لقد تجاوزت عدد محاولات تسجيل الدخول المسموحة (5 محاولات). يمكنك المحاولة مرة أخرى بعد ساعتين."
    else:
        message = f"اسم المستخدم أو كلمة المرور غير صحيحة. متبقي {remaining} محاولات."
    return _error(message, 401, "INVALID_CREDENTIALS")


@bp.route("/api/auth/signup/merchant", methods=["POST"])
def api_auth_signup_merchant():
    data = _json_body()
    username = str(data.get("username") or "").strip()
    password = str(data.get("password") or "")
    email = str(data.get("email") or "").strip()
    phone = str(data.get("phone") or "").strip()
    location = str(data.get("detailed_location") or data.get("other_location") or "").strip()
    national_id = str(data.get("national_id") or "").strip()

    if len(username) < 4 or len(username) > 30:
        return _error("اسم المستخدم يجب أن يكون بين 4 و30 حرفاً.", 400, "INVALID_USERNAME")
    if len(password) < 8 or len(password) > 32:
        return _error("كلمة المرور يجب أن تكون بين 8 و32 حرفاً.", 400, "INVALID_PASSWORD")
    if not EMAIL_RE.match(email):
        return _error("يرجى إدخال بريد إلكتروني صحيح.", 400, "INVALID_EMAIL")
    if not re.fullmatch(r"\d{9,12}", phone):
        return _error("رقم الهاتف يجب أن يتكون من 9 إلى 12 رقماً.", 400, "INVALID_PHONE")
    if not location:
        return _error("يرجى إدخال الموقع بالتفصيل.", 400, "INVALID_LOCATION")
    if not national_id or not national_id.isdigit():
        return _error("الرقم الوطني يجب أن يتكون من أرقام فقط.", 400, "INVALID_NATIONAL_ID")
    if len(national_id) < 11:
        return _error("الرقم الوطني يجب أن يتكون من 11 رقماً على الأقل.", 400, "INVALID_NATIONAL_ID")

    existing_account = db.session.execute(
        text("SELECT id FROM users WHERE username = :u OR email = :e;"),
        {"u": username, "e": email},
    ).fetchone()
    if existing_account:
        return _error(
            "يوجد حساب مسجل مسبقاً بنفس اسم المستخدم أو البريد الإلكتروني. إذا كان لك حساب بالفعل فبإمكانك تسجيل الدخول مباشرة.",
            409,
            "ACCOUNT_EXISTS",
        )

    nationa_num = int(national_id[-9:])
    existing_national = db.session.execute(
        text("SELECT id FROM merchants WHERE nationa_num = :n;"),
        {"n": nationa_num},
    ).fetchone()
    if existing_national:
        return _error(
            "هذا الرقم الوطني مسجل مسبقاً. إذا كان حسابك مسجلاً بالفعل يمكنك تسجيل الدخول مباشرة.",
            409,
            "NATIONAL_ID_EXISTS",
        )

    otp_code = _new_otp()
    session["pending_signup"] = {
        "role": "merchant",
        "form_data": {
            "username": username,
            "email": email,
            "phone": phone,
            "detailed_location": location,
            "national_id": national_id,
        },
        "hashed_password": generate_password_hash(password),
        "email": email,
        "otp_code": otp_code,
        "attempts": 0,
        "expires_at": time.time() + 600,
    }
    session.pop("pending_login", None)
    return _send_otp_response("signup", email, otp_code)


@bp.route("/api/auth/signup/factory", methods=["POST"])
def api_auth_signup_factory():
    data = _json_body()
    username = str(data.get("username") or "").strip()
    password = str(data.get("password") or "")
    factory_name = str(data.get("factory_name") or "").strip()
    email = str(data.get("email") or "").strip()
    phone = str(data.get("phone") or "").strip()
    location = str(data.get("location") or "").strip()
    shipping_available = str(data.get("shipping_available") or "").strip()
    commercial_register = str(data.get("commercial_register") or "").strip()

    if len(username) < 10 or len(username) > 30:
        return _error("اسم المستخدم يجب أن يكون بين 10 و30 حرفاً.", 400, "INVALID_USERNAME")
    if len(password) < 8 or len(password) > 25:
        return _error("كلمة المرور يجب أن تكون بين 8 و25 حرفاً.", 400, "INVALID_PASSWORD")
    if not FACTORY_PASSWORD_RE.match(password):
        return _error("كلمة المرور تحتوي على رموز غير مسموحة.", 400, "INVALID_PASSWORD")
    if len(factory_name) < 2 or len(factory_name) > 50:
        return _error("اسم المصنع يجب أن يكون بين 2 و50 حرفاً.", 400, "INVALID_FACTORY_NAME")
    if not EMAIL_RE.match(email):
        return _error("يرجى إدخال بريد إلكتروني صحيح.", 400, "INVALID_EMAIL")
    if not re.fullmatch(r"\d{9,12}", phone):
        return _error("رقم الهاتف يجب أن يتكون من 9 إلى 12 رقماً.", 400, "INVALID_PHONE")
    if not location:
        return _error("يرجى إدخال الموقع بالتفصيل.", 400, "INVALID_LOCATION")
    if shipping_available not in ("yes", "no"):
        return _error("يرجى تحديد مدى توفر وسيلة شحن للطلبات.", 400, "INVALID_SHIPPING")
    if not commercial_register.isdigit():
        return _error("رقم السجل التجاري يجب أن يتكون من أرقام فقط.", 400, "INVALID_COMMERCIAL_REGISTER")

    existing_account = db.session.execute(
        text("SELECT id FROM users WHERE username = :u OR email = :e;"),
        {"u": username, "e": email},
    ).fetchone()
    if existing_account:
        return _error(
            "يوجد حساب مسجل مسبقاً بنفس اسم المستخدم أو البريد الإلكتروني. إذا كان لك حساب بالفعل فبإمكانك تسجيل الدخول مباشرة.",
            409,
            "ACCOUNT_EXISTS",
        )

    otp_code = _new_otp()
    session["pending_signup"] = {
        "role": "Manufacturer",
        "form_data": {
            "username": username,
            "email": email,
            "phone": phone,
            "factory_name": factory_name,
            "location": location,
            "shipping_available": shipping_available,
            "commercial_register": commercial_register,
        },
        "hashed_password": generate_password_hash(password),
        "email": email,
        "otp_code": otp_code,
        "attempts": 0,
        "expires_at": time.time() + 600,
    }
    session.pop("pending_login", None)
    return _send_otp_response("signup", email, otp_code)


@bp.route("/api/auth/pending", methods=["GET"])
def api_auth_pending():
    pending, mode = _get_pending_flow()
    if not pending:
        return jsonify(None)
    if time.time() > pending.get("expires_at", 0):
        state = "expired"
    elif pending.get("attempts", 0) >= 5:
        state = "blocked"
    else:
        state = "ok"
    return jsonify({
        "mode": mode,
        "masked_email": _mask_email(pending.get("email")),
        "state": state,
    })


@bp.route("/api/auth/verify-otp", methods=["POST"])
def api_auth_verify_otp():
    pending, mode = _get_pending_flow()
    if not pending:
        return _error("لا يوجد طلب تحقق معلق. يرجى البدء من جديد.", 400, "NO_PENDING")

    if time.time() > pending.get("expires_at", 0):
        return _error("انتهت صلاحية رمز التحقق. يرجى طلب رمز جديد.", 400, "OTP_EXPIRED")
    if pending.get("attempts", 0) >= 5:
        return _error("تم بلوغ الحد الأقصى للمحاولات (5). يرجى طلب رمز جديد للمتابعة.", 429, "OTP_BLOCKED")

    data = _json_body()
    submitted_otp = str(data.get("otp") or "").strip()
    if submitted_otp != pending.get("otp_code"):
        pending["attempts"] = pending.get("attempts", 0) + 1
        _save_pending(mode, pending)
        if pending["attempts"] >= 5:
            return _error("تم بلوغ الحد الأقصى للمحاولات (5). يرجى طلب رمز جديد للمتابعة.", 429, "OTP_BLOCKED")
        return _error(
            f"رمز التحقق غير صحيح. المحاولات المتبقية: {5 - pending['attempts']}",
            400,
            "INVALID_OTP",
        )

    if mode == "login":
        access_token = create_access_token(
            identity=str(pending["user_id"]),
            additional_claims={
                "username": pending["username"],
                "role": pending["role"],
            },
        )
        session.pop("pending_login", None)
        response = jsonify({
            "ok": True,
            "mode": "login",
            "message": "تم تسجيل الدخول بنجاح",
            "user": {
                "id": pending["user_id"],
                "username": pending["username"],
                "email": pending.get("email"),
                "role": pending["role"],
            },
        })
        set_access_cookies(response, access_token)
        return response

    # mode == 'signup': create the account now that OTP is confirmed
    try:
        role = pending["role"]
        form_data = pending["form_data"]
        hashed_password = pending["hashed_password"]
        email = pending["email"]

        sql_user = text("""
            INSERT INTO users (username, email, password, role, phone)
            VALUES (:username, :email, :password, :role, :phone)
            RETURNING id;
        """)
        result = db.session.execute(sql_user, {
            "username": form_data["username"],
            "email": email,
            "password": hashed_password,
            "role": role,
            "phone": form_data["phone"],
        })
        user_id = result.fetchone()[0]

        if role == "Manufacturer":
            sql_manufacturer = text("""
                INSERT INTO manufacturers (id, commercial_register, address, have_cars, factory_name)
                VALUES (:user_id, :commercial_register, :address, :have_cars, :factory_name);
            """)
            db.session.execute(sql_manufacturer, {
                "user_id": user_id,
                "commercial_register": form_data["commercial_register"],
                "address": form_data["location"],
                "have_cars": form_data["shipping_available"] == "yes",
                "factory_name": form_data["factory_name"],
            })
        else:  # merchant
            nationa_num = int(str(form_data["national_id"])[-9:]) if form_data.get("national_id") else None
            sql_merchant = text("""
                INSERT INTO merchants (id, commercial_register, shipping_address, nationa_num)
                VALUES (:user_id, :commercial_register, :shipping_address, :nationa_num);
            """)
            db.session.execute(sql_merchant, {
                "user_id": user_id,
                "commercial_register": None,
                "shipping_address": form_data["detailed_location"],
                "nationa_num": nationa_num,
            })

        db.session.commit()
        session.pop("pending_signup", None)
        return jsonify({
            "ok": True,
            "mode": "signup",
            "message": "تم تأكيد البريد الإلكتروني وإنشاء الحساب بنجاح! يمكنك الآن تسجيل الدخول.",
        }), 201
    except Exception as exc:
        db.session.rollback()
        msg = str(exc).lower()
        if "duplicate key" in msg or "unique" in msg:
            session.pop("pending_signup", None)
            return _error(
                "استُخدم اسم المستخدم أو البريد الإلكتروني أو الرقم الوطني أثناء تأكيد الحساب. يرجى بدء التسجيل من جديد.",
                409,
                "DUPLICATE_ACCOUNT",
            )
        return _error("حدث خطأ أثناء تأكيد الحساب. يرجى المحاولة مرة أخرى.", 500, "SIGNUP_FAILED")


@bp.route("/api/auth/resend-otp", methods=["POST"])
def api_auth_resend_otp():
    pending, mode = _get_pending_flow()
    if not pending:
        return _error("لا يوجد طلب تحقق معلق.", 400, "NO_PENDING")

    new_otp = _new_otp()
    pending["otp_code"] = new_otp
    pending["attempts"] = 0
    pending["expires_at"] = time.time() + 600
    _save_pending(mode, pending)

    sent = send_otp_email(pending["email"], new_otp)
    if sent:
        message = "تم إرسال رمز تحقق جديد إلى بريدك الإلكتروني."
    else:
        message = "لم يتم تجهيز إعدادات إرسال البريد بعد. رمز التحقق الجديد متوفر في سجل الخادم للتجربة."
    return jsonify({"ok": True, "message": message})


@bp.route("/api/auth/logout", methods=["POST"])
def api_auth_logout():
    session.pop("pending_login", None)
    session.pop("pending_signup", None)
    response = jsonify({"ok": True, "message": "تم تسجيل الخروج بنجاح"})
    unset_jwt_cookies(response)
    return response


# ---------------------------------------------------------------------------
# Existing JWT helpers (kept for API clients)
# ---------------------------------------------------------------------------

@bp.route("/api/login", methods=["POST"])
def api_login():
    ip = _get_client_ip()

    if _is_locked_out(ip):
        return jsonify({
            "ok": False,
            "message": "لقد تجاوزت عدد محاولات تسجيل الدخول المسموحة (5 محاولات). يمكنك المحاولة مرة أخرى بعد ساعتين.",
        }), 429

    data = _json_body()

    identifier = data.get("user_id") if isinstance(data, dict) else None
    password = data.get("password") if isinstance(data, dict) else None

    sql = text("SELECT id, username, email, password, role FROM users WHERE username = :uid OR email = :uid;")
    result = db.session.execute(sql, {"uid": identifier}).fetchone()

    if result and check_password_hash(result[3], password):
        _reset_failed_attempts(ip)
        db_user_id, username, email, _password_hash, role = result
        claims = {"username": username, "role": role}
        access_token = create_access_token(
            identity=str(db_user_id),
            additional_claims=claims,
        )
        refresh_token = create_refresh_token(identity=str(db_user_id))
        expires_in = int(current_app.config["JWT_ACCESS_TOKEN_EXPIRES"].total_seconds())
        return jsonify({
            "ok": True,
            "message": "login successful",
            "access_token": access_token,
            "refresh_token": refresh_token,
            "token_type": "Bearer",
            "expires_in": expires_in,
            "user": {
                "id": db_user_id,
                "username": username,
                "email": email,
                "role": role,
            },
        }), 200

    _record_failed_attempt(ip)
    remaining = MAX_FAILED_ATTEMPTS - FAILED_LOGIN_ATTEMPTS.get(ip, {}).get("count", 0)
    if remaining <= 0:
        msg = "لقد تجاوزت عدد محاولات تسجيل الدخول المسموحة (5 محاولات). يمكنك المحاولة مرة أخرى بعد ساعتين."
    else:
        msg = f"invalid credentials. {remaining} attempts remaining."
    return jsonify({"ok": False, "message": msg}), 401


@bp.route("/api/refresh", methods=["POST"])
@jwt_required(refresh=True)
def api_refresh():
    identity = get_jwt_identity()
    try:
        user_id = int(identity)
    except (TypeError, ValueError):
        return jsonify({"ok": False, "message": "invalid token identity"}), 401

    result = db.session.execute(
        text("SELECT id, username, role FROM users WHERE id = :id"),
        {"id": user_id},
    ).fetchone()
    if not result:
        return jsonify({"ok": False, "message": "user no longer exists"}), 404

    access_token = create_access_token(
        identity=str(result[0]),
        additional_claims={"username": result[1], "role": result[2]},
    )
    return jsonify({
        "ok": True,
        "access_token": access_token,
        "token_type": "Bearer",
    }), 200


@bp.route("/api/me", methods=["GET"])
@jwt_required()
def api_me():
    identity = get_jwt_identity()
    try:
        user_id = int(identity)
    except (TypeError, ValueError):
        return jsonify({"ok": False, "message": "invalid token identity"}), 401

    result = db.session.execute(
        text("SELECT id, username, email, role, phone FROM users WHERE id = :id"),
        {"id": user_id},
    ).fetchone()
    if not result:
        return jsonify({"ok": False, "message": "user not found"}), 404

    return jsonify({
        "ok": True,
        "user": {
            "id": result[0],
            "username": result[1],
            "email": result[2],
            "role": result[3],
            "phone": result[4],
        },
    }), 200
