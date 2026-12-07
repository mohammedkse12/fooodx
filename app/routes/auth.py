"""Authentication, registration and OTP routes."""
import secrets
import time

from flask import (
    Blueprint,
    current_app,
    flash,
    jsonify,
    redirect,
    render_template,
    request,
    session,
    url_for,
)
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
from ..forms import LoginForm, factorySignup, merchantSignupForm
from ..mailer import send_otp_email

bp = Blueprint("auth", __name__)

# Failed login attempt tracker: {ip: {"count": int, "locked_until": float}}
FAILED_LOGIN_ATTEMPTS = {}
MAX_FAILED_ATTEMPTS = 5
LOCKOUT_SECONDS = 2 * 60 * 60  # 2 hours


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


@bp.route("/login", methods=["GET", "POST"])
def login():
    form = LoginForm()
    if form.validate_on_submit():
        ip = _get_client_ip()

        if _is_locked_out(ip):
            flash("لقد تجاوزت عدد محاولات تسجيل الدخول المسموحة (5 محاولات). يمكنك المحاولة مرة أخرى بعد ساعتين.", "danger")
            return render_template("login.html", form=form), 429

        user_id = request.form.get("user_id") or request.form.get("username")
        password = request.form.get("password")

        if not user_id or not password:
            flash("يرجى إدخال اسم المستخدم وكلمة المرور", "danger")
            return render_template("login.html", form=form)

        sql = text("SELECT id, username, email, password, role FROM users WHERE username = :uid OR email = :uid;")
        result = db.session.execute(sql, {"uid": user_id}).fetchone()

        if result and check_password_hash(result[3], password):
            _reset_failed_attempts(ip)
            # Password correct -> require email OTP (2FA) before opening a session
            otp_code = str(secrets.randbelow(900000) + 100000)
            session["pending_login"] = {
                "user_id": result[0],
                "username": result[1],
                "email": result[2],
                "role": result[4],
                "otp_code": otp_code,
                "attempts": 0,
                "expires_at": time.time() + 600,
            }
            sent = send_otp_email(result[2], otp_code)
            if not sent:
                flash("لم يتم تجهيز إعدادات إرسال البريد بعد. رمز التحقق للتجربة هو: " + otp_code, "info")
            else:
                flash("تم إرسال رمز التحقق (OTP) إلى بريدك الإلكتروني لتأكيد تسجيل الدخول.", "info")
            return redirect(url_for("auth.verify_otp"))

        _record_failed_attempt(ip)
        remaining = MAX_FAILED_ATTEMPTS - FAILED_LOGIN_ATTEMPTS.get(ip, {}).get("count", 0)
        if remaining > 0:
            flash(f"اسم المستخدم أو كلمة المرور غير صحيحة. متبقي {remaining} محاولات.", "danger")
        else:
            flash("لقد تجاوزت عدد محاولات تسجيل الدخول المسموحة (5 محاولات). يمكنك المحاولة مرة أخرى بعد ساعتين.", "danger")
    return render_template("login.html", form=form)


@bp.route("/api/login", methods=["POST"])
def api_login():
    ip = _get_client_ip()

    if _is_locked_out(ip):
        return jsonify({
            "ok": False,
            "message": "لقد تجاوزت عدد محاولات تسجيل الدخول المسموحة (5 محاولات). يمكنك المحاولة مرة أخرى بعد ساعتين.",
        }), 429

    data = None
    try:
        data = request.get_json(force=True)
    except Exception:
        pass

    if not data:
        data = dict(request.form)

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


@bp.route("/logout", methods=["GET"])
def logout():
    response = redirect(url_for("auth.login"))
    unset_jwt_cookies(response)
    return response


