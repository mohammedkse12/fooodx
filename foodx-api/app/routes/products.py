"""Product management routes."""
from flask import Blueprint, render_template

bp = Blueprint("products", __name__)


@bp.route("/factory/products", methods=["GET"])
def factory_products():
    return render_template("productManagement.html")
