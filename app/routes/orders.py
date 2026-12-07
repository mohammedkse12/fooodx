"""Order management routes."""
from flask import Blueprint, render_template
from flask_jwt_extended import jwt_required

bp = Blueprint("orders", __name__)


@bp.route("/factory/orders", methods=["GET"])
@jwt_required(locations=["cookies"])
def factory_orders():
    return render_template("orders.html")