@bp.route("/factory/signup", methods=["GET", "POST"])
def factory_signup():
    form = factorySignup()
    if form.validate_on_submit():
        try:
            username = request.form.get("username")
            password = request.form.get("password")
            factory_name = request.form.get("factory_name") or request.form.get("factoryName")
            email = request.form.get("email")
            phone = request.form.get("phone")
            location = request.form.get("location") or request.form.get("detailed_location")
            shipping_available = request.form.get("shipping_available") or request.form.get("has_shipping")
            commercial_register = request.form.get("commercial_register")

            # Check for existing username/email
            existing = db.session.execute(
                text("SELECT id FROM users WHERE username = :u OR email = :e"),
                {"u": username, "e": email},
            ).fetchone()
            if existing:
                flash("يوجد حساب مسجل مسبقاً بنفس اسم المستخدم أو البريد الإلكتروني. إذا كان لك حساب بالفعل فبإمكانك تسجيل الدخول مباشرة.", "danger")
                return render_template("factory_signup.html", form=form)

            hashed_password = generate_password_hash(password)

            # Generate OTP and store pending registration
            otp_code = str(secrets.randbelow(900000) + 100000)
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
                "hashed_password": hashed_password,
                "email": email,
                "otp_code": otp_code,
                "attempts": 0,
                "expires_at": time.time() + 600,  # 10 minutes
            }

            sent = send_otp_email(email, otp_code)
            if not sent:
                flash("لم يتم تجهيز إعدادات إرسال البريد بعد. رمز التحقق للتجربة هو: " + otp_code, "info")
            else:
                flash("تم إرسال رمز التحقق (OTP) إلى بريدك الإلكتروني. يرجى التحقق من صندوق الوارد.", "info")
            return redirect(url_for("auth.verify_otp"))

        except Exception as e:
            db.session.rollback()
            flash(f"حدث خطأ أثناء التسجيل: {str(e)}", "danger")
    return render_template("factory_signup.html", form=form)


@bp.route("/merchant/signup", methods=["GET", "POST"])
def merchant_signup():
    form = merchantSignupForm()
    if form.validate_on_submit():
        try:
            username = request.form.get("username")
            password = request.form.get("password")
            email = request.form.get("email")
            phone = request.form.get("phone")
            detailed_location = request.form.get("detailed_location") or request.form.get("other_location")
            national_id = request.form.get("national_id")

            username = username.strip() if username else username
            email = email.strip() if email else email

            existing_account = db.session.execute(
                text("SELECT id FROM users WHERE username = :u OR email = :e"),
                {"u": username, "e": email},
            ).fetchone()
            if existing_account:
                flash("يوجد حساب مسجل مسبقاً بنفس اسم المستخدم أو البريد الإلكتروني. إذا كان لك حساب بالفعل فبإمكانك تسجيل الدخول مباشرة.", "danger")
                return render_template("merchant_signUp.html", form=form)

            if national_id and not str(national_id).isdigit():
                flash("يجب أن يتكون الرقم الوطني من أرقام فقط.", "danger")
                return render_template("merchant_signUp.html", form=form)

            nationa_num = int(str(national_id)[-9:]) if national_id else None

            if nationa_num:
                existing = db.session.execute(
                    text("SELECT id FROM merchants WHERE nationa_num = :n"),
                    {"n": nationa_num},
                ).fetchone()
                if existing:
                    flash("هذا الرقم الوطني مسجل مسبقاً. إذا كان حسابك مسجلاً بالفعل يمكنك تسجيل الدخول مباشرة.", "danger")
                    return render_template("merchant_signUp.html", form=form)

            hashed_password = generate_password_hash(password)

            # Generate OTP and store pending registration
            otp_code = str(secrets.randbelow(900000) + 100000)
            session["pending_signup"] = {
                "role": "merchant",
                "form_data": {
                    "username": username,
                    "email": email,
                    "phone": phone,
                    "detailed_location": detailed_location,
                    "national_id": national_id,
                },
                "hashed_password": hashed_password,
                "email": email,
                "otp_code": otp_code,
                "attempts": 0,
                "expires_at": time.time() + 600,  # 10 minutes
            }

            sent = send_otp_email(email, otp_code)
            if not sent:
                flash("لم يتم تجهيز إعدادات إرسال البريد بعد. رمز التحقق للتجربة هو: " + otp_code, "info")
            else:
                flash("تم إرسال رمز التحقق (OTP) إلى بريدك الإلكتروني. يرجى التحقق من صندوق الوارد.", "info")
            return redirect(url_for("auth.verify_otp"))

        except Exception as e:
            db.session.rollback()
            flash(f"حدث خطأ أثناء التسجيل: {str(e)}", "danger")
    elif request.method == "POST":
        if form.errors:
            failed_fields = "، ".join(form[field].label.text for field in form.errors)
            flash(f"يرجى مراجعة الحقول التالية: {failed_fields}", "danger")
        else:
            flash("يرجى التحقق من البيانات وإعادة المحاولة.", "danger")
    return render_template("merchant_signUp.html", form=form)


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


