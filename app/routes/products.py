"""Product management routes."""
from flask import Blueprint, render_template
from flask_jwt_extended import jwt_required

bp = Blueprint("products", __name__)


@bp.route("/factory/products", methods=["GET"])
@jwt_required(locations=["cookies"])
def factory_products():
    return render_template("productManagement.html")
