"""General pages, health check and SPA entry."""
from pathlib import Path

from flask import Blueprint, current_app, jsonify, make_response, redirect, render_template, url_for

bp = Blueprint("main", __name__)


@bp.route("/", methods=["GET"])
def home():
    """Root opens the new React UI."""
    return redirect(url_for("main.app_index"))


@bp.route("/health", methods=["GET"])
def health_check():
    """Health check endpoint."""
    return jsonify({
        "status": "healthy",
        "service": "FoodX API",
    }), 200


@bp.route("/app", methods=["GET"])
def app_redirect():
    return redirect(url_for("main.app_index"))


@bp.route("/app/", methods=["GET"])
@bp.route("/app/<path:path>", methods=["GET"])
def app_index(path=None):
    """Serve the React SPA shell for every /app/... route (client-side routing)."""
    build_entry = Path(current_app.static_folder) / "react" / "main.js"
    if not build_entry.exists():
        return _build_missing_page(), 503
    response = make_response(render_template("spa.html"))
    response.headers["Cache-Control"] = "no-cache"
    return response


def _build_missing_page():
    return """<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>FoodX | الواجهة غير مبنية</title>
  <style>
    body { font-family: sans-serif; background: #f7f5ef; color: #14241c; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 16px; }
    .card { background: #fff; border: 1px solid #e5dfcf; border-radius: 20px; padding: 28px; max-width: 520px; text-align: center; }
    code { direction: ltr; display: inline-block; background: #ebe5d5; border-radius: 8px; padding: 4px 10px; margin: 4px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>الواجهة الجديدة غير مبنية بعد</h1>
    <p>شغّل الأمر التالي داخل مجلد <code>frontend</code> ثم أعد تحميل الصفحة:</p>
    <p><code>npm install</code> <code>npm run build</code></p>
  </div>
</body>
</html>"""
