"""General pages, health check and factory dashboard routes."""
from flask import Blueprint, jsonify, redirect, render_template, url_for
from flask_jwt_extended import jwt_required

bp = Blueprint("main", __name__)


@bp.route("/", methods=["GET"])
def home():
    """Home endpoint / Root redirect."""
    return redirect(url_for("auth.login"))


@bp.route("/health", methods=["GET"])
def health_check():
    """Health check endpoint."""
    return jsonify({
        "status": "healthy",
        "service": "FoodX API",
    }), 200


@bp.route("/factory/profile", methods=["GET"])
@jwt_required(locations=["cookies"])
def factory_profile():
    return render_template("factoryProfile.html")


@bp.route("/factory/reports", methods=["GET"])
@jwt_required(locations=["cookies"])
def factory_reports():
    return render_template("report.html")
