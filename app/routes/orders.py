"""Order management routes."""
from flask import Blueprint, render_template

bp = Blueprint("orders", __name__)


@bp.route("/factory/orders", methods=["GET"])
def factory_orders():
    return render_template("orders.html")