@bp.route("/verify-otp", methods=["GET", "POST"])
def verify_otp():
    pending, mode = _get_pending_flow()
    if not pending:
        flash("لا يوجد طلب تحقق معلق. يرجى البدء من جديد.", "danger")
        return redirect(url_for("auth.login"))

    # state: ok / expired / blocked (5 failed attempts)
    if time.time() > pending.get("expires_at", 0):
        state = "expired"
    elif pending.get("attempts", 0) >= 5:
        state = "blocked"
    else:
        state = "ok"

    masked_email = None
    if pending.get("email"):
        parts = pending["email"].split("@")
        masked_email = parts[0][:1] + "***@" + parts[1]

    if request.method == "POST":
        submitted_otp = request.form.get("otp", "").strip()

        if state != "ok":
            flash("انتهت صلاحية رمز التحقق أو تم تجاوز عدد المحاولات. يرجى طلب رمز جديد من الأسفل.", "danger")
        elif submitted_otp == pending.get("otp_code"):
            if mode == "login":
                access_token = create_access_token(
                    identity=str(pending["user_id"]),
                    additional_claims={
                        "username": pending["username"],
                        "role": pending["role"],
                    },
                )
                session.pop("pending_login", None)
                flash("تم تسجيل الدخول بنجاح", "success")
                response = redirect(url_for("main.factory_profile"))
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
                        "have_cars": True if form_data["shipping_available"] == "yes" else False,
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
                flash("تم تأكيد البريد الإلكتروني وإنشاء الحساب بنجاح! يمكنك الآن تسجيل الدخول.", "success")
                return redirect(url_for("auth.login"))
            except Exception as e:
                db.session.rollback()
                msg = str(e).lower()
                if "duplicate key" in msg or "unique" in msg:
                    session.pop("pending_signup", None)
                    flash("استُخدم اسم المستخدم أو البريد الإلكتروني أو الرقم الوطني أثناء تأكيد الحساب. يرجى بدء التسجيل من جديد.", "danger")
                    return redirect(url_for("auth.login"))
                flash(f"حدث خطأ أثناء تأكيد الحساب: {str(e)}", "danger")
        else:
            # wrong OTP -> count the attempt
            pending["attempts"] = pending.get("attempts", 0) + 1
            if mode == "signup":
                session["pending_signup"] = pending
            else:
                session["pending_login"] = pending
            if pending["attempts"] >= 5:
                state = "blocked"
                flash("تم بلوغ الحد الأقصى للمحاولات (5). يرجى طلب رمز جديد للمتابعة.", "danger")
            else:
                flash(f"رمز التحقق غير صحيح. المحاولات المتبقية: {5 - pending['attempts']}", "danger")

    return render_template("verify_otp.html", masked_email=masked_email, mode=mode, state=state)


@bp.route("/resend-otp", methods=["GET", "POST"])
def resend_otp():
    pending, mode = _get_pending_flow()
    if not pending:
        flash("لا يوجد طلب تحقق معلق.", "danger")
        return redirect(url_for("auth.login"))

    # Generate a fresh OTP and reset the attempt counter
    new_otp = str(secrets.randbelow(900000) + 100000)
    pending["otp_code"] = new_otp
    pending["attempts"] = 0
    pending["expires_at"] = time.time() + 600
    if mode == "signup":
        session["pending_signup"] = pending
    else:
        session["pending_login"] = pending

    sent = send_otp_email(pending["email"], new_otp)
    if not sent:
        flash("لم يتم تجهيز إعدادات إرسال البريد بعد. رمز التحقق للتجربة هو: " + new_otp, "info")
    else:
        flash("تم إرسال رمز تحقق جديد إلى بريدك الإلكتروني.", "info")
    return redirect(url_for("auth.verify_otp"))
